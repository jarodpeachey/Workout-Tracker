import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from "react";
import toast from "react-hot-toast";
import { supabase, isMissingSchemaError, IS_SANDBOX } from "../utils/supabaseClient";
import { getUserTimezone } from "../utils/timezoneUtils";
import {
  getPlanFor,
  normalizeFormat,
  legacyColumnsFor,
  BASES,
  ONE_RM_TEST_FORMAT,
  isBenchExercise,
  toNumber,
  hasOwnVariations,
  getVariationIds,
  withVariations,
} from "../lib/formats";
import { withDefaults } from "../lib/settings";
import { getBig3Summary, scheduleDateOf } from "../lib/stats";
import { getAccess } from "../lib/billing";
import { byName } from "../lib/sort";
import { resetPurchasesUser } from "../lib/iap";
import { dayWorkout } from "../lib/dayWorkout";
import { lastSetAt, sessionSets } from "../lib/session";
import { timerState, shiftedStart, readTimer, writeTimer } from "../lib/workoutTimer";
import { getDateKey } from "../utils/timezoneUtils";
import { planWeightChanges, readDevicePlanHistory, saveDevicePlanHistory, mergePlanHistory } from "../lib/planHistory";
import { sanitizeCycle, cycleEntry, getCyclePlan } from "../lib/cycles";
import {
  cleanList,
  sanitizeExercise,
  sanitizeWorkout,
  sanitizeSchedule,
  sanitizeFormatRow,
  sanitizeHistory,
  sanitizeProfile,
} from "../lib/sanitize";
import {
  NEW_COLUMNS,
  splitPayload,
  stashPending,
  clearPendingFields,
  applyPending,
  getPending,
  missingColumns,
  columnFromError,
} from "../lib/pendingSync";

// Columns that only exist after migration 004 (rest tiers + warm-up counts)
const MIGRATION_004_COLUMNS = ["warmup_sets"];

const WorkoutContext = createContext();

const NUMERIC_FIELDS = new Set(["oneRM", "sixRM", "threeRM", "same_weight_value"]);
const LOCAL_SETTINGS_KEY = "p1k-settings-fallback";

/**
 * Push changes that were waiting on a migration, field by field, for whichever
 * columns now exist. Anything still unsupported (or rejected) stays pending.
 * missing = { exercises: [...cols], workouts: [...cols] } (null = unknown -> skip)
 */
const syncPending = async (uid, missing) => {
  const pending = getPending(uid);
  let synced = 0;
  for (const table of ["exercises", "workouts"]) {
    if (!missing[table]) continue;
    for (const [id, fields] of Object.entries(pending[table])) {
      const ready = Object.fromEntries(
        Object.entries(fields).filter(([k]) => !missing[table].includes(k) && !(table === "workouts" && k === "bench_variant" && missing[table].includes("format_overrides")))
      );
      if (!Object.keys(ready).length) continue;
      const { error } = await supabase.from(table).update(ready).match({ id, user_id: uid });
      if (!error) {
        clearPendingFields(uid, table, id, Object.keys(ready));
        synced++;
      }
    }
  }
  if (synced) toast.success(`Synced ${synced} change${synced === 1 ? "" : "s"} saved on this device`);
};

/** Error from an upsert whose ON CONFLICT target has no unique constraint (migration 002 not run). */
const isMissingConflictTarget = (error) => !!error && (error.code === "42P10" || /ON CONFLICT/i.test(error.message || ""));

const readLocalSettings = () => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_SETTINGS_KEY) || "null");
  } catch {
    return null;
  }
};

export const WorkoutProvider = ({ children }) => {
  const [authUser, setAuthUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [exercises, setExercises] = useState([]);
  const [workouts, setWorkouts] = useState([]);
  const [schedule, setSchedule] = useState({});
  const [customFormats, setCustomFormats] = useState([]);
  const [cycles, setCycles] = useState([]);
  const [liftHistory, setLiftHistory] = useState([]);
  const [sessions, setSessions] = useState({}); // date -> what was checked off that day (lib/session.js)
  const [subscription, setSubscription] = useState(null);
  const [schemaStatus, setSchemaStatus] = useState({
    formats: true,
    settings: true,
    history: true,
    subscriptions: true,
    exerciseColumns: true,
    workoutColumns: true,
    migration004: true,
    schedulesPerUser: true,
    startedAt: true, // schedules.started_at (migration 006)
    cycles: true, // public.cycles (migration 011)
    dayExercises: true, // schedules.extra_exercises (migration 012)
  });
  const [pendingCount, setPendingCount] = useState(0); // changes saved on this device, waiting for a migration
  // Migration columns the database doesn't have yet, per table (see pendingSync)
  const missingRef = useRef({ exercises: [], workouts: [] });
  const restMediumRef = useRef(true);
  const publishSchema = () => {
    const ex = missingRef.current.exercises;
    setSchemaStatus((s) => ({
      ...s,
      // muscles (007) and equipment (014) don't raise the notice: they're worked out from the
      // library until then, and edits wait on the device (counted in pendingCount)
      exerciseColumns: !ex.some((c) => !MIGRATION_004_COLUMNS.includes(c) && !["rest_timer", "muscles", "equipment"].includes(c)),
      workoutColumns: !missingRef.current.workouts.length,
      migration004: !ex.some((c) => MIGRATION_004_COLUMNS.includes(c)) && restMediumRef.current,
    }));
  };
  const [exercisesLoading, setExercisesLoading] = useState(true);
  const [workoutsLoading, setWorkoutsLoading] = useState(true);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalError, setGlobalError] = useState(false);
  const [editingWorkoutId, setEditingWorkoutId] = useState(null);
  const [shouldOpenAddWorkout, setShouldOpenAddWorkout] = useState(false);
  const [shouldOpenAddExercise, setShouldOpenAddExercise] = useState(false);
  const [prefilledExerciseName, setPrefilledExerciseName] = useState("");

  const userId = authUser?.id || null;
  const currentUser = authUser?.email ?? null;
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;

  // ---------------------------------------------------------------------------
  // Auth
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user ?? null);
      setAuthChecked(true);
    });
    return () => listener?.subscription?.unsubscribe?.();
  }, []);

  const requireUserId = useCallback(() => {
    if (!userId) throw new Error("Not signed in");
    return userId;
  }, [userId]);

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------
  const loadOptional = async (table, query, key) => {
    const { data, error } = await query;
    if (error) {
      if (isMissingSchemaError(error)) {
        setSchemaStatus((s) => ({ ...s, [key]: false }));
        return [];
      }
      console.error(`Failed loading ${table}`, error);
      return [];
    }
    setSchemaStatus((s) => ({ ...s, [key]: true }));
    return data || [];
  };

  const loadAll = useCallback(async (user) => {
    setGlobalLoading(true);
    setGlobalError(false);
    setExercisesLoading(true);
    setWorkoutsLoading(true);
    try {
      const uid = user.id;
      // Profile (create on first sign-in; the DB trigger usually already has)
      let { data: profile, error: profileError } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
      if (profileError && !isMissingSchemaError(profileError)) throw profileError;
      if (!profile) {
        const { data: created } = await supabase
          .from("profiles")
          .insert([{ id: uid, timezone: getUserTimezone() }])
          .select()
          .single();
        profile = created || { id: uid };
      } else if (!profile.timezone) {
        await supabase.from("profiles").update({ timezone: getUserTimezone() }).eq("id", uid);
        profile.timezone = getUserTimezone();
      }
      const settingsColumn = !!profile && Object.prototype.hasOwnProperty.call(profile, "settings");
      setSchemaStatus((s) => ({ ...s, settings: settingsColumn }));
      const localSettings = readLocalSettings();
      profile = sanitizeProfile(profile, uid);
      if (!settingsColumn) {
        profile.settings = localSettings || {};
      } else if (localSettings && !Object.keys(profile.settings).length) {
        // Settings saved on this device before the column existed: move them up
        const { error } = await supabase.from("profiles").update({ settings: localSettings }).eq("id", uid);
        if (!error) {
          profile.settings = localSettings;
          try {
            localStorage.removeItem(LOCAL_SETTINGS_KEY);
          } catch {
            /* ignore */
          }
        }
      }

      // Load everything before rendering, so workouts never flash their
      // default format before custom formats arrive.
      const [exRes, wkRes, schedRes, formatsRows, historyRows, subRows, cycleRows, sessionRows] = await Promise.all([
        supabase.from("exercises").select("*").eq("user_id", uid),
        supabase.from("workouts").select("*").eq("user_id", uid),
        supabase.from("schedules").select("*").eq("user_id", uid),
        loadOptional("formats", supabase.from("formats").select("*").eq("user_id", uid), "formats"),
        loadOptional("lift_history", supabase.from("lift_history").select("*").eq("user_id", uid), "history"),
        loadOptional("subscriptions", supabase.from("subscriptions").select("*").eq("user_id", uid), "subscriptions"),
        loadOptional("cycles", supabase.from("cycles").select("*").eq("user_id", uid), "cycles"),
        loadOptional("workout_sessions", supabase.from("workout_sessions").select("*").eq("user_id", uid), "sessions"),
      ]);
      if (exRes.error || wkRes.error || schedRes.error) throw exRes.error || wkRes.error || schedRes.error;

      // Which of the migrations' columns does the database have? Tracked per
      // column (null = can't tell yet: no rows; writes find out and fall back).
      const missing = { exercises: missingColumns("exercises", exRes.data), workouts: missingColumns("workouts", wkRes.data) };
      missingRef.current = { exercises: missing.exercises || [], workouts: missing.workouts || [] };
      publishSchema();

      // Clean every row, then layer on any changes waiting for a migration
      let exRows = cleanList(exRes.data, sanitizeExercise);
      let wkRows = cleanList(wkRes.data, sanitizeWorkout);
      await syncPending(uid, missing);
      exRows = applyPending(uid, "exercises", exRows);
      wkRows = applyPending(uid, "workouts", wkRows).map(sanitizeWorkout);
      setPendingCount(Object.keys(getPending(uid).exercises).length + Object.keys(getPending(uid).workouts).length);

      const schedObj = {};
      cleanList(schedRes.data, sanitizeSchedule).forEach((r) => {
        // Two rows for one day (possible before migration 002): keep the completed / newest one
        const prev = schedObj[r.date];
        if (!prev || (r.completed && !prev.completed) || (!prev.completed && String(r.created_at) > String(prev.created_at))) schedObj[r.date] = r;
      });
      // Exercises added to a day: until migration 012 they're kept on this device
      const dayExercisesColumn = !(schedRes.data || []).length || (schedRes.data || []).some((r) => r && Object.prototype.hasOwnProperty.call(r, "extra_exercises"));
      setSchemaStatus((st) => ({ ...st, dayExercises: dayExercisesColumn }));
      if (!dayExercisesColumn) {
        for (const [date, ids] of Object.entries(readLocalDayExercises())) {
          schedObj[date] = { ...(schedObj[date] || { date, workout_id: null, completed: false, deload: false }), extra_exercises: ids };
        }
      }
      setCustomFormats(cleanList(formatsRows, sanitizeFormatRow).map(normalizeFormat));
      setCycles(cleanList(cycleRows, sanitizeCycle));
      setLiftHistory(cleanList(mergePlanHistory(historyRows || [], readDevicePlanHistory(uid)), sanitizeHistory));
      setSubscription(subRows[0] || null);
      setExercises(exRows);
      setWorkouts(wkRows);
      // Session ids are <user>_<date>
      setSessions(Object.fromEntries((sessionRows || []).map((r) => [String(r.id).split("_").pop(), r])));
      setSchedule(schedObj);
      setExercisesLoading(false);
      setWorkoutsLoading(false);
      setProfileData(profile);
    } catch (err) {
      console.error("Failed loading account", err);
      setGlobalError(true);
    } finally {
      setGlobalLoading(false);
      setExercisesLoading(false);
      setWorkoutsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    if (authUser) {
      loadAll(authUser);
    } else {
      setProfileData(null);
      setExercises([]);
      setWorkouts([]);
      setSchedule({});
      setSessions({});
      setCustomFormats([]);
      setLiftHistory([]);
      setSubscription(null);
      setExercisesLoading(false);
      setWorkoutsLoading(false);
    }
  }, [authUser?.id, authChecked, loadAll]);

  const reloadProfileData = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
    if (data) setProfileData((prev) => ({ ...prev, ...data, settings: data.settings !== undefined ? sanitizeProfile(data).settings : prev?.settings }));
  }, [userId]);

  const logout = async () => {
    resetPurchasesUser();
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.error("Error signing out", e);
    }
    setAuthUser(null);
  };

  // ---------------------------------------------------------------------------
  // Settings (profiles.settings)
  // ---------------------------------------------------------------------------
  const settings = useMemo(() => withDefaults(profileData?.settings), [profileData?.settings]);

  const updateSettings = async (patch, { silent = false } = {}) => {
    const next = { ...(profileData?.settings || {}), ...patch };
    setProfileData((p) => ({ ...(p || {}), settings: next }));
    if (!schemaStatus.settings) {
      try {
        localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return true;
    }
    const { error } = await supabase.from("profiles").update({ settings: next }).eq("id", requireUserId());
    if (error) {
      console.error("updateSettings", error);
      toast.error("Couldn't save settings");
      return false;
    }
    if (!silent) toast.success("Settings saved");
    return true;
  };

  // ---------------------------------------------------------------------------
  // Exercises
  // ---------------------------------------------------------------------------
  const recordHistoryLocally = (exercise, patch) => {
    const entries = [];
    for (const basis of Object.values(BASES)) {
      if (!basis.field || !(basis.field in patch)) continue;
      const value = toNumber(patch[basis.field]);
      if (value === null || value === toNumber(exercise?.[basis.field])) continue;
      entries.push({
        id: `local-${Date.now()}-${basis.key}`,
        user_id: userId,
        exercise_id: exercise.id,
        field: basis.key,
        value,
        recorded_at: new Date().toISOString(),
      });
    }
    // Variations keep their weight in set_overrides
    if ("set_overrides" in patch) {
      const plans = planWeightChanges(exercise?.set_overrides, patch.set_overrides, { exerciseId: exercise.id, userId });
      entries.push(...saveDevicePlanHistory(userId, plans, liftHistory));
    }
    if (entries.length) setLiftHistory((h) => [...h, ...entries]);
  };

  // ---------------------------------------------------------------------------
  // Writes that survive a database missing the newer columns.
  // Supported fields go to Supabase; the rest are kept on this device
  // (pendingSync) and pushed up automatically once the migration has run.
  // ---------------------------------------------------------------------------
  const warnedLocal = useRef(false);
  const noteSavedLocally = () => {
    setPendingCount(Object.keys(getPending(userId).exercises).length + Object.keys(getPending(userId).workouts).length);
    if (warnedLocal.current) return;
    warnedLocal.current = true;
    toast("Saved on this device — it syncs once the database update is applied", { icon: "💾" });
  };

  const writeRow = async (table, { insert = false, id = null, payload }) => {
    const uid = requireUserId();
    const split = () => {
      const missing = missingRef.current[table];
      const s = splitPayload(payload, missing);
      // Without format_overrides, don't touch the legacy bench_variant either
      if (table === "workouts" && missing.includes("format_overrides") && "bench_variant" in s.now) {
        s.later.bench_variant = s.now.bench_variant;
        delete s.now.bench_variant;
      }
      return s;
    };
    const run = (now) =>
      insert
        ? supabase.from(table).insert([now]).select().single()
        : Object.keys(now).length
          ? supabase.from(table).update(now).match({ id, user_id: uid })
          : Promise.resolve({ data: null, error: null });

    let { now, later } = split();
    let res = await run(now);
    // Find out the hard way which columns/values the database can't take yet,
    // hold those back, and retry (a few rounds at most)
    for (let attempt = 0; res.error && attempt < 4; attempt++) {
      let hold = [];
      if (isMissingSchemaError(res.error)) {
        const col = columnFromError(res.error);
        hold = col && NEW_COLUMNS[table].includes(col) ? [col] : NEW_COLUMNS[table].filter((c) => c in now);
      } else if (res.error.code === "23514" && /rest_timer/.test(res.error.message || "") && "rest_timer" in now) {
        // "medium" isn't an allowed rest_timer until migration 004
        hold = ["rest_timer"];
        restMediumRef.current = false;
      }
      if (!hold.length) break;
      missingRef.current = { ...missingRef.current, [table]: [...new Set([...missingRef.current[table], ...hold])] };
      publishSchema();
      ({ now, later } = split());
      res = await run(now);
    }
    if (!res.error && Object.keys(later).length) {
      stashPending(uid, table, insert ? res.data?.id : id, later);
      noteSavedLocally();
    }
    return { ...res, later };
  };

  const addExercise = async (exercise) => {
    try {
      const uid = requireUserId();
      const payload = { ...exercise, user_id: uid };
      delete payload.id;
      if (payload.format_id) Object.assign(payload, legacyColumnsFor(payload.format_id), { format_id: payload.format_id });
      for (const f of NUMERIC_FIELDS) if (f in payload) payload[f] = toNumber(payload[f]);
      if (payload.oneRM && !payload.starting_onerm) payload.starting_onerm = payload.oneRM;
      if (payload.sixRM && !payload.starting_sixrm) payload.starting_sixrm = payload.sixRM;
      const { data, error, later } = await writeRow("exercises", { insert: true, payload });
      if (error) throw error;
      const row = sanitizeExercise({ ...data, ...later });
      setExercises((prev) => [...prev, row]);
      recordHistoryLocally({ id: row.id }, row);
      return row;
    } catch (err) {
      console.error("addExercise", err);
      toast.error("Couldn't create exercise");
      return null;
    }
  };

  const updateExerciseFields = async (id, patch, { silent = false } = {}) => {
    const parsed = { ...patch };
    for (const f of Object.keys(parsed)) if (NUMERIC_FIELDS.has(f)) parsed[f] = toNumber(parsed[f]);
    const before = exercisesRef.current.find((e) => e.id === id);
    setExercises((prev) => prev.map((e) => (e.id === id ? sanitizeExercise({ ...e, ...parsed }) : e)));
    const { error } = await writeRow("exercises", { id, payload: parsed });
    if (error) {
      console.error("updateExercise", error);
      toast.error("Couldn't save exercise");
      if (before) setExercises((prev) => prev.map((e) => (e.id === id ? before : e)));
      return false;
    }
    recordHistoryLocally(before || { id }, parsed);
    if (!silent) toast.success("Exercise updated");
    return true;
  };

  // ---------------------------------------------------------------------------
  // 1RM history editing (Settings → 1RM history). Every 1RM change is already
  // logged automatically (database trigger) with the time it was saved; these
  // let you add the dates you actually hit a max, fix a value, or remove one.
  // Inserting/updating rows needs migration 005 (owner insert/update policies).
  // ---------------------------------------------------------------------------
  const refreshHistory = async () => {
    const { data, error } = await supabase.from("lift_history").select("*").eq("user_id", requireUserId());
    if (!error) setLiftHistory(cleanList(mergePlanHistory(data || [], readDevicePlanHistory(requireUserId())), sanitizeHistory));
  };
  const historyError = (error) => {
    console.error("liftHistory", error);
    const denied = error?.code === "42501" || error?.code === "PGRST116" || /row-level security/i.test(error?.message || "");
    toast.error(denied ? "Editing 1RM history needs database update 005" : "Couldn't save that 1RM");
  };
  // A date key (YYYY-MM-DD) stored as local noon, so it never slips a day across time zones
  const atNoon = (dateKey) => new Date(`${dateKey}T12:00:00`).toISOString();
  const todayKeyLocal = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  /** Add a 1RM on a date. setCurrent also makes it the exercise's current 1RM. */
  const addOneRMEntry = async (exerciseId, { value, date, setCurrent = false }) => {
    const uid = requireUserId();
    const v = toNumber(value);
    if (v === null || v <= 0) return toast.error("Enter a weight"), false;
    const ex = exercisesRef.current.find((e) => e.id === exerciseId);
    if (setCurrent && v !== toNumber(ex?.oneRM)) {
      // Saving the 1RM logs it (trigger) as "now"; then move that entry to the real date
      const ok = await updateExerciseFields(exerciseId, { oneRM: v }, { silent: true });
      if (!ok) return false;
      if (date !== todayKeyLocal()) {
        const { data: latest } = await supabase
          .from("lift_history")
          .select("*")
          .eq("user_id", uid)
          .eq("exercise_id", exerciseId)
          .eq("field", "oneRM")
          .eq("value", v) // the row the trigger just wrote (not just "the newest" — clocks differ)
          .order("recorded_at", { ascending: false })
          .limit(1);
        if (latest?.[0]) {
          const { data: moved, error } = await supabase.from("lift_history").update({ recorded_at: atNoon(date) }).eq("id", latest[0].id).select();
          if (error || !moved?.length) historyError(error || { code: "PGRST116" });
        }
      }
    } else {
      const { error } = await supabase.from("lift_history").insert({ user_id: uid, exercise_id: exerciseId, field: "oneRM", value: v, recorded_at: atNoon(date) });
      if (error) return historyError(error), false;
    }
    await refreshHistory();
    toast.success("1RM saved");
    return true;
  };

  const updateOneRMEntry = async (id, { value, date }) => {
    const v = toNumber(value);
    if (v === null || v <= 0) return toast.error("Enter a weight"), false;
    const { data, error } = await supabase.from("lift_history").update({ value: v, recorded_at: atNoon(date) }).eq("id", id).select();
    if (error || !data?.length) return historyError(error || { code: "PGRST116" }), false;
    await refreshHistory();
    toast.success("1RM updated");
    return true;
  };

  const deleteOneRMEntry = async (id) => {
    const { error } = await supabase.from("lift_history").delete().eq("id", id);
    if (error) return historyError(error), false;
    setLiftHistory((h) => h.filter((x) => x.id !== id));
    return true;
  };

  // Back-compat signature used across the app
  const updateExercise = (id, field, value) => updateExerciseFields(id, { [field]: value });

  const setExerciseFormat = (id, formatId) =>
    updateExerciseFields(id, { format_id: formatId, ...legacyColumnsFor(formatId) });

  const deleteExercise = async (id) => {
    const uid = requireUserId();
    setExercises((prev) => prev.filter((w) => w.id !== id));
    const { error } = await supabase.from("exercises").delete().match({ id: String(id), user_id: uid });
    if (error) {
      console.error("deleteExercise", error);
      toast.error("Couldn't delete exercise");
      return;
    }
    // Drop it from any workouts that used it
    for (const w of workouts.filter((w) => (w.exerciseIds || []).includes(id))) {
      const overrides = { ...(w.format_overrides || {}) };
      delete overrides[id];
      updateWorkout(w.id, { exerciseIds: w.exerciseIds.filter((x) => x !== id), format_overrides: overrides }, { silent: true });
    }
    // ...and from any cycles it was in
    for (const c of cycles.filter((c) => c.members.some((m) => m.exercise_id === String(id)))) {
      updateCycle(c.id, { members: c.members.filter((m) => m.exercise_id !== String(id)) }, { silent: true });
    }
    toast.success("Exercise deleted");
  };

  // ---------------------------------------------------------------------------
  // Workouts
  // ---------------------------------------------------------------------------
  const addWorkout = async (workout) => {
    try {
      const uid = requireUserId();
      const payload = { format_overrides: {}, ...workout, user_id: uid };
      delete payload.id;
      const { data, error, later } = await writeRow("workouts", { insert: true, payload });
      if (error) throw error;
      const row = sanitizeWorkout({ ...data, ...later });
      setWorkouts((prev) => [...prev, row]);
      return row;
    } catch (err) {
      console.error("addWorkout", err);
      toast.error("Couldn't create workout");
      return null;
    }
  };

  const updateWorkout = async (id, updates, { silent = false } = {}) => {
    setWorkouts((prev) => prev.map((w) => (w.id === id ? sanitizeWorkout({ ...w, ...updates }) : w)));
    const { error } = await writeRow("workouts", { id, payload: updates });
    if (error) {
      console.error("updateWorkout", error);
      toast.error("Couldn't save workout");
      return false;
    }
    if (!silent) toast.success("Workout updated");
    return true;
  };

  const deleteWorkout = async (id) => {
    const uid = requireUserId();
    const { error: schedError } = await supabase.from("schedules").delete().match({ workout_id: String(id), user_id: uid });
    if (schedError) {
      console.error("deleteWorkout schedules", schedError);
      toast.error("Couldn't delete workout");
      return;
    }
    const { error } = await supabase.from("workouts").delete().match({ id: String(id), user_id: uid });
    if (error) {
      toast.error("Couldn't delete workout");
      return;
    }
    setWorkouts((prev) => prev.filter((w) => w.id !== id));
    setSchedule((prev) => Object.fromEntries(Object.entries(prev).filter(([, r]) => r?.workout_id !== id)));
    toast.success("Workout deleted");
  };

  // ---------------------------------------------------------------------------
  // Cycles (migration 011): exercises done back to back, round after round
  // ---------------------------------------------------------------------------
  const cycleColumns = (c) => ({
    name: String(c.name ?? "").trim().slice(0, 60) || "Untitled cycle",
    members: (c.members || []).map((m) => ({ exercise_id: String(m.exercise_id), weight: toNumber(m.weight) > 0 ? toNumber(m.weight) : null, reps: m.reps === "" || m.reps === undefined ? null : m.reps })),
    rounds: c.rounds,
    rest_between: c.rest_between,
    rest_after: c.rest_after,
  });
  const cyclesNeedUpdate = () => toast.error("Cycles need database update 011");

  const addCycle = async (cycle) => {
    if (!schemaStatus.cycles) return cyclesNeedUpdate(), null;
    const payload = { user_id: requireUserId(), ...cycleColumns(cycle) };
    const { data, error } = await supabase.from("cycles").insert([payload]).select().single();
    if (error) {
      console.error("addCycle", error);
      if (isMissingSchemaError(error)) {
        setSchemaStatus((s) => ({ ...s, cycles: false }));
        cyclesNeedUpdate();
      } else toast.error("Couldn't save cycle");
      return null;
    }
    const row = sanitizeCycle(data);
    setCycles((prev) => [...prev, row]);
    toast.success("Cycle created");
    return row;
  };

  const updateCycle = async (id, patch, { silent = false } = {}) => {
    const before = cycles.find((c) => c.id === id);
    if (!before) return false;
    const next = sanitizeCycle({ ...before, ...patch });
    setCycles((prev) => prev.map((c) => (c.id === id ? next : c)));
    const cols = cycleColumns(next);
    const payload = Object.fromEntries(Object.keys(patch).filter((k) => k in cols).map((k) => [k, cols[k]]));
    const { error } = await supabase.from("cycles").update({ ...payload, updated_at: new Date().toISOString() }).match({ id: String(id), user_id: requireUserId() });
    if (error) {
      console.error("updateCycle", error);
      toast.error("Couldn't save cycle");
      setCycles((prev) => prev.map((c) => (c.id === id ? before : c)));
      return false;
    }
    if (!silent) toast.success("Cycle updated");
    return true;
  };

  const deleteCycle = async (id) => {
    const { error } = await supabase.from("cycles").delete().match({ id: String(id), user_id: requireUserId() });
    if (error) {
      console.error("deleteCycle", error);
      toast.error("Couldn't delete cycle");
      return false;
    }
    setCycles((prev) => prev.filter((c) => c.id !== id));
    // Take it out of any workouts that had it
    for (const w of workouts.filter((w) => (w.exerciseIds || []).includes(id))) {
      updateWorkout(w.id, { exerciseIds: w.exerciseIds.filter((x) => x !== id) }, { silent: true });
    }
    toast.success("Cycle deleted");
    return true;
  };

  // ---------------------------------------------------------------------------
  // Schedule — one row per (user_id, date). See migration 002.
  // ---------------------------------------------------------------------------
  const upsertScheduleRow = async (dateKey, fields) => {
    const uid = requireUserId();
    const existing = schedule[dateKey];
    let res;
    if (schemaStatus.schedulesPerUser) {
      res = await supabase
        .from("schedules")
        .upsert([{ user_id: uid, date: dateKey, ...fields }], { onConflict: "user_id,date" })
        .select()
        .single();
    }
    if (!schemaStatus.schedulesPerUser || isMissingConflictTarget(res?.error)) {
      // Migration 002 not run: the (user_id, date) constraint doesn't exist.
      // Fall back to the original layout (the date is the row id).
      setSchemaStatus((s) => ({ ...s, schedulesPerUser: false }));
      res = await supabase
        .from("schedules")
        .upsert([{ id: existing?.id || dateKey, user_id: uid, date: dateKey, ...fields }], { onConflict: "id" })
        .select()
        .single();
    }
    if (res.error) throw res.error;
    const row = keepDayExercises(sanitizeSchedule(res.data) || { ...res.data, date: dateKey }, existing);
    setSchedule((prev) => ({ ...prev, [dateKey]: row }));
    return row;
  };

  /** A row back from the database keeps the day's added exercises when it has no column for them (before 012). */
  const keepDayExercises = (row, before) =>
    row && row.extra_exercises === undefined && before?.extra_exercises ? { ...row, extra_exercises: before.extra_exercises } : row;

  // ---------------------------------------------------------------------------
  // Exercises added to one day (schedules.extra_exercises, migration 012): after
  // the scheduled workout's own, or on their own as a one-time custom workout.
  // Until 012 runs they're kept on this device (p1k-day-exercises).
  // ---------------------------------------------------------------------------
  const DAY_EXERCISES_KEY = "p1k-day-exercises";
  function readLocalDayExercises() {
    try {
      const all = JSON.parse(localStorage.getItem(DAY_EXERCISES_KEY) || "{}");
      return all && typeof all === "object" ? all : {};
    } catch {
      return {};
    }
  }
  const writeLocalDayExercises = (dateKey, ids) => {
    try {
      const all = readLocalDayExercises();
      if (ids.length) all[dateKey] = ids;
      else delete all[dateKey];
      localStorage.setItem(DAY_EXERCISES_KEY, JSON.stringify(all));
    } catch {
      /* storage unavailable */
    }
  };

  /** The day's workout: scheduled + added exercises, or a custom one (null = rest day). */
  const dayWorkoutFor = useCallback((dateKey) => dayWorkout(schedule[dateKey], workouts), [schedule, workouts]);

  /** Set the exercises added to a day (ids in order). An empty list on an unscheduled day makes it a rest day again. */
  const setDayExercises = async (dateKey, ids) => {
    const list = [...new Set(ids.map(String))];
    const prevRow = schedule[dateKey];
    const emptyDay = !list.length && !prevRow?.workout_id && !prevRow?.completed;
    if (emptyDay) forgetTiming(dateKey);
    setSchedule((prev) => {
      const copy = { ...prev };
      if (emptyDay) delete copy[dateKey];
      else copy[dateKey] = { ...(prev[dateKey] || { date: dateKey, workout_id: null, completed: false, deload: false }), extra_exercises: list };
      return copy;
    });
    const local = () => writeLocalDayExercises(dateKey, list);
    if (!schemaStatus.dayExercises) return local();
    try {
      if (emptyDay) {
        if (prevRow?.id) {
          const { error } = await supabase.from("schedules").delete().match(scheduleMatch(dateKey));
          if (error) throw error;
        }
      } else if (prevRow?.id) {
        const { error } = await supabase.from("schedules").update({ extra_exercises: list }).match(scheduleMatch(dateKey));
        if (error) throw error;
      } else {
        await upsertScheduleRow(dateKey, { workout_id: null, completed: false, completed_at: null, extra_exercises: list });
      }
      writeLocalDayExercises(dateKey, []);
    } catch (err) {
      if (isMissingSchemaError(err) || /workout_id|not-null|null value/i.test(String(err?.message || ""))) {
        // Migration 012 hasn't run: keep them on this device
        setSchemaStatus((st) => ({ ...st, dayExercises: false }));
        local();
        // The failed upsert may have replaced the row: put the list back
        setSchedule((prev) => (emptyDay ? prev : { ...prev, [dateKey]: { ...(prev[dateKey] || { date: dateKey, workout_id: null, completed: false }), extra_exercises: list } }));
      } else {
        console.error("setDayExercises", err);
        toast.error("Couldn't save the change");
      }
    }
  };

  /**
   * Turn a scheduled day into a one-time custom workout made of `entries` (ids, or
   * "id@formatId" to keep a variation; see lib/dayWorkout), e.g. after taking one of
   * its exercises off. The saved workout doesn't change; the day keeps its timer,
   * deload, checked sets, order and session. No entries left = rest day.
   */
  const makeDayCustom = async (dateKey, entries) => {
    const prevRow = schedule[dateKey];
    if (!prevRow?.workout_id) return setDayExercises(dateKey, entries);
    const list = [...new Set(entries.map(String))];
    if (!list.length) return setScheduleWorkout(dateKey, null, { silent: true });
    if (!schemaStatus.dayExercises) {
      // Before migration 012 a day can't be without its workout
      toast.error("Couldn't change this workout");
      return false;
    }
    // What this device has for the day moves to the custom workout's keys
    const from = `workout-${dateKey}-${prevRow.workout_id}`;
    const to = `workout-${dateKey}-custom`;
    const move = (a, b) => {
      try {
        ["", "-times", "-1rm", "-1rm-more", "-order"].forEach((sfx) => {
          const v = localStorage.getItem(a + sfx);
          if (v === null) localStorage.removeItem(b + sfx);
          else localStorage.setItem(b + sfx, v);
          localStorage.removeItem(a + sfx);
        });
      } catch {
        /* ignore */
      }
    };
    move(from, to);
    setSchedule((prev) => ({ ...prev, [dateKey]: { ...prev[dateKey], workout_id: null, extra_exercises: list } }));
    const prevSession = sessions[dateKey];
    if (prevSession && !prevRow.completed) {
      const row = { ...prevSession, workout_id: null };
      setSessions((prev) => ({ ...prev, [dateKey]: row }));
      writeSession(dateKey, row);
    }
    const { error } = await supabase.from("schedules").update({ workout_id: null, extra_exercises: list }).match(scheduleMatch(dateKey));
    if (error) {
      console.error("makeDayCustom", error);
      toast.error("Couldn't save the change");
      move(to, from);
      setSchedule((prev) => ({ ...prev, [dateKey]: prevRow }));
      if (prevSession && !prevRow.completed) {
        setSessions((prev) => ({ ...prev, [dateKey]: prevSession }));
        writeSession(dateKey, prevSession);
      }
      return false;
    }
    return true;
  };

  /** Match a day's row by its real id when we have it (legacy rows have no `date`). */
  const scheduleMatch = (dateKey) => {
    const row = schedule[dateKey];
    return row?.id ? { id: row.id, user_id: requireUserId() } : { user_id: requireUserId(), date: dateKey };
  };

  const saveSchedule = async (dateKey, workoutId, data = {}) => {
    try {
      return await upsertScheduleRow(dateKey, {
        workout_id: workoutId,
        completed: data.completed || false,
        completed_at: data.completedAt || (data.completed ? new Date().toISOString() : null),
      });
    } catch (err) {
      console.error("saveSchedule", err);
      return null;
    }
  };

  // ---------------------------------------------------------------------------
  // Workout timing: when the first set is checked (or live view starts) we note
  // the time; finishing sets completed_at. Duration = completed_at - started_at.
  // schedules.started_at comes from migration 006; until it runs, the start time
  // is kept on this device only.
  // ---------------------------------------------------------------------------
  const startedKey = (dateKey) => `p1k-started-${dateKey}`;
  const startedAtFor = useCallback(
    (dateKey) => {
      const row = schedule[dateKey];
      if (row?.started_at) return row.started_at;
      try {
        return localStorage.getItem(startedKey(dateKey)) || null;
      } catch {
        return null;
      }
    },
    [schedule]
  );

  const markWorkoutStarted = async (dateKey) => {
    const row = schedule[dateKey];
    if (!row || row.completed || startedAtFor(dateKey)) return;
    saveTimer(dateKey, null);
    await saveStartedAt(dateKey, new Date().toISOString());
  };

  const saveStartedAt = async (dateKey, at) => {
    try {
      localStorage.setItem(startedKey(dateKey), at);
    } catch {
      /* storage unavailable */
    }
    setSchedule((prev) => (prev[dateKey] ? { ...prev, [dateKey]: { ...prev[dateKey], started_at: at } } : prev));
    if (!schemaStatus.startedAt || !userId) return;
    const { error } = await supabase.from("schedules").update({ started_at: at }).match(scheduleMatch(dateKey));
    if (error) {
      if (isMissingSchemaError(error)) setSchemaStatus((st) => ({ ...st, startedAt: false }));
      else console.error("saveStartedAt", error);
    }
  };

  // Pausing (rules in lib/workoutTimer.js). Whether it's paused is kept on this device.
  const [timers, setTimers] = useState({}); // date -> { pausedAt, activityAt }
  const [timerTick, setTimerTick] = useState(0);
  const [pauseSeen, setPauseSeen] = useState(null); // the pause whose "Workout paused" card was dealt with
  const saveTimer = (dateKey, value) => {
    writeTimer(dateKey, value);
    setTimers((prev) => ({ ...prev, [dateKey]: value || {} }));
  };
  /** A day's workout timer: { startedAt, pausedAt, auto, idleAt }. */
  const timerFor = useCallback(
    (dateKey) => timerState(startedAtFor(dateKey), timers[dateKey] ?? readTimer(dateKey), lastSetAt(sessions[dateKey])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [startedAtFor, timers, sessions, timerTick]
  );
  const pauseWorkout = (dateKey) => {
    const timer = timerFor(dateKey);
    if (!timer.startedAt || timer.pausedAt) return;
    const now = Date.now();
    setPauseSeen(now); // you just did this: no card about it until you're back
    saveTimer(dateKey, { pausedAt: now });
  };
  const resumeWorkout = async (dateKey) => {
    const timer = timerFor(dateKey);
    if (!timer.pausedAt) return;
    saveTimer(dateKey, { activityAt: Date.now() });
    await saveStartedAt(dateKey, shiftedStart(timer));
  };
  /** A set was checked off: the 15 minutes start over. */
  const noteSetDone = (dateKey) => saveTimer(dateKey, { activityAt: Date.now() });
  /** The day's workout was taken off: its clock goes too. */
  const forgetTiming = (dateKey) => {
    saveTimer(dateKey, null);
    try {
      localStorage.removeItem(startedKey(dateKey));
    } catch {
      /* storage unavailable */
    }
  };
  // Re-check when today's timer is due to pause itself, and when the app comes back into view
  const todayKey = getDateKey(new Date(), profileData?.timezone);
  const idleAt = schedule[todayKey] && !schedule[todayKey].completed ? timerFor(todayKey).idleAt : null;
  useEffect(() => {
    if (!idleAt) return undefined;
    const t = setTimeout(() => setTimerTick((n) => n + 1), Math.max(0, idleAt - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [idleAt, timerTick]);
  useEffect(() => {
    let hiddenAt = null;
    const onChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      setTimerTick((n) => n + 1);
      // Opened again after a while: mention a paused workout again
      if (hiddenAt && Date.now() - hiddenAt > 60000) setPauseSeen(null);
      hiddenAt = null;
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  const setDeload = async (dateKey, deload) => {
    const before = schedule[dateKey];
    setSchedule((prev) => (prev[dateKey] ? { ...prev, [dateKey]: { ...prev[dateKey], deload } } : prev));
    const { data, error } = await supabase.from("schedules").update({ deload }).match(scheduleMatch(dateKey)).select().single();
    if (error) {
      toast.error(isMissingSchemaError(error) ? "Deload needs a database update" : "Failed to update deload setting");
      setSchedule((prev) => ({ ...prev, [dateKey]: before }));
      return null;
    }
    const row = keepDayExercises(sanitizeSchedule(data) || { ...before, deload }, before);
    setSchedule((prev) => ({ ...prev, [dateKey]: row }));
    return row;
  };

  const setScheduleWorkout = async (dateKey, workoutId, { silent = false } = {}) => {
    const prevRow = schedule[dateKey];
    const match = scheduleMatch(dateKey);
    const label = new Date(`${dateKey}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    if (workoutId === null) {
      setSchedule((prev) => {
        const copy = { ...prev };
        delete copy[dateKey];
        return copy;
      });
      writeLocalDayExercises(dateKey, []);
      forgetTiming(dateKey);
      dropSession(dateKey);
      if (prevRow) {
        const k = `workout-${dateKey}-${prevRow.workout_id || "custom"}`;
        try {
          [k, `${k}-times`, `${k}-1rm`].forEach((x) => localStorage.removeItem(x));
        } catch {
          /* ignore */
        }
      }
      const { error } = await supabase.from("schedules").delete().match(match);
      if (error) {
        toast.error("Couldn't remove workout");
        setSchedule((prev) => ({ ...prev, [dateKey]: prevRow }));
      }
      else if (!silent) toast.success(`Workout removed from ${label}`);
      return;
    }
    // The sets saved so far belong to the workout it replaces
    if (prevRow && !prevRow.completed && (prevRow.workout_id || null) !== workoutId) dropSession(dateKey);
    try {
      await upsertScheduleRow(dateKey, { workout_id: workoutId, completed: false, completed_at: null });
      if (!silent) toast.success(`Workout ${prevRow ? "updated" : "added"} on ${label}`);
    } catch (err) {
      console.error("setScheduleWorkout", err);
      toast.error("Couldn't schedule workout");
    }
  };

  const clearSchedule = (dateKey) => setScheduleWorkout(dateKey, null);

  /**
   * Snapshot of what was lifted, saved as each set is checked off and again at
   * Finish (powers history and stats, finished or not). No sets done = no session.
   */
  const saveSession = async (dateKey, workout, performed) => {
    if (!userId) return;
    const row = {
      id: `${userId}_${dateKey}`,
      user_id: userId,
      workout_id: workout?.id,
      date: new Date(`${dateKey}T12:00:00`).toISOString(),
      performed,
    };
    if (!sessionSets(row).done) return dropSession(dateKey);
    setSessions((prev) => ({ ...prev, [dateKey]: row }));
    return writeSession(dateKey, row);
  };

  const dropSession = (dateKey) => {
    if (!sessions[dateKey] && !sessionWrites.current[dateKey]) return undefined;
    setSessions((prev) => {
      const { [dateKey]: gone, ...rest } = prev;
      return rest;
    });
    return writeSession(dateKey, null);
  };

  // One write at a time per day, always ending on the latest (sets can be checked off faster than they save)
  const sessionWrites = useRef({});
  const writeSession = (dateKey, row) => {
    const queue = (sessionWrites.current[dateKey] ||= { running: null });
    queue.next = { row };
    queue.running ||= (async () => {
      while (queue.next) {
        const { row: value } = queue.next;
        queue.next = null;
        const table = supabase.from("workout_sessions");
        const { error } = value ? await table.upsert([value], { onConflict: "id" }) : await table.delete().match({ id: `${userId}_${dateKey}`, user_id: userId });
        if (error && !isMissingSchemaError(error)) console.error("saveSession", error);
      }
      queue.running = null;
    })();
    return queue.running;
  };

  // ---------------------------------------------------------------------------
  // Custom formats
  // ---------------------------------------------------------------------------
  const addFormat = async (format) => {
    if (!schemaStatus.formats) {
      toast.error("Run the database migration to enable custom formats");
      return null;
    }
    const { id, builtIn, legacyKey, ...rest } = format;
    const payload = {
      user_id: requireUserId(),
      name: rest.name.trim(),
      description: rest.description || null,
      basis: rest.basis,
      sets: rest.sets,
      progression: rest.progression || {},
    };
    const { data, error } = await supabase.from("formats").insert([payload]).select().single();
    if (error) {
      console.error("addFormat", error);
      toast.error("Couldn't save format");
      return null;
    }
    const normalized = normalizeFormat(sanitizeFormatRow(data) || data);
    setCustomFormats((prev) => [...prev, normalized]);
    toast.success("Format created");
    return normalized;
  };

  const updateFormat = async (id, format) => {
    const patch = {
      name: format.name.trim(),
      description: format.description || null,
      basis: format.basis,
      sets: format.sets,
      progression: format.progression || {},
      updated_at: new Date().toISOString(),
    };
    setCustomFormats((prev) => prev.map((f) => (f.id === String(id) ? normalizeFormat({ ...f, ...patch }) : f)));
    const { error } = await supabase.from("formats").update(patch).match({ id, user_id: requireUserId() });
    if (error) {
      toast.error("Couldn't save format");
      return false;
    }
    toast.success("Format saved");
    return true;
  };

  /** Delete a custom format, moving anything that used it to `replacementId`. */
  const deleteFormat = async (id, replacementId = "tensets") => {
    const sid = String(id);
    for (const ex of exercises.filter((e) => String(e.format_id) === sid)) {
      await updateExerciseFields(ex.id, { format_id: replacementId, ...legacyColumnsFor(replacementId) }, { silent: true });
    }
    // ...and it stops being a variation anywhere
    for (const ex of exercises.filter((e) => hasOwnVariations(e) && getVariationIds(e, [], customFormats).includes(sid))) {
      const keep = getVariationIds(ex, [], customFormats).filter((v) => v !== sid);
      await updateExerciseFields(ex.id, { set_overrides: withVariations(ex, keep) }, { silent: true });
    }
    for (const w of workouts.filter((w) => Object.values(w.format_overrides || {}).map(String).includes(sid))) {
      const overrides = Object.fromEntries(Object.entries(w.format_overrides).filter(([, v]) => String(v) !== sid));
      await updateWorkout(w.id, { format_overrides: overrides }, { silent: true });
    }
    const { error } = await supabase.from("formats").delete().match({ id: sid, user_id: requireUserId() });
    if (error) {
      toast.error("Couldn't delete format");
      return false;
    }
    setCustomFormats((prev) => prev.filter((f) => f.id !== sid));
    toast.success("Format deleted");
    return true;
  };

  // ---------------------------------------------------------------------------
  // Derived helpers
  // ---------------------------------------------------------------------------
  const getPlan = useCallback(
    (exercise, { workout = null, deload = false } = {}) =>
      exercise?.isCycle
        ? getCyclePlan(exercise, { rounding: settings.rounding, deload, deloadPct: settings.deloadPct })
        : getPlanFor(exercise, { workout, customFormats, rounding: settings.rounding, deload, deloadPct: settings.deloadPct, testConfig: settings.oneRMTest, defaultWarmups: settings.defaultWarmups, warmupScheme: settings.warmupScheme }),
    [customFormats, settings.rounding, settings.oneRMTest, settings.deloadPct, settings.defaultWarmups, settings.warmupScheme]
  );

  // A workout's entries are exercises or cycles (a cycle looks like an exercise with isCycle)
  const cycleEntries = useMemo(() => byName(cycles).map((c) => cycleEntry(c, exercises)), [cycles, exercises]);
  const findEntry = useCallback(
    (id) => exercises.find((e) => e.id === id) || cycleEntries.find((c) => c.id === id) || null,
    [exercises, cycleEntries]
  );

  // Everything the UI lists is alphabetical. (A workout's own exercise order and
  // dates stay as they are — those orders mean something.)
  const sortedExercises = useMemo(() => byName(exercises), [exercises]);
  const sortedWorkouts = useMemo(() => byName(workouts), [workouts]);
  const sortedFormats = useMemo(() => byName(customFormats), [customFormats]);

  const big3 = useMemo(() => getBig3Summary(exercises, settings, liftHistory), [exercises, settings, liftHistory]);

  const access = useMemo(
    () => (IS_SANDBOX && !subscription ? getAccess(null, authUser?.created_at) : getAccess(subscription, authUser?.created_at)),
    [subscription, authUser?.created_at]
  );

  const refreshSubscription = async () => {
    if (!userId) return;
    const rows = await loadOptional("subscriptions", supabase.from("subscriptions").select("*").eq("user_id", userId), "subscriptions");
    setSubscription(rows[0] || null);
  };

  // Legacy calculators kept for the demo page / older components
  const legacyPlan = (formatId) => (rm) =>
    getPlanFor({ format_id: formatId, oneRM: rm, sixRM: rm }, { rounding: settings.rounding }).plan;

  return (
    <WorkoutContext.Provider
      value={{
        // auth / account
        authUser,
        authChecked,
        currentUser,
        profileData,
        reloadProfileData,
        logout,
        settings,
        updateSettings,
        subscription,
        access,
        refreshSubscription,
        schemaStatus,
        pendingCount,
        // data (alphabetical)
        exercises: sortedExercises,
        exercisesLoading,
        workouts: sortedWorkouts,
        workoutsLoading,
        schedule,
        customFormats: sortedFormats,
        cycles: cycleEntries,
        findEntry,
        addCycle,
        updateCycle,
        deleteCycle,
        liftHistory,
        addOneRMEntry,
        updateOneRMEntry,
        deleteOneRMEntry,
        big3,
        // exercises
        addExercise,
        updateExercise,
        updateExerciseFields,
        setExerciseFormat,
        deleteExercise,
        // workouts
        addWorkout,
        updateWorkout,
        deleteWorkout,
        // schedule
        saveSchedule,
        clearSchedule,
        setScheduleWorkout,
        setDeload,
        startedAtFor,
        timerFor,
        pauseWorkout,
        resumeWorkout,
        noteSetDone,
        pauseSeen,
        setPauseSeen,
        sessions,
        markWorkoutStarted,
        dayWorkoutFor,
        setDayExercises,
        makeDayCustom,
        saveSession,
        // formats
        addFormat,
        updateFormat,
        deleteFormat,
        getPlan,
        isBenchExercise,
        ONE_RM_TEST_FORMAT,
        calculateReversePyramid: legacyPlan("reverse"),
        calculateTenSets: legacyPlan("tensets"),
        // ui state
        globalLoading,
        globalError,
        setGlobalLoading,
        setGlobalError,
        editingWorkoutId,
        setEditingWorkoutId,
        shouldOpenAddWorkout,
        setShouldOpenAddWorkout,
        shouldOpenAddExercise,
        setShouldOpenAddExercise,
        prefilledExerciseName,
        setPrefilledExerciseName,
      }}
    >
      {children}
    </WorkoutContext.Provider>
  );
};

/**
 * Swap parts of the workout context for a subtree, e.g. the public /demo page
 * runs the real day view on an in-memory workout (nothing touches Supabase).
 * Everything not overridden comes from the surrounding provider.
 */
export const WorkoutOverride = ({ value, children }) => {
  const parent = useContext(WorkoutContext);
  return <WorkoutContext.Provider value={{ ...parent, ...value }}>{children}</WorkoutContext.Provider>;
};

export const useWorkout = () => {
  const context = useContext(WorkoutContext);
  if (!context) throw new Error("useWorkout must be used within WorkoutProvider");
  return context;
};
