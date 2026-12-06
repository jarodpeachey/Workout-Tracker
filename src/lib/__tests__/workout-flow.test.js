import { describe, it, expect } from "vitest";
import { applyWarmupCount, countWarmups, findFormat, getPlanFor, ONE_RM_TEST_FORMAT, BUILT_IN_FORMATS } from "../formats.js";
import { estimateSecondsForItems, estimateWorkoutMinutes, formatDuration } from "../stats.js";
import { splitPayload, missingColumns } from "../pendingSync.js";

describe("warm-up count per exercise", () => {
  const reverse = findFormat("reverse"); // 3 warm-ups at 30/40/50%
  const ex = { id: "e", name: "Leg Extension", format_id: "reverse", sixRM: 200 };

  it("null keeps the format's own warm-ups (no change at all)", () => {
    expect(applyWarmupCount(reverse, ex)).toBe(reverse);
  });

  it("1-3 warm-ups follow the warm-up scheme: 10 / 5 / 3 reps up to ~80% of the first working set", () => {
    const { plan } = getPlanFor({ ...ex, warmup_sets: 3 });
    expect(plan.slice(0, 3).map((s) => [s.reps, s.pct, s.weight])).toEqual([
      [10, 40, 80],
      [5, 60, 120],
      [3, 80, 160],
    ]);
    const one = getPlanFor({ ...ex, warmup_sets: 1 }).plan;
    expect(one.map((s) => s.kind)).toEqual(["warmup", "top", "backoff", "backoff"]);
    expect(one[0]).toMatchObject({ reps: 10, pct: 60, weight: 120 });
    expect(getPlanFor({ ...ex, warmup_sets: 2 }).plan.slice(0, 2).map((s) => s.reps)).toEqual([10, 5]);
    expect(getPlanFor({ ...ex, warmup_sets: 0 }).plan[0].kind).toBe("top");
  });

  it("the warm-up scheme can be changed in settings, relative to the first working set", () => {
    const tens = findFormat("tensets"); // first working set: 5 @ 79% of 1RM
    const scheme = { 2: [{ pct: 50, reps: 8 }, { pct: 70, reps: 4 }] };
    const f = applyWarmupCount(tens, { warmup_sets: 2 }, scheme);
    expect(f.sets.slice(0, 2)).toMatchObject([{ reps: 8, pct: 39.5 }, { reps: 4, pct: 55.3 }]);
    // An invalid saved scheme falls back to the defaults
    expect(applyWarmupCount(tens, { warmup_sets: 1 }, { 1: [{ pct: 0, reps: 5 }] }).sets[0].reps).toBe(10);
  });

  it("4+ adds lighter, increasing ramp-up sets below the first warm-up", () => {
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

describe("variations keep their own numbers", () => {
  const bench = {
    id: "b",
    name: "Bench Press",
    format_id: "standard",
    same_weight_value: 200,
    set_notes: "8-10 reps",
    rest_timer: "medium",
    set_overrides: { _variations: [{ id: "legacy:bench_threes" }], _vdata: {} },
  };
  const on = (id) => ({ workout: { format_overrides: { b: id } } });

  it("a variation without its own weight shares the exercise's", () => {
    const p = getPlanFor({ ...bench, set_overrides: { _variations: [{ id: "standard" }] } }, on("standard"));
    expect(p.plan[0].weight).toBe(200);
    expect(p.weightOwner).toBeNull();
  });

  it("its own weight, rep target, rest and working sets", () => {
    const ex = { ...bench, format_id: "tensets", oneRM: 300, set_overrides: { _variations: [{ id: "standard" }], _vdata: { standard: { weight: 150, reps: "12", rest: "light", sets: 2 } } } };
    const p = getPlanFor(ex, on("standard"));
    expect(p.plan.map((s) => [s.reps, s.weight])).toEqual([
      ["12", 150],
      ["12", 150],
    ]);
    expect(p.basisValue).toBe(150);
    expect(p.weightOwner).toBe("standard");
    expect(p.effective.rest_timer).toBe("light");
    // The default is untouched
    expect(getPlanFor(ex).plan[0].weight).not.toBe(150);
  });

  it("rep target: a number or range fills sets without reps; other text stays a note", () => {
    expect(getPlanFor(bench).plan.map((s) => s.reps)).toEqual(["8-10", "8-10", "8-10"]);
    const note = getPlanFor({ ...bench, set_notes: "AMRAP on the last set" }).plan;
    expect(note[0]).toMatchObject({ reps: null, notes: "AMRAP on the last set" });
  });
});

describe("standard formats", () => {
  it("has 5 weighted standard formats plus Bodyweight", () => {
    const names = BUILT_IN_FORMATS.filter((f) => f.basis !== "none").map((f) => f.name);
    expect(names).toEqual(["5x5 Strength", "Pyramid", "Reverse Pyramid", "Standard 3 Sets", "UFpwrLifter Program"]);
  });

  it("5x5: 10 / 5 / 3 warm-ups at 40 / 60 / 80%, then 5x5 at the working weight", () => {
    const { plan } = getPlanFor({ id: "x", name: "Squat", format_id: "fivebyfive", same_weight_value: 225 });
    expect(plan.map((s) => [s.reps, s.weight])).toEqual([[10, 90], [5, 135], [3, 180], [5, 225], [5, 225], [5, 225], [5, 225], [5, 225]]);
  });

  it("Pyramid: 12 / 10 / 8 / 6 at 65 / 70 / 75 / 80% of the 1RM", () => {
    const { plan, topSetIndex } = getPlanFor({ id: "x", name: "Bench Press", format_id: "pyramid", oneRM: 200 });
    expect(plan.filter((s) => s.kind !== "warmup").map((s) => [s.reps, s.weight])).toEqual([[12, 130], [10, 140], [8, 150], [6, 160]]);
    expect(plan[topSetIndex].weight).toBe(160);
  });
});
