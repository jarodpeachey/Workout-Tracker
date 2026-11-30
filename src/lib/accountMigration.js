// JS mirror of supabase/migrations/001_saas_foundation.sql (backfill section).
// Used to seed sandbox mode and to test that migrated data produces exactly the
// same workout plans as the legacy columns did. Keep the two in sync.

import { getLegacyTemplate, isBenchExercise, getExerciseFormatId } from "./formats.js";
import { findBig3Exercise, BIG3 } from "./stats.js";

const uuid = () =>
  globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

const TRACKED = [
  ["oneRM", "oneRM", "starting_onerm"],
  ["sixRM", "sixRM", "starting_sixrm"],
  ["threeRM", "threeRM", "starting_threerm"],
  ["same_weight_value", "weight", "starting_weight"],
];

/**
 * First weight-history points for existing exercises (mirror of migration 001, step 7f).
 *  - start point: dated when the exercise was created, or the account's creation
 *    date if the exercise has none; only when it differs from today's value
 *  - current point: dated at the last update if that's after the start, otherwise
 *    `now` — never the same instant as the start, so charts have a real time span
 */
export const backfillHistory = (exercises, { userId, accountCreatedAt = null, now = new Date().toISOString() } = {}) =>
  (exercises || []).flatMap((ex) => {
    const startAt = ex.created_at || accountCreatedAt || now;
    const currentAt = ex.updated_at && new Date(ex.updated_at) > new Date(startAt) ? ex.updated_at : now;
    return TRACKED.filter(([col]) => ex[col] !== null && ex[col] !== undefined && ex[col] !== "").flatMap(([col, field, startCol]) => {
      const points = [];
      const start = ex[startCol];
      if (start !== null && start !== undefined && Number(start) !== Number(ex[col])) {
        points.push({ id: `${ex.id}-${field}-start`, user_id: userId ?? ex.user_id, exercise_id: ex.id, field, value: Number(start), recorded_at: startAt });
      }
      points.push({ id: `${ex.id}-${field}-now`, user_id: userId ?? ex.user_id, exercise_id: ex.id, field, value: Number(ex[col]), recorded_at: currentAt });
      return points;
    });
  });

/**
 * @param {{ user_id, exercises, workouts, profile, formats? }} account
 * @returns new account object; input is not mutated
 */
export const migrateAccount = (account, { makeId = uuid, now = new Date().toISOString() } = {}) => {
  const userId = account.user_id;
  const formats = [...(account.formats || [])];
  const ensureFormat = (legacyKey) => {
    let f = formats.find((x) => x.legacy_key === legacyKey && x.user_id === userId);
    if (!f) {
      const t = getLegacyTemplate(legacyKey);
      f = {
        id: makeId(),
        user_id: userId,
        name: t.name,
        description: t.description,
        basis: t.basis,
        sets: t.sets.map((s) => ({ ...s })),
        progression: { ...t.progression },
        legacy_key: legacyKey,
        created_at: now,
      };
      formats.push(f);
    }
    return f;
  };

  // 1) exercises.format_id
  const exercises = (account.exercises || []).map((ex) => {
    if (ex.format_id) return { ...ex };
    const legacyId = getExerciseFormatId(ex); // 'bodyweight' | 'standard' | 'reverse' | 'tensets' | 'legacy:<key>'
    const format_id = legacyId.startsWith("legacy:") ? ensureFormat(legacyId.slice(7)).id : legacyId;
    return { ...ex, format_id };
  });

  // 2) workouts.bench_variant -> workouts.format_overrides
  const workouts = (account.workouts || []).map((w) => {
    const overrides = { ...(w.format_overrides || {}) };
    const key = w.bench_variant === "reverse" ? "bench_reverse" : w.bench_variant === "threes" ? "bench_threes" : null;
    if (key && !Object.keys(overrides).length) {
      for (const id of w.exerciseIds || []) {
        const ex = exercises.find((e) => e.id === id);
        if (ex && isBenchExercise(ex) && !ex.bodyweight && !ex.same_weight) {
          overrides[id] = ensureFormat(key).id;
        }
      }
    }
    return { ...w, format_overrides: overrides };
  });

  // 3) profile.settings: pin the big 3 and mark existing users as onboarded
  const profile = account.profile ? { ...account.profile } : { id: userId };
  const settings = { ...(profile.settings || {}) };
  settings.big3 = { ...(settings.big3 || {}) };
  for (const lift of BIG3) {
    if (!settings.big3[lift.key]) {
      const ex = findBig3Exercise(lift.key, exercises, {});
      if (ex) settings.big3[lift.key] = ex.id;
    }
  }
  if (!settings.onboardedAt && exercises.length > 0) settings.onboardedAt = now;
  profile.settings = settings;

  return { ...account, formats, exercises, workouts, profile };
};
