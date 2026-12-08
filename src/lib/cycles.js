// Cycles: two or more exercises done back to back, round after round (a
// superset / circuit). A cycle sits in a workout like an exercise (its id is in
// workout.exerciseIds); its "sets" interleave the exercises:
//   round 1: A, B (rest between) ... rest after the round ... round 2: A, B ...
// Each exercise in a cycle has its own weight and reps, for the cycle only
// (straight sets: every round uses the same weight). Stored in public.cycles
// (migration 011).
import { BASES, roundTo, toNumber, parseRepTarget } from "./formats";

export const CYCLE_LIMITS = { members: 8, rounds: 20, restBetween: 600, restAfter: 900 };
export const CYCLE_DEFAULTS = { rounds: 3, rest_between: 0, rest_after: 90 };

const int = (v, min, max, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const parseMembers = (value) => {
  let v = value;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = [];
    }
  }
  return Array.isArray(v) ? v : [];
};

/** A cycles row, cleaned (bad values fall back to defaults). */
export const sanitizeCycle = (row) => {
  if (!row || row.id === null || row.id === undefined) return null;
  const members = parseMembers(row.members)
    .filter((m) => m && typeof m === "object" && m.exercise_id !== null && m.exercise_id !== undefined && m.exercise_id !== "")
    .slice(0, CYCLE_LIMITS.members)
    .map((m) => ({
      exercise_id: String(m.exercise_id),
      weight: toNumber(m.weight) > 0 ? toNumber(m.weight) : null,
      reps: m.reps === null || m.reps === undefined || m.reps === "" ? null : String(m.reps),
    }));
  return {
    ...row,
    id: String(row.id),
    name: String(row.name ?? "").trim() || "Untitled cycle",
    members,
    rounds: int(row.rounds, 1, CYCLE_LIMITS.rounds, CYCLE_DEFAULTS.rounds),
    rest_between: int(row.rest_between, 0, CYCLE_LIMITS.restBetween, CYCLE_DEFAULTS.rest_between),
    rest_after: int(row.rest_after, 0, CYCLE_LIMITS.restAfter, CYCLE_DEFAULTS.rest_after),
  };
};

/**
 * A cycle as a workout entry: looks like an exercise to the day and live views
 * (id, name), with `isCycle` and its members resolved to exercises.
 * Members whose exercise was deleted are left out.
 */
export const cycleEntry = (cycle, exercises = []) => ({
  id: cycle.id,
  name: cycle.name,
  isCycle: true,
  cycle,
  members: cycle.members.map((m) => ({ ...m, exercise: exercises.find((e) => String(e.id) === m.exercise_id) || null })).filter((m) => m.exercise),
});

/** "Lateral Raises + Rear Delt Fly" */
export const cycleSummary = (entry) => entry.members.map((m) => m.exercise.name).join(" + ") || "No exercises yet";

/** A starting weight for an exercise added to a cycle: its working weight, else about a 10-rep weight. */
export const suggestedCycleWeight = (exercise, rounding = 5) => {
  if (!exercise) return null;
  const same = toNumber(exercise.same_weight_value);
  if (same > 0) return same;
  const six = toNumber(exercise.sixRM);
  if (six > 0) return roundTo(six * 0.88, rounding);
  const one = toNumber(exercise.oneRM);
  if (one > 0) return roundTo(one * 0.75, rounding);
  return null;
};

/** Rest after set `i` of a cycle plan: between exercises, or after the round. */
const restFor = (cycle, memberIndex, memberCount) => (memberIndex === memberCount - 1 ? cycle.rest_after : cycle.rest_between);

/**
 * The plan item for a cycle, in the same shape as getPlanFor's, so the day and
 * live views treat it like an exercise. Each set carries the exercise it's for
 * (`member`, `memberExercise`), its round, and its own rest (`restSeconds`).
 */
export const getCyclePlan = (entry, { rounding = 5, deload = false, deloadPct = 25 } = {}) => {
  const { cycle, members } = entry;
  const factor = deload ? 1 - (Number(deloadPct) || 0) / 100 : 1;
  const plan = [];
  for (let r = 1; r <= cycle.rounds; r++) {
    members.forEach((m, k) => {
      const w = toNumber(m.weight);
      plan.push({
        reps: m.reps ? parseRepTarget(m.reps) || m.reps : null,
        weight: w > 0 ? roundTo(w * factor, rounding) : null,
        pct: null,
        kind: "work",
        notes: "",
        member: m.exercise.name,
        memberId: String(m.exercise.id),
        memberExercise: m.exercise,
        round: r,
        rounds: cycle.rounds,
        restSeconds: restFor(cycle, k, members.length),
      });
    });
  }
  const format = { id: `cycle:${cycle.id}`, name: `Cycle · ${cycle.rounds} round${cycle.rounds === 1 ? "" : "s"}`, basis: "none", sets: plan, progression: {}, isCycle: true };
  return {
    format,
    baseFormat: format,
    source: "cycle",
    effective: entry,
    weightOwner: null,
    // Weights are per set (each exercise has its own), so there's no single basis to ask for
    basis: BASES.none,
    basisValue: null,
    plan,
    topSetIndex: -1,
  };
};

/** "Round 2 of 3 · Lateral Raises" for a cycle set, "Set 4" otherwise. */
export const setLabel = (set, i) => (set?.member ? `Round ${set.round} of ${set.rounds} · ${set.member}` : `Set ${i + 1}`);

/** Total rest seconds in a cycle plan (for time estimates). */
export const cycleRestSeconds = (plan) => plan.slice(0, -1).reduce((sum, s) => sum + (Number(s.restSeconds) || 0), 0);
