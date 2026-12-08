// Rest timers: warm-up, light, medium, heavy.
//
//  warmup - after every warm-up set
//  light  - accessories / isolation work
//  medium - compound lifts (bench, presses, rows, pull-ups, leg press...)
//  heavy  - CNS-taxing lifts (heavy squat & deadlift)
//
// Each exercise picks light/medium/heavy for its working sets
// (exercises.rest_timer); unset = the exercise library's suggestion.
// Every working set uses that tier: what the picker shows is what you get.
import { matchLibraryExercise } from "./exerciseLibrary.js";

export const REST_TIMERS = {
  light: { key: "light", label: "Light", help: "Accessories & isolation — curls, raises, cable work" },
  medium: { key: "medium", label: "Medium", help: "Compound lifts — bench, presses, rows, pull-ups" },
  heavy: { key: "heavy", label: "Heavy", help: "CNS-taxing lifts — heavy squats & deadlifts" },
};
export const TIMER_ORDER = ["light", "medium", "heavy"];

export const REST_TIER_LABELS = { warmup: "Warm-up rest", light: "Light rest", medium: "Medium rest", heavy: "Heavy rest", cycle: "Cycle rest" };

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

// ---------------------------------------------------------------------------
// Full rest after the last warm-up: the rest before your first working set is
// the exercise's working rest (light/medium/heavy) instead of the short
// warm-up rest. Account default in settings.fullRestAfterWarmupPolicy, each
// exercise can override it (Advanced tab) in settings.fullRestAfterWarmup.
// ---------------------------------------------------------------------------
export const FULL_REST_POLICIES = [
  ["big3", "Big 3 lifts (bench, squat, deadlift)"],
  ["all", "Every exercise"],
  ["none", "Never"],
];
export const DEFAULT_FULL_REST_POLICY = "big3";

/** Policy default for this exercise (ignores its own override). */
export const fullRestPolicyDefault = (exercise, settings, big3Ids = []) => {
  const policy = FULL_REST_POLICIES.some(([k]) => k === settings?.fullRestAfterWarmupPolicy) ? settings.fullRestAfterWarmupPolicy : DEFAULT_FULL_REST_POLICY;
  if (policy === "all") return true;
  if (policy === "none") return false;
  return big3Ids.map(String).includes(String(exercise?.id));
};

export const isFullRestAfterWarmup = (exercise, settings, big3Ids = []) => {
  const own = settings?.fullRestAfterWarmup?.[exercise?.id];
  return typeof own === "boolean" ? own : fullRestPolicyDefault(exercise, settings, big3Ids);
};

/**
 * Which rest tier + how long to rest after a set.
 * `set` may be a plan row ({ kind, reps, pct }) or just a kind string.
 * `nextSet` + `fullRest`: after the LAST warm-up (next set isn't a warm-up),
 * rest like a working set when full rest is on for this exercise.
 */
export const restAfterSet = (exercise, set, settings, { nextSet = null, fullRest = false } = {}) => {
  const secs = restSecondsFromSettings(settings);
  const row = typeof set === "string" ? { kind: set } : set || {};
  // A cycle's set carries its own rest (between exercises, or after the round)
  if (row.restSeconds !== undefined && row.restSeconds !== null) return { timer: "cycle", seconds: Math.max(0, Number(row.restSeconds) || 0) };
  let timer;
  if (row.kind === "warmup" && fullRest && nextSet && nextSet.kind !== "warmup") timer = getRestTimer(exercise);
  else if (row.kind === "warmup") timer = "warmup";
  else timer = getRestTimer(exercise);
  return { timer, seconds: secs[timer] };
};
