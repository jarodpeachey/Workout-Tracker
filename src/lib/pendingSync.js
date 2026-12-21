// Placeholder storage for changes the database can't hold yet.
//
// If Supabase is missing a column the app needs (migration not run yet), the
// rest of the change is still saved to Supabase and the unsupported fields are
// kept here, per user, on this device. They're merged into the data on load so
// the feature keeps working, and pushed to Supabase automatically once the
// column exists. Nothing the user did is lost.

const key = (userId) => `p1k-pending-v1:${userId}`;

// Columns added by the migrations (001_saas_foundation, 004_rest_tiers_warmups).
// Support is tracked per column, so a database that has 001 but not 004 only
// holds back the 004 columns.
export const NEW_COLUMNS = {
  exercises: ["format_id", "category", "rest_timer", "set_overrides", "starting_threerm", "starting_weight", "warmup_sets", "muscles", "equipment"],
  workouts: ["format_overrides"],
};

/** Which of a table's new columns a loaded row is missing (null = can't tell: no rows). */
export const missingColumns = (table, rows) => (rows?.length ? NEW_COLUMNS[table].filter((c) => !(c in rows[0])) : null);

/** Column name from a PostgREST "Could not find the 'x' column of 'y'" error. */
export const columnFromError = (error) => (error?.message || "").match(/'([^']+)' column/)?.[1] || null;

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

/** Split a payload into what the table supports now and what must wait (`missing` = unsupported columns). */
export const splitPayload = (payload, missing = []) => {
  if (!missing?.length) return { now: payload, later: {} };
  const now = {};
  const later = {};
  for (const [k, v] of Object.entries(payload)) {
    if (missing.includes(k)) later[k] = v;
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

/** Drop just some fields of a row's pending change (the ones that made it to the database). */
export const clearPendingFields = (userId, table, id, fields) => {
  const data = read(userId);
  if (!data[table][id]) return;
  for (const f of fields) delete data[table][id][f];
  if (!Object.keys(data[table][id]).length) delete data[table][id];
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
