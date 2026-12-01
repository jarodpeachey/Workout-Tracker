import { describe, it, expect } from "vitest";
import { guessBarbell, isBarbellExercise } from "../barbell";

describe("barbell exercises", () => {
  it("guesses barbell lifts from the name", () => {
    for (const n of ["Bench Press", "Squat", "Back Squat", "Front Squat", "Deadlift", "Romanian Deadlift", "Military Press", "Overhead Press", "OHP", "Barbell Row", "Pendlay Row", "Close Grip Bench"])
      expect(guessBarbell(n), n).toBe(true);
  });
  it("leaves out dumbbell, machine and other versions", () => {
    for (const n of ["Dumbbell Bench Press", "DB Bench", "Smith Machine Squat", "Goblet Squat", "Bulgarian Split Squat", "Leg Press", "Hack Squat", "Chest Fly", "Tricep Pushdown", "Lateral Raise", "Trap Bar Deadlift", "EZ Bar Curl", "Cable Row"])
      expect(guessBarbell(n), n).toBe(false);
  });
  it("a choice in settings wins over the name", () => {
    expect(isBarbellExercise({ id: "a", name: "Chest Fly" }, { barbell: { a: true } })).toBe(true);
    expect(isBarbellExercise({ id: "b", name: "Bench Press" }, { barbell: { b: false } })).toBe(false);
    expect(isBarbellExercise({ id: "c", name: "Bench Press" }, { barbell: {} })).toBe(true);
  });
});
