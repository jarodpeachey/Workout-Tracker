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
