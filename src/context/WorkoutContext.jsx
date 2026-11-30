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
} from "../lib/formats";
import { withDefaults } from "../lib/settings";
import { getBig3Summary, scheduleDateOf } from "../lib/stats";
import { getAccess } from "../lib/billing";

const WorkoutContext = createContext();

const NUMERIC_FIELDS = new Set(["oneRM", "sixRM", "threeRM", "same_weight_value"]);
const LOCAL_SETTINGS_KEY = "p1k-settings-fallback";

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
  const [liftHistory, setLiftHistory] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [schemaStatus, setSchemaStatus] = useState({ formats: true, settings: true, history: true, subscriptions: true });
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
      const settingsColumn = profile && Object.prototype.hasOwnProperty.call(profile, "settings");
      setSchemaStatus((s) => ({ ...s, settings: settingsColumn }));
      if (!settingsColumn) profile.settings = readLocalSettings() || {};

      // Load everything before rendering, so workouts never flash their
      // default format before custom formats arrive.
      const [exRes, wkRes, schedRes, formatsRows, historyRows, subRows] = await Promise.all([
        supabase.from("exercises").select("*").eq("user_id", uid),
        supabase.from("workouts").select("*").eq("user_id", uid),
        supabase.from("schedules").select("*").eq("user_id", uid),
        loadOptional("formats", supabase.from("formats").select("*").eq("user_id", uid), "formats"),
        loadOptional("lift_history", supabase.from("lift_history").select("*").eq("user_id", uid), "history"),
        loadOptional("subscriptions", supabase.from("subscriptions").select("*").eq("user_id", uid), "subscriptions"),
      ]);
      if (exRes.error || wkRes.error || schedRes.error) throw exRes.error || wkRes.error || schedRes.error;
      const schedObj = {};
      (schedRes.data || []).forEach((r) => {
        schedObj[scheduleDateOf(r)] = r;
      });
      setCustomFormats(formatsRows.map(normalizeFormat));
      setLiftHistory(historyRows);
      setSubscription(subRows[0] || null);
      setExercises(exRes.data || []);
      setWorkouts(wkRes.data || []);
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
    if (data) setProfileData((prev) => ({ ...prev, ...data, settings: data.settings ?? prev?.settings }));
  }, [userId]);

  const logout = async () => {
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
    if (entries.length) setLiftHistory((h) => [...h, ...entries]);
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
      let { data, error } = await supabase.from("exercises").insert([payload]).select().single();
      if (error && isMissingSchemaError(error)) {
        // Pre-migration database: retry without the new columns
        const { format_id, category, starting_threerm, starting_weight, ...legacy } = payload;
        ({ data, error } = await supabase.from("exercises").insert([legacy]).select().single());
      }
      if (error) throw error;
      setExercises((prev) => [...prev, data]);
      recordHistoryLocally({ id: data.id }, data);
      return data;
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
    setExercises((prev) => prev.map((e) => (e.id === id ? { ...e, ...parsed } : e)));
    recordHistoryLocally(before || { id }, parsed);
    const { error } = await supabase.from("exercises").update(parsed).match({ id, user_id: requireUserId() });
    if (error) {
      console.error("updateExercise", error);
      toast.error(isMissingSchemaError(error) ? "Database update required for this feature" : "Couldn't save exercise");
      if (before) setExercises((prev) => prev.map((e) => (e.id === id ? before : e)));
      return false;
    }
    if (!silent) toast.success("Exercise updated");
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
    toast.success("Exercise deleted");
  };

  // ---------------------------------------------------------------------------
  // Workouts
  // ---------------------------------------------------------------------------
  const stripUnsupportedWorkoutCols = (payload) => {
    if (schemaStatus.formats) return payload;
    // Pre-migration database: overrides can't be stored, so leave the legacy
    // bench_variant untouched rather than wiping it.
    const { format_overrides, bench_variant, ...rest } = payload;
    return rest;
  };

  const addWorkout = async (workout) => {
    try {
      const uid = requireUserId();
      const payload = stripUnsupportedWorkoutCols({ format_overrides: {}, ...workout, user_id: uid });
      delete payload.id;
      const { data, error } = await supabase.from("workouts").insert([payload]).select().single();
      if (error) throw error;
      setWorkouts((prev) => [...prev, data]);
      return data;
    } catch (err) {
      console.error("addWorkout", err);
      toast.error("Couldn't create workout");
      return null;
    }
  };

  const updateWorkout = async (id, updates, { silent = false } = {}) => {
    setWorkouts((prev) => prev.map((w) => (w.id === id ? { ...w, ...updates } : w)));
    const { error } = await supabase
      .from("workouts")
      .update(stripUnsupportedWorkoutCols(updates))
      .match({ id, user_id: requireUserId() });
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
  // Schedule — one row per (user_id, date). See migration 002.
  // ---------------------------------------------------------------------------
  const upsertScheduleRow = async (dateKey, fields) => {
    const uid = requireUserId();
    const row = { user_id: uid, date: dateKey, ...fields };
    const { data, error } = await supabase.from("schedules").upsert([row], { onConflict: "user_id,date" }).select().single();
    if (error) throw error;
    setSchedule((prev) => ({ ...prev, [dateKey]: data }));
    return data;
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

  const setDeload = async (dateKey, deload) => {
    const uid = requireUserId();
    const { data, error } = await supabase.from("schedules").update({ deload }).match({ user_id: uid, date: dateKey }).select().single();
    if (error) {
      toast.error("Failed to update deload setting");
      return null;
    }
    setSchedule((prev) => ({ ...prev, [dateKey]: data }));
    return data;
  };

  const setScheduleWorkout = async (dateKey, workoutId, { silent = false } = {}) => {
    const uid = requireUserId();
    const prevRow = schedule[dateKey];
    const label = new Date(`${dateKey}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    if (workoutId === null) {
      setSchedule((prev) => {
        const copy = { ...prev };
        delete copy[dateKey];
        return copy;
      });
      if (prevRow?.workout_id) {
        try {
          localStorage.removeItem(`workout-${dateKey}-${prevRow.workout_id}`);
          localStorage.removeItem(`workout-${dateKey}-${prevRow.workout_id}-1rm`);
        } catch {
          /* ignore */
        }
      }
      const { error } = await supabase.from("schedules").delete().match({ user_id: uid, date: dateKey });
      if (error) toast.error("Couldn't remove workout");
      else if (!silent) toast.success(`Workout removed from ${label}`);
      return;
    }
    try {
      await upsertScheduleRow(dateKey, { workout_id: workoutId, completed: false, completed_at: null });
      if (!silent) toast.success(`Workout ${prevRow ? "updated" : "added"} on ${label}`);
    } catch (err) {
      console.error("setScheduleWorkout", err);
      toast.error("Couldn't schedule workout");
    }
  };

  const clearSchedule = (dateKey) => setScheduleWorkout(dateKey, null);

  /** Snapshot of what was lifted, saved when a day is completed (powers history). */
  const saveSession = async (dateKey, workout, performed) => {
    if (!userId) return;
    const row = {
      id: `${userId}_${dateKey}`,
      user_id: userId,
      workout_id: workout?.id,
      date: new Date(`${dateKey}T12:00:00`).toISOString(),
      performed,
    };
    const { error } = await supabase.from("workout_sessions").upsert([row], { onConflict: "id" });
    if (error && !isMissingSchemaError(error)) console.error("saveSession", error);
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
    const normalized = normalizeFormat(data);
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
      getPlanFor(exercise, { workout, customFormats, rounding: settings.rounding, deload }),
    [customFormats, settings.rounding]
  );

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
        // data
        exercises,
        exercisesLoading,
        workouts,
        workoutsLoading,
        schedule,
        customFormats,
        liftHistory,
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

export const useWorkout = () => {
  const context = useContext(WorkoutContext);
  if (!context) throw new Error("useWorkout must be used within WorkoutProvider");
  return context;
};
