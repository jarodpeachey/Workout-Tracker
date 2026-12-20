// What a day's workout is: its scheduled workout plus any exercises added for
// that day only (schedules.extra_exercises, migration 012). A day with only
// added exercises is a one-time "Custom workout": it isn't saved as a workout.

export const CUSTOM_WORKOUT_ID = "custom";
export const CUSTOM_WORKOUT_NAME = "Custom workout";

/**
 * Entries added to a day's row, as saved: an exercise (or cycle) id, or
 * "id@formatId" when it keeps a variation (a workout made one-time keeps the
 * variations its exercises had in the saved workout).
 */
export const extrasOf = (row) => (Array.isArray(row?.extra_exercises) ? row.extra_exercises.map(String) : []);

const SEP = "@";
/** The saved entry for an exercise added to a day, with the variation it uses (if any). */
export const extraEntry = (id, formatId) => (formatId ? `${id}${SEP}${formatId}` : String(id));
/** The exercise id an entry is for. */
export const entryId = (entry) => String(entry).split(SEP)[0];
const entryFormat = (entry) => {
  const i = String(entry).indexOf(SEP);
  return i < 0 ? null : String(entry).slice(i + 1) || null;
};
const overridesOf = (entries) => Object.fromEntries(entries.filter(entryFormat).map((e) => [entryId(e), entryFormat(e)]));

/** A day with a workout on it: scheduled, or a custom one. */
export const isWorkoutDay = (row) => !!row && (!!row.workout_id || extrasOf(row).length > 0);

/**
 * The workout for a day's row: the scheduled one with the day's added exercises
 * after its own, or a custom workout made of just the added ones. null = rest day.
 * `extraIds` lists the added exercises (they can be taken off again).
 */
export const dayWorkout = (row, workouts = []) => {
  const entries = extrasOf(row);
  const extras = [...new Set(entries.map(entryId))];
  const base = row?.workout_id ? workouts.find((w) => w.id === row.workout_id) || null : null;
  if (base) {
    const own = base.exerciseIds || [];
    const added = extras.filter((id) => !own.includes(id));
    if (!added.length) return base;
    const overrides = overridesOf(entries.filter((e) => added.includes(entryId(e))));
    return { ...base, exerciseIds: [...own, ...added], extraIds: added, format_overrides: { ...(base.format_overrides || {}), ...overrides } };
  }
  if (!extras.length) return null;
  return { id: CUSTOM_WORKOUT_ID, name: CUSTOM_WORKOUT_NAME, exerciseIds: extras, format_overrides: overridesOf(entries), custom: true, extraIds: extras };
};
