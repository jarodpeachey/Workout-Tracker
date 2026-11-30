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

const TABLES = ["profiles", "exercises", "workouts", "schedules", "formats", "lift_history", "subscriptions", "workout_sessions"];

const uuid = () =>
  globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `sbx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const clone = (v) => JSON.parse(JSON.stringify(v));

const emptyDb = () => ({ users: [], currentUserId: null, tables: Object.fromEntries(TABLES.map((t) => [t, []])) });

const buildSeedDb = () => {
  const db = emptyDb();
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
      for (const t of TABLES) db.tables[t] = db.tables[t] || [];
      return db;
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
    if (!rows) return { data: null, error: { message: `relation "${this.table}" does not exist`, code: "42P01" }, status: 404 };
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
          const row = { id: uuid(), created_at: now, ...clone(input) };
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
