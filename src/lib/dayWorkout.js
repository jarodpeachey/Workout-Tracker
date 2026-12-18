// What a day's workout is: its scheduled workout plus any exercises added for
// that day only (schedules.extra_exercises, migration 012). A day with only
// added exercises is a one-time "Custom workout": it isn't saved as a workout.

export const CUSTOM_WORKOUT_ID = "custom";
export const CUSTOM_WORKOUT_NAME = "Custom workout";

/** Exercise (and cycle) ids added to a day's row. */
export const extrasOf = (row) => (Array.isArray(row?.extra_exercises) ? row.extra_exercises.map(String) : []);

/** A day with a workout on it: scheduled, or a custom one. */
export const isWorkoutDay = (row) => !!row && (!!row.workout_id || extrasOf(row).length > 0);

/**
 * The workout for a day's row: the scheduled one with the day's added exercises
 * after its own, or a custom workout made of just the added ones. null = rest day.
 * `extraIds` lists the added exercises (they can be taken off again).
 */
export const dayWorkout = (row, workouts = []) => {
  const extras = extrasOf(row);
  const base = row?.workout_id ? workouts.find((w) => w.id === row.workout_id) || null : null;
  if (base) {
    const own = base.exerciseIds || [];
    const added = extras.filter((id) => !own.includes(id));
    return added.length ? { ...base, exerciseIds: [...own, ...added], extraIds: added } : base;
  }
  if (!extras.length) return null;
  return { id: CUSTOM_WORKOUT_ID, name: CUSTOM_WORKOUT_NAME, exerciseIds: extras, format_overrides: {}, custom: true, extraIds: extras };
};
