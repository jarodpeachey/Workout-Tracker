import React, { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Play, Timer, GripVertical, Pencil, Calculator, RotateCcw, ArrowRight, PartyPopper, Plus } from "lucide-react";
import logo from "../logo-2.png";
import { WorkoutOverride } from "../context/WorkoutContext";
import DailyCalendar from "../components/DailyCalendar";
import { getPlanFor, toNumber } from "../lib/formats";
import { withDefaults } from "../lib/settings";
import { getDateKey } from "../utils/timezoneUtils";
import { usePageMeta } from "../lib/seo";
import { dayWorkout } from "../lib/dayWorkout";
import { timerState, shiftedStart } from "../lib/workoutTimer";

/*
 * Public demo: the REAL day view (DailyCalendar, rest timer, plate
 * calculator, drag to reorder, Update weight) running on an in-memory Push day.
 * WorkoutOverride swaps the data layer for this page only; nothing is saved
 * to an account. Checked sets live in this browser like they do in the app.
 */
const WORKOUT_ID = "demo-push";

const startingExercises = () => [
  { id: "demo-bench", name: "Bench Press", category: "Chest", format_id: "tensets", type: "tensets", oneRM: 225, rest_timer: "heavy" },
  { id: "demo-fly", name: "Chest Fly", category: "Chest", format_id: "standard", type: "standard", same_weight_value: 40, set_notes: "12-15 reps", rest_timer: "light" },
  { id: "demo-pushdown", name: "Tricep Pushdown", category: "Triceps", format_id: "reverse", type: "reverse", sixRM: 70, rest_timer: "light" },
  { id: "demo-lateral", name: "Lateral Raise", category: "Shoulders", format_id: "reverse", type: "reverse", sixRM: 25, rest_timer: "light" },
].map((e) => ({ set_overrides: {}, warmup_sets: null, metadata: {}, ...e }));

const WORKOUT = { id: WORKOUT_ID, name: "Push Day", exerciseIds: ["demo-bench", "demo-fly", "demo-pushdown", "demo-lateral"], format_overrides: {}, is_1rm: false, bench_variant: "upf" };

const NUMERIC = new Set(["oneRM", "sixRM", "threeRM", "same_weight_value"]);

const TRY = [
  [Play, "Start", "The workout timer starts and your next set is highlighted."],
  [Timer, "Complete a set", "A rest timer takes over, showing what's next. Light or heavy rest, your call."],
  [GripVertical, "Re-order the exercises", "Rearrange exercises for today. Finished ones lock to the top."],
  [Calculator, "Click on the weight", "See exactly how many plates to load."],
  [Pencil, "Edit an exercise", "Change a max and every set recalculates."],
  [Plus, "Add an exercise", "Add one for today only; the saved workout doesn't change."],
];

const DemoPage = () => {
  usePageMeta({ title: "Try the free demo", description: "Run a full Push Day in your browser: bench press, chest flys, tricep pushdowns and lateral raises with every set calculated, a rest timer and a plate calculator. No sign-up." });
  const navigate = useNavigate();
  const today = useMemo(() => new Date(), []);
  const todayKey = getDateKey(today);
  const [exercises, setExercises] = useState(startingExercises);
  const [settings, setSettings] = useState(() => withDefaults({}));
  const [schedule, setSchedule] = useState(() => ({ [todayKey]: { id: todayKey, date: todayKey, workout_id: WORKOUT_ID, completed: false, deload: false } }));
  const [run, setRun] = useState(0); // bump to reset the day view
  const [startedAt, setStartedAt] = useState(null);
  const [clock, setClock] = useState({}); // { pausedAt, activityAt }
  const [sessions, setSessions] = useState({});

  const saveSchedule = useCallback(
    async (key, workoutId, patch = {}) => {
      let row;
      setSchedule((s) => {
        row = { ...(s[key] || { id: key, date: key, deload: false }), workout_id: workoutId, ...patch, completed_at: patch.completedAt || (patch.completed ? new Date().toISOString() : null) };
        return { ...s, [key]: row };
      });
      return row || true;
    },
    []
  );

  const demo = useMemo(
    () => ({
      workouts: [WORKOUT],
      exercises,
      cycles: [],
      findEntry: (id) => exercises.find((e) => e.id === id) || null,
      schedule,
      dayWorkoutFor: (key) => dayWorkout(schedule[key], [WORKOUT]),
      setDayExercises: async (key, ids) => setSchedule((s) => ({ ...s, [key]: { ...(s[key] || { id: key, date: key, workout_id: null, completed: false, deload: false }), extra_exercises: ids } })),
      makeDayCustom: async (key, ids) => setSchedule((s) => ({ ...s, [key]: { ...(s[key] || { id: key, date: key, completed: false, deload: false }), workout_id: null, extra_exercises: ids } })),
      settings,
      profileData: null,
      customFormats: [],
      getPlan: (exercise, { workout = null, deload = false } = {}) =>
        getPlanFor(exercise, { workout, customFormats: [], rounding: settings.rounding, deload, deloadPct: settings.deloadPct, testConfig: settings.oneRMTest, defaultWarmups: settings.defaultWarmups, warmupScheme: settings.warmupScheme }),
      saveSchedule,
      sessions,
      saveSession: async (key, workout, performed) => setSessions((s) => ({ ...s, [key]: { workout_id: workout?.id, performed } })),
      setDeload: async (key, deload) => setSchedule((s) => ({ ...s, [key]: { ...s[key], deload } })),
      setScheduleWorkout: async (key, workoutId) => setSchedule((s) => ({ ...s, [key]: { ...(s[key] || { id: key, date: key }), workout_id: workoutId, completed: false } })),
      updateExerciseFields: async (id, patch) => {
        const parsed = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, NUMERIC.has(k) ? toNumber(v) : v]));
        setExercises((list) => list.map((e) => (e.id === id ? { ...e, ...parsed } : e)));
        return true;
      },
      // "Edit exercise" opens the same exercise card as the app
      setExerciseFormat: async (id, formatId) => {
        setExercises((list) => list.map((e) => (e.id === id ? { ...e, format_id: formatId, type: formatId } : e)));
        return true;
      },
      deleteExercise: async (id) => setExercises((list) => list.filter((e) => e.id !== id)),
      startedAtFor: () => startedAt,
      timerFor: () => timerState(startedAt, clock),
      pauseWorkout: () => setClock({ pausedAt: Date.now() }),
      resumeWorkout: async () => {
        const timer = timerState(startedAt, clock);
        if (!timer.pausedAt) return;
        setStartedAt(shiftedStart(timer));
        setClock({ activityAt: Date.now() });
      },
      noteSetDone: () => setClock({ activityAt: Date.now() }),
      markWorkoutStarted: async () => setStartedAt((s) => s || new Date().toISOString()),
      schemaStatus: { formats: true, settings: true, schedulesPerUser: true },
      updateSettings: async (patch) => {
        setSettings((s) => ({ ...s, ...patch }));
        return true;
      },
    }),
    [exercises, schedule, settings, saveSchedule, startedAt, clock, sessions]
  );

  const reset = () => {
    try {
      Object.keys(localStorage)
        .filter((k) => k.includes(WORKOUT_ID))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* storage unavailable */
    }
    setExercises(startingExercises());
    setSettings(withDefaults({}));
    setStartedAt(null);
    setClock({});
    setSessions({});
    setSchedule({ [todayKey]: { id: todayKey, date: todayKey, workout_id: WORKOUT_ID, completed: false, deload: false } });
    setRun((n) => n + 1);
  };

  const finished = !!schedule[todayKey]?.completed;

  return (
    <div className="min-h-screen text-black" style={{ backgroundColor: "var(--page-bg)", backgroundImage: "var(--page-glow)", backgroundAttachment: "fixed" }}>
      <header className="sticky top-0 z-40 h-16 safe-header bg-white/70 backdrop-blur-md border-b border-gray/70">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between px-5">
          <button onClick={() => navigate("/")} aria-label="Project 1,000 home">
            <img src={logo} alt="Project 1,000" className="h-10 logo-tint" />
          </button>
          <div className="flex items-center gap-2">
            <button onClick={() => navigate("/")} className="btn btn-sm btn-secondary hidden sm:inline-flex">
              Home
            </button>
            <button onClick={() => navigate("/login?mode=signup")} className="btn btn-sm">
              Sign up free
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12">
        <div className="text-center mb-8">
          <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-primary font-semibold mb-3">Live demo · no sign-up</p>
          <h1 className="text-4xl md:text-5xl font-bold">
            Try a real <span className="text-gradient">Push Day</span>
          </h1>
          <p className="mt-3 text-lg text-gray-dark max-w-2xl mx-auto">The real app. Try anything; nothing is saved.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
          {/* The real day view */}
          <section className="card glow p-4 sm:p-6 min-w-0" aria-label="Demo workout">
            <WorkoutOverride value={demo}>
              <DailyCalendar key={run} weekDays={[today]} currentDayIndex={0} onDayChange={() => {}} hideDayNav />
            </WorkoutOverride>
          </section>

          <aside className="space-y-4 lg:sticky lg:top-24 min-w-0">
            {finished ? (
              <div className="rounded-xl p-[1.5px]" style={{ background: "var(--brand-gradient)", boxShadow: "var(--glow-strong)" }}>
                <div className="rounded-[11px] bg-white p-5 text-center">
                  <PartyPopper className="w-8 h-8 mx-auto text-secondary" />
                  <h2 className="text-xl font-bold mt-2">That's a workout.</h2>
                  <p className="text-sm text-gray-dark mt-1">Sign up to keep it, plan your week and track every max on the way to 1,000.</p>
                  <button onClick={() => navigate("/login?mode=signup")} className="btn w-full mt-4 inline-flex items-center justify-center gap-2">
                    Start free <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="card p-5">
                <h2 className="text-lg font-bold mb-3">Things to try</h2>
                <ul className="space-y-3">
                  {TRY.map(([Icon, title, copy]) => (
                    <li key={title} className="flex gap-3">
                      <span className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center bg-primary/10 border border-primary/25">
                        <Icon className="w-4 h-4 text-primary" />
                      </span>
                      <span className="text-sm">
                        <strong className="block">{title}</strong>
                        <span className="text-gray-dark">{copy}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="card p-5">
              <p className="text-sm text-gray-dark">Like it? Your own exercises, maxes and week, synced on every device.</p>
              <button onClick={() => navigate("/login?mode=signup")} className="btn w-full mt-3">
                Sign up free
              </button>
              <button onClick={reset} className="btn btn-secondary w-full mt-2 inline-flex items-center justify-center gap-2">
                <RotateCcw className="w-4 h-4" /> Reset demo
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default DemoPage;
