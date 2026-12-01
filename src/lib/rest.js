// Rest timers: warm-up, light, medium, heavy.
//
//  warmup - after every warm-up set
//  light  - accessories / isolation work
//  medium - compound lifts (bench, presses, rows, pull-ups, leg press...)
//  heavy  - CNS-taxing lifts (heavy squat & deadlift) — and automatically any
//           working set of 1-3 reps at 85%+ (heavy singles/doubles/triples)
//
// Each exercise picks light/medium/heavy for its working sets
// (exercises.rest_timer); unset = the exercise library's suggestion.
import { matchLibraryExercise } from "./exerciseLibrary.js";

export const REST_TIMERS = {
  light: { key: "light", label: "Light", help: "Accessories & isolation — curls, raises, cable work" },
  medium: { key: "medium", label: "Medium", help: "Compound lifts — bench, presses, rows, pull-ups" },
  heavy: { key: "heavy", label: "Heavy", help: "CNS-taxing lifts — heavy squats & deadlifts" },
};
export const TIMER_ORDER = ["light", "medium", "heavy"];

export const REST_TIER_LABELS = { warmup: "Warm-up rest", light: "Light rest", medium: "Medium rest", heavy: "Heavy rest" };

// Defaults: warm-up 0:45, light 1:15, medium 3:00, heavy 5:00
export const DEFAULT_REST = { warmup: 45, light: 75, medium: 180, heavy: 300 };

/** Seconds for each tier (older accounts had restSeconds, then light/heavy only). */
export const restSecondsFromSettings = (settings = {}) => ({
  warmup: Number(settings.restWarmupSeconds) || DEFAULT_REST.warmup,
  light: Number(settings.restLightSeconds) || DEFAULT_REST.light,
  medium: Number(settings.restMediumSeconds) || DEFAULT_REST.medium,
  heavy: Number(settings.restHeavySeconds) || Number(settings.restSeconds) || DEFAULT_REST.heavy,
});

/** Library-based suggestion when an exercise hasn't picked a timer. */
export const defaultRestTimerFor = (exerciseOrName) => {
  const name = typeof exerciseOrName === "string" ? exerciseOrName : exerciseOrName?.name;
  const lib = matchLibraryExercise(name);
  return lib?.rest || "medium";
};

export const getRestTimer = (exercise) =>
  TIMER_ORDER.includes(exercise?.rest_timer) ? exercise.rest_timer : defaultRestTimerFor(exercise);

/** A working set of 1-3 reps at 85%+ is heavy on the nervous system. */
export const isHeavySet = (set) => {
  if (!set || set.kind === "warmup") return false;
  const reps = parseInt(String(set.reps ?? ""), 10);
  return Number.isFinite(reps) && reps > 0 && reps <= 3 && Number(set.pct) >= 85;
};

/**
 * Which rest tier + how long to rest after a set.
 * `set` may be a plan row ({ kind, reps, pct }) or just a kind string.
 */
export const restAfterSet = (exercise, set, settings) => {
  const secs = restSecondsFromSettings(settings);
  const row = typeof set === "string" ? { kind: set } : set || {};
  let timer;
  if (row.kind === "warmup") timer = "warmup";
  else if (isHeavySet(row)) timer = "heavy";
  else timer = getRestTimer(exercise);
  return { timer, seconds: secs[timer] };
};
