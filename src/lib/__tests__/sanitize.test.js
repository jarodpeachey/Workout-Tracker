import { describe, it, expect } from "vitest";
import { sanitizeExercise, sanitizeWorkout, sanitizeSchedule, sanitizeFormatRow, sanitizeHistory, sanitizeProfile, cleanList, asWeight } from "../sanitize.js";
import { getPlanFor } from "../formats.js";

describe("sanitize: rows from older / hand-edited / pre-migration data", () => {
  it("exercise: placeholders, numbers from text, bad JSON", () => {
    const ex = sanitizeExercise({ id: 7, name: null, oneRM: "240", sixRM: "abc", threeRM: -5, bodyweight: "true", rest_timer: "extreme", set_overrides: "{not json" });
    expect(ex).toMatchObject({ id: "7", name: "Untitled exercise", oneRM: 240, sixRM: null, threeRM: null, bodyweight: true, rest_timer: null, set_overrides: {} });
    expect(sanitizeExercise({ id: "x", set_overrides: '{"reverse":[{"pct":40},"junk"]}' }).set_overrides).toEqual({ reverse: [{ pct: 40 }, null] });
    expect(sanitizeExercise(null)).toBeNull();
    expect(sanitizeExercise({ name: "no id" })).toBeNull();
  });

  it("workout: id lists in every shape, dangling overrides dropped", () => {
    expect(sanitizeWorkout({ id: 1, exerciseIds: "{a,b,a}" }).exerciseIds).toEqual(["a", "b"]);
    expect(sanitizeWorkout({ id: 1, exerciseIds: '["a","b"]' }).exerciseIds).toEqual(["a", "b"]);
    expect(sanitizeWorkout({ id: 1, exerciseIds: null }).exerciseIds).toEqual([]);
    const w = sanitizeWorkout({ id: 1, name: "  ", exerciseIds: ["a"], format_overrides: '{"a":"f1","gone":"f2","b":null}', is1rm: true });
    expect(w).toMatchObject({ name: "Untitled workout", format_overrides: { a: "f1" }, is_1rm: true, bench_variant: "upf" });
  });

  it("schedule: date from the new column or the legacy date-id; unusable rows skipped", () => {
    expect(sanitizeSchedule({ id: "2026-11-30", date: null, completed: "t" })).toMatchObject({ date: "2026-11-30", completed: true });
    expect(sanitizeSchedule({ id: "c2f1-uuid", date: "2026-12-01" }).date).toBe("2026-12-01");
    expect(sanitizeSchedule({ id: "garbage", date: null })).toBeNull();
    expect(cleanList([{ id: "2026-01-01" }, { id: "x" }, null], sanitizeSchedule)).toHaveLength(1);
  });

  it("formats: broken rows are skipped (exercises fall back), bad sets repaired", () => {
    expect(sanitizeFormatRow({ id: 1, name: "Empty", basis: "oneRM", sets: "[]" })).toBeNull();
    expect(sanitizeFormatRow({ id: 1, name: "Bad JSON", basis: "oneRM", sets: "{oops" })).toBeNull();
    const f = sanitizeFormatRow({ id: 2, name: "", basis: "weird", sets: [{ reps: 5, pct: "x", kind: "nope" }, "junk"], progression: null });
    expect(f).toMatchObject({ id: "2", name: "Untitled format", basis: "oneRM", sets: [{ reps: 5, pct: 100, kind: "work" }], progression: { tip: "", increment: 5 } });
  });

  it("an exercise pointing at a deleted/broken custom format still gets a plan", () => {
    const { format, plan } = getPlanFor({ id: "e", name: "Squat", format_id: "deleted-uuid", type: "reverse", sixRM: 200 }, { customFormats: [] });
    expect(format.id).toBe("reverse"); // falls back to its original type
    expect(plan[0].weight).toBe(200);
    expect(getPlanFor({ id: "e", name: "X", format_id: "deleted-uuid", oneRM: 300 }).format.id).toBe("tensets"); // last resort
  });

  it("history and profile", () => {
    expect(sanitizeHistory({ exercise_id: 1, value: "200", recorded_at: "2026-01-01" })).toMatchObject({ exercise_id: "1", value: 200 });
    expect(sanitizeHistory({ exercise_id: 1, value: "200", recorded_at: "not a date" })).toBeNull();
    expect(sanitizeProfile(null, "u1")).toEqual({ id: "u1", settings: {} });
    expect(sanitizeProfile({ id: "u1", settings: '{"units":"kg"}' }).settings).toEqual({ units: "kg" });
    expect(asWeight(0)).toBeNull();
  });

  it("keeps each plan's own details (weight, rep target, rest) and the variation list", () => {
    const ex = sanitizeExercise({
      id: "l",
      set_overrides: { _variations: [{ id: "standard" }], _vdata: { standard: { weight: 15, reps: "12-15" }, junk: 5 }, reverse: [{ pct: 40 }] },
    });
    expect(ex.set_overrides._vdata).toEqual({ standard: { weight: 15, reps: "12-15" } });
    expect(ex.set_overrides._variations).toEqual([{ id: "standard" }]);
    expect(ex.set_overrides.reverse).toEqual([{ pct: 40 }]);
  });
});
