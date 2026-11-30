// Seed sandbox mode with a READ-ONLY copy of one account.
//
//   npm run sandbox:seed -- you@example.com
//
// Reads (SELECT only) the account's rows with the service role key from
// .env.local, applies the same backfill as supabase/migrations/001 in memory,
// and writes src/sandbox/seed.local.json (git-ignored). Nothing is written to
// Supabase.

import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";
import { migrateAccount } from "../src/lib/accountMigration.js";

const email = process.argv[2];
if (!email) {
  console.error("Usage: npm run sandbox:seed -- <email>");
  process.exit(1);
}

const root = process.cwd();
const env = {};
for (const file of [".env", ".env.local"]) {
  try {
    for (const line of fs.readFileSync(path.join(root, file), "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* optional */
  }
}
const url = env.VITE_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Need VITE_SUPABASE_URL (.env) and SUPABASE_SERVICE_ROLE_KEY (.env.local).");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

let user = null;
for (let page = 1; page < 50 && !user; page++) {
  const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
  if (error) throw error;
  user = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (data.users.length < 200) break;
}
if (!user) {
  console.error(`No user with email ${email}`);
  process.exit(1);
}

const read = async (table, col = "user_id", optional = false) => {
  const { data, error } = await sb.from(table).select("*").eq(col, user.id);
  if (error) {
    if (optional) return [];
    throw new Error(`${table}: ${error.message}`);
  }
  return data;
};

const [profiles, exercises, workouts, schedules] = await Promise.all([
  read("profiles", "id"),
  read("exercises"),
  read("workouts"),
  read("schedules"),
]);
// Tables that only exist after the migration
const [formats, liftHistory, subscriptions, sessions] = await Promise.all([
  read("formats", "user_id", true),
  read("lift_history", "user_id", true),
  read("subscriptions", "user_id", true),
  read("workout_sessions", "user_id", true),
]);

const migrated = migrateAccount({ user_id: user.id, profile: profiles[0], exercises, workouts, formats });

// Mirror migration 002: schedules get an explicit `date` column.
const schedulesMigrated = schedules.map((s) => ({ ...s, date: s.date || s.id }));

// Seed starting values + an initial history point per tracked field (what the migration's backfill does).
const TRACKED = [["oneRM", "oneRM"], ["sixRM", "sixRM"], ["threeRM", "threeRM"], ["same_weight_value", "weight"]];
const history = liftHistory.length
  ? liftHistory
  : migrated.exercises.flatMap((ex) =>
      TRACKED.filter(([col]) => ex[col] !== null && ex[col] !== undefined).flatMap(([col, field]) => {
        const startCol = { oneRM: "starting_onerm", sixRM: "starting_sixrm" }[col];
        const start = startCol ? ex[startCol] : null;
        const points = [];
        if (start !== null && start !== undefined && Number(start) !== Number(ex[col])) {
          points.push({ id: `${ex.id}-${field}-start`, user_id: user.id, exercise_id: ex.id, field, value: Number(start), recorded_at: ex.created_at });
        }
        points.push({ id: `${ex.id}-${field}-now`, user_id: user.id, exercise_id: ex.id, field, value: Number(ex[col]), recorded_at: ex.updated_at || ex.created_at });
        return points;
      })
    );

const seed = {
  generated_at: new Date().toISOString(),
  user: { id: user.id, email: user.email, created_at: user.created_at },
  tables: {
    profiles: [migrated.profile],
    exercises: migrated.exercises,
    workouts: migrated.workouts,
    schedules: schedulesMigrated,
    formats: migrated.formats,
    lift_history: history,
    // The owner account gets comped access (see migration 001, "owner comp").
    subscriptions: subscriptions.length ? subscriptions : [{ user_id: user.id, status: "lifetime" }],
    workout_sessions: sessions,
  },
};

const out = path.join(root, "src", "sandbox", "seed.local.json");
fs.writeFileSync(out, JSON.stringify(seed, null, 2));
console.log(`Wrote ${path.relative(root, out)}`);
console.log(
  `  ${seed.tables.exercises.length} exercises, ${seed.tables.workouts.length} workouts, ${seed.tables.schedules.length} schedule days, ` +
    `${seed.tables.formats.length} custom formats (${seed.tables.formats.map((f) => f.name).join(", ")})`
);
