// A variation's own weight changes, as lift_history rows with field "plan:<format id>".
// The database logs them from migration 013 on; until then they're kept on this device.
import { DETAILS_KEY, toNumber } from "./formats";

export const planField = (formatId) => `plan:${formatId}`;

const weightsOf = (overrides) => {
  const out = {};
  for (const [id, d] of Object.entries(overrides?.[DETAILS_KEY] || {})) {
    const w = toNumber(d?.weight);
    if (w > 0) out[id] = w;
  }
  return out;
};

/** History rows for the variation weights that differ between two set_overrides. */
export const planWeightChanges = (before, after, { exerciseId, userId, at = new Date() }) => {
  const old = weightsOf(before);
  return Object.entries(weightsOf(after))
    .filter(([id, w]) => old[id] !== w)
    .map(([id, value]) => ({
      id: `local-${at.getTime()}-${planField(id)}`,
      user_id: userId,
      exercise_id: exerciseId,
      field: planField(id),
      value,
      previous: old[id] ?? null,
      recorded_at: at.toISOString(),
    }));
};

const keyFor = (userId) => `p1k-plan-history-${userId}`;
const MAX_ROWS = 400;

export const readDevicePlanHistory = (userId) => {
  try {
    const rows = JSON.parse(localStorage.getItem(keyFor(userId)) || "[]");
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
};

/**
 * Keep changes on this device. `known` is the history already loaded: a
 * variation with none also gets the weight it had before, as a starting point.
 * Returns the rows added.
 */
export const saveDevicePlanHistory = (userId, entries, known = []) => {
  const added = [];
  for (const { previous, ...e } of entries) {
    const has = known.some((r) => r.exercise_id === e.exercise_id && r.field === e.field);
    if (!has && previous) added.push({ ...e, id: `${e.id}-start`, value: previous, recorded_at: new Date(new Date(e.recorded_at).getTime() - 60000).toISOString() });
    added.push(e);
  }
  if (added.length) {
    try {
      localStorage.setItem(keyFor(userId), JSON.stringify([...readDevicePlanHistory(userId), ...added].slice(-MAX_ROWS)));
    } catch {
      /* storage unavailable */
    }
  }
  return added;
};

/** Database rows plus what this device logged before the database started logging that variation. */
export const mergePlanHistory = (serverRows, deviceRows) => {
  const first = {};
  for (const r of serverRows) {
    if (!String(r.field).startsWith("plan:")) continue;
    const k = `${r.exercise_id}|${r.field}`;
    const t = new Date(r.recorded_at).getTime();
    if (!(first[k] <= t)) first[k] = t;
  }
  return [...serverRows, ...deviceRows.filter((r) => !(first[`${r.exercise_id}|${r.field}`] <= new Date(r.recorded_at).getTime()))];
};
