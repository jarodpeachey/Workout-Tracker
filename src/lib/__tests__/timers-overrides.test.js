import { describe, it, expect } from "vitest";
import { restAfterSet, getRestTimer, restSecondsFromSettings } from "../rest.js";
import { getPlanFor, applySetOverrides, findFormat, formatsUsedBy } from "../formats.js";
import { withDefaults } from "../settings.js";

describe("rest timers", () => {
  const settings = { restLightSeconds: 75, restHeavySeconds: 210 };
  it("1RM ramp-up sets rest light", () => {
    expect(restAfterSet({ name: "Squat", rest_timer: "heavy" }, "warmup", settings)).toEqual({ timer: "light", seconds: 75 });
    expect(restAfterSet({ name: "Curl", rest_timer: "light" }, { kind: "warmup", reps: 10, pct: 50 }, settings)).toEqual({ timer: "light", seconds: 75 });
  });
  it("working sets use the exercise's tier; the old medium tier is light", () => {
    expect(restAfterSet({ name: "Squat", rest_timer: "heavy" }, { kind: "work", reps: 8, pct: 70 }, settings)).toEqual({ timer: "heavy", seconds: 210 });
    expect(restAfterSet({ name: "Bench Press", rest_timer: "medium" }, { kind: "work", reps: 8, pct: 75 }, settings)).toEqual({ timer: "light", seconds: 75 });
    expect(restAfterSet({ name: "Curl", rest_timer: "light" }, "work", settings)).toEqual({ timer: "light", seconds: 75 });
  });
  it("working sets always use the exercise's tier, even heavy singles (what the picker shows is what you get)", () => {
    expect(restAfterSet({ name: "Bench Press", rest_timer: "light" }, { kind: "top", reps: 1, pct: 96 }, settings).timer).toBe("light");
    expect(restAfterSet({ name: "Bench Press" }, { kind: "top", reps: 1, pct: 96 }, settings).timer).toBe("light"); // suggested
    expect(restAfterSet({ name: "Bench Press", rest_timer: "heavy" }, { kind: "work", reps: 5, pct: 80 }, settings).timer).toBe("heavy");
    expect(restAfterSet({ name: "Squat" }, { kind: "work", reps: 5, pct: 80 }, settings).timer).toBe("heavy");
  });
  it("suggests heavy for CNS-taxing lifts, light for everything else", () => {
    expect(getRestTimer({ name: "Deadlift" })).toBe("heavy");
    expect(getRestTimer({ name: "Squat" })).toBe("heavy");
    expect(getRestTimer({ name: "Front Squat" })).toBe("heavy");
    expect(getRestTimer({ name: "Bench Press" })).toBe("light");
    expect(getRestTimer({ name: "Barbell Row" })).toBe("light");
    expect(getRestTimer({ name: "Romanian Deadlift" })).toBe("light");
    expect(getRestTimer({ name: "Leg Press" })).toBe("light");
    expect(getRestTimer({ name: "Lateral Raises" })).toBe("light");
    expect(getRestTimer({ name: "Something Custom" })).toBe("light");
  });
  it("defaults are 1:30 and 3:00; old defaults move to them, picked timers are kept", () => {
    expect(restSecondsFromSettings({})).toEqual({ light: 90, heavy: 180 });
    const old = withDefaults({ restLightSeconds: 75, restMediumSeconds: 180, restHeavySeconds: 300 });
    expect([old.restLightSeconds, old.restHeavySeconds]).toEqual([90, 180]);
    const picked = withDefaults({ restLightSeconds: 60, restHeavySeconds: 240 });
    expect([picked.restLightSeconds, picked.restHeavySeconds]).toEqual([60, 240]);
    expect(withDefaults({ restSeconds: 150 }).restHeavySeconds).toBe(150); // single-timer accounts
    // once saved on the new tiers, nothing moves again (75 can be picked on purpose)
    expect(withDefaults({ restTiers: 2, restLightSeconds: 75, restHeavySeconds: 300 }).restLightSeconds).toBe(75);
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
    expect(plan[2].weight).toBe(155); // untouched 77%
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
