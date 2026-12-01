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
// [name, category, format, basis values {oneRM, sixRM, weight}, start values, rest]
const EX = [
  ["Bench Press", "Chest", "tensets", { oneRM: 245 }, { oneRM: 205 }, "heavy"],
  ["Squat", "Legs", "tensets", { oneRM: 335 }, { oneRM: 285 }, "heavy"],
  ["Deadlift", "Back", "tensets", { oneRM: 405 }, { oneRM: 355 }, "heavy"],
  ["Overhead Press", "Shoulders", "reverse", { oneRM: 150, sixRM: 125 }, { oneRM: 130, sixRM: 110 }, "medium"],
  ["Barbell Row", "Back", "reverse", { oneRM: 235, sixRM: 195 }, { oneRM: 205, sixRM: 170 }, "medium"],
  ["Romanian Deadlift", "Legs", "reverse", { sixRM: 245 }, { sixRM: 205 }, "medium"],
  ["Incline Dumbbell Press", "Chest", "reverse", { sixRM: 75 }, { sixRM: 60 }, "light"],
  ["Leg Press", "Legs", "reverse", { sixRM: 450 }, { sixRM: 360 }, "light"],
  ["Pull-ups", "Back", "bodyweight", {}, {}, "light"],
  ["Lateral Raise", "Shoulders", "reverse", { sixRM: 25 }, { sixRM: 20 }, "light"],
  ["Barbell Curl", "Biceps", "reverse", { sixRM: 85 }, { sixRM: 70 }, "light"],
  ["Hammer Curl", "Biceps", "reverse", { sixRM: 40 }, { sixRM: 32.5 }, "light"],
  ["Tricep Pushdown", "Triceps", "reverse", { sixRM: 80 }, { sixRM: 65 }, "light"],
  ["Skullcrushers", "Triceps", "reverse", { sixRM: 75 }, { sixRM: 60 }, "light"],
  ["Hanging Leg Raise", "Core", "bodyweight", {}, {}, "light"],
];
const created = iso(daysAgo(90));
const exercises = EX.map(([name, category, format, cur, start, rest]) => ({
  id: id("ex"),
  user_id: USER,
  name,
  type: format,
  format_id: format,
  category,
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
  same_weight_value: null,
  starting_weight: null,
  set_notes: format === "bodyweight" ? "3 x max reps" : null,
  created_at: created,
  updated_at: iso(daysAgo(3)),
}));
const ex = (name) => exercises.find((e) => e.name === name).id;

// --- workouts ---------------------------------------------------------------
const W = [
  ["Upper A", ["Bench Press", "Barbell Row", "Incline Dumbbell Press", "Lateral Raise", "Barbell Curl", "Tricep Pushdown"]],
  ["Lower A", ["Squat", "Romanian Deadlift", "Leg Press", "Hanging Leg Raise"]],
  ["Upper B", ["Overhead Press", "Pull-ups", "Bench Press", "Hammer Curl", "Skullcrushers"]],
  ["Lower B", ["Deadlift", "Squat", "Leg Press", "Hanging Leg Raise"]],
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

// --- schedule: Mon Upper A, Tue Lower A, Thu Upper B, Sat Lower B ------------
const PLAN = { 1: 0, 2: 1, 4: 2, 6: 3 };
const MISSED = new Set([4 * 7 + 2, 9 * 7 + 4]); // a couple of honest misses
const schedules = [];
const sessions = [];
const SETS = { tensets: [3, 7], reverse: [2, 4], bodyweight: [0, 3] }; // [warm-ups, working]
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
  for (const field of ["oneRM", "sixRM"]) {
    const start = e[`starting_${field.toLowerCase()}`];
    const cur = e[field];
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
