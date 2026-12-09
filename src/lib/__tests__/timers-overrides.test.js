import { describe, it, expect } from "vitest";
import { restAfterSet, getRestTimer, restSecondsFromSettings } from "../rest.js";
import { getPlanFor, applySetOverrides, findFormat, formatsUsedBy } from "../formats.js";
import { withDefaults } from "../settings.js";

describe("rest timers", () => {
  const settings = { restWarmupSeconds: 40, restLightSeconds: 75, restMediumSeconds: 120, restHeavySeconds: 210 };
  it("warm-up sets always use the warm-up rest", () => {
    expect(restAfterSet({ name: "Squat", rest_timer: "heavy" }, "warmup", settings)).toEqual({ timer: "warmup", seconds: 40 });
    expect(restAfterSet({ name: "Curl", rest_timer: "light" }, { kind: "warmup", reps: 10, pct: 50 }, settings)).toEqual({ timer: "warmup", seconds: 40 });
  });
  it("working sets use the exercise's tier", () => {
    expect(restAfterSet({ name: "Squat", rest_timer: "heavy" }, { kind: "work", reps: 8, pct: 70 }, settings)).toEqual({ timer: "heavy", seconds: 210 });
    expect(restAfterSet({ name: "Bench Press", rest_timer: "medium" }, { kind: "work", reps: 8, pct: 75 }, settings)).toEqual({ timer: "medium", seconds: 120 });
    expect(restAfterSet({ name: "Curl", rest_timer: "light" }, "work", settings)).toEqual({ timer: "light", seconds: 75 });
  });
  it("working sets always use the exercise's tier, even heavy singles (what the picker shows is what you get)", () => {
    expect(restAfterSet({ name: "Bench Press", rest_timer: "medium" }, { kind: "top", reps: 1, pct: 96 }, settings).timer).toBe("medium");
    expect(restAfterSet({ name: "Bench Press", rest_timer: "medium" }, { kind: "work", reps: "3-5", pct: 100 }, settings).timer).toBe("medium");
    expect(restAfterSet({ name: "Bench Press" }, { kind: "top", reps: 1, pct: 96 }, settings).timer).toBe("medium"); // suggested
    expect(restAfterSet({ name: "Bench Press", rest_timer: "heavy" }, { kind: "work", reps: 5, pct: 80 }, settings).timer).toBe("heavy");
    expect(restAfterSet({ name: "Squat" }, { kind: "work", reps: 5, pct: 80 }, settings).timer).toBe("heavy");
  });
  it("suggests light for accessories, medium for compounds, heavy for CNS-taxing lifts", () => {
    expect(getRestTimer({ name: "Deadlift" })).toBe("heavy");
    expect(getRestTimer({ name: "Squat" })).toBe("heavy");
    expect(getRestTimer({ name: "Front Squat" })).toBe("heavy");
    expect(getRestTimer({ name: "Bench Press" })).toBe("medium");
    expect(getRestTimer({ name: "Barbell Row" })).toBe("medium");
    expect(getRestTimer({ name: "Romanian Deadlift" })).toBe("medium");
    expect(getRestTimer({ name: "Leg Press" })).toBe("medium");
    expect(getRestTimer({ name: "Weighted Pull-ups" })).toBe("medium");
    expect(getRestTimer({ name: "Lateral Raises" })).toBe("light");
    expect(getRestTimer({ name: "Hammer Curls" })).toBe("light");
    expect(getRestTimer({ name: "Something Custom" })).toBe("medium");
  });
  it("older accounts keep their timer lengths", () => {
    expect(restSecondsFromSettings({ restSeconds: 150 })).toEqual({ warmup: 45, light: 75, medium: 180, heavy: 150 });
    expect(restSecondsFromSettings({ restLightSeconds: 90, restHeavySeconds: 240 })).toEqual({ warmup: 45, light: 90, medium: 180, heavy: 240 });
    expect(withDefaults({ restSeconds: 150 }).restHeavySeconds).toBe(150);
  });
});

describe("per-exercise set overrides (Advanced tab)", () => {
  const squat = { id: "sq", name: "Squat", format_id: "reverse", sixRM: 200 };
  it("no overrides = identical plan", () => {
    const f = findFormat("reverse");
    expect(applySetOverrides(f, squat)).toBe(f);
  });
  it("changes only the edited sets, for that format only", () => {
    const ex = { ...squat, set_overrides: { reverse: [null, null, null, { reps: "5-6" }, { pct: 85 }] } };
    const { plan, format } = getPlanFor(ex);
    expect(format.customized).toBe(true);
    expect(plan[0]).toMatchObject({ weight: 200, reps: "5-6" });
    expect(plan[1].weight).toBe(170); // 85% of 200
    expect(plan[2].weight).toBe(160); // untouched 80%
    // a different format ignores them
    expect(getPlanFor({ ...ex, format_id: "tensets", oneRM: 300 }).format.customized).toBeUndefined();
  });
  it("applies to workout overrides and 1RM test days too", () => {
    const ex = { id: "b", name: "Bench Press", format_id: "tensets", oneRM: 300, set_overrides: { "test:1rm": [{ pct: 30 }] } };
    const { plan } = getPlanFor(ex, { workout: { is_1rm: true } });
    expect(plan[0].weight).toBe(90);
  });
  it("lists every format an exercise runs in", () => {
    const bench = { id: "b", name: "Bench Press", format_id: "tensets", oneRM: 240 };
    const workouts = [
      { exerciseIds: ["b"], format_overrides: { b: "legacy:bench_threes" } },
      { exerciseIds: ["b"], is_1rm: true },
    ];
    expect(formatsUsedBy(bench, workouts).map((f) => f.id)).toEqual(["tensets", "legacy:bench_threes", "test:1rm"]);
  });
  it("tolerates JSON-string rows from the database", () => {
    const ex = { ...squat, set_overrides: JSON.stringify({ reverse: [null, null, null, { pct: 95 }] }) };
    expect(getPlanFor(ex).plan[0].weight).toBe(190);
  });
});
