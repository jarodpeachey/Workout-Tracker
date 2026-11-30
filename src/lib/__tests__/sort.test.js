import { describe, it, expect } from "vitest";
import { byName, alphabetize, compareText } from "../sort.js";
import { CATEGORIES, EXERCISE_LIBRARY, searchLibrary } from "../exerciseLibrary.js";
import { BUILT_IN_FORMATS, FORMAT_TEMPLATES } from "../formats.js";
import { PROGRAMS } from "../programs.js";

const isAZ = (names) => names.every((n, i) => i === 0 || compareText(names[i - 1], n) <= 0);

describe("alphabetical everywhere", () => {
  it("helper is case-insensitive and number-aware", () => {
    expect(byName([{ name: "squat" }, { name: "Bench" }, { name: "Set 10" }, { name: "Set 2" }]).map((x) => x.name)).toEqual(["Bench", "Set 2", "Set 10", "squat"]);
    expect(alphabetize(["Other", "Legs", "Arms"], { last: ["Other"] })).toEqual(["Arms", "Legs", "Other"]);
  });

  it("library, categories, formats and programs are A–Z", () => {
    expect(isAZ(CATEGORIES)).toBe(true);
    expect(isAZ(EXERCISE_LIBRARY.map((e) => e.name))).toBe(true);
    expect(isAZ(searchLibrary("").map((e) => e.name))).toBe(true);
    expect(isAZ(searchLibrary("", "Legs").map((e) => e.name))).toBe(true);
    expect(isAZ(BUILT_IN_FORMATS.map((f) => f.name))).toBe(true);
    expect(isAZ(FORMAT_TEMPLATES.map((f) => f.name))).toBe(true);
    expect(isAZ(PROGRAMS.map((p) => p.name))).toBe(true);
  });
});
