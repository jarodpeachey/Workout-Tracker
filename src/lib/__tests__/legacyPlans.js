// Frozen copy of the plan logic from master (WorkoutContext + DailyCalendar)
// before the format engine. Tests compare the new engine against this.

const r5 = (v) => Math.round(v / 5) * 5;

const reverse = (rm) => [
  // Intended change: back-offs at 87 / 77% (were 90 / 80%)
  [5, 0.3], [5, 0.4], [5, 0.5], ["6-8", 1.0], ["8-10", 0.87], ["10-12", 0.77],
].map(([reps, p]) => ({ reps, weight: r5(parseFloat(rm) * p) }));

const tensets = (rm) => [
  [10, 0.33], [10, 0.56], [5, 0.79], [3, 0.86], [1, 0.91], [1, 0.96], [1, 0.91], [1, 0.91], [3, 0.86], [5, 0.79],
].map(([reps, p]) => ({ reps, weight: r5(parseFloat(rm) * p) }));

const tensetsLight = (rm) => [
  [10, 0.05], [10, 0.1], [5, 0.33], [3, 0.6], [1, 0.85], [1, 0.96], [1, 0.85], [1, 0.85], [3, 0.6], [5, 0.33],
].map(([reps, p]) => ({ reps, weight: r5(parseFloat(rm) * p) }));

const topset = (rm) => [
  [10, 0.33], [10, 0.56], [5, 0.79], [3, 0.9], [6, 0.82], [6, 0.82], ["8-10", 0.75],
].map(([reps, p]) => ({ reps, weight: r5(parseFloat(rm) * p) }));

const benchReverse = (rm) => [
  [5, 0.3], [5, 0.5], [3, 0.7], ["6-8", 1.0], ["6-8", 1.0], ["6-8", 1.0],
].map(([reps, p]) => ({ reps, weight: r5(parseFloat(rm) * p) }));

const benchThrees = (rm) => [
  [5, 0.4], [3, 0.6], [1, 0.8], ["3-5", 1.0], ["3-5", 1.0], ["3-5", 1.0],
].map(([reps, p]) => ({ reps, weight: r5(parseFloat(rm) * p) }));

const oneRMTest = (rm) => [
  [10, 0.2], [10, 0.5], [5, 0.58], [1, 0.79], [1, 0.88], [1, 0.95], [1, 1.05],
].map(([reps, p]) => ({ reps, weight: r5(parseFloat(rm) * p) }));

const isBench = (ex) => !!ex?.name?.toLowerCase().includes("bench press");

const benchVariant = (ex, workout) => {
  if (!isBench(ex) || ex.bodyweight || ex.same_weight || workout?.is_1rm) return null;
  const v = workout?.bench_variant;
  return v === "reverse" || v === "threes" ? v : null;
};

/**
 * DailyCalendar.getExerciseDetails() from master, minus React.
 * Warm-ups are no longer part of plans (except a 1RM test's ramp), so by
 * default the leading warm-ups are dropped; pass `warmups: true` for the original.
 */
export const legacyPlan = (ex, workout, { deload = false, warmups = false } = {}) => {
  let plan;
  let wu = 0;
  if (ex.bodyweight) plan = [0, 1, 2].map(() => ({ weight: null, reps: null }));
  else if (ex.same_weight) plan = [0, 1, 2].map(() => ({ weight: ex.same_weight_value, reps: null }));
  else if (workout?.is_1rm) plan = oneRMTest(ex.oneRM);
  else if (benchVariant(ex, workout) === "reverse") (plan = benchReverse(ex.sixRM)), (wu = 3);
  else if (benchVariant(ex, workout) === "threes") (plan = benchThrees(ex.threeRM)), (wu = 3);
  else if (ex.type === "reverse") (plan = reverse(ex.sixRM)), (wu = 3);
  else if (ex.type === "tensetslight") (plan = tensetsLight(ex.oneRM)), (wu = 2);
  else if (ex.type === "topset") (plan = topset(ex.oneRM)), (wu = 3);
  else (plan = tensets(ex.oneRM)), (wu = 2);
  if (!warmups) plan = plan.slice(wu);
  if (deload && !ex.bodyweight) plan = plan.map((s) => ({ ...s, weight: r5(s.weight * 0.75) }));
  return plan;
};
