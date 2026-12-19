import { estimateOneRM, toNumber, getPlanFor, BASES } from "./formats.js";
import { restAfterSet } from "./rest.js";
import { getCyclePlan } from "./cycles.js";
import { isWorkoutDay, dayWorkout } from "./dayWorkout.js";
import { isTrained, sessionMinutes, sessionSets } from "./session.js";

/** Workout-completion stats (completed count, streaks, completion %) are hidden in the UI for now. Flip to bring them back. */
export const SHOW_COMPLETION_STATS = false;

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
export const getConsistencyStats = (schedule, today = new Date(), sessions = {}) => {
  const todayKey = toKey(today);
  const rows = Object.values(schedule || {}).filter(isWorkoutDay); // custom workouts count too
  const past = rows.filter((r) => scheduleDateOf(r) <= todayKey);
  // Trained = finished, or some sets checked off
  const trained = (r) => isTrained(r, sessions[scheduleDateOf(r)]);
  const completed = past.filter(trained);
  // A day still in progress today shouldn't count as missed
  const settled = past.filter((r) => trained(r) || scheduleDateOf(r) < todayKey);

  const d30 = new Date(today);
  d30.setDate(d30.getDate() - 30);
  const key30 = toKey(d30);
  const last30 = settled.filter((r) => scheduleDateOf(r) > key30);
  const last30Done = last30.filter(trained).length;

  // Streak: consecutive scheduled workouts completed, newest first (rest days don't break it)
  const sorted = [...settled].sort((a, b) => (scheduleDateOf(a) < scheduleDateOf(b) ? 1 : -1));
  let streak = 0;
  for (const r of sorted) {
    if (trained(r)) streak++;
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
export const getWeekStrip = (schedule, workouts, today = new Date(), sessions = {}) => {
  const monday = new Date(today);
  const day = monday.getDay();
  monday.setDate(monday.getDate() - (day === 0 ? 6 : day - 1));
  const todayKey = toKey(today);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const key = toKey(d);
    const row = schedule?.[key];
    const workout = dayWorkout(row, workouts);
    let status = "rest";
    if (workout) {
      const sets = sessionSets(sessions[key]);
      if (row.completed) status = sets.done < sets.total ? "partial" : "done"; // marked done with sets left
      else if (key < todayKey) status = isTrained(row, sessions[key]) ? "partial" : "missed"; // some sets done, never finished
      else if (key === todayKey) status = "today";
      else status = "planned";
    }
    return { key, date: d, isToday: key === todayKey, workout, status, deload: !!row?.deload };
  });
};

// Time to perform a set (not counting rest), and to move between exercises
export const SET_SECONDS = { warmup: 30, work: 45 };
export const CHANGEOVER_SECONDS = 60;

/**
 * Seconds left in a workout: every set not yet done, plus the rest that
 * follows it (from the user's light/heavy timers), plus a
 * changeover between exercises. No rest after the final set.
 * items: [{ exercise, plan }], isDone(exerciseId, setIndex) -> boolean
 */
export const estimateSecondsForItems = (items, settings = {}, isDone = () => false) => {
  const remaining = [];
  for (const it of items) for (let i = 0; i < it.plan.length; i++) if (!isDone(it.exercise.id, i)) remaining.push({ it, set: it.plan[i] });
  let total = 0;
  remaining.forEach(({ it, set }, idx) => {
    total += set.kind === "warmup" ? SET_SECONDS.warmup : SET_SECONDS.work;
    const next = remaining[idx + 1];
    if (!next) return;
    total += next.it === it ? restAfterSet(it.exercise, set, settings).seconds : CHANGEOVER_SECONDS + restAfterSet(it.exercise, set, settings).seconds;
  });
  return total;
};

/** Ids of the exercises counted as bench / squat / deadlift. */
export const big3ExerciseIds = (exercises = [], settings = {}) =>
  BIG3.map((l) => findBig3Exercise(l.key, exercises, settings)?.id).filter((id) => id !== undefined && id !== null);

/** Estimated workout length in minutes (rounded to 5), from real sets + rest timers. */
export const estimateWorkoutMinutes = (workout, exercises, ctx = {}) => {
  if (!workout) return 0;
  const items = [];
  for (const id of workout.exerciseIds || []) {
    const ex = exercises.find((e) => e.id === id) || (ctx.cycles || []).find((c) => c.id === id);
    if (!ex) continue;
    if (ex.isCycle) {
      items.push({ exercise: ex, plan: getCyclePlan(ex, { rounding: ctx.rounding }).plan });
      continue;
    }
    const p = getPlanFor(ex, { workout, testConfig: ctx.settings?.oneRMTest, defaultWarmups: ctx.settings?.defaultWarmups, warmupScheme: ctx.settings?.warmupScheme, ...ctx });
    // A variation's own rest timer
    items.push({ exercise: p.effective || ex, plan: p.plan });
  }
  const seconds = estimateSecondsForItems(items, ctx.settings || {});
  return seconds ? Math.max(5, Math.round(seconds / 60 / 5) * 5) : 0;
};

/**
 * How long a workout usually takes, in minutes (rounded to 5): the average of the
 * times it actually took (Start -> Finish). A workout not done yet, or a one-time
 * custom one, uses the set-and-rest estimate plus 30% for warm-ups and rests that run long.
 * ctx: as estimateWorkoutMinutes, plus { schedule, startedAtFor }.
 */
export const typicalWorkoutMinutes = (workout, exercises, ctx = {}) => {
  if (!workout) return 0;
  const { schedule = {}, startedAtFor = () => null } = ctx;
  if (!workout.custom) {
    const took = Object.entries(schedule)
      .filter(([, r]) => r?.workout_id && r.workout_id === workout.id)
      .map(([key, r]) => workoutDurationMinutes(r, r?.started_at || startedAtFor(key)))
      .filter(Boolean);
    if (took.length) return Math.max(5, Math.round(took.reduce((a, b) => a + b, 0) / took.length / 5) * 5);
  }
  const estimate = estimateWorkoutMinutes(workout, exercises, ctx);
  return estimate ? Math.max(5, Math.round((estimate * 1.3) / 5) * 5) : 0;
};

/** "1h 05m" / "45 min" */
export const formatDuration = (minutes) => {
  if (!minutes) return "";
  const m = Math.round(minutes);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`;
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

// ---------------------------------------------------------------------------
// Sets by category (Progress page breakdown)
// ---------------------------------------------------------------------------
/** Time ranges for the breakdown: rolling windows ending today. */
/**
 * Minutes a finished workout took: completed_at - started_at (when the first
 * set was checked). null when either is missing or the gap isn't believable
 * (under a minute, or over 6 hours: e.g. sets checked in the morning, finished at night).
 */
export const workoutDurationMinutes = (row, startedAt = row?.started_at) => {
  if (!row?.completed || !row.completed_at || !startedAt) return null;
  const m = (new Date(row.completed_at).getTime() - new Date(startedAt).getTime()) / 60000;
  return Number.isFinite(m) && m >= 1 && m <= 360 ? Math.round(m) : null;
};

/** Minutes trained on a day: Start -> Finish, or up to the last set when it was never finished. */
export const trainedMinutes = (row, startedAt, session) => (row?.completed ? workoutDurationMinutes(row, startedAt) : sessionMinutes(session));

/** Time training in a range: { total, count, average, longest } in minutes. */
export const timeTrainingStats = ({ schedule = {}, sessions = {}, startedAtFor = () => null, range = "all", today = new Date() }) => {
  const days = SET_RANGES.find(([k]) => k === range)?.[2] ?? null;
  const todayKey = toKey(today);
  let fromKey = null;
  if (days) {
    const from = new Date(today);
    from.setDate(from.getDate() - (days - 1));
    fromKey = toKey(from);
  }
  let total = 0;
  let count = 0;
  let longest = 0;
  for (const [key, row] of Object.entries(schedule)) {
    if (key > todayKey || (fromKey && key < fromKey)) continue;
    const m = trainedMinutes(row, row?.started_at || startedAtFor(key), sessions[key]);
    if (!m) continue;
    total += m;
    count += 1;
    longest = Math.max(longest, m);
  }
  return { total, count, average: count ? Math.round(total / count) : 0, longest };
};

export const SET_RANGES = [
  ["week", "Week", 7, "Last 7 days"],
  ["month", "Month", 30, "Last 30 days"],
  ["year", "Year", 365, "Last 12 months"],
  ["all", "All time", null, "All time"],
];

/**
 * Count completed sets per exercise category, whether or not the workout was finished.
 * A workout's saved session (what was actually ticked off) is used when there is
 * one; workouts finished before sessions were saved are counted from their
 * workout plan instead (reported as `estimated`).
 *
 * @param categoryOf (exercise | { name }) -> category name
 * @param getPlan    (exercise, { workout }) -> { plan }
 * @returns { counts: { [category]: n }, total, workouts, estimated }
 */
export const countSetsByCategory = ({ schedule, sessions = {}, workouts = [], exercises = [], cycles = [], getPlan, categoryOf, musclesOf = () => [], range = "all", includeWarmups = false, today = new Date() }) => {
  const days = SET_RANGES.find(([k]) => k === range)?.[2] ?? null;
  const todayKey = toKey(today);
  let fromKey = null;
  if (days) {
    const from = new Date(today);
    from.setDate(from.getDate() - (days - 1));
    fromKey = toKey(from);
  }
  const counts = {};
  // Inside a group, by muscle: a set is split evenly across the muscles it works
  // (a squat set: 1/3 quads, 1/3 glutes, 1/3 hamstrings), so a group's muscles
  // add up to its total. "" = the group in general (e.g. calf raises).
  const muscles = {};
  let total = 0;
  let workoutCount = 0;
  let estimated = 0;
  const add = (ex, n) => {
    if (!n) return;
    const cat = categoryOf(ex);
    counts[cat] = (counts[cat] || 0) + n;
    total += n;
    const list = musclesOf(ex) || [];
    const by = (muscles[cat] ||= {});
    if (!list.length) by[""] = (by[""] || 0) + n;
    else for (const m of list) by[m] = (by[m] || 0) + n / list.length;
  };
  const keep = (kind) => includeWarmups || kind !== "warmup";

  for (const row of Object.values(schedule || {})) {
    const key = scheduleDateOf(row);
    if (!isWorkoutDay(row) || !isTrained(row, sessions[key])) continue;
    if (!key || key > todayKey || (fromKey && key < fromKey)) continue;
    const session = sessions[key];
    if (session && Array.isArray(session.performed)) {
      workoutCount++;
      for (const item of session.performed) {
        const ex = exercises.find((e) => String(e.id) === String(item.exercise_id)) || { name: item.name };
        add(ex, (item.sets || []).filter((s) => s?.done && keep(s.kind)).length);
      }
      continue;
    }
    const workout = dayWorkout(row, workouts);
    if (!workout) continue;
    workoutCount++;
    estimated++;
    for (const id of workout.exerciseIds || []) {
      const ex = exercises.find((e) => e.id === id);
      // A cycle: each of its exercises, once per round
      const cycle = ex ? null : cycles.find((c) => c.id === id);
      if (cycle) for (const m of cycle.members || []) add(m.exercise, cycle.cycle?.rounds || 0);
      if (!ex) continue;
      add(ex, (getPlan(ex, { workout }).plan || []).filter((s) => keep(s.kind)).length);
    }
  }
  return { counts, muscles, total, workouts: workoutCount, estimated };
};
