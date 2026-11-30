import { describe, it, expect } from "vitest";
import { restAfterSet, getRestTimer, restSecondsFromSettings } from "../rest.js";
import { getPlanFor, applySetOverrides, findFormat, formatsUsedBy } from "../formats.js";
import { withDefaults } from "../settings.js";

describe("rest timers", () => {
  const settings = { restLightSeconds: 75, restHeavySeconds: 210 };
  it("warm-ups always use the light timer", () => {
    expect(restAfterSet({ name: "Squat", rest_timer: "heavy" }, "warmup", settings)).toEqual({ timer: "light", seconds: 75 });
  });
  it("working sets use the exercise's timer", () => {
    expect(restAfterSet({ name: "Squat", rest_timer: "heavy" }, "top", settings)).toEqual({ timer: "heavy", seconds: 210 });
    expect(restAfterSet({ name: "Squat", rest_timer: "light" }, "work", settings)).toEqual({ timer: "light", seconds: 75 });
  });
  it("defaults from the library when unset", () => {
    expect(getRestTimer({ name: "Deadlift" })).toBe("heavy");
    expect(getRestTimer({ name: "Barbell Row" })).toBe("heavy");
    expect(getRestTimer({ name: "Lateral Raises" })).toBe("light");
    expect(getRestTimer({ name: "Hammer Curls" })).toBe("light");
    expect(getRestTimer({ name: "Something Custom" })).toBe("heavy");
  });
  it("old single-timer accounts keep their time as the heavy timer", () => {
    expect(restSecondsFromSettings({ restSeconds: 150 })).toEqual({ light: 60, heavy: 150 });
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
    const ex = { ...squat, set_overrides: { reverse: [{ pct: 40 }, null, null, { reps: "5-6" }] } };
    const { plan, format } = getPlanFor(ex);
    expect(format.customized).toBe(true);
    expect(plan[0]).toMatchObject({ weight: 80, reps: 5 }); // 40% of 200
    expect(plan[1].weight).toBe(80); // untouched 40%
    expect(plan[3]).toMatchObject({ weight: 200, reps: "5-6" });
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
    const ex = { ...squat, set_overrides: JSON.stringify({ reverse: [{ pct: 45 }] }) };
    expect(getPlanFor(ex).plan[0].weight).toBe(90);
  });
});
