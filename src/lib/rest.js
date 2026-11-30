// Light / heavy rest timers.
// Warm-up sets always use the light timer; working sets use the exercise's
// choice (exercises.rest_timer), defaulting from the exercise library.
import { matchLibraryExercise } from "./exerciseLibrary.js";

export const REST_TIMERS = {
  light: { key: "light", label: "Light", help: "Accessories, isolation work and warm-ups" },
  heavy: { key: "heavy", label: "Heavy", help: "Big compound lifts and heavy top sets" },
};

export const DEFAULT_REST = { light: 60, heavy: 180 };

/** Seconds for each timer from settings (older accounts had a single restSeconds). */
export const restSecondsFromSettings = (settings = {}) => ({
  light: Number(settings.restLightSeconds) || DEFAULT_REST.light,
  heavy: Number(settings.restHeavySeconds) || Number(settings.restSeconds) || DEFAULT_REST.heavy,
});

/** Library-based default when an exercise hasn't picked a timer. */
export const defaultRestTimerFor = (exerciseOrName) => {
  const name = typeof exerciseOrName === "string" ? exerciseOrName : exerciseOrName?.name;
  const lib = matchLibraryExercise(name);
  return lib?.rest || "heavy";
};

export const getRestTimer = (exercise) =>
  exercise?.rest_timer === "light" || exercise?.rest_timer === "heavy" ? exercise.rest_timer : defaultRestTimerFor(exercise);

/** Which timer + how long to rest after a set. */
export const restAfterSet = (exercise, setKind, settings) => {
  const secs = restSecondsFromSettings(settings);
  const timer = setKind === "warmup" ? "light" : getRestTimer(exercise);
  return { timer, seconds: secs[timer] };
};
