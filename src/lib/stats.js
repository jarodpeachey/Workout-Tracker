import { estimateOneRM, toNumber, getPlanFor, BASES } from "./formats.js";

export const BIG3 = [
  { key: "bench", label: "Bench", fullName: "Bench Press", match: ["bench press", "bench"], exclude: ["incline", "decline", "dumbbell", "db ", "close grip", "paused"] },
  { key: "squat", label: "Squat", fullName: "Squat", match: ["squat", "back squat"], exclude: ["goblet", "hack", "split", "front", "bulgarian", "paused", "jump", "sissy", "box"] },
  { key: "deadlift", label: "Deadlift", fullName: "Deadlift", match: ["deadlift"], exclude: ["romanian", "rdl", "stiff", "sumo", "trap", "single leg", "deficit"] },
];

const lower = (s) => String(s || "").toLowerCase();

/** Pick the exercise for a big-3 lift: explicit setting first, then the best name match. */
export const findBig3Exercise = (liftKey, exercises, settings = {}) => {
  const lift = BIG3.find((l) => l.key === liftKey);
  if (!lift) return null;
  const chosenId = settings?.big3?.[liftKey];
  if (chosenId) {
    const chosen = exercises.find((ex) => String(ex.id) === String(chosenId));
    if (chosen) return chosen;
  }
  const candidates = exercises.filter((ex) => {
    const n = lower(ex.name);
    return lift.match.some((m) => n.includes(m)) && !lift.exclude.some((x) => n.includes(x));
  });
  // Prefer an exact name match, then the shortest name ("Squat" over "Squat (Belt)")
  return (
    candidates.find((ex) => lift.match.includes(lower(ex.name).trim())) ||
    candidates.sort((a, b) => a.name.length - b.name.length)[0] ||
    null
  );
};

/** Current 1RM for an exercise: tested value, else an estimate from its 3RM / 6RM. */
export const getOneRMInfo = (exercise) => {
  if (!exercise) return { value: null, estimated: false, starting: null };
  const tested = toNumber(exercise.oneRM);
  const starting = toNumber(exercise.starting_onerm);
  if (tested) return { value: tested, estimated: false, starting: starting || null };
  const fromThree = estimateOneRM(exercise.threeRM, 3);
  const fromSix = estimateOneRM(exercise.sixRM, 6);
  const est = fromThree || fromSix;
  if (est) return { value: Math.round(est / 5) * 5, estimated: true, starting: null };
  return { value: null, estimated: false, starting: null };
};

/** Big 3 + total progress toward a goal (default 1,000 lbs). */
export const getBig3Summary = (exercises, settings = {}, liftHistory = []) => {
  const goal = toNumber(settings?.goalTotal) || 1000;
  const lifts = BIG3.map((lift) => {
    const exercise = findBig3Exercise(lift.key, exercises, settings);
    const info = getOneRMInfo(exercise);
    const history = exercise
      ? liftHistory
          .filter((h) => String(h.exercise_id) === String(exercise.id) && h.field === "oneRM")
          .sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at))
          .map((h) => ({ value: toNumber(h.value), at: h.recorded_at }))
      : [];
    const start = info.starting ?? history[0]?.value ?? null;
    return {
      ...lift,
      exercise,
      current: info.value,
      estimated: info.estimated,
      starting: start,
      gain: info.value && start ? info.value - start : null,
      history,
    };
  });
  const total = lifts.reduce((sum, l) => sum + (l.current || 0), 0);
  const startingTotal = lifts.every((l) => l.starting) ? lifts.reduce((sum, l) => sum + l.starting, 0) : null;
  return {
    lifts,
    total,
    goal,
    remaining: Math.max(goal - total, 0),
    pct: goal > 0 ? Math.min((total / goal) * 100, 100) : 0,
    startingTotal,
    gained: startingTotal !== null ? total - startingTotal : null,
    complete: lifts.every((l) => l.current),
    anyEstimated: lifts.some((l) => l.estimated),
    reached: total >= goal,
  };
};

const toKey = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export const scheduleDateOf = (row) => row?.date || row?.id;

/** Training consistency stats from the schedule map ({ [dateKey]: row }). */
export const getConsistencyStats = (schedule, today = new Date()) => {
  const todayKey = toKey(today);
  const rows = Object.values(schedule || {}).filter((r) => r && r.workout_id);
  const past = rows.filter((r) => scheduleDateOf(r) <= todayKey);
  const completed = past.filter((r) => r.completed);
  // A day still in progress today shouldn't count as missed
  const settled = past.filter((r) => r.completed || scheduleDateOf(r) < todayKey);

  const d30 = new Date(today);
  d30.setDate(d30.getDate() - 30);
  const key30 = toKey(d30);
  const last30 = settled.filter((r) => scheduleDateOf(r) > key30);
  const last30Done = last30.filter((r) => r.completed).length;

  // Streak: consecutive scheduled workouts completed, newest first (rest days don't break it)
  const sorted = [...settled].sort((a, b) => (scheduleDateOf(a) < scheduleDateOf(b) ? 1 : -1));
  let streak = 0;
  for (const r of sorted) {
    if (r.completed) streak++;
    else break;
  }

  // Weeks in a row (Mon-Sun) with at least one completed workout, counting back from this week
  const weekStart = (d) => {
    const x = new Date(d);
    const day = x.getDay();
    x.setDate(x.getDate() - (day === 0 ? 6 : day - 1));
    x.setHours(0, 0, 0, 0);
    return toKey(x);
  };
  const doneWeeks = new Set(completed.map((r) => weekStart(new Date(`${scheduleDateOf(r)}T12:00:00`))));
  let weekStreak = 0;
  const cursor = new Date(today);
  if (!doneWeeks.has(weekStart(cursor))) cursor.setDate(cursor.getDate() - 7); // this week may not have started yet
  while (doneWeeks.has(weekStart(cursor))) {
    weekStreak++;
    cursor.setDate(cursor.getDate() - 7);
  }

  return {
    totalCompleted: completed.length,
    totalScheduled: past.length,
    completionRate: settled.length ? Math.round((completed.length / settled.length) * 100) : null,
    last30Rate: last30.length ? Math.round((last30Done / last30.length) * 100) : null,
    last30Done,
    streak,
    weekStreak,
  };
};

/** The 7 days of the week containing `today`, with schedule status for each. */
export const getWeekStrip = (schedule, workouts, today = new Date()) => {
  const monday = new Date(today);
  const day = monday.getDay();
  monday.setDate(monday.getDate() - (day === 0 ? 6 : day - 1));
  const todayKey = toKey(today);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const key = toKey(d);
    const row = schedule?.[key];
    const workout = row?.workout_id ? workouts.find((w) => w.id === row.workout_id) : null;
    let status = "rest";
    if (workout) {
      if (row.completed) status = "done";
      else if (key < todayKey) status = "missed";
      else if (key === todayKey) status = "today";
      else status = "planned";
    }
    return { key, date: d, isToday: key === todayKey, workout, status, deload: !!row?.deload };
  });
};

/** Rough duration estimate: ~2 min per working set + 1 min per warm-up. */
export const estimateWorkoutMinutes = (workout, exercises, ctx = {}) => {
  if (!workout) return 0;
  let minutes = 0;
  for (const id of workout.exerciseIds || []) {
    const ex = exercises.find((e) => e.id === id);
    if (!ex) continue;
    const { plan } = getPlanFor(ex, { workout, ...ctx });
    for (const set of plan) minutes += set.kind === "warmup" ? 1 : 2.5;
  }
  return Math.round(minutes / 5) * 5;
};

/** Value the progress views should track for an exercise in its own format. */
export const getTrackedValue = (exercise, ctx = {}) => {
  const { format, basisValue } = getPlanFor(exercise, ctx);
  const basis = BASES[format.basis];
  if (!basis?.field) return { basis, current: null, starting: null };
  return {
    basis,
    current: basisValue,
    starting: toNumber(exercise[basis.startField]),
  };
};
