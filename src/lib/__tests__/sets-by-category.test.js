import { describe, it, expect } from "vitest";
import { countSetsByCategory } from "../stats.js";
import { getExerciseCategory, getExerciseMuscles } from "../exerciseLibrary.js";

const exercises = [
  { id: "sq", name: "Squat", category: "Legs" },
  { id: "cu", name: "Barbell Curl", category: "Arms" }, // pre-split category
  { id: "pd", name: "Tricep Pushdown", category: "Triceps" },
];
const workouts = [{ id: "w1", name: "Legs & arms", exerciseIds: ["sq", "cu", "pd"] }];
// Plan: 2 warm-ups + 3 work sets for every exercise
const getPlan = () => ({ plan: [{ kind: "warmup" }, { kind: "warmup" }, { kind: "work" }, { kind: "work" }, { kind: "top" }] });
const today = new Date("2026-11-30T10:00:00");
const run = (opts) => countSetsByCategory({ workouts, exercises, getPlan, categoryOf: getExerciseCategory, musclesOf: getExerciseMuscles, today, ...opts });

describe("countSetsByCategory", () => {
  const schedule = {
    "2026-11-29": { date: "2026-11-29", workout_id: "w1", completed: true }, // has a session
    "2026-11-10": { date: "2026-11-10", workout_id: "w1", completed: true }, // no session -> plan
    "2025-06-01": { date: "2025-06-01", workout_id: "w1", completed: true }, // > a year ago
    "2026-11-28": { date: "2026-11-28", workout_id: "w1", completed: false }, // not finished
    "2026-12-05": { date: "2026-12-05", workout_id: "w1", completed: true }, // future: ignored
  };
  const sessions = {
    "2026-11-29": {
      performed: [
        { exercise_id: "sq", sets: [{ kind: "warmup", done: true }, { kind: "work", done: true }, { kind: "work", done: true }, { kind: "top", done: false }] },
        { exercise_id: "cu", sets: [{ kind: "work", done: true }] },
        { exercise_id: "gone", name: "Skullcrushers", sets: [{ kind: "work", done: true }, { kind: "work", done: true }] }, // deleted exercise: by name
      ],
    },
  };

  it("uses what was ticked off when a session was saved, by category", () => {
    const r = run({ schedule, sessions, range: "week" });
    expect(r.counts).toEqual({ Legs: 2, Arms: 3 });
    // Inside Arms by muscle; a squat set is shared by quads, glutes and hamstrings
    expect(r.muscles.Arms).toEqual({ Biceps: 1, Triceps: 2 });
    expect(r.muscles.Legs.Quads).toBeCloseTo(2 / 3);
    expect(r.muscles.Legs.Glutes + r.muscles.Legs.Quads + r.muscles.Legs.Hamstrings).toBeCloseTo(2);
    expect(r.total).toBe(5);
    expect(r).toMatchObject({ workouts: 1, estimated: 0 });
  });

  it("falls back to the workout plan for older workouts and reports them as estimated", () => {
    const r = run({ schedule, sessions, range: "month" });
    // + 3 work sets each for squat, curl, pushdown on Nov 10
    expect(r.counts).toEqual({ Legs: 5, Arms: 9 });
    expect(r.muscles.Arms).toEqual({ Biceps: 4, Triceps: 5 });
    expect(r).toMatchObject({ workouts: 2, estimated: 1 });
  });

  it("ranges are rolling windows; all time includes everything finished up to today", () => {
    expect(run({ schedule, sessions, range: "year" }).workouts).toBe(2);
    expect(run({ schedule, sessions, range: "all" }).workouts).toBe(3);
  });

  it("warm-ups only count when asked", () => {
    const r = run({ schedule, sessions, range: "week", includeWarmups: true });
    expect(r.counts.Legs).toBe(3);
    expect(run({ schedule, sessions, range: "month", includeWarmups: true }).counts.Legs).toBe(3 + 5);
  });

  it("empty when nothing is finished", () => {
    expect(run({ schedule: {}, sessions: {}, range: "all" })).toEqual({ counts: {}, muscles: {}, total: 0, workouts: 0, estimated: 0 });
  });
});
