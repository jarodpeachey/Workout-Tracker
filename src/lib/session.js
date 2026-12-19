// A day's session (workout_sessions.performed): what was checked off, saved set
// by set, so sets count even when the workout is never finished.
// performed: [{ exercise_id, name, format, cycle_id?, sets: [{ reps, weight, kind, done, at?, t? }] }]
//   at = when it was checked off, t = seconds on the workout clock at that point

/** items: [{ exercise, format, plan }], done: { "exId-i": true }, times: { "exId-i": { at, t } } */
export const buildPerformed = (items, done = {}, times = {}) =>
  items.flatMap(({ exercise, format, plan }) => {
    const sets = plan.map((s, i) => {
      const k = `${exercise.id}-${i}`;
      return { reps: s.reps, weight: s.weight, kind: s.kind, done: !!done[k], ...(done[k] && times[k] ? times[k] : {}), memberId: s.memberId };
    });
    const strip = ({ memberId, ...s }) => s;
    // A cycle is saved as each of its exercises, so history and set counts see them
    if (exercise.isCycle)
      return exercise.members.map((m) => ({
        exercise_id: m.exercise.id,
        name: m.exercise.name,
        format: `Cycle: ${exercise.name}`,
        cycle_id: exercise.id,
        sets: sets.filter((s) => s.memberId === String(m.exercise.id)).map(strip),
      }));
    return [{ exercise_id: exercise.id, name: exercise.name, format: format.name, sets: sets.map(strip) }];
  });

/** Whether set i of n was done, given the saved sets (older sessions also list warm-ups the plan no longer has). */
const matcher = (saved, n) => {
  let sets = saved || [];
  if (sets.length !== n) {
    const working = sets.filter((s) => s?.kind !== "warmup");
    if (working.length) sets = working;
  }
  const all = sets.length > 0 && sets.every((s) => s?.done);
  return (i) => all || !!sets[i]?.done;
};

/**
 * The checked-off map ({ "exId-i": true }) back from a saved session.
 * `missing`: what to assume for an exercise the session doesn't have (added to the workout since).
 */
export const doneFromPerformed = (items, performed = [], missing = false) => {
  const map = {};
  for (const { exercise, plan } of items) {
    const id = String(exercise.id);
    if (exercise.isCycle) {
      const groups = {};
      plan.forEach((s, i) => (groups[String(s.memberId)] ||= []).push(i));
      for (const [member, rows] of Object.entries(groups)) {
        const entry = performed.find((p) => String(p.cycle_id) === id && String(p.exercise_id) === member);
        const isDone = entry ? matcher(entry.sets, rows.length) : () => missing;
        rows.forEach((row, n) => isDone(n) && (map[`${id}-${row}`] = true));
      }
      continue;
    }
    const entry = performed.find((p) => !p.cycle_id && String(p.exercise_id) === id);
    const isDone = entry ? matcher(entry.sets, plan.length) : () => missing;
    plan.forEach((_, i) => isDone(i) && (map[`${id}-${i}`] = true));
  }
  return map;
};

const allSets = (session) => (Array.isArray(session?.performed) ? session.performed.flatMap((p) => p?.sets || []) : []).filter((s) => s?.kind !== "warmup");

/** { done, total } working sets in a session. */
export const sessionSets = (session) => {
  const sets = allSets(session);
  return { done: sets.filter((s) => s.done).length, total: sets.length };
};

/** A day that counts: finished, or with at least one set checked off. */
export const isTrained = (row, session) => !!row?.completed || sessionSets(session).done > 0;

/** When the latest set was checked off (ms), or null. */
export const lastSetAt = (session) => {
  const at = allSets(session).map((s) => (s.done && s.at ? new Date(s.at).getTime() : NaN)).filter(Number.isFinite);
  return at.length ? Math.max(...at) : null;
};

/** Minutes trained by the last set checked off: the length of a workout that was never finished. */
export const sessionMinutes = (session) => {
  const t = allSets(session).map((s) => (s.done ? Number(s.t) : NaN)).filter(Number.isFinite);
  const m = t.length ? Math.round(Math.max(...t) / 60) : 0;
  return m >= 1 && m <= 360 ? m : null;
};
