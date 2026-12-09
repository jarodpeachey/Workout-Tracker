import { describe, it, expect } from "vitest";
import { getPlanFor, prepareFormat, findFormat, withFormatDetails, dropSkippedSets } from "../formats.js";

// Bench: default UFpwrLifter (1RM), variations Reverse Pyramid (6RM) and Pyramid (1RM)
const bench = (overrides = {}) => ({ id: "b", name: "Bench Press", format_id: "tensets", oneRM: 240, sixRM: 185, set_overrides: { _variations: [{ id: "reverse" }, { id: "pyramid" }] }, ...overrides });
const workoutIn = (fid) => ({ id: "w", exerciseIds: ["b"], format_overrides: { b: fid } });

describe("each plan keeps its own weight; only the 1RM is shared", () => {
  it("a variation's weight always saves to the variation (even before it has one)", () => {
    const p = getPlanFor(bench(), { workout: workoutIn("reverse") });
    expect(p.weightOwner).toBe("reverse");
    expect(p.basisValue).toBe(185); // falls back to the old shared value until it has its own
  });

  it("its own weight drives its sets", () => {
    const ex = bench();
    ex.set_overrides = withFormatDetails(ex, "reverse", { weight: 200 });
    expect(getPlanFor(ex, { workout: workoutIn("reverse") }).basisValue).toBe(200);
    expect(getPlanFor(ex).basisValue).toBe(240); // the default is untouched
  });

  it("plans built on the 1RM use the exercise's 1RM, never a copy", () => {
    const ex = bench();
    ex.set_overrides = withFormatDetails(ex, "pyramid", { weight: 999 });
    const p = getPlanFor(ex, { workout: workoutIn("pyramid") });
    expect(p.basisValue).toBe(240);
    expect(p.weightOwner).toBeNull();
  });
});

describe("removing sets", () => {
  it("a removed working set is dropped (and there are no warm-ups)", () => {
    const f = findFormat("reverse");
    const ex = { id: "x", format_id: "reverse", sixRM: 100, set_overrides: { reverse: [{ skip: true }, null, null, null, { skip: true }] } };
    const out = prepareFormat(f, ex);
    expect(out.sets.length).toBe(f.sets.length - 3 - 1); // 3 warm-ups gone, one working set removed
    expect(out.sets.filter((s) => s.kind === "warmup")).toHaveLength(0);
  });

  it("always keeps one working set", () => {
    const f = { id: "z", basis: "weight", sets: [{ reps: 5, pct: 50, kind: "warmup", skip: true }, { reps: 5, pct: 100, kind: "work", skip: true }] };
    expect(dropSkippedSets(f).sets.filter((s) => s.kind !== "warmup")).toHaveLength(1);
  });
});
