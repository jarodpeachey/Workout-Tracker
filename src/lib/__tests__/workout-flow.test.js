import { describe, it, expect } from "vitest";
import { applyWarmupCount, countWarmups, findFormat, getPlanFor, ONE_RM_TEST_FORMAT } from "../formats.js";
import { estimateSecondsForItems, estimateWorkoutMinutes, formatDuration } from "../stats.js";
import { splitPayload, missingColumns } from "../pendingSync.js";

describe("warm-up count per exercise", () => {
  const reverse = findFormat("reverse"); // 3 warm-ups at 30/40/50%
  const ex = { id: "e", name: "Leg Extension", format_id: "reverse", sixRM: 200 };

  it("null keeps the format's own warm-ups (no change at all)", () => {
    expect(applyWarmupCount(reverse, ex)).toBe(reverse);
    expect(applyWarmupCount(reverse, { ...ex, warmup_sets: 3 })).toBe(reverse);
  });

  it("fewer drops the lightest warm-ups", () => {
    const { plan } = getPlanFor({ ...ex, warmup_sets: 1 });
    expect(plan.map((s) => s.kind)).toEqual(["warmup", "top", "backoff", "backoff"]);
    expect(plan[0]).toMatchObject({ pct: 50, weight: 100 });
    expect(getPlanFor({ ...ex, warmup_sets: 0 }).plan[0].kind).toBe("top");
  });

  it("more adds lighter, increasing ramp-up sets below the first warm-up", () => {
    const f = applyWarmupCount(reverse, { ...ex, warmup_sets: 5 });
    expect(countWarmups(f)).toBe(5);
    const pcts = f.sets.slice(0, 5).map((s) => s.pct);
    expect(pcts.slice(2)).toEqual([30, 40, 50]);
    expect(pcts[0]).toBeLessThan(pcts[1]);
    expect(pcts[1]).toBeLessThan(30);
  });

  it("adds warm-ups to formats that have none (standard 3 sets)", () => {
    const { plan } = getPlanFor({ id: "s", name: "Goblet Squat", format_id: "standard", same_weight_value: 100, set_notes: "10 reps", warmup_sets: 2 });
    expect(plan.map((s) => s.kind)).toEqual(["warmup", "warmup", "work", "work", "work"]);
    expect(plan[0].weight).toBeLessThan(plan[1].weight);
    expect(plan[1].weight).toBeLessThan(100);
    expect(plan[2].weight).toBe(100);
  });

  it("1RM tests take their warm-ups from the 1RM test settings, not the exercise", () => {
    const ex = { id: "b", name: "Bench Press", oneRM: 240, warmup_sets: 1 };
    const workout = { is_1rm: true };
    expect(getPlanFor(ex, { workout }).format).toBe(ONE_RM_TEST_FORMAT); // defaults = the original ramp
    const { format, topSetIndex, plan } = getPlanFor(ex, { workout, testConfig: { warmups: 3, attemptPct: 102.5 } });
    expect(format.attemptIndex).toBe(3);
    expect(topSetIndex).toBe(3);
    expect(format.sets[3].pct).toBe(102.5);
    expect(plan[3].weight).toBe(245); // 240 * 1.025 = 246 -> 245
    expect(ONE_RM_TEST_FORMAT.attemptIndex).toBe(6); // original untouched
  });

  it("is clamped to 0-6 and ignores junk", () => {
    expect(countWarmups(applyWarmupCount(reverse, { warmup_sets: 99 }))).toBe(6);
    expect(applyWarmupCount(reverse, { warmup_sets: "abc" })).toBe(reverse);
    expect(applyWarmupCount(findFormat("bodyweight"), { warmup_sets: 2 })).toBe(findFormat("bodyweight"));
  });
});

describe("workout time estimate", () => {
  const settings = { restWarmupSeconds: 45, restLightSeconds: 60, restMediumSeconds: 120, restHeavySeconds: 180 };
  const curl = { id: "c", name: "Hammer Curls", rest_timer: "light" };
  const items = [{ exercise: curl, plan: [{ kind: "warmup" }, { kind: "work", reps: 10, pct: 100 }, { kind: "work", reps: 10, pct: 100 }] }];

  it("counts set time + the rest after each set, with no rest after the last", () => {
    // warm-up 30s + warm-up rest 45s + set 45s + light rest 60s + set 45s
    expect(estimateSecondsForItems(items, settings)).toBe(30 + 45 + 45 + 60 + 45);
  });

  it("only counts what's left", () => {
    expect(estimateSecondsForItems(items, settings, (_, i) => i < 2)).toBe(45);
    expect(estimateSecondsForItems(items, settings, () => true)).toBe(0);
  });

  it("adds a changeover between exercises and follows the user's timers", () => {
    const two = [...items, { exercise: { id: "d", name: "Deadlift", rest_timer: "heavy" }, plan: [{ kind: "work", reps: 5, pct: 80 }] }];
    expect(estimateSecondsForItems(two, settings)).toBe(225 + 60 + 60 + 45);
    expect(estimateSecondsForItems(items, { ...settings, restLightSeconds: 120 })).toBe(225 + 60);
  });

  it("rounds whole workouts to 5 minutes and formats them", () => {
    const workout = { exerciseIds: ["d"] };
    const exercises = [{ id: "d", name: "Deadlift", format_id: "reverse", sixRM: 300 }];
    const m = estimateWorkoutMinutes(workout, exercises, { settings });
    expect(m % 5).toBe(0);
    expect(m).toBeGreaterThanOrEqual(5);
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(65)).toBe("1h 05m");
  });
});

describe("migration columns are tracked one by one", () => {
  it("a database with 001 but not 004 only holds back the 004 column", () => {
    const row = { id: 1, format_id: "reverse", category: null, rest_timer: null, set_overrides: {}, starting_threerm: null, starting_weight: null, muscles: null };
    expect(missingColumns("exercises", [row])).toEqual(["warmup_sets"]);
    // ...and a database before 007 holds back muscles
    expect(missingColumns("exercises", [{ ...row, warmup_sets: null, muscles: undefined }].map(({ muscles, ...r }) => r))).toEqual(["muscles"]);
    expect(missingColumns("exercises", [])).toBeNull();
    expect(splitPayload({ warmup_sets: 2, format_id: "reverse", name: "X" }, ["warmup_sets"])).toEqual({
      now: { format_id: "reverse", name: "X" },
      later: { warmup_sets: 2 },
    });
  });
});
