// What the Progress page charts: for one exercise, its 1RM and each variation's
// weight, with every dated change.
import { BASES, ONE_RM_TEST_FORMAT, formatsUsedBy, canonicalFormatId, getExerciseFormatId, exerciseForFormat, getBasisValue, hasOwnWeight, toNumber } from "./formats";
import { trainedMinutes } from "./stats";

const time = (p) => new Date(p.at).getTime();
const dayOf = (at) => new Date(at).toDateString();
const round = (n) => Math.round(n * 100) / 100;

/** Oldest first: a day's last weight (several edits in a day are one change), repeats dropped. The starting weight always stays. */
const tidy = (points) =>
  points
    .filter((p) => p.value > 0)
    .sort((a, b) => time(a) - time(b))
    .filter((p, i, all) => i === 0 || i === all.length - 1 || dayOf(p.at) !== dayOf(all[i + 1].at))
    .filter((p, i, all) => i === 0 || p.value !== all[i - 1].value);

/** Each dated change, newest first: { at, value, from, diff }. */
export const weightChanges = (points) =>
  points
    .slice(1)
    .map((p, i) => ({ at: p.at, value: p.value, from: points[i].value, diff: round(p.value - points[i].value) }))
    .reverse();

/**
 * The weights an exercise is tracked by: its 1RM (one number, shared by every
 * plan built on it), then its default plan and each variation.
 * @returns [{ key, label, note, current, starting, gain, pct, points, changes }]
 */
export const trackedWeights = (exercise, { workouts = [], customFormats = [], liftHistory = [], today = new Date() } = {}) => {
  if (!exercise) return [];
  const rows = liftHistory.filter((h) => String(h.exercise_id) === String(exercise.id));
  const pointsFor = (test) => tidy(rows.filter((h) => test(String(h.field))).map((h) => ({ value: toNumber(h.value), at: h.recorded_at })));
  const canonical = (id) => canonicalFormatId(String(id), customFormats);
  const formats = formatsUsedBy(exercise, workouts, customFormats).filter((f) => f.id !== ONE_RM_TEST_FORMAT.id);
  const ownId = canonical(getExerciseFormatId(exercise));
  const ownBasis = formats.find((f) => canonical(f.id) === ownId)?.basis;

  const entry = ({ key, label, note = null, current, starting = null, points }) => {
    const start = starting ?? points[0]?.value ?? current;
    const gain = current && start ? round(current - start) : null;
    // The line runs on to today, at today's weight
    const last = points[points.length - 1];
    const toToday = current && (!last || last.value !== current || dayOf(last.at) !== dayOf(today));
    return {
      key,
      label,
      note,
      current,
      starting: start,
      gain,
      pct: gain === null ? null : (gain / start) * 100,
      points: toToday ? [...points, { value: current, at: today.toISOString() }] : points,
      changes: weightChanges(points),
    };
  };

  const out = [];
  const oneRMPlans = formats.filter((f) => f.basis === "oneRM");
  const oneRM = toNumber(exercise.oneRM);
  const oneRMPoints = pointsFor((f) => f === "oneRM");
  if (oneRM || oneRMPoints.length || oneRMPlans.length) {
    out.push(
      entry({
        key: "oneRM",
        label: "1RM",
        note: oneRMPlans.length ? `Used by ${oneRMPlans.map((f) => f.name).join(", ")}` : null,
        current: oneRM,
        starting: toNumber(exercise.starting_onerm),
        points: oneRMPoints,
      })
    );
  }
  for (const f of formats) {
    const basis = BASES[f.basis];
    if (!basis?.field || f.basis === "oneRM") continue;
    const id = canonical(f.id);
    const shared = pointsFor((field) => field === f.basis);
    if (id === ownId) {
      out.push(entry({ key: id, label: f.name, current: getBasisValue(exercise, f.basis), starting: toNumber(exercise[basis.startField]), points: shared }));
      continue;
    }
    const own = pointsFor((field) => field.startsWith("plan:") && canonical(field.slice(5)) === id);
    // Variations used to share the exercise's 6RM / 3RM / weight. That history is
    // theirs up to their first own entry, unless the default plan uses it too
    // and had moved on to another weight.
    let before = own.length ? shared.filter((p) => time(p) < time(own[0])) : shared;
    if (f.basis === ownBasis && hasOwnWeight(exercise, f.id, f) && (!own.length || before[before.length - 1]?.value !== own[0].value)) before = [];
    out.push(entry({ key: id, label: f.name, current: getBasisValue(exerciseForFormat(exercise, f), f.basis), points: tidy([...before, ...own]) }));
  }
  return out;
};

/** The big 3 total after every 1RM change, from the day all three have one. */
export const big3TotalHistory = (lifts) => {
  const events = lifts.flatMap((l) => l.history.filter((p) => p.value > 0).map((p) => ({ ...p, key: l.key }))).sort((a, b) => time(a) - time(b));
  const now = {};
  const out = [];
  for (const e of events) {
    now[e.key] = e.value;
    if (lifts.every((l) => now[l.key])) out.push({ value: lifts.reduce((n, l) => n + now[l.key], 0), at: e.at });
  }
  return tidy(out);
};

const dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Minutes trained in each of the last `weeks` weeks (Mon-Sun), oldest first. */
export const minutesByWeek = ({ schedule = {}, sessions = {}, startedAtFor = () => null, weeks = 8, today = new Date() }) => {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: weeks }, (_, i) => {
    const start = new Date(monday);
    start.setDate(monday.getDate() - 7 * (weeks - 1 - i));
    let minutes = 0;
    let count = 0;
    for (let d = 0; d < 7; d++) {
      const day = new Date(start);
      day.setDate(start.getDate() + d);
      const key = dateKey(day);
      if (key > dateKey(today)) break;
      const row = schedule[key];
      const m = row ? trainedMinutes(row, row.started_at || startedAtFor(key), sessions[key]) : null;
      if (m) {
        minutes += m;
        count += 1;
      }
    }
    return { start, minutes, count };
  });
};
