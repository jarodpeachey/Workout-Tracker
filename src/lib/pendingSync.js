// Placeholder storage for changes the database can't hold yet.
//
// If Supabase is missing a column the app needs (migration not run yet), the
// rest of the change is still saved to Supabase and the unsupported fields are
// kept here, per user, on this device. They're merged into the data on load so
// the feature keeps working, and pushed to Supabase automatically once the
// column exists. Nothing the user did is lost.

const key = (userId) => `p1k-pending-v1:${userId}`;

// Columns added by supabase/migrations/001_saas_foundation.sql
export const NEW_COLUMNS = {
  exercises: ["format_id", "category", "rest_timer", "set_overrides", "starting_threerm", "starting_weight"],
  workouts: ["format_overrides"],
};

const read = (userId) => {
  try {
    const v = JSON.parse(localStorage.getItem(key(userId)) || "null");
    return v && typeof v === "object" ? { exercises: v.exercises || {}, workouts: v.workouts || {} } : { exercises: {}, workouts: {} };
  } catch {
    return { exercises: {}, workouts: {} };
  }
};

const write = (userId, data) => {
  try {
    const empty = !Object.keys(data.exercises).length && !Object.keys(data.workouts).length;
    if (empty) localStorage.removeItem(key(userId));
    else localStorage.setItem(key(userId), JSON.stringify(data));
  } catch {
    /* storage unavailable: changes live for this session only */
  }
};

export const getPending = read;

export const hasPending = (userId) => {
  const p = read(userId);
  return Object.keys(p.exercises).length + Object.keys(p.workouts).length > 0;
};

/** Split a payload into what the table supports and what must wait. */
export const splitPayload = (table, payload, supported) => {
  if (supported !== false) return { now: payload, later: {} };
  const now = {};
  const later = {};
  for (const [k, v] of Object.entries(payload)) {
    if (NEW_COLUMNS[table].includes(k)) later[k] = v;
    else now[k] = v;
  }
  return { now, later };
};

export const stashPending = (userId, table, id, fields) => {
  if (!userId || !id || !Object.keys(fields).length) return;
  const data = read(userId);
  data[table][id] = { ...(data[table][id] || {}), ...fields };
  write(userId, data);
};

export const clearPending = (userId, table, id) => {
  const data = read(userId);
  delete data[table][id];
  write(userId, data);
};

/** Overlay pending fields onto loaded rows (dropping entries for rows that no longer exist). */
export const applyPending = (userId, table, rows) => {
  const data = read(userId);
  const ids = new Set(rows.map((r) => String(r.id)));
  let changed = false;
  for (const id of Object.keys(data[table])) {
    if (!ids.has(id)) {
      delete data[table][id];
      changed = true;
    }
  }
  if (changed) write(userId, data);
  return rows.map((r) => (data[table][r.id] ? { ...r, ...data[table][r.id] } : r));
};
