import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { getBig3Summary, findBig3Exercise, getConsistencyStats } from "../stats.js";
import { searchLibrary, matchLibraryExercise, EXERCISE_LIBRARY } from "../exerciseLibrary.js";
import { PROGRAMS, buildProgramSchedule, programTemplates } from "../programs.js";
import { getAccess } from "../billing.js";
import { calculatePlates } from "../settings.js";

const seedPath = path.resolve(__dirname, "../../sandbox/seed.local.json");
const seed = fs.existsSync(seedPath) ? JSON.parse(fs.readFileSync(seedPath, "utf8")) : null;

describe("big 3", () => {
  it("ignores variations when guessing", () => {
    const ex = [{ id: 1, name: "Goblet Squats" }, { id: 2, name: "Hack Squat" }, { id: 3, name: "Squat" }, { id: 4, name: "Incline Bench" }, { id: 5, name: "Db Bench" }, { id: 6, name: "Bench Press" }, { id: 7, name: "Romanian Deadlift" }, { id: 8, name: "Deadlift" }];
    expect(findBig3Exercise("squat", ex).id).toBe(3);
    expect(findBig3Exercise("bench", ex).id).toBe(6);
    expect(findBig3Exercise("deadlift", ex).id).toBe(8);
    expect(findBig3Exercise("squat", ex, { big3: { squat: 2 } }).id).toBe(2);
  });

  it("estimates a missing 1RM from a rep max", () => {
    const s = getBig3Summary([{ id: 1, name: "Bench Press", sixRM: 200 }], {});
    expect(s.lifts[0].current).toBe(240);
    expect(s.lifts[0].estimated).toBe(true);
  });

  it.skipIf(!seed)("real account: 925 / 1,000", () => {
    const s = getBig3Summary(seed.tables.exercises, seed.tables.profiles[0].settings, seed.tables.lift_history);
    expect(s.total).toBe(925);
    expect(s.remaining).toBe(75);
    expect(s.lifts.map((l) => l.exercise.name)).toEqual(["Bench Press", "Squat", "Deadlift"]);
  });
});

describe("consistency", () => {
  it("counts streaks and doesn't call today missed", () => {
    const schedule = {
      "2026-11-23": { date: "2026-11-23", workout_id: "a", completed: true },
      "2026-11-25": { date: "2026-11-25", workout_id: "a", completed: false },
      "2026-11-27": { date: "2026-11-27", workout_id: "a", completed: true },
      "2026-11-28": { date: "2026-11-28", workout_id: "a", completed: true },
      "2026-11-30": { date: "2026-11-30", workout_id: "a", completed: false },
    };
    const s = getConsistencyStats(schedule, new Date("2026-11-30T10:00:00"));
    expect(s.streak).toBe(2);
    expect(s.totalCompleted).toBe(3);
    expect(s.completionRate).toBe(75);
    expect(s.weekStreak).toBe(1);
  });
});

describe("exercise library", () => {
  it("finds lifts by alias and maps the owner's names to categories", () => {
    expect(searchLibrary("ohp")[0].name).toBe("Overhead Press");
    expect(searchLibrary("rdl")[0].name).toBe("Romanian Deadlift");
    expect(matchLibraryExercise("Hamstring curls")?.category).toBe("Legs");
    expect(matchLibraryExercise("Tricep Pulldowns")).toMatchObject({ category: "Arms", muscles: ["Triceps"] });
    expect(matchLibraryExercise("Hammer Curls")).toMatchObject({ category: "Arms", muscles: ["Biceps"] });
    expect(matchLibraryExercise("Db Bench")?.category).toBe("Chest");
    expect(new Set(EXERCISE_LIBRARY.map((e) => e.name)).size).toBe(EXERCISE_LIBRARY.length);
  });

  it("starter programs only use library exercises", () => {
    const names = new Set(EXERCISE_LIBRARY.map((e) => e.name));
    for (const p of PROGRAMS) for (const w of programTemplates(p)) for (const n of w.exercises) expect(names.has(n), `${p.name}: ${n}`).toBe(true);
  });

  it("schedules 4 weeks rotating workouts across chosen days", () => {
    const ppl = PROGRAMS.find((p) => p.id === "ppl");
    const s = buildProgramSchedule(ppl, [1, 3, 5], { start: new Date("2026-11-30T09:00:00") });
    expect(s).toHaveLength(12);
    expect(s.slice(0, 4).map((x) => `${x.date}:${x.workout}`)).toEqual(["2026-11-30:Push", "2026-12-02:Pull", "2026-12-04:Legs", "2026-12-07:Push"]);
  });
});

describe("billing", () => {
  const created = "2026-11-01T00:00:00Z";  // 7-day trial: 2 days in, 5 left
  const now = new Date("2026-11-03T00:00:00Z").getTime();
  it("everyone has access while billing is off", () => {
    expect(getAccess(null, "2020-01-01", { enabled: false }).hasAccess).toBe(true);
  });
  it("trial, expiry, paid and lifetime", () => {
    expect(getAccess(null, created, { enabled: true, now })).toMatchObject({ hasAccess: true, status: "trialing", daysLeft: 5 });
    expect(getAccess(null, created, { enabled: true, now: now + 6 * 864e5 }).hasAccess).toBe(false);
    expect(getAccess({ status: "active" }, created, { enabled: true, now: now + 60 * 864e5 }).hasAccess).toBe(true);
    expect(getAccess({ status: "lifetime" }, created, { enabled: true, now: now + 999 * 864e5 }).hasAccess).toBe(true);
    expect(getAccess({ status: "canceled", trial_ends_at: "2027-01-01" }, created, { enabled: true, now }).hasAccess).toBe(false);
  });
});

describe("plate calculator", () => {
  it("loads a bar", () => {
    expect(calculatePlates(225, { units: "lb", barWeight: 45 }).perSide).toEqual([{ plate: 45, count: 2 }]);
    expect(calculatePlates(185, { units: "lb", barWeight: 45 }).perSide).toEqual([{ plate: 45, count: 1 }, { plate: 25, count: 1 }]);
    expect(calculatePlates(30, { units: "lb", barWeight: 45 })).toBeNull();
  });
});

