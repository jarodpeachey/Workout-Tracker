import { describe, it, expect } from "vitest";
import { getPlanFor, BUILT_IN_FORMATS } from "../formats";
import { restAfterSet, isFullRestAfterWarmup } from "../rest";

const reverse = { id: "rx", name: "Leg Extension", format_id: "reverse", type: "reverse", sixRM: 200 };

describe("warm-ups", () => {
  it("a typed warm-up weight is fixed (not a %, not deloaded)", () => {
    const ex = { ...reverse, set_overrides: { "warmups:reverse": [{ weight: 45 }] } };
    const plain = getPlanFor(ex, { rounding: 5 }).plan;
    expect(plain[0].weight).toBe(45);
    expect(plain[1].weight).toBe(80); // 40% of 200
    const deload = getPlanFor(ex, { rounding: 5, deload: true, deloadPct: 25 }).plan;
    expect(deload[0].weight).toBe(45);
    expect(deload[1].weight).toBe(60);
  });
  it("the account default warm-up count applies unless the exercise picked its own", () => {
    const own = BUILT_IN_FORMATS.find((f) => f.id === "reverse").sets.filter((s) => s.kind === "warmup").length;
    const count = (ex, d) => getPlanFor(ex, { defaultWarmups: d }).plan.filter((s) => s.kind === "warmup").length;
    expect(count(reverse, null)).toBe(own);
    expect(count(reverse, 1)).toBe(1);
    expect(count({ ...reverse, warmup_sets: 2 }, 5)).toBe(2);
  });
  it("custom weights also work on warm-ups the count added", () => {
    const ex = { ...reverse, warmup_sets: 4, set_overrides: { "warmups:reverse": [{ weight: 45 }] } };
    const plan = getPlanFor(ex, { rounding: 5 }).plan;
    expect(plan.filter((s) => s.kind === "warmup")).toHaveLength(4);
    expect(plan[0].weight).toBe(45);
  });
});

describe("full rest after the last warm-up", () => {
  const settings = { restWarmupSeconds: 45, restMediumSeconds: 180, restHeavySeconds: 300 };
  const squat = { id: "sq", name: "Squat", rest_timer: "heavy" };
  const curl = { id: "c", name: "Barbell Curl", rest_timer: "light" };
  it("is on for the Big 3 by default and can be changed per exercise or account-wide", () => {
    expect(isFullRestAfterWarmup(squat, settings, ["sq"])).toBe(true);
    expect(isFullRestAfterWarmup(curl, settings, ["sq"])).toBe(false);
    expect(isFullRestAfterWarmup(curl, { ...settings, fullRestAfterWarmupPolicy: "all" }, ["sq"])).toBe(true);
    expect(isFullRestAfterWarmup(squat, { ...settings, fullRestAfterWarmup: { sq: false } }, ["sq"])).toBe(false);
  });
  it("only the last warm-up gets the working rest", () => {
    const warm = { kind: "warmup", reps: 5, pct: 50 };
    const work = { kind: "top", reps: "6-8", pct: 100 };
    expect(restAfterSet(squat, warm, settings, { nextSet: warm, fullRest: true }).timer).toBe("warmup");
    expect(restAfterSet(squat, warm, settings, { nextSet: work, fullRest: true })).toEqual({ timer: "heavy", seconds: 300 });
    expect(restAfterSet(squat, warm, settings, { nextSet: work, fullRest: false }).timer).toBe("warmup");
  });
});

describe("sets added on the Advanced tab", () => {
  it("come after the format's sets, as working sets", () => {
    const base = getPlanFor({ ...reverse }, { rounding: 5 }).plan;
    const ex = { ...reverse, set_overrides: { "extra:reverse": [{ reps: 12, pct: 70 }] } };
    const plan = getPlanFor(ex, { rounding: 5 }).plan;
    expect(plan).toHaveLength(base.length + 1);
    expect(plan[plan.length - 1]).toMatchObject({ reps: 12, weight: 140, kind: "work" });
  });
  it("UFpwrLifter has 2 warm-ups; the 5 @ 79% is a working set", () => {
    const plan = getPlanFor({ id: "b", name: "Bench Press", format_id: "tensets", type: "tensets", oneRM: 200 }, { rounding: 5 }).plan;
    expect(plan.filter((s) => s.kind === "warmup")).toHaveLength(2);
    expect(plan[2]).toMatchObject({ reps: 5, pct: 79, kind: "work" });
  });
});
