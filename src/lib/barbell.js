// Which exercises are loaded on a barbell (and so get plate loading).
// A per-exercise choice in settings.barbell wins; otherwise it's guessed from the
// name: the built-in library's equipment when the name matches one of its
// exercises, else keywords (bench, squat, deadlift, military/overhead press...).
// Never the dumbbell, machine, cable, Smith, trap-bar or curl-bar versions.
import { matchLibraryExercise } from "./exerciseLibrary.js";

const NOT_BARBELL = /(dumbbell|\bdbs?\b|kettlebell|\bkb\b|machine|smith|cable|goblet|band|hack|leg press|split squat|bulgarian|pistol|bodyweight|landmine|trap bar|hex bar|ez[- ]?bar|t-?bar|curl|skull|sissy|jefferson|zercher|safety bar|ssb)/i;
const BARBELL = /(barbell|bench|deadlift|\brdl\b|squat|military|overhead press|\bohp\b|push press|strict press|pendlay|power clean|hang clean|clean and|snatch|good ?morning)/i;

export const guessBarbell = (name = "") => {
  const n = String(name);
  if (NOT_BARBELL.test(n)) return false;
  const lib = matchLibraryExercise(n);
  if (lib) return lib.equipment === "Barbell";
  return BARBELL.test(n);
};

export const isBarbellExercise = (exercise, settings) => {
  if (!exercise) return false;
  // The exercise's saved equipment wins; then the old per-exercise switch (settings.barbell)
  if (exercise.equipment) return exercise.equipment === "Barbell";
  const choice = settings?.barbell?.[exercise.id];
  if (typeof choice === "boolean") return choice;
  return guessBarbell(exercise.name);
};

// Bumper-plate colors (lb: 45 blue, 35 yellow, 25 green, 10 black; kg: IWF).
// Every plate is also labeled with its weight, so color is never the only cue.
const PLATE_STYLE = {
  lb: { 55: ["#dc2626", 1], 45: ["#2563eb", 1], 35: ["#eab308", 0.9], 25: ["#16a34a", 0.78], 15: ["#9ca3af", 0.66], 10: ["#1f2937", 0.58], 5: ["#6b7280", 0.44], 2.5: ["#9ca3af", 0.36] },
  kg: { 25: ["#dc2626", 1], 20: ["#2563eb", 1], 15: ["#eab308", 0.9], 10: ["#16a34a", 0.78], 5: ["#e5e7eb", 0.56], 2.5: ["#1f2937", 0.44], 1.25: ["#9ca3af", 0.36] },
};
export const plateStyle = (plate, units) => {
  const table = PLATE_STYLE[units === "kg" ? "kg" : "lb"];
  const [color, size] = table[plate] || ["#6b7280", 0.4];
  return { color, size };
};
