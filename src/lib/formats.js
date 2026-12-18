// Workout format engine.
//
// A "format" describes how an exercise is trained: which reference weight it is
// based on (its `basis`) and the list of sets, each as a percentage of that
// reference weight. Built-in formats ship with the app; users can create
// custom formats (stored in the `formats` table) with the same shape.
//
//   {
//     id, name, description,
//     basis: 'oneRM' | 'sixRM' | 'threeRM' | 'weight' | 'none',
//     sets: [{ reps: number | string | null, pct: number, kind: 'warmup' | 'work' | 'top' | 'backoff' }],
//     progression: { tip: string, increment: number },
//   }
//
// The basis value is the "top set" reference for the exercise: it is the field
// the Update button edits, the number progress/history tracks, and what every
// set's weight is calculated from.

import { byName } from "./sort.js";

export const BASES = {
  oneRM: {
    key: "oneRM",
    field: "oneRM",
    startField: "starting_onerm",
    label: "1 Rep Max",
    short: "1RM",
    help: "The most you can lift for one rep with good form.",
    repsForEstimate: 1,
  },
  sixRM: {
    key: "sixRM",
    field: "sixRM",
    startField: "starting_sixrm",
    label: "6 Rep Max",
    short: "6RM",
    help: "The heaviest weight you can lift for 6 clean reps.",
    repsForEstimate: 6,
  },
  threeRM: {
    key: "threeRM",
    field: "threeRM",
    startField: "starting_threerm",
    label: "3 Rep Max",
    short: "3RM",
    help: "The heaviest weight you can lift for 3 clean reps.",
    repsForEstimate: 3,
  },
  weight: {
    key: "weight",
    field: "same_weight_value",
    startField: "starting_weight",
    label: "Working Weight",
    short: "Weight",
    help: "The weight you use for every set.",
    repsForEstimate: null,
  },
  none: {
    key: "none",
    field: null,
    startField: null,
    label: "No weight",
    short: "BW",
    help: "Bodyweight only — nothing to track.",
    repsForEstimate: null,
  },
};

// Every weight field an exercise can hold, in display order.
export const WEIGHT_FIELDS = ["oneRM", "sixRM", "threeRM", "weight"].map((k) => BASES[k]);

export const SET_KINDS = {
  warmup: { label: "Warm-up", short: "WU" },
  work: { label: "Working", short: "" },
  top: { label: "Top set", short: "TOP" },
  backoff: { label: "Back-off", short: "BO" },
};

const s = (reps, pct, kind = "work") => ({ reps, pct, kind });

// ---------------------------------------------------------------------------
// Built-in formats (available to every user, not editable)
// Ids match the legacy `exercises.type` values so old rows resolve directly.
// ---------------------------------------------------------------------------
export const BUILT_IN_FORMATS = byName([
  {
    id: "reverse",
    builtIn: true,
    name: "Reverse Pyramid",
    description: "A heavy top set, then two lighter back-off sets for more reps.",
    basis: "sixRM",
    sets: [
      s(5, 30, "warmup"),
      s(5, 40, "warmup"),
      s(5, 50, "warmup"),
      s("6-8", 100, "top"),
      // A little lighter than 90 / 80% so the higher-rep back-offs are doable
      s("8-10", 87, "backoff"),
      s("10-12", 77, "backoff"),
    ],
    progression: {
      tip: "If you reach 8 reps on your top set, add 5 lbs to its weight for every extra rep.",
      increment: 5,
    },
  },
  {
    id: "standard",
    builtIn: true,
    name: "Standard 3 Sets",
    description: "Straight sets: 3 sets at the same weight. Set a rep target like 8-12.",
    basis: "weight",
    usesNotes: true,
    sets: [s(null, 100), s(null, 100), s(null, 100)],
    progression: {
      tip: "When you hit the top of your rep range on all 3 sets, add weight next time.",
      increment: 5,
    },
  },
  {
    id: "bodyweight",
    builtIn: true,
    name: "Bodyweight",
    description: "3 sets with no added weight — pull-ups, dips, push-ups.",
    basis: "none",
    usesNotes: true,
    sets: [s(null, 0), s(null, 0), s(null, 0)],
    progression: { tip: "Add reps each week. Once it gets easy, switch to a weighted format.", increment: 0 },
  },
  {
    id: "tensets",
    builtIn: true,
    name: "UFpwrLifter Program",
    description: "10 sets ramping up to a heavy single at 96%, then back down. Built around your 1RM.",
    basis: "oneRM",
    // 2 warm-ups; from the 5 @ 79% on every set gets the full working rest
    sets: [
      s(10, 33, "warmup"),
      s(10, 56, "warmup"),
      s(5, 79),
      s(3, 86),
      s(1, 91),
      s(1, 96, "top"),
      s(1, 91, "backoff"),
      s(1, 91, "backoff"),
      s(3, 86, "backoff"),
      s(5, 79, "backoff"),
    ],
    progression: { tip: "Retest your 1RM every 4–8 weeks with a 1RM test day.", increment: 5 },
  },
  {
    // The classic strength scheme (StrongLifts / Starting Strength / Madcow):
    // 5 straight sets of 5, a working weight around 80% of your 1RM. Warm-ups
    // follow the warm-up scheme: 10 / 5 / 3 reps at 40 / 60 / 80% of it.
    id: "fivebyfive",
    builtIn: true,
    name: "5x5 Strength",
    description: "5 sets of 5 at your working weight (about 80% of your 1RM).",
    basis: "weight",
    sets: [s(10, 40, "warmup"), s(5, 60, "warmup"), s(3, 80, "warmup"), s(5, 100), s(5, 100), s(5, 100), s(5, 100), s(5, 100)],
    progression: { tip: "Got all 25 reps? Add 5 lbs next time. Missed reps 3 sessions in a row? Drop 10% and build back up.", increment: 5 },
  },
  {
    // Ascending pyramid: weight goes up as reps come down, 12/10/8/6 at
    // 65/70/75/80% of your 1RM (the loads used in pyramid vs constant-load studies).
    id: "pyramid",
    builtIn: true,
    name: "Pyramid",
    description: "12, 10, 8 and 6 reps, heavier each set (65% up to 80% of your 1RM).",
    basis: "oneRM",
    sets: [s(10, 33, "warmup"), s(5, 49, "warmup"), s(12, 65), s(10, 70), s(8, 75), s(6, 80, "top")],
    progression: { tip: "Got all 6 reps on the last set? Add 5 lbs to your 1RM.", increment: 5 },
  },
]);

// ---------------------------------------------------------------------------
// Templates: starting points in the custom format builder. The first four are
// also the "legacy" formats older accounts used before custom formats existed;
// unmigrated rows still resolve to them so nothing breaks before the migration.
// ---------------------------------------------------------------------------
export const FORMAT_TEMPLATES = byName([
  {
    id: "legacy:topset",
    legacyKey: "topset",
    name: "Top Set + Back-Off Sets",
    description: "One heavy triple at 90%, two back-off sets of 6, then a volume set.",
    basis: "oneRM",
    sets: [
      s(10, 33, "warmup"),
      s(10, 56, "warmup"),
      s(5, 79, "warmup"),
      s(3, 90, "top"),
      s(6, 82, "backoff"),
      s(6, 82, "backoff"),
      s("8-10", 75, "backoff"),
    ],
    progression: { tip: "If the top triple moves fast, retest or add 5 lbs to your 1RM.", increment: 5 },
  },
  {
    id: "legacy:bench_reverse",
    legacyKey: "bench_reverse",
    name: "Bench 3x6-8",
    description: "3 straight sets of 6-8 at your 6RM.",
    basis: "sixRM",
    sets: [s(5, 30, "warmup"), s(5, 50, "warmup"), s(3, 70, "warmup"), s("6-8", 100), s("6-8", 100), s("6-8", 100)],
    progression: { tip: "If you reach 8 reps on all 3 working sets, add 5 lbs to its weight.", increment: 5 },
  },
  {
    id: "legacy:bench_threes",
    legacyKey: "bench_threes",
    name: "Bench 3x3-5",
    description: "3 straight sets of 3-5 at your 3RM.",
    basis: "threeRM",
    sets: [s(5, 40, "warmup"), s(3, 60, "warmup"), s(1, 80, "warmup"), s("3-5", 100), s("3-5", 100), s("3-5", 100)],
    progression: { tip: "If you reach 5 reps on all 3 working sets, add 5 lbs to its weight.", increment: 5 },
  },
  {
    id: "legacy:tensetslight",
    legacyKey: "tensetslight",
    name: "UFpwrLifter (Light)",
    description: "A lighter version of the UFpwrLifter ramp for recovery weeks.",
    basis: "oneRM",
    sets: [
      s(10, 5, "warmup"),
      s(10, 10, "warmup"),
      s(5, 33),
      s(3, 60),
      s(1, 85),
      s(1, 96, "top"),
      s(1, 85, "backoff"),
      s(1, 85, "backoff"),
      s(3, 60, "backoff"),
      s(5, 33, "backoff"),
    ],
    progression: { tip: "Use this on lighter weeks; progress on your main format.", increment: 0 },
  },
  {
    id: "template:topsingle",
    name: "Heavy Single + Volume",
    description: "Work up to a single at 90% of your 1RM, then 3x5 at 75%.",
    basis: "oneRM",
    sets: [s(5, 40, "warmup"), s(3, 60, "warmup"), s(2, 75, "warmup"), s(1, 90, "top"), s(5, 75, "backoff"), s(5, 75, "backoff"), s(5, 75, "backoff")],
    progression: { tip: "When the single feels easy (RPE 7 or less), add 5 lbs to your 1RM.", increment: 5 },
  },
]);

const LEGACY_BY_KEY = Object.fromEntries(
  FORMAT_TEMPLATES.filter((t) => t.legacyKey).map((t) => [t.legacyKey, t])
);

export const getLegacyTemplate = (key) => LEGACY_BY_KEY[key] || null;

const BUILT_IN_BY_ID = Object.fromEntries(BUILT_IN_FORMATS.map((f) => [f.id, f]));

// The 1RM test day ramp (used when a workout has 1RM testing mode on).
export const ONE_RM_TEST_FORMAT = {
  id: "test:1rm",
  name: "1RM Test",
  basis: "oneRM",
  sets: [
    s(10, 20, "warmup"),
    s(10, 50, "warmup"),
    s(5, 58, "warmup"),
    s(1, 79, "warmup"),
    s(1, 88, "warmup"),
    s(1, 95, "warmup"),
    s(1, 105, "top"),
  ],
  // Index of the PR attempt set
  attemptIndex: 6,
  progression: { tip: "", increment: 5 },
};

// User-adjustable 1RM test (Settings -> 1RM test format). The defaults give
// exactly ONE_RM_TEST_FORMAT above.
export const DEFAULT_ONE_RM_TEST = { warmups: 6, attemptPct: 105, jumps: [5, 10] };

export const oneRMTestConfig = (config) => {
  const c = config && typeof config === "object" ? config : {};
  const warmups = Number.isFinite(Number(c.warmups)) && c.warmups !== null && c.warmups !== "" ? Math.max(0, Math.min(6, Math.round(Number(c.warmups)))) : DEFAULT_ONE_RM_TEST.warmups;
  const attemptPct = Number(c.attemptPct) >= 90 && Number(c.attemptPct) <= 130 ? Number(c.attemptPct) : DEFAULT_ONE_RM_TEST.attemptPct;
  const jumps = Array.isArray(c.jumps) ? c.jumps.map(Number).filter((n) => n > 0 && n <= 100).slice(0, 3) : [];
  return { warmups, attemptPct, jumps: jumps.length ? jumps : DEFAULT_ONE_RM_TEST.jumps };
};

/** The 1RM test ramp for a config: n warm-ups, then one attempt at attemptPct of the current 1RM. */
export const buildOneRMTestFormat = (config) => {
  const c = oneRMTestConfig(config);
  const base = c.attemptPct === 105 ? ONE_RM_TEST_FORMAT : {
    ...ONE_RM_TEST_FORMAT,
    sets: ONE_RM_TEST_FORMAT.sets.map((set) => (set.kind === "top" ? { ...set, pct: c.attemptPct } : set)),
  };
  // eslint-disable-next-line no-use-before-define
  const out = applyWarmupCount(base, { warmup_sets: c.warmups });
  return out === base ? base : { ...out, attemptIndex: out.sets.findIndex((s) => s.kind === "top") };
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export const roundTo = (value, increment = 5) => {
  const inc = Number(increment) > 0 ? Number(increment) : 5;
  // Fix floating point noise for fractional increments like 2.5
  return Math.round(Math.round(value / inc) * inc * 100) / 100;
};

export const toNumber = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : null;
};

export const getBasisValue = (exercise, basisKey) => {
  const basis = BASES[basisKey];
  if (!basis?.field || !exercise) return null;
  return toNumber(exercise[basis.field]);
};

export const isBenchExercise = (exercise) => !!exercise?.name?.toLowerCase().includes("bench press");

export const isCustomFormatId = (id) =>
  !!id && !BUILT_IN_BY_ID[id] && !String(id).startsWith("legacy:") && !String(id).startsWith("template:");

/**
 * Format id an exercise uses by default (ignores workout overrides).
 * Falls back to the legacy `type` / `bodyweight` / `same_weight` columns for
 * rows created before `format_id` existed.
 */
export const getExerciseFormatId = (exercise) => {
  if (!exercise) return "tensets";
  if (exercise.format_id) return exercise.format_id;
  if (exercise.bodyweight) return "bodyweight";
  if (exercise.same_weight) return "standard";
  if (exercise.type === "reverse") return "reverse";
  if (LEGACY_BY_KEY[exercise.type]) return `legacy:${exercise.type}`;
  return "tensets";
};

/** Look a format up by id among built-ins, legacy templates and the user's custom formats. */
const ownCopyOf = (id, customFormats = []) => {
  const key = String(id).slice(7);
  return customFormats.find((f) => (f.legacy_key || f.legacyKey) === key && !f.builtIn) || null;
};

/** One id per format: a classic id ("legacy:bench_threes") becomes your own copy of it, if you have one. */
export const canonicalFormatId = (id, customFormats = []) => {
  if (id === null || id === undefined || id === "") return id;
  if (!String(id).startsWith("legacy:")) return String(id);
  const own = ownCopyOf(id, customFormats);
  return own ? String(own.id) : String(id);
};

export const findFormat = (id, customFormats = []) => {
  if (!id) return null;
  if (BUILT_IN_BY_ID[id]) return BUILT_IN_BY_ID[id];
  if (id === ONE_RM_TEST_FORMAT.id) return ONE_RM_TEST_FORMAT;
  const custom = customFormats.find((f) => String(f.id) === String(id));
  if (custom) return normalizeFormat(custom);
  if (String(id).startsWith("legacy:")) {
    // Your own copy of a classic format (same legacy key) wins, so renames and edits show everywhere
    const own = ownCopyOf(id, customFormats);
    return own ? normalizeFormat(own) : LEGACY_BY_KEY[String(id).slice(7)] || null;
  }
  return FORMAT_TEMPLATES.find((t) => t.id === id) || null;
};

/** Normalise a DB row (sets/progression may be JSON strings) into a format object. */
export const normalizeFormat = (row) => {
  if (!row) return row;
  const parse = (v, fallback) => {
    if (typeof v === "string") {
      try {
        return JSON.parse(v);
      } catch {
        return fallback;
      }
    }
    return v ?? fallback;
  };
  return {
    ...row,
    id: String(row.id),
    sets: parse(row.sets, []),
    progression: parse(row.progression, { tip: "", increment: 5 }),
    basis: row.basis || "oneRM",
  };
};

/**
 * Per-workout override for an exercise (e.g. "use Bench 3x3-5 on Fridays").
 * Supports the new `format_overrides` map and the legacy `bench_variant` column.
 */
export const getWorkoutOverrideId = (exercise, workout) => {
  if (!exercise || !workout) return null;
  const overrides = workout.format_overrides;
  if (overrides && typeof overrides === "object" && Object.keys(overrides).length > 0) {
    return overrides[exercise.id] || null;
  }
  // Legacy: bench_variant only ever applied to bench press, never to
  // bodyweight / same-weight exercises, and never on 1RM test days.
  if (!isBenchExercise(exercise) || exercise.bodyweight || exercise.same_weight) return null;
  if (workout.is_1rm || workout.is1rm) return null;
  if (workout.bench_variant === "reverse") return "legacy:bench_reverse";
  if (workout.bench_variant === "threes") return "legacy:bench_threes";
  return null;
};

/**
 * Which format an exercise uses in a given workout.
 * Returns { format, source: 'override' | 'exercise' | 'test' }.
 */
export const resolveFormat = (exercise, { workout = null, customFormats = [], testConfig = null } = {}) => {
  const overrideId = getWorkoutOverrideId(exercise, workout);
  const testOverride = overrideId === ONE_RM_TEST_FORMAT.id;
  let format = overrideId && !testOverride ? findFormat(overrideId, customFormats) : null;
  let source = format ? "override" : "exercise";
  if (!format) {
    // A dangling format_id (custom format deleted / not loaded) falls back to the
    // exercise's original legacy type, then to UFpwrLifter.
    format =
      findFormat(getExerciseFormatId(exercise), customFormats) ||
      findFormat(getExerciseFormatId({ ...exercise, format_id: null }), customFormats) ||
      BUILT_IN_BY_ID.tensets;
  }
  // 1RM test: per exercise (a "test:1rm" override in the workout) or, for older
  // workouts, the whole-workout is_1rm flag. See canTestOneRM for which can.
  const is1RM = testOverride || workout?.is_1rm || workout?.is1rm;
  if (is1RM && canTestOneRM(format, exercise)) {
    return { format: buildOneRMTestFormat(testConfig), source: "test", baseFormat: format };
  }
  return { format, source, baseFormat: format };
};

/**
 * Can this exercise do a 1RM test day? The test ramps up from the exercise's 1RM:
 *  - rep-max formats (1RM / 3RM / 6RM): yes
 *  - working-weight formats (Standard, 5x5, custom ones): yes when the exercise
 *    has a 1RM saved (e.g. Deadlift on a 2x4-6 format with a 440 1RM)
 *  - bodyweight: no
 */
export const canTestOneRM = (format, exercise = null) => {
  if (!format || format.basis === "none") return false;
  if (format.basis !== "weight") return true;
  return Number(exercise?.oneRM) > 0;
};

/** Why an exercise can't be 1RM-tested (for the disabled button's hint), or null. */
export const whyNoOneRMTest = (format, exercise) => {
  if (canTestOneRM(format, exercise)) return null;
  if (!format || format.basis === "none") return "Bodyweight exercises don't have a 1RM to test";
  return `Add a 1RM to ${exercise?.name || "this exercise"} (Exercises page) to test it`;
};

/** True if any exercise in this workout is a 1RM test (per-exercise or legacy whole-workout). */
export const isOneRMTestWorkout = (workout) =>
  !!(workout?.is_1rm || workout?.is1rm || Object.values(workout?.format_overrides || {}).includes(ONE_RM_TEST_FORMAT.id));

/**
 * Rep target ("Rep target" on the Plan tab): a number or a range, e.g. 8 or 8-12.
 * Returns the clean text ("8-12") or null. Older free-text notes ("8-12 reps") still read.
 */
export const parseRepTarget = (text) => {
  const m = String(text ?? "").trim().match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?(?:\s*reps?)?$/i);
  if (!m || Number(m[1]) <= 0) return null;
  return m[2] ? `${m[1]}-${m[2]}` : m[1];
};

/** Typing filter for the rep target input: digits and one dash only. */
export const cleanRepTargetInput = (text) => {
  const t = String(text ?? "").replace(/–/g, "-").replace(/[^\d-]/g, "");
  const [a = "", ...rest] = t.split("-");
  return rest.length ? `${a.slice(0, 3)}-${rest.join("").slice(0, 3)}` : a.slice(0, 3);
};

/** Sets without their own reps, outside warm-ups: these take the rep target. */
export const usesRepTarget = (format) => !!format?.usesNotes || (format?.sets || []).some((x) => x.kind !== "warmup" && (x.reps === null || x.reps === undefined || x.reps === ""));

/** The format with the rep target filled into its sets that have no reps. */
export const withRepTarget = (format, text) => {
  const target = parseRepTarget(text);
  if (!target || !format?.sets) return format;
  return { ...format, sets: format.sets.map((x) => (x.kind !== "warmup" && (x.reps === null || x.reps === undefined || x.reps === "") ? { ...x, reps: target, fromTarget: true } : x)) };
};

/**
 * Build the list of sets with weights for an exercise in a format.
 * Every set: { reps, weight, pct, kind, notes }
 */
/** Deload: how much lighter (in %) a deload day is. Settings → Preferences; default 25%. */
export const DEFAULT_DELOAD_PCT = 25;
export const DELOAD_OPTIONS = [10, 15, 20, 25, 30, 35, 40, 45, 50];
export const deloadPercent = (pct) => {
  const n = Number(pct);
  return Number.isFinite(n) && n >= 5 && n <= 60 ? n : DEFAULT_DELOAD_PCT;
};

export const buildPlan = (format, exercise, { rounding = 5, deload = false, deloadPct = DEFAULT_DELOAD_PCT } = {}) => {
  if (!format) return [];
  const basisValue = getBasisValue(exercise, format.basis);
  const noteText = exercise?.set_notes || exercise?.target_reps || "";
  // A rep target that is a number or range ("8-12") fills sets without their own reps
  const target = parseRepTarget(noteText);
  const notes = format.usesNotes && !target ? noteText : "";
  return (format.sets || []).map((set) => {
    let weight = null;
    if (format.basis !== "none" && set.weight !== undefined && set.weight !== null && set.weight !== "" && Number(set.weight) > 0) {
      // A warm-up with a weight typed in (Advanced tab): fixed, not a % and not deloaded
      weight = Number(set.weight);
    } else if (format.basis !== "none" && basisValue !== null) {
      weight = format.basis === "weight" && Number(set.pct) === 100
        ? basisValue
        : roundTo((basisValue * Number(set.pct)) / 100, rounding);
      if (deload) weight = roundTo(weight * (1 - deloadPercent(deloadPct) / 100), rounding);
    }
    return {
      reps: set.reps === "" || set.reps === undefined || set.reps === null ? (target && set.kind !== "warmup" ? target : null) : set.reps,
      weight,
      pct: Number(set.pct),
      kind: set.kind || "work",
      notes,
      ...(set.weight !== undefined && set.weight !== null && set.weight !== "" ? { fixedWeight: true } : {}),
    };
  });
};

/** Index of the set to highlight as the "top set". */
export const getTopSetIndex = (format) => {
  const sets = format?.sets || [];
  const top = sets.findIndex((x) => x.kind === "top");
  if (top >= 0) return top;
  let best = -1;
  sets.forEach((x, i) => {
    if (best < 0 || Number(x.pct) > Number(sets[best].pct)) best = i;
  });
  return best;
};

// ---------------------------------------------------------------------------
// Per-exercise set overrides ("Advanced" tab)
// exercises.set_overrides = { "<format id>": [ { pct?, reps? } | null, ... ] }
// Index-aligned with the format's sets; only the fields a user changed are
// stored, so later edits to a custom format still flow through elsewhere.
// ---------------------------------------------------------------------------
export const getSetOverrides = (exercise, formatId) => {
  let all = exercise?.set_overrides;
  if (typeof all === "string") {
    try {
      all = JSON.parse(all);
    } catch {
      all = null;
    }
  }
  const list = all && typeof all === "object" ? all[formatId] : null;
  return Array.isArray(list) ? list : [];
};

/** The format with this exercise's per-set tweaks applied (same object if none). */
export const applySetOverrides = (format, exercise) => {
  const overrides = getSetOverrides(exercise, format?.id);
  if (!overrides.some(Boolean)) return format;
  return {
    ...format,
    customized: true,
    sets: format.sets.map((set, i) => {
      const o = overrides[i];
      if (!o) return set;
      return {
        ...set,
        ...(o.pct !== undefined && o.pct !== null && o.pct !== "" ? { pct: Number(o.pct) } : {}),
        ...(o.reps !== undefined && o.reps !== null && o.reps !== "" ? { reps: o.reps } : {}),
        // Removed on the Sets tab (working sets only): stays in place until the end so indexes line up
        ...(o.skip && set.kind !== "warmup" ? { skip: true } : {}),
      };
    }),
  };
};

/** Drops the working sets removed on the Sets tab (always keeps at least one). */
export const dropSkippedSets = (format) => {
  if (!format?.sets?.some((x) => x.skip)) return format;
  let sets = format.sets.filter((x) => !x.skip);
  if (!sets.some((x) => x.kind !== "warmup")) {
    const keep = format.sets.find((x) => x.kind !== "warmup");
    sets = keep ? [...sets, { ...keep, skip: undefined }] : sets;
  }
  const out = { ...format, sets, customized: true };
  if (format.attemptIndex !== undefined) out.attemptIndex = sets.findIndex((x) => x.kind === "top");
  return out;
};

// ---------------------------------------------------------------------------
// Warm-up tweaks, applied AFTER the warm-up count (so they also cover warm-ups
// the count added). exercises.set_overrides["warmups:<format id>"] =
//   [ { pct?, reps?, weight? } | null, ... ] index-aligned with the final
// leading warm-ups. `weight` is a fixed weight that replaces the %.
// (Kept apart from the format-aligned overrides above so existing tweaks never shift.)
// ---------------------------------------------------------------------------
export const warmupOverrideKey = (formatId) => `warmups:${formatId}`;

export const getWarmupOverrides = (exercise, formatId) => getSetOverrides(exercise, warmupOverrideKey(formatId));

const has = (v) => v !== undefined && v !== null && v !== "";

export const applyWarmupOverrides = (format, exercise, formatId = format?.id) => {
  const list = getWarmupOverrides(exercise, formatId);
  if (!list.some(Boolean) || !format?.sets) return format;
  return {
    ...format,
    customized: true,
    sets: format.sets.map((set, i) => {
      const o = list[i];
      if (!o || set.kind !== "warmup") return set;
      return {
        ...set,
        ...(has(o.pct) ? { pct: Number(o.pct) } : {}),
        ...(has(o.reps) ? { reps: o.reps } : {}),
        ...(has(o.weight) && Number(o.weight) > 0 ? { weight: Number(o.weight) } : {}),
      };
    }),
  };
};

/** The exercise with the account-wide default warm-up count when it hasn't picked its own. */
// No warm-up sets in plans: people warm up on their own. (Only the 1RM test
// ramps up, and it doesn't come through here.) The old warm-up count and
// default are ignored; a format's own warm-ups are dropped.
// eslint-disable-next-line no-unused-vars
export const withDefaultWarmups = (exercise, defaultWarmups) => ({ ...exercise, warmup_sets: 0 });

// Sets added on the Advanced tab, after the format's own:
// exercises.set_overrides["extra:<format id>"] = [ { reps, pct, kind? }, ... ]
export const extraSetsKey = (formatId) => `extra:${formatId}`;
export const getExtraSets = (exercise, formatId) => getSetOverrides(exercise, extraSetsKey(formatId)).filter(Boolean);

export const applyExtraSets = (format, exercise, formatId = format?.id) => {
  const extra = getExtraSets(exercise, formatId);
  if (!extra.length || !format?.sets) return format;
  return {
    ...format,
    customized: true,
    sets: [
      ...format.sets,
      ...extra.map((x) => ({ reps: has(x.reps) ? x.reps : null, pct: Number(x.pct) || 0, kind: SET_KINDS[x.kind] && x.kind !== "warmup" ? x.kind : "work", added: true })),
    ],
  };
};

/** Format tweaks -> warm-up count -> warm-up tweaks -> working-set count -> removed sets -> added sets: the sets this exercise actually does. */
export const prepareFormat = (format, exercise, { defaultWarmups = null, warmupScheme = null } = {}) =>
  applyExtraSets(
    dropSkippedSets(
      applyWorkingSetCount(
        applyWarmupOverrides(applyWarmupCount(applySetOverrides(format, exercise), withDefaultWarmups(exercise, defaultWarmups), warmupScheme), exercise, format?.id),
        getFormatDetails(exercise, format?.id).sets
      )
    ),
    exercise,
    format?.id
  );

// ---------------------------------------------------------------------------
// Per-format details: each variation keeps its own working weight, rep target,
// rest timer and number of working sets.
// exercises.set_overrides._vdata = { "<format id>": { weight?, reps?, rest?, sets? } }
// The default format uses the exercise's own columns for weight / reps / rest
// (its max history lives there); `sets` works for every format. A variation
// without its own weight shares the exercise's max, like before.
// ---------------------------------------------------------------------------
export const DETAILS_KEY = "_vdata";

const readOverrides = (exercise) => {
  let all = exercise?.set_overrides;
  if (typeof all === "string") {
    try {
      all = JSON.parse(all);
    } catch {
      all = null;
    }
  }
  return all && typeof all === "object" ? all : {};
};

export const getFormatDetails = (exercise, formatId) => {
  const d = readOverrides(exercise)[DETAILS_KEY]?.[String(formatId)];
  return d && typeof d === "object" ? d : {};
};

/** set_overrides with this format's details patched (empty values removed). Pass `all` to build on unsaved overrides. */
export const withFormatDetails = (exercise, formatId, patch, all = null) => {
  const out = { ...(all || readOverrides(exercise)) };
  const map = { ...(out[DETAILS_KEY] || {}) };
  const next = { ...(map[String(formatId)] || {}), ...patch };
  for (const k of Object.keys(next)) if (!has(next[k])) delete next[k];
  if (Object.keys(next).length) map[String(formatId)] = next;
  else delete map[String(formatId)];
  if (Object.keys(map).length) out[DETAILS_KEY] = map;
  else delete out[DETAILS_KEY];
  return out;
};

/**
 * The exercise as a variation sees it: its own weight (in the variation's
 * basis), rep target and rest timer laid over the exercise's.
 */
export const exerciseForFormat = (exercise, format) => {
  if (!exercise || !format) return exercise;
  const d = getFormatDetails(exercise, format.id);
  const field = BASES[format.basis]?.field;
  const own = {};
  // Every plan keeps its own weight, except the 1RM: one per exercise, shared by every plan built on it
  if (field && field !== "oneRM" && has(d.weight) && Number(d.weight) > 0) own[field] = Number(d.weight);
  if (has(d.reps)) own.set_notes = d.reps;
  if (has(d.rest)) own.rest_timer = d.rest;
  return Object.keys(own).length ? { ...exercise, ...own } : exercise;
};

/** Does this variation keep its own weight? (Plans built on the 1RM always use the exercise's 1RM.) */
export const hasOwnWeight = (exercise, formatId, format = null) => {
  if (format && BASES[format.basis]?.field === "oneRM") return false;
  const w = getFormatDetails(exercise, formatId).weight;
  return has(w) && Number(w) > 0;
};

/** What a plan's weight is called: "Bench 3x6-8 Weight". */
export const planWeightLabel = (format) => `${format?.name || "Plan"} Weight`;
/** Short name for the number a plan works from, for tight spots: "1RM" or "weight". */
export const weightWord = (basis) => (basis?.key === "oneRM" ? "1RM" : "weight");

/** Working (non-warm-up) sets in a format. */
export const countWorkingSets = (format) => (format?.sets || []).filter((x) => x.kind !== "warmup").length;

/** Fewer working sets than the format has: drops the last ones. (More = sets added on the Sets tab.) */
export const applyWorkingSetCount = (format, count) => {
  if (!has(count) || !format?.sets) return format;
  const want = Math.max(1, Math.round(Number(count)));
  const work = countWorkingSets(format);
  if (!Number.isFinite(want) || want >= work) return format;
  const sets = [...format.sets];
  let drop = work - want;
  for (let i = sets.length - 1; i >= 0 && drop > 0; i--) {
    if (sets[i].kind !== "warmup") {
      sets.splice(i, 1);
      drop--;
    }
  }
  return { ...format, sets, customized: true };
};

// ---------------------------------------------------------------------------
// Variations: the other formats an exercise is allowed to run in a workout
// (e.g. Bench Press: UFpwrLifter by default, Bench 3x3-5 on Fridays). Picked on
// the exercise; a workout can only switch an exercise to one of its variations.
// Stored with the exercise's set tweaks: set_overrides._variations = [{ id }, ...]
// Formats its workouts already use always count too, so existing setups
// keep working (migration 008 saves them into the list).
// ---------------------------------------------------------------------------
export const VARIATIONS_KEY = "_variations";

/** True once the exercise has its own list (even an empty one). */
export const hasOwnVariations = (exercise) => {
  let all = exercise?.set_overrides;
  if (typeof all === "string") {
    try {
      all = JSON.parse(all);
    } catch {
      all = null;
    }
  }
  return !!all && Array.isArray(all[VARIATIONS_KEY]);
};

/** Format ids this exercise may use in a workout, besides its own. */
export const getVariationIds = (exercise, workouts = [], customFormats = []) => {
  const own = canonicalFormatId(String(getExerciseFormatId(exercise)), customFormats);
  // Its own list, plus any format a workout already runs it in, so an
  // existing setup never loses a variation it is using.
  const ids = hasOwnVariations(exercise) ? getSetOverrides(exercise, VARIATIONS_KEY).map((v) => v?.id).filter(Boolean).map(String) : [];
  for (const w of workouts) {
    if (!(w.exerciseIds || []).includes(exercise.id)) continue;
    const o = getWorkoutOverrideId(exercise, w);
    if (o && o !== ONE_RM_TEST_FORMAT.id) ids.push(String(o));
  }
  return [...new Set(ids.map((id) => canonicalFormatId(id, customFormats)))].filter((id) => id !== own && id !== ONE_RM_TEST_FORMAT.id);
};

/** set_overrides with this list of variations. */
export const withVariations = (exercise, ids) => {
  const all = { ...(exercise?.set_overrides && typeof exercise.set_overrides === "object" ? exercise.set_overrides : {}) };
  all[VARIATIONS_KEY] = [...new Set(ids.map(String))].map((id) => ({ id }));
  return all;
};

/** Formats this exercise can run in: its own, its variations, workout overrides, and 1RM test days. */
export const formatsUsedBy = (exercise, workouts = [], customFormats = [], testConfig = null) => {
  const ids = [canonicalFormatId(getExerciseFormatId(exercise), customFormats), ...getVariationIds(exercise, workouts, customFormats)];
  let test = false;
  for (const w of workouts) {
    if (!(w.exerciseIds || []).includes(exercise.id)) continue;
    const o = canonicalFormatId(getWorkoutOverrideId(exercise, w), customFormats);
    if (o === ONE_RM_TEST_FORMAT.id) test = true;
    else if (o && !ids.includes(o)) ids.push(o);
    if (w.is_1rm || w.is1rm) test = true;
  }
  const list = ids.map((id) => findFormat(id, customFormats)).filter(Boolean);
  if (test && list.some((f) => canTestOneRM(f, exercise))) list.push(buildOneRMTestFormat(testConfig));
  return list;
};

// ---------------------------------------------------------------------------
// Per-exercise warm-up count (exercises.warmup_sets; null = the format's own)
// ---------------------------------------------------------------------------
export const MAX_WARMUPS = 6;

/**
 * Warm-up scheme for 1, 2 or 3 warm-ups, as a % of your first working set's
 * weight, 10 / 5 / 3 reps. Ramping up to ~80% of the working load with few reps
 * primes the lift without tiring you (Ribeiro et al. 2020/2021: a progressive
 * 40% -> 80% specific warm-up gave the best bar speed in squat and bench).
 * Settings -> Warm-ups can change these (settings.warmupScheme).
 */
export const DEFAULT_WARMUP_SCHEME = {
  1: [{ pct: 60, reps: 10 }],
  2: [{ pct: 50, reps: 10 }, { pct: 75, reps: 5 }],
  3: [{ pct: 40, reps: 10 }, { pct: 60, reps: 5 }, { pct: 80, reps: 3 }],
};
export const SCHEME_SIZES = [1, 2, 3];

/** The scheme for n warm-ups (saved one if valid, else the default), or null for 0 / 4+. */
export const warmupSchemeFor = (scheme, n) => {
  if (!SCHEME_SIZES.includes(n)) return null;
  const own = scheme?.[n] ?? scheme?.[String(n)];
  const ok = Array.isArray(own) && own.length === n && own.every((w) => Number(w?.pct) > 0 && Number(w?.pct) <= 100 && has(w?.reps));
  return (ok ? own : DEFAULT_WARMUP_SCHEME[n]).map((w) => ({ pct: Number(w.pct), reps: w.reps }));
};

export const countWarmups = (format) => {
  let n = 0;
  for (const s of format?.sets || []) {
    if (s.kind === "warmup") n++;
    else break;
  }
  return n;
};

/**
 * Return the format with `exercise.warmup_sets` leading warm-ups.
 *  - Fewer: drops the lightest warm-ups (keeps the ones closest to working weight).
 *  - More: adds lighter ramp-up sets below the first existing warm-up (or below
 *    the first working set when the format has none).
 */
export const applyWarmupCount = (format, exercise, warmupScheme = null) => {
  const wanted = exercise?.warmup_sets;
  if (wanted === null || wanted === undefined || wanted === "" || !format?.sets?.length || format.basis === "none") return format;
  const n = Math.max(0, Math.min(MAX_WARMUPS, Math.round(Number(wanted))));
  if (!Number.isFinite(n)) return format;
  const have = countWarmups(format);
  // 1-3 warm-ups: the warm-up scheme, as a % of the first working set
  const scheme = warmupSchemeFor(warmupScheme, n);
  const working = format.sets.slice(have);
  if (scheme && working.length) {
    const ceiling = Number(working[0].pct) || 100;
    const warm = scheme.map((w) => ({ reps: w.reps, pct: Math.round(ceiling * w.pct * 10 / 100) / 10, kind: "warmup", scheme: true }));
    const sets = [...warm, ...working];
    const out = { ...format, sets, customWarmups: true, schemeWarmups: true };
    if (format.attemptIndex !== undefined) out.attemptIndex = sets.findIndex((s) => s.kind === "top");
    return out;
  }
  if (n === have) return format;
  const warmups = format.sets.slice(0, have);
  const rest = format.sets.slice(have);
  let next;
  if (n < have) {
    next = warmups.slice(have - n);
  } else {
    // Evenly spaced ramp from a light floor up to (not including) the first set we keep
    const ceiling = Number((warmups[0] || rest[0])?.pct) || 100;
    const floor = Math.min(25, ceiling / 2);
    const extra = n - have;
    const added = Array.from({ length: extra }, (_, i) => ({
      reps: warmups[0]?.reps ?? (i === 0 ? 10 : 5),
      pct: Math.round(floor + ((ceiling - floor) * i) / extra),
      kind: "warmup",
    }));
    next = [...added, ...warmups];
  }
  const sets = [...next, ...rest];
  const out = { ...format, sets, customWarmups: true };
  if (format.attemptIndex !== undefined) out.attemptIndex = sets.findIndex((s) => s.kind === "top");
  return out;
};

/** Plan for an exercise inside a workout (resolves overrides, 1RM test days, deload). */
export const getPlanFor = (exercise, { workout = null, customFormats = [], rounding = 5, deload = false, deloadPct = DEFAULT_DELOAD_PCT, testConfig = null, defaultWarmups = null, warmupScheme = null } = {}) => {
  const resolved = resolveFormat(exercise, { workout, customFormats, testConfig });
  const isTest = resolved.format.id === ONE_RM_TEST_FORMAT.id;
  // A variation brings its own weight, rep target and rest timer
  const own = canonicalFormatId(String(getExerciseFormatId(exercise)), customFormats);
  const isVariation = !isTest && resolved.source === "override" && canonicalFormatId(String(resolved.format.id), customFormats) !== own;
  const effective = isVariation ? exerciseForFormat(exercise, resolved.format) : exercise;
  // Per-set % tweaks are index-aligned to the format, so they go first. A 1RM
  // test's warm-up count comes from the 1RM test settings, not the exercise.
  const format = isTest ? applySetOverrides(resolved.format, exercise) : prepareFormat(resolved.format, effective, { defaultWarmups, warmupScheme });
  const baseFormat = prepareFormat(resolved.baseFormat, exercise, { defaultWarmups, warmupScheme });
  return {
    format,
    baseFormat,
    source: resolved.source,
    // The exercise with the variation's own values (rest timer...), and the
    // variation that owns the weight (the Update button saves there)
    effective,
    // (every variation saves its own weight; only plans built on the 1RM share it)
    weightOwner: isVariation && BASES[resolved.format.basis]?.field && BASES[resolved.format.basis].field !== "oneRM" ? String(resolved.format.id) : null,
    basis: BASES[format.basis] || BASES.none,
    basisValue: getBasisValue(effective, format.basis),
    plan: buildPlan(format, effective, { rounding, deload: deload && format.basis !== "none", deloadPct }),
    topSetIndex: isTest ? (format.attemptIndex ?? ONE_RM_TEST_FORMAT.attemptIndex) : getTopSetIndex(format),
  };
};

/** Legacy column values that keep older clients working when a built-in format is picked. */
export const legacyColumnsFor = (formatId) => {
  switch (formatId) {
    case "bodyweight":
      return { bodyweight: true, same_weight: false };
    case "standard":
      return { bodyweight: false, same_weight: true };
    case "reverse":
    case "tensets":
      return { bodyweight: false, same_weight: false, type: formatId };
    default:
      return { bodyweight: false, same_weight: false };
  }
};

/** Validate a user-built format. Returns an error string or null. */
export const validateFormat = (format) => {
  if (!format?.name?.trim()) return "Give your format a name.";
  if (!BASES[format.basis]) return "Pick what the weights are based on.";
  if (!format.sets?.length) return "Add at least one set.";
  if (format.sets.length > 20) return "Formats can have up to 20 sets.";
  for (const [i, set] of format.sets.entries()) {
    const pct = Number(set.pct);
    if (format.basis !== "none" && (!Number.isFinite(pct) || pct <= 0 || pct > 150)) {
      return `Set ${i + 1}: percentage must be between 1 and 150.`;
    }
    if (set.reps !== null && set.reps !== "" && !/^(\d{1,3}(\s*-\s*\d{1,3})?\+?|AMRAP)$/i.test(String(set.reps).trim())) {
      return `Set ${i + 1}: reps should look like 5, 8-10, 5+ or AMRAP.`;
    }
  }
  return null;
};

/** Short human summary, e.g. "3 warm-ups · 1x3 @ 90% · 2x6 @ 82% · 1x8-10 @ 75%" */
export const summarizeFormat = (format) => {
  if (!format?.sets?.length) return "";
  const warmups = format.sets.filter((x) => x.kind === "warmup").length;
  const rest = format.sets.filter((x) => x.kind !== "warmup");
  const groups = [];
  for (const set of rest) {
    const last = groups[groups.length - 1];
    if (last && String(last.reps) === String(set.reps) && Number(last.pct) === Number(set.pct)) last.count++;
    else groups.push({ ...set, count: 1 });
  }
  const parts = groups.map((g) => {
    // No reps set (rep target comes from the exercise, e.g. "8-12 reps"): just the set count
    if (g.reps === null || g.reps === undefined || g.reps === "") return `${g.count} set${g.count === 1 ? "" : "s"}${format.basis === "none" || (format.basis === "weight" && Number(g.pct) === 100) ? "" : ` @ ${g.pct}%`}`;
    const reps = g.reps;
    if (format.basis === "none") return `${g.count}x${reps}`;
    if (format.basis === "weight" && Number(g.pct) === 100) return `${g.count}x${reps}`;
    return `${g.count}x${reps} @ ${g.pct}%`;
  });
  // Warm-ups aren't part of plans any more (only a 1RM test ramps up)
  const showWarmups = warmups && format.id === ONE_RM_TEST_FORMAT.id;
  return [showWarmups ? `${warmups} warm-up${warmups > 1 ? "s" : ""}` : null, ...parts].filter(Boolean).join(" · ");
};

/** Epley estimate of a 1RM from a weight lifted for N reps. */
export const estimateOneRM = (weight, reps) => {
  const w = toNumber(weight);
  const r = toNumber(reps);
  if (!w || !r) return null;
  if (r === 1) return w;
  return w * (1 + r / 30);
};

/** Convert an estimated 1RM into an N-rep max (inverse Epley). */
export const repMaxFromOneRM = (oneRM, reps) => {
  const w = toNumber(oneRM);
  if (!w || !reps) return null;
  if (reps === 1) return w;
  return w / (1 + reps / 30);
};
