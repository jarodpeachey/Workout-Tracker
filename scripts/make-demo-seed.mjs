// Builds src/sandbox/demoSeed.json: a FICTIONAL demo account for marketing
// screenshots (`npm run dev:demo`). No real user data. Dates are relative to
// the day you run it, so re-run before taking new screenshots.
//
//   node scripts/make-demo-seed.mjs
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../src/sandbox/demoSeed.json");

const USER = "00000000-0000-4000-8000-000000000de0";
const now = new Date();
now.setHours(10, 0, 0, 0);
const iso = (d) => new Date(d).toISOString();
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n) => {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return d;
};
let seq = 0;
const id = (p) => `${p}-${String(++seq).padStart(4, "0")}-demo`;

// --- exercises --------------------------------------------------------------
// Simple formats only: Pyramid (from a 1RM) for the Big 3, Reverse Pyramid for the
// heavy accessories, Standard 3 Sets with a rep target for the rest.
// [name, category, equipment, format, basis values {oneRM, sixRM, weight}, start values, rest, rep target]
const EX = [
  ["Bench Press", "Chest", "Barbell", "pyramid", { oneRM: 245 }, { oneRM: 205 }, "heavy"],
  ["Squat", "Legs", "Barbell", "pyramid", { oneRM: 335 }, { oneRM: 285 }, "heavy"],
  ["Deadlift", "Back", "Barbell", "pyramid", { oneRM: 405 }, { oneRM: 355 }, "heavy"],
  ["Overhead Press", "Shoulders", "Barbell", "reverse", { sixRM: 125 }, { sixRM: 110 }, "medium"],
  ["Barbell Row", "Back", "Barbell", "reverse", { sixRM: 195 }, { sixRM: 170 }, "medium"],
  ["Romanian Deadlift", "Legs", "Barbell", "standard", { weight: 205 }, { weight: 175 }, "medium", "8-10"],
  ["Incline Dumbbell Press", "Chest", "Dumbbell", "standard", { weight: 65 }, { weight: 55 }, "light", "8-12"],
  ["Leg Press", "Legs", "Machine", "standard", { weight: 360 }, { weight: 290 }, "light", "10-12"],
  ["Pull-ups", "Back", "Bodyweight", "bodyweight", {}, {}, "light"],
  ["Lateral Raise", "Shoulders", "Dumbbell", "standard", { weight: 25 }, { weight: 20 }, "light", "12-15"],
  ["Barbell Curl", "Biceps", "Barbell", "standard", { weight: 65 }, { weight: 55 }, "light", "8-12"],
  ["Hammer Curl", "Biceps", "Dumbbell", "standard", { weight: 35 }, { weight: 30 }, "light", "10-12"],
  ["Tricep Pushdown", "Triceps", "Cable", "standard", { weight: 60 }, { weight: 50 }, "light", "10-12"],
  ["Skullcrushers", "Triceps", "Barbell", "standard", { weight: 60 }, { weight: 50 }, "light", "8-12"],
  ["Hanging Leg Raise", "Core", "Bodyweight", "bodyweight", {}, {}, "light"],
];
const created = iso(daysAgo(90));
const exercises = EX.map(([name, category, equipment, format, cur, start, rest, reps]) => ({
  id: id("ex"),
  user_id: USER,
  name,
  type: format,
  format_id: format,
  category,
  equipment,
  rest_timer: rest,
  metadata: {},
  set_overrides: {},
  oneRM: cur.oneRM ?? null,
  sixRM: cur.sixRM ?? null,
  threeRM: null,
  starting_onerm: start.oneRM ?? null,
  starting_sixrm: start.sixRM ?? null,
  starting_threerm: null,
  bodyweight: format === "bodyweight",
  same_weight: false,
  same_weight_value: cur.weight ?? null,
  starting_weight: start.weight ?? null,
  set_notes: format === "bodyweight" ? "3 x max reps" : reps || null,
  created_at: created,
  updated_at: iso(daysAgo(3)),
}));
const ex = (name) => exercises.find((e) => e.name === name).id;

// --- workouts ---------------------------------------------------------------
const W = [
  ["Push", ["Bench Press", "Incline Dumbbell Press", "Lateral Raise", "Tricep Pushdown"]],
  ["Legs", ["Squat", "Romanian Deadlift", "Leg Press", "Hanging Leg Raise"]],
  ["Pull", ["Deadlift", "Barbell Row", "Pull-ups", "Barbell Curl"]],
  ["Upper", ["Overhead Press", "Bench Press", "Hammer Curl", "Skullcrushers"]],
];
const workouts = W.map(([name, names]) => ({
  id: id("wk"),
  user_id: USER,
  name,
  description: null,
  metadata: {},
  exerciseIds: names.map(ex),
  is1rm: false,
  is_1rm: false,
  bench_variant: "upf",
  format_overrides: {},
  created_at: created,
  updated_at: created,
}));

// --- schedule: Mon Push, Tue Legs, Thu Pull, Sat Upper ------------------------
const PLAN = { 1: 0, 2: 1, 4: 2, 6: 3 };
const MISSED = new Set([4 * 7 + 2, 9 * 7 + 4]); // a couple of honest misses
const schedules = [];
const sessions = [];
const SETS = { pyramid: [2, 4], reverse: [2, 3], standard: [0, 3], bodyweight: [0, 3] }; // [warm-ups, working]
for (let n = 84; n >= -14; n--) {
  const d = daysAgo(n);
  const w = PLAN[d.getDay()];
  if (w === undefined) continue;
  const k = key(d);
  const past = n > 0;
  const missed = MISSED.has(n);
  const done = past && !missed;
  schedules.push({
    id: k,
    user_id: USER,
    workout_id: workouts[w].id,
    date: k,
    completed: done,
    completed_at: done ? iso(new Date(`${k}T18:30:00`)) : null,
    deload: n <= 8 * 7 + 6 && n >= 8 * 7, // one deload week
    created_at: created,
    updated_at: created,
  });
  if (done && n <= 42) {
    sessions.push({
      id: `${USER}_${k}`,
      user_id: USER,
      workout_id: workouts[w].id,
      date: iso(new Date(`${k}T12:00:00`)),
      performed: workouts[w].exerciseIds.map((eid) => {
        const e = exercises.find((x) => x.id === eid);
        const [wu, work] = SETS[e.format_id] || [2, 3];
        return {
          exercise_id: eid,
          name: e.name,
          format: e.format_id,
          sets: [...Array(wu).fill("warmup"), ...Array(work).fill("work")].map((kind) => ({ kind, done: true })),
        };
      }),
    });
  }
}

// --- 1RM history: steady progress, logged on the days it happened -----------
const lift_history = [];
for (const e of exercises) {
  for (const [field, curKey, startKey] of [["oneRM", "oneRM", "starting_onerm"], ["sixRM", "sixRM", "starting_sixrm"], ["weight", "same_weight_value", "starting_weight"]]) {
    const start = e[startKey];
    const cur = e[curKey];
    if (!start || !cur) continue;
    const steps = field === "oneRM" ? 6 : 3;
    for (let i = 0; i <= steps; i++) {
      const v = Math.round((start + ((cur - start) * i) / steps) / 5) * 5 || start;
      lift_history.push({ id: id("lh"), user_id: USER, exercise_id: e.id, field, value: i === steps ? cur : v, recorded_at: iso(daysAgo(84 - Math.round((81 * i) / steps))) });
    }
  }
}

const seed = {
  generated_at: iso(now),
  user: { id: USER, email: "demo@project1000.app", created_at: created },
  tables: {
    profiles: [
      {
        id: USER,
        created_at: created,
        updated_at: created,
        timezone: "America/New_York",
        lift_total: 245 + 335 + 405,
        settings: { big3: { bench: ex("Bench Press"), squat: ex("Squat"), deadlift: ex("Deadlift") }, onboardedAt: created },
      },
    ],
    exercises,
    workouts,
    schedules,
    formats: [],
    lift_history,
    subscriptions: [{ user_id: USER, status: "lifetime", trial_ends_at: null, current_period_end: null, cancel_at_period_end: false, stripe_customer_id: null, stripe_subscription_id: null, price_id: null, updated_at: created }],
    workout_sessions: sessions,
  },
};
fs.writeFileSync(out, JSON.stringify(seed, null, 1));
console.log(`demo seed: ${exercises.length} exercises, ${workouts.length} workouts, ${schedules.length} days, ${sessions.length} sessions, ${lift_history.length} history rows -> ${path.relative(process.cwd(), out)}`);
