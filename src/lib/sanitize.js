// Safeguards for rows coming out of Supabase.
//
// Existing accounts may have rows created by older versions of the app, edited
// by hand, or read before a migration ran: missing columns, NULLs, JSON stored
// as strings, numbers stored as text, dangling ids. Every row passes through
// these functions on its way into the app, so the UI can rely on the shapes
// below instead of guarding every call site.
//
// Rules: never throw, never drop user data silently (rows are only skipped when
// they're unusable, e.g. a schedule row with no date), and fill placeholders
// that make the problem visible ("Untitled exercise") rather than hiding it.

import { BASES, SET_KINDS } from "./formats.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const parseJSON = (value, fallback) => {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const asObject = (value) => {
  const v = parseJSON(value, {});
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
};

/** Postgres text[] can arrive as an array, a JSON string, or a "{a,b}" literal. */
const asIdArray = (value) => {
  let v = value;
  if (typeof v === "string") {
    const s = v.trim();
    if (s.startsWith("[")) v = parseJSON(s, []);
    else if (s.startsWith("{") && s.endsWith("}")) v = s.slice(1, -1).split(",").map((x) => x.replace(/^"|"$/g, "").trim());
    else v = s ? [s] : [];
  }
  if (!Array.isArray(v)) return [];
  const seen = new Set();
  return v.map((x) => (x === null || x === undefined ? "" : String(x))).filter((x) => x && !seen.has(x) && seen.add(x));
};

/** Positive finite number or null ("185" -> 185, "", -5, "abc" -> null). */
export const asWeight = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const asText = (value, fallback = "") => (value === null || value === undefined ? fallback : String(value));
const asBool = (value) => value === true || value === "true" || value === 1 || value === "t";

const WEIGHT_COLUMNS = ["oneRM", "sixRM", "threeRM", "same_weight_value", "starting_onerm", "starting_sixrm", "starting_threerm", "starting_weight"];

export const sanitizeExercise = (row) => {
  if (!row || row.id === null || row.id === undefined) return null;
  const ex = { ...row, id: String(row.id) };
  ex.name = asText(row.name).trim() || "Untitled exercise";
  for (const col of WEIGHT_COLUMNS) if (col in row) ex[col] = asWeight(row[col]);
  ex.bodyweight = asBool(row.bodyweight);
  ex.same_weight = asBool(row.same_weight);
  ex.set_notes = row.set_notes === null || row.set_notes === undefined ? null : asText(row.set_notes);
  ex.format_id = row.format_id ? String(row.format_id) : null;
  // (the old "medium" tier reads as light)
  ex.rest_timer = row.rest_timer === "medium" ? "light" : ["light", "heavy"].includes(row.rest_timer) ? row.rest_timer : null;
  const warmups = row.warmup_sets === null || row.warmup_sets === undefined || row.warmup_sets === "" ? null : Math.round(Number(row.warmup_sets));
  ex.warmup_sets = Number.isFinite(warmups) && warmups >= 0 && warmups <= 10 ? warmups : null;
  ex.category = row.category ? asText(row.category) : null;
  // Muscles (subcategories): null = not picked yet (worked out from the library / name)
  let muscles = row.muscles;
  if (typeof muscles === "string") {
    try {
      muscles = JSON.parse(muscles);
    } catch {
      muscles = muscles.replace(/^{|}$/g, "").split(",").filter(Boolean);
    }
  }
  ex.muscles = Array.isArray(muscles) ? muscles.map((m) => asText(m).replace(/"/g, "")).filter(Boolean) : null;
  // Equipment (migration 014): Barbell, Dumbbell... or your own word; null = worked out from the name
  ex.equipment = typeof row.equipment === "string" && row.equipment.trim() ? asText(row.equipment).trim().slice(0, 40) : null;
  const overrides = asObject(row.set_overrides);
  ex.set_overrides = Object.fromEntries(
    Object.entries(overrides)
      .filter(([, list]) => Array.isArray(list))
      .map(([fid, list]) => [fid, list.map((o) => (o && typeof o === "object" ? o : null))])
  );
  // Each plan's own details (weight, rep target, rest, sets): { "<format id>": { ... } }
  const details = asObject(overrides._vdata);
  const cleanDetails = Object.fromEntries(Object.entries(details).filter(([, d]) => d && typeof d === "object" && !Array.isArray(d)));
  if (Object.keys(cleanDetails).length) ex.set_overrides._vdata = cleanDetails;
  return ex;
};

export const sanitizeWorkout = (row) => {
  if (!row || row.id === null || row.id === undefined) return null;
  const w = { ...row, id: String(row.id) };
  w.name = asText(row.name).trim() || "Untitled workout";
  w.exerciseIds = asIdArray(row.exerciseIds);
  w.is_1rm = asBool(row.is_1rm) || asBool(row.is1rm);
  w.bench_variant = row.bench_variant ? String(row.bench_variant) : "upf";
  // Only keep overrides for exercises that are actually in the workout
  const overrides = asObject(row.format_overrides);
  w.format_overrides = Object.fromEntries(
    Object.entries(overrides)
      .filter(([exId, fid]) => w.exerciseIds.includes(String(exId)) && fid !== null && fid !== undefined && fid !== "")
      .map(([exId, fid]) => [String(exId), String(fid)])
  );
  return w;
};

/** Schedule rows need a usable YYYY-MM-DD date (new `date` column, or the legacy date-as-id). */
export const sanitizeSchedule = (row) => {
  if (!row) return null;
  const date = [row.date, row.id].map((v) => asText(v).slice(0, 10)).find((v) => DATE_RE.test(v));
  if (!date) return null;
  return {
    ...row,
    date,
    workout_id: row.workout_id ? String(row.workout_id) : null,
    completed: asBool(row.completed),
    deload: asBool(row.deload),
    // Exercises added to this day (migration 012); left off when the column doesn't exist yet
    ...(row.extra_exercises !== undefined
      ? { extra_exercises: (Array.isArray(parseJSON(row.extra_exercises, [])) ? parseJSON(row.extra_exercises, []) : []).filter((x) => x !== null && x !== undefined && x !== "").map(String) }
      : {}),
  };
};

export const sanitizeFormatRow = (row) => {
  if (!row || row.id === null || row.id === undefined) return null;
  const basis = BASES[row.basis] ? row.basis : "oneRM";
  const sets = (Array.isArray(parseJSON(row.sets, [])) ? parseJSON(row.sets, []) : [])
    .filter((s) => s && typeof s === "object")
    .map((s) => {
      const pct = Number(s.pct);
      return {
        reps: s.reps === undefined || s.reps === "" ? null : s.reps,
        pct: Number.isFinite(pct) && pct > 0 ? pct : basis === "none" ? 0 : 100,
        kind: SET_KINDS[s.kind] ? s.kind : "work",
      };
    });
  // A format with no usable sets can't build a workout: skip it so exercises
  // pointing at it fall back to their default format instead of breaking.
  if (!sets.length) return null;
  const progression = asObject(row.progression);
  return {
    ...row,
    id: String(row.id),
    name: asText(row.name).trim() || "Untitled format",
    basis,
    sets,
    progression: { tip: asText(progression.tip), increment: Number(progression.increment) >= 0 ? Number(progression.increment) || 0 : 5 },
  };
};

export const sanitizeHistory = (row) => {
  const value = asWeight(row?.value);
  const at = row?.recorded_at && !Number.isNaN(new Date(row.recorded_at).getTime()) ? row.recorded_at : null;
  if (!row || value === null || !at || !row.exercise_id) return null;
  return { ...row, exercise_id: String(row.exercise_id), value, recorded_at: at };
};

export const sanitizeProfile = (row, userId) => ({
  ...(row || {}),
  id: row?.id || userId,
  settings: asObject(row?.settings),
});

/** Clean a list, dropping only unusable rows. */
export const cleanList = (rows, fn) => (Array.isArray(rows) ? rows.map(fn).filter(Boolean) : []);
