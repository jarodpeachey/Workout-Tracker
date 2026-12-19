// Sandbox mode: an in-browser stand-in for the Supabase client.
//
// Enabled with VITE_SANDBOX=true (`npm run dev:sandbox`). Data is seeded from
// src/sandbox/seed.local.json (created by `npm run sandbox:seed -- <email>`,
// git-ignored) and every write stays in this browser's localStorage, so the
// real database is never touched. It implements just the subset of the
// supabase-js query builder this app uses, plus the DB triggers from the
// migration (starting values + lift history) so behaviour matches production.

// Resolved by vite.config.js: the real seed in sandbox/test builds, {} otherwise.
import seedData from "@sandbox-seed";

const STORAGE_KEY = "p1k-sandbox-db-v1";


const seedFile = seedData?.user ? seedData : null;

// Column defaults from the migrated schema, so inserted rows look like Postgres's
const DEFAULTS = {
  profiles: () => ({ settings: {}, lift_total: 0 }),
  exercises: () => ({
    bodyweight: false,
    same_weight: false,
    set_overrides: {},
    rest_timer: null,
    format_id: null,
    category: null,
    starting_threerm: null,
    starting_weight: null,
    warmup_sets: null,
  }),
  workouts: () => ({ format_overrides: {}, is_1rm: false, bench_variant: "upf" }),
  schedules: () => ({ completed: false, deload: false, completed_at: null }),
  formats: () => ({ progression: {} }),
};

const TABLES = ["profiles", "exercises", "workouts", "schedules", "formats", "lift_history", "subscriptions", "workout_sessions", "app_theme", "app_admins", "cycles"];

const uuid = () =>
  globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `sbx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const clone = (v) => JSON.parse(JSON.stringify(v));

const emptyDb = () => ({ users: [], currentUserId: null, tables: Object.fromEntries(TABLES.map((t) => [t, []])) });

const seedVersion = seedFile?.generated_at || null;

const buildSeedDb = () => {
  const db = emptyDb();
  db.seedVersion = seedVersion;
  if (seedFile?.user) {
    db.users.push(seedFile.user);
    db.currentUserId = seedFile.user.id;
    for (const t of TABLES) db.tables[t] = clone(seedFile.tables?.[t] || []);
  }
  return db;
};

const loadDb = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const db = JSON.parse(raw);
      // A re-seeded account replaces the old local copy automatically
      if (db.seedVersion === seedVersion) {
        for (const t of TABLES) db.tables[t] = db.tables[t] || [];
        return db;
      }
    }
  } catch {
    /* storage unavailable */
  }
  return buildSeedDb();
};

let db = loadDb();
const save = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* storage unavailable: keep in memory */
  }
};

export const resetSandbox = () => {
  db = buildSeedDb();
  save();
};

// ---------------------------------------------------------------------------
// Legacy-schema simulation (tests): behave like a database where the
// migrations haven't run, with the same errors PostgREST/Postgres return.
// ---------------------------------------------------------------------------
let schema = { missingTables: [], missingColumns: {}, noUserDateConstraint: false };

/** e.g. simulateLegacySchema() = the production schema before migrations 001/002. */
/**
 * on = true      -> production before any migration
 * on = "pre004"  -> migrations 001-003 applied, 004 not yet (no warmup_sets
 *                   column, rest_timer may not be "medium")
 * on = "pre005"  -> 001-004 applied, 005 not yet (no insert/update policies
 *                   on lift_history: inserts are refused, updates match 0 rows)
 * on = "pre013"  -> 001-012 applied, 013 not yet (variation weights aren't logged)
 * on = false     -> fully migrated
 */
export const simulateLegacySchema = (on = true) => {
  if (on === "pre013") {
    schema = { missingTables: [], missingColumns: {}, noUserDateConstraint: false, noPlanHistory: true };
    return;
  }
  if (on === "pre005") {
    schema = { missingTables: [], missingColumns: {}, noUserDateConstraint: false, noHistoryWrites: true };
    return;
  }
  if (on === "pre004") {
    schema = { missingTables: [], missingColumns: { exercises: ["warmup_sets"] }, noUserDateConstraint: false, noMediumRest: true };
    return;
  }
  schema = on
    ? {
        missingTables: ["formats", "lift_history", "subscriptions"],
        missingColumns: {
          exercises: ["format_id", "category", "rest_timer", "set_overrides", "starting_threerm", "starting_weight", "warmup_sets"],
          workouts: ["format_overrides"],
          profiles: ["settings"],
        },
        noUserDateConstraint: true,
      }
    : { missingTables: [], missingColumns: {}, noUserDateConstraint: false };
};

/** Replace the sandbox contents (tests). */
export const loadSandboxFixture = ({ user, tables }) => {
  db = emptyDb();
  db.seedVersion = seedVersion;
  db.users.push(user);
  db.currentUserId = user.id;
  for (const t of TABLES) db.tables[t] = clone(tables[t] || []);
  save();
};

export const sandboxTable = (name) => clone(db.tables[name] || []);

export const sandboxInfo = () => ({
  seeded: !!seedFile?.user,
  seedEmail: seedFile?.user?.email || null,
  seededAt: seedFile?.generated_at || null,
});

// ---------------------------------------------------------------------------
// Trigger emulation (mirrors supabase/migrations/001_saas_foundation.sql)
// ---------------------------------------------------------------------------
const TRACKED = [
  ["oneRM", "oneRM", "starting_onerm"],
  ["sixRM", "sixRM", "starting_sixrm"],
  ["threeRM", "threeRM", "starting_threerm"],
  ["same_weight_value", "weight", "starting_weight"],
];

const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));

const afterExerciseWrite = (row, prev) => {
  for (const [col, field, startCol] of TRACKED) {
    const value = num(row[col]);
    if (value === null || Number.isNaN(value)) continue;
    if (row[startCol] === null || row[startCol] === undefined) row[startCol] = value;
    if (!prev || num(prev[col]) !== value) {
      db.tables.lift_history.push({
        id: uuid(),
        user_id: row.user_id,
        exercise_id: row.id,
        field,
        value,
        recorded_at: new Date().toISOString(),
      });
    }
  }
  if (schema.noPlanHistory) return;
  // Migration 013: each variation's own weight
  const before = prev?.set_overrides?._vdata || {};
  for (const [id, d] of Object.entries(row.set_overrides?._vdata || {})) {
    const value = num(d?.weight);
    if (!(value > 0) || num(before[id]?.weight) === value) continue;
    db.tables.lift_history.push({ id: uuid(), user_id: row.user_id, exercise_id: row.id, field: `plan:${id}`, value, recorded_at: new Date().toISOString() });
  }
};

// ---------------------------------------------------------------------------
// Query builder
// ---------------------------------------------------------------------------
class Query {
  constructor(table) {
    this.table = table;
    this.op = "select";
    this.filters = [];
    this.payload = null;
    this.single_ = false;
    this.maybe_ = false;
    this.order_ = null;
    this.limit_ = null;
    this.conflict = ["id"];
  }
  select() {
    return this;
  }
  insert(rows) {
    this.op = "insert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }
  upsert(rows, opts = {}) {
    this.op = "upsert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    this.conflict = String(opts.onConflict || "id").split(",").map((s) => s.trim());
    return this;
  }
  update(values) {
    this.op = "update";
    this.payload = values;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(col, val) {
    this.filters.push((r) => String(r[col]) === String(val));
    return this;
  }
  neq(col, val) {
    this.filters.push((r) => String(r[col]) !== String(val));
    return this;
  }
  in(col, vals) {
    const set = new Set((vals || []).map(String));
    this.filters.push((r) => set.has(String(r[col])));
    return this;
  }
  gte(col, val) {
    this.filters.push((r) => r[col] >= val);
    return this;
  }
  lte(col, val) {
    this.filters.push((r) => r[col] <= val);
    return this;
  }
  match(obj) {
    Object.entries(obj).forEach(([k, v]) => this.eq(k, v));
    return this;
  }
  order(col, { ascending = true } = {}) {
    this.order_ = { col, ascending };
    return this;
  }
  limit(n) {
    this.limit_ = n;
    return this;
  }
  single() {
    this.single_ = true;
    return this;
  }
  maybeSingle() {
    this.single_ = true;
    this.maybe_ = true;
    return this;
  }
  then(resolve, reject) {
    return new Promise((res) => setTimeout(res, 15)).then(() => this.exec()).then(resolve, reject);
  }

  exec() {
    const rows = db.tables[this.table];
    if (!rows || schema.missingTables.includes(this.table)) {
      return { data: null, error: { message: `Could not find the table 'public.${this.table}' in the schema cache`, code: "PGRST205" }, status: 404 };
    }
    const missingCols = schema.missingColumns[this.table] || [];
    if (["insert", "upsert", "update"].includes(this.op) && missingCols.length) {
      const written = this.op === "update" ? [this.payload] : this.payload;
      const bad = written.flatMap((p) => Object.keys(p || {})).find((k) => missingCols.includes(k));
      if (bad) return { data: null, error: { message: `Could not find the '${bad}' column of '${this.table}' in the schema cache`, code: "PGRST204" }, status: 400 };
    }
    if (schema.noMediumRest && this.table === "exercises" && ["insert", "upsert", "update"].includes(this.op)) {
      const rows = this.op === "update" ? [this.payload] : this.payload;
      if (rows.some((p) => p?.rest_timer === "medium")) {
        return { data: null, error: { message: 'new row for relation "exercises" violates check constraint "exercises_rest_timer_check"', code: "23514" }, status: 400 };
      }
    }
    if (this.op === "upsert" && schema.noUserDateConstraint && this.table === "schedules" && this.conflict.join(",") === "user_id,date") {
      return { data: null, error: { message: "there is no unique or exclusion constraint matching the ON CONFLICT specification", code: "42P10" }, status: 400 };
    }
    if (schema.noHistoryWrites && this.table === "lift_history") {
      // Row-level security with no insert/update policy (like Postgres): insert errors, update silently matches nothing
      if (this.op === "insert" || this.op === "upsert")
        return { data: null, error: { message: 'new row violates row-level security policy for table "lift_history"', code: "42501" }, status: 403 };
      if (this.op === "update") return { data: this.single_ ? null : [], error: null, status: 200 };
    }
    // Like migration 009's row-level security: only app admins change the app theme
    if (this.table === "app_theme" && this.op !== "select" && !db.tables.app_admins.some((a) => a.user_id === db.currentUserId)) {
      return { data: null, error: { message: 'new row violates row-level security policy for table "app_theme"', code: "42501" }, status: 403 };
    }
    const result = this.execInner(rows);
    if (result.data) {
      // Like Postgres: columns that exist always come back (with their defaults,
      // even on rows seeded before the column was added); legacy databases
      // don't return columns they don't have.
      const shape = (r) => {
        const withDefaults = { ...(DEFAULTS[this.table]?.() || {}), ...r };
        for (const k of Object.keys(withDefaults)) if (withDefaults[k] === undefined) withDefaults[k] = null;
        return missingCols.length ? Object.fromEntries(Object.entries(withDefaults).filter(([k]) => !missingCols.includes(k))) : withDefaults;
      };
      result.data = Array.isArray(result.data) ? result.data.map(shape) : shape(result.data);
    }
    return result;
  }

  execInner(rows) {
    const match = (r) => this.filters.every((f) => f(r));
    let out = [];
    const now = new Date().toISOString();

    if (this.op === "select") {
      out = rows.filter(match);
    } else if (this.op === "insert" || this.op === "upsert") {
      for (const input of this.payload) {
        const existing =
          this.op === "upsert" ? rows.find((r) => this.conflict.every((c) => String(r[c]) === String(input[c]))) : null;
        if (existing) {
          const prev = { ...existing };
          Object.assign(existing, clone(input), { updated_at: now });
          if (this.table === "exercises") afterExerciseWrite(existing, prev);
          out.push(existing);
        } else {
          const row = { id: uuid(), created_at: now, ...(DEFAULTS[this.table]?.() || {}), ...clone(input) };
          if (this.table === "exercises") afterExerciseWrite(row, null);
          rows.push(row);
          out.push(row);
        }
      }
    } else if (this.op === "update") {
      for (const r of rows.filter(match)) {
        const prev = { ...r };
        Object.assign(r, clone(this.payload), { updated_at: now });
        if (this.table === "exercises") afterExerciseWrite(r, prev);
        out.push(r);
      }
    } else if (this.op === "delete") {
      out = rows.filter(match);
      db.tables[this.table] = rows.filter((r) => !match(r));
    }
    if (this.op !== "select") save();

    if (this.order_) {
      const { col, ascending } = this.order_;
      out = [...out].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (ascending ? 1 : -1));
    }
    if (this.limit_) out = out.slice(0, this.limit_);
    out = clone(out);

    if (this.single_) {
      if (out.length === 0) {
        return this.maybe_
          ? { data: null, error: null, status: 200 }
          : { data: null, error: { message: "No rows found", code: "PGRST116" }, status: 406 };
      }
      return { data: out[0], error: null, status: 200 };
    }
    return { data: out, error: null, status: 200 };
  }
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
const listeners = new Set();
const currentUser = () => db.users.find((u) => u.id === db.currentUserId) || null;
const session = () => {
  const user = currentUser();
  return user ? { user, access_token: "sandbox-token" } : null;
};
const emit = (event) => listeners.forEach((cb) => setTimeout(() => cb(event, session()), 0));

const auth = {
  async getUser() {
    return { data: { user: currentUser() }, error: null };
  },
  async getSession() {
    return { data: { session: session() }, error: null };
  },
  onAuthStateChange(cb) {
    listeners.add(cb);
    setTimeout(() => cb(session() ? "SIGNED_IN" : "SIGNED_OUT", session()), 0);
    return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
  },
  async signInWithPassword({ email }) {
    const user = db.users.find((u) => u.email.toLowerCase() === String(email).toLowerCase());
    if (!user) return { data: null, error: { message: "Invalid login credentials" } };
    db.currentUserId = user.id;
    save();
    emit("SIGNED_IN");
    return { data: { user, session: session() }, error: null };
  },
  async signUp({ email }) {
    if (db.users.some((u) => u.email.toLowerCase() === String(email).toLowerCase())) {
      return { data: null, error: { message: "User already registered" } };
    }
    const user = { id: uuid(), email, created_at: new Date().toISOString() };
    db.users.push(user);
    db.currentUserId = user.id; // sandbox skips email confirmation
    save();
    emit("SIGNED_IN");
    return { data: { user, session: session() }, error: null };
  },
  async signOut() {
    db.currentUserId = null;
    save();
    emit("SIGNED_OUT");
    return { error: null };
  },
  async resetPasswordForEmail() {
    return { data: {}, error: null };
  },
  async updateUser() {
    return { data: { user: currentUser() }, error: null };
  },
};

export const createSandboxClient = () => ({
  from: (table) => new Query(table),
  auth,
});
