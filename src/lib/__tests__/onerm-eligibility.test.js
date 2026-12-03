import { describe, it, expect } from "vitest";
import { canTestOneRM, whyNoOneRMTest, getPlanFor, findFormat } from "../formats";

const custom = [{ id: "c-2x4-6", name: "2x4-6", basis: "weight", sets: [{ reps: "4-6", pct: 100, kind: "work" }, { reps: "4-6", pct: 100, kind: "work" }] }];
const deadlift = { id: "d", name: "Deadlift", format_id: "c-2x4-6", oneRM: 440, same_weight_value: 375 };

describe("who can do a 1RM test", () => {
  it("rep-max formats always can; bodyweight never", () => {
    expect(canTestOneRM(findFormat("reverse"), { name: "Rows" })).toBe(true);
    expect(canTestOneRM(findFormat("tensets"), { name: "Bench" })).toBe(true);
    expect(canTestOneRM(findFormat("bodyweight"), { name: "Pullups", oneRM: 50 })).toBe(false);
    expect(whyNoOneRMTest(findFormat("bodyweight"), { name: "Pullups" })).toMatch(/Bodyweight/);
  });
  it("a working-weight format can when the exercise has a 1RM saved", () => {
    const f = custom[0];
    expect(canTestOneRM(f, deadlift)).toBe(true);
    expect(canTestOneRM(f, { ...deadlift, oneRM: null })).toBe(false);
    expect(whyNoOneRMTest(f, { ...deadlift, oneRM: null })).toBe("Add a 1RM to Deadlift (Exercises page) to test it");
  });
  it("a 1RM day ramps a working-weight lift up from its 1RM", () => {
    const workout = { id: "w", exerciseIds: ["d"], format_overrides: { d: "test:1rm" } };
    const { source, plan } = getPlanFor(deadlift, { workout, customFormats: custom, rounding: 5 });
    expect(source).toBe("test");
    expect(Math.max(...plan.map((s) => s.weight || 0))).toBeGreaterThanOrEqual(440);
  });
});
