import { describe, it, expect } from "vitest";
import { sanitizeCycle, cycleEntry, getCyclePlan, setLabel, suggestedCycleWeight } from "../cycles.js";
import { restAfterSet } from "../rest.js";
import { estimateWorkoutMinutes } from "../stats.js";

const exercises = [
  { id: "a", name: "Lateral Raises", sixRM: 25 },
  { id: "b", name: "Rear Delt Fly", same_weight_value: 20 },
];
const row = { id: "c1", name: "Delts", members: [{ exercise_id: "a", weight: 20, reps: "12" }, { exercise_id: "b", weight: 15, reps: "10-12" }], rounds: 3, rest_between: 15, rest_after: 90 };

describe("cycles", () => {
  it("interleaves its exercises round by round, each with its own weight and rest", () => {
    const entry = cycleEntry(sanitizeCycle(row), exercises);
    const { plan, format, basis } = getCyclePlan(entry);
    expect(plan).toHaveLength(6);
    expect(plan.map((s) => `${s.round}${s.member[0]}`)).toEqual(["1L", "1R", "2L", "2R", "3L", "3R"]);
    expect(plan.map((s) => s.weight)).toEqual([20, 15, 20, 15, 20, 15]); // same weight every round
    expect(plan.map((s) => s.restSeconds)).toEqual([15, 90, 15, 90, 15, 90]);
    expect(format.name).toBe("Cycle · 3 rounds");
    expect(basis.key).toBe("none");
    expect(setLabel(plan[1], 1)).toBe("Round 1 of 3 · Rear Delt Fly");
  });

  it("its rests come from the cycle, not the exercise's rest timer", () => {
    const { plan } = getCyclePlan(cycleEntry(sanitizeCycle(row), exercises));
    expect(restAfterSet(exercises[0], plan[0], {})).toEqual({ timer: "cycle", seconds: 15 });
    expect(restAfterSet(exercises[0], plan[1], {}).seconds).toBe(90);
  });

  it("deload lightens every set", () => {
    const { plan } = getCyclePlan(cycleEntry(sanitizeCycle(row), exercises), { deload: true, deloadPct: 25, rounding: 5 });
    expect(plan[0].weight).toBe(15);
  });

  it("cleans bad rows and leaves out deleted exercises", () => {
    const c = sanitizeCycle({ id: 5, name: " ", members: '[{"exercise_id":"a","weight":"x"},{"exercise_id":"gone"},null]', rounds: 99, rest_between: -3, rest_after: "abc" });
    expect(c).toMatchObject({ id: "5", name: "Untitled cycle", rounds: 20, rest_between: 0, rest_after: 90 });
    expect(c.members[0].weight).toBeNull();
    expect(cycleEntry(c, exercises).members.map((m) => m.exercise.id)).toEqual(["a"]);
  });

  it("counts toward the workout's time estimate", () => {
    const entry = cycleEntry(sanitizeCycle(row), exercises);
    expect(estimateWorkoutMinutes({ exerciseIds: ["c1"] }, exercises, { cycles: [entry] })).toBeGreaterThan(0);
  });

  it("suggests a starting weight from the exercise", () => {
    expect(suggestedCycleWeight(exercises[1])).toBe(20);
    expect(suggestedCycleWeight(exercises[0], 5)).toBe(20); // ~88% of the 6RM
  });
});
