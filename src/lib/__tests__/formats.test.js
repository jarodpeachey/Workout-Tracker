import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { getPlanFor, buildPlan, findFormat, validateFormat, summarizeFormat, roundTo, BUILT_IN_FORMATS, getVariationIds, parseRepTarget } from "../formats.js";
import { migrateAccount } from "../accountMigration.js";
import { legacyPlan } from "./legacyPlans.js";

// Real-account snapshot from `npm run sandbox:seed` (git-ignored). The seed is
// already migrated; tests that need pre-migration rows strip the new columns.
const seedPath = path.resolve(__dirname, "../../sandbox/seed.local.json");
const seed = fs.existsSync(seedPath) ? JSON.parse(fs.readFileSync(seedPath, "utf8")) : null;

const comparable = (plan) =>
  plan.map((s) => ({
    reps: s.reps ?? null,
    weight: s.weight === null || s.weight === undefined || Number.isNaN(s.weight) ? null : Number(s.weight),
  }));

// Intended change: a rep target that is a number or range ("4-6 reps") now fills
// working sets that had no reps (production showed it as a note instead)
const withTarget = (ex, rows) => rows.map((r) => (r.reps === null && parseRepTarget(ex?.set_notes) ? { ...r, reps: parseRepTarget(ex.set_notes) } : r));

const unmigrate = (seed) => ({
  user_id: seed.user.id,
  profile: { ...seed.tables.profiles[0], settings: undefined },
  // Personal tweaks made after the migration (Advanced tab, warm-up count) aren't
  // part of the legacy data this checks, so they're left out
  exercises: seed.tables.exercises.map(({ format_id, set_overrides, warmup_sets, ...rest }) => rest),
  workouts: seed.tables.workouts.map(({ format_overrides, ...rest }) => rest),
  formats: [],
});

describe("built-in formats match the legacy calculators", () => {
  const ex = { id: "x", name: "Test Lift", oneRM: 315, sixRM: 245, threeRM: 275, same_weight_value: 100 };
  const cases = [
    ["reverse", { ...ex, type: "reverse" }],
    ["tensets", { ...ex, type: "tensets" }],
    ["tensetslight", { ...ex, type: "tensetslight" }],
    ["topset", { ...ex, type: "topset" }],
    ["same weight", { ...ex, same_weight: true }],
    ["bodyweight", { ...ex, bodyweight: true }],
  ];
  for (const [label, exercise] of cases) {
    for (const deload of [false, true]) {
      it(`${label}${deload ? " (deload)" : ""}`, () => {
        const { plan } = getPlanFor(exercise, { deload });
        expect(comparable(plan)).toEqual(comparable(legacyPlan(exercise, null, { deload })));
      });
    }
  }

  it("bench variants and 1RM test days", () => {
    const bench = { ...ex, name: "Bench Press", type: "tensets" };
    for (const workout of [
      { bench_variant: "reverse" },
      { bench_variant: "threes" },
      { bench_variant: "upf" },
      { bench_variant: "threes", is_1rm: true },
      { is_1rm: true },
    ]) {
      expect(comparable(getPlanFor(bench, { workout }).plan)).toEqual(comparable(legacyPlan(bench, workout)));
    }
  });
});

describe.skipIf(!seed)("real account: every exercise in every workout is unchanged", () => {
  const raw = unmigrate(seed || { user: {}, tables: { profiles: [{}], exercises: [], workouts: [] } });
  const migrated = migrateAccount(raw);

  it("migration creates the custom squat and bench formats", () => {
    const names = migrated.formats.map((f) => f.name).sort();
    expect(names).toEqual(["Bench 3x3-5", "Bench 3x6-8", "Top Set + Back-Off Sets"]);
    const squat = migrated.exercises.find((e) => e.name === "Squat");
    expect(migrated.formats.find((f) => f.id === squat.format_id)?.name).toBe("Top Set + Back-Off Sets");
  });

  it("bench variants become per-workout overrides", () => {
    const bench = migrated.exercises.find((e) => e.name === "Bench Press");
    const byName = Object.fromEntries(migrated.workouts.map((w) => [w.name, w]));
    const overrideName = (w) => migrated.formats.find((f) => f.id === w.format_overrides[bench.id])?.name;
    expect(overrideName(byName.Monday)).toBe("Bench 3x6-8");
    expect(overrideName(byName.Friday)).toBe("Bench 3x3-5");
    expect(byName.Push.format_overrides[bench.id]).toBeUndefined();
  });

  it("is idempotent", () => {
    const again = migrateAccount(migrated);
    expect(again.formats).toHaveLength(migrated.formats.length);
    expect(again.exercises.map((e) => e.format_id)).toEqual(migrated.exercises.map((e) => e.format_id));
  });

  for (const deload of [false, true]) {
    it(`plans match production${deload ? " on deload days" : ""} — before and after migration`, () => {
      let checked = 0;
      for (const workout of raw.workouts) {
        const migratedWorkout = migrated.workouts.find((w) => w.id === workout.id);
        for (const id of workout.exerciseIds || []) {
          const before = raw.exercises.find((e) => e.id === id);
          if (!before) continue; // workout references a deleted exercise
          // Intended change: on an old whole-workout 1RM day, a same-weight lift with a
          // 1RM saved is now tested too (production skipped it). See canTestOneRM.
          if ((workout.is_1rm || workout.is1rm) && before.same_weight && Number(before.oneRM) > 0) continue;
          const after = migrated.exercises.find((e) => e.id === id);
          const expected = withTarget(before, comparable(legacyPlan(before, workout, { deload })));
          const unmigratedPlan = getPlanFor(before, { workout, deload }).plan;
          const migratedPlan = getPlanFor(after, { workout: migratedWorkout, customFormats: migrated.formats, deload }).plan;
          expect(comparable(unmigratedPlan), `${workout.name} / ${before.name} (unmigrated)`).toEqual(expected);
          expect(comparable(migratedPlan), `${workout.name} / ${before.name} (migrated)`).toEqual(expected);
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(50);
    });
  }

  it("each exercise on its own (no workout) is unchanged", () => {
    for (const before of raw.exercises) {
      const after = migrated.exercises.find((e) => e.id === before.id);
      expect(comparable(getPlanFor(after, { customFormats: migrated.formats }).plan), before.name).toEqual(
        withTarget(before, comparable(legacyPlan(before, null)))
      );
    }
  });
});

describe("custom formats", () => {
  it("validates input", () => {
    expect(validateFormat({ name: "", basis: "oneRM", sets: [{ reps: 5, pct: 80 }] })).toMatch(/name/);
    expect(validateFormat({ name: "X", basis: "oneRM", sets: [] })).toMatch(/at least one/);
    expect(validateFormat({ name: "X", basis: "oneRM", sets: [{ reps: "abc", pct: 80 }] })).toMatch(/reps/);
    expect(validateFormat({ name: "X", basis: "oneRM", sets: [{ reps: 5, pct: 0 }] })).toMatch(/percentage/);
    expect(validateFormat({ name: "X", basis: "oneRM", sets: [{ reps: "8-10", pct: 75 }, { reps: "5+", pct: 85 }] })).toBeNull();
  });

  it("parses JSON-string rows from the database", () => {
    const row = { id: 7, name: "Mine", basis: "threeRM", sets: JSON.stringify([{ reps: 3, pct: 100, kind: "top" }]), progression: "{}" };
    const f = findFormat("7", [row]);
    expect(f.sets).toHaveLength(1);
    expect(buildPlan(f, { threeRM: 200 })[0].weight).toBe(200);
  });

  it("rounds to kg plates", () => {
    expect(roundTo(101.2, 2.5)).toBe(100);
    expect(roundTo(102, 2.5)).toBe(102.5);
  });

  it("summarizes", () => {
    const topset = findFormat("legacy:topset");
    expect(summarizeFormat(topset)).toBe("3 warm-ups · 1x3 @ 90% · 2x6 @ 82% · 1x8-10 @ 75%");
    expect(summarizeFormat(BUILT_IN_FORMATS.find((f) => f.id === "standard"))).toBe("3 sets");
  });
});

describe("variations on existing accounts", () => {

  const ex = { id: "b", name: "Bench Press", format_id: "tensets" };
  const workouts = [
    { id: "w1", exerciseIds: ["b"], format_overrides: {} },
    { id: "w2", exerciseIds: ["b"], format_overrides: { b: "legacy:bench_threes" } },
    { id: "w3", exerciseIds: ["b"], format_overrides: { b: "test:1rm" } },
  ];
  it("no saved list: the formats its workouts use are its variations", () => {
    expect(getVariationIds(ex, workouts)).toEqual(["legacy:bench_threes"]);
  });
  it("a saved list never hides a format a workout still uses", () => {
    const withList = { ...ex, set_overrides: { _variations: [{ id: "reverse" }] } };
    expect(getVariationIds(withList, workouts)).toEqual(["reverse", "legacy:bench_threes"]);
  });
});

describe("your own copy of a classic format", () => {
  const mine = { id: "u-threes", legacy_key: "bench_threes", name: "Friday Heavy Bench", basis: "threeRM", sets: [{ reps: "3-5", pct: 100, kind: "work" }] };
  it("a classic id shows your copy (so renaming it shows everywhere)", () => {
    expect(findFormat("legacy:bench_threes", [mine]).name).toBe("Friday Heavy Bench");
    expect(findFormat("legacy:bench_threes", []).name).toBe("Bench 3x3-5");
  });
  it("the classic id and your copy count as one variation", () => {
    const ex = { id: "b", name: "Bench Press", format_id: "tensets", set_overrides: { _variations: [{ id: "legacy:bench_threes" }] } };
    const workouts = [{ id: "w", exerciseIds: ["b"], format_overrides: { b: "u-threes" } }];
    expect(getVariationIds(ex, workouts, [mine])).toEqual(["u-threes"]);
  });
});
