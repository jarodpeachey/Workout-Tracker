// User preferences, stored in profiles.settings (jsonb).

export const DEFAULT_SETTINGS = {
  units: "lb", // "lb" | "kg" — display label; weights are stored as entered
  rounding: 5, // plate rounding increment
  goalTotal: 1000, // big-3 total goal
  big3: {}, // { bench, squat, deadlift } -> exercise id (falls back to name matching)
  barbell: {}, // exercise id -> true/false: show plate loading (falls back to the name, see isBarbellExercise)
  restWarmupSeconds: 45, // after warm-up sets
  restLightSeconds: 75, // accessories / isolation
  restMediumSeconds: 180, // compound lifts
  restHeavySeconds: 300, // CNS-taxing lifts (heavy squats & deadlifts)
  restTimerAuto: true, // start rest timer when a set is checked off
  restSound: true, // vibrate for the last 3s + when rest ends (no sound; key kept for saved settings)
  barWeight: 45, // for the plate calculator
  deloadPct: 25, // deload days lighten every weight by this %
  defaultWarmups: null, // warm-up sets for exercises that haven't picked their own (null = the format's)
  warmupScheme: null, // { 1: [{ pct, reps }], 2: [...], 3: [...] } % of the first working set; null = DEFAULT_WARMUP_SCHEME
  fullRestAfterWarmupPolicy: "big3", // "big3" | "all" | "none": working rest before the first working set
  fullRestAfterWarmup: {}, // exercise id -> true/false (Advanced tab override)
  onboardedAt: null,
  tours: {}, // guided tours you finished or skipped: { setup, firstWorkout } -> ISO date
};

export const UNIT_PRESETS = {
  lb: { units: "lb", rounding: 5, goalTotal: 1000, barWeight: 45, plates: [45, 35, 25, 10, 5, 2.5] },
  kg: { units: "kg", rounding: 2.5, goalTotal: 455, barWeight: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25] },
};

export const withDefaults = (settings) => {
  const s = settings && typeof settings === "object" ? settings : {};
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    // Older accounts had a single timer; it becomes the heavy one
    restHeavySeconds: Number(s.restHeavySeconds) || Number(s.restSeconds) || DEFAULT_SETTINGS.restHeavySeconds,
    big3: { ...(s.big3 || {}) },
    barbell: { ...(s.barbell || {}) },
    fullRestAfterWarmup: { ...(s.fullRestAfterWarmup || {}) },
    tours: { ...(s.tours || {}) },
  };
};

export const unitLabel = (settings) => (settings?.units === "kg" ? "kg" : "lbs");

export const formatWeight = (value, settings, { withUnit = true } = {}) => {
  if (value === null || value === undefined || value === "" || Number.isNaN(Number(value))) return "—";
  const n = Number(value);
  const text = Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return withUnit ? `${text} ${unitLabel(settings)}` : text;
};

/**
 * Plates per side to load a barbell to `target`.
 * Returns { perSide: [{ plate, count }], achieved, remainder } or null if below bar weight.
 */
export const calculatePlates = (target, settings) => {
  const preset = UNIT_PRESETS[settings?.units === "kg" ? "kg" : "lb"];
  const bar = Number(settings?.barWeight) || preset.barWeight;
  const t = Number(target);
  if (!Number.isFinite(t) || t < bar) return null;
  let perSideWeight = (t - bar) / 2;
  const perSide = [];
  for (const plate of preset.plates) {
    const count = Math.floor((perSideWeight + 1e-9) / plate);
    if (count > 0) {
      perSide.push({ plate, count });
      perSideWeight -= count * plate;
    }
  }
  const remainder = Math.round(perSideWeight * 2 * 100) / 100;
  return { bar, perSide, achieved: t - remainder, remainder };
};
