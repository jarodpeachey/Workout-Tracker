import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Play, Timer, CheckCircle2, Calculator, RotateCcw, ArrowRight, PartyPopper, Pencil, Check, Sun, Moon } from "lucide-react";
import logo from "../logo-2.png";
import { WorkoutOverride } from "../context/WorkoutContext";
import DailyCalendar from "../components/DailyCalendar";
import { getPlanFor, toNumber } from "../lib/formats";
import { withDefaults } from "../lib/settings";
import { getDateKey } from "../utils/timezoneUtils";
import { usePageMeta } from "../lib/seo";
import { dayWorkout } from "../lib/dayWorkout";
import { timerState, shiftedStart } from "../lib/workoutTimer";
import { useTryLook, choiceHex } from "../lib/useModernPage";
import { ACCENT_CHOICES, modernStops } from "../lib/theme";

/*
 * Public demo: the REAL day view (DailyCalendar, rest timer, plate calculator,
 * Update weight) running on an in-memory Push Day of simple formats, in Modern.
 * WorkoutOverride swaps the data layer for this page only; nothing is saved
 * to an account. Checked sets live in this browser like they do in the app.
 */
const WORKOUT_ID = "demo-push";

const startingExercises = () => [
  { id: "demo-bench", name: "Bench Press", category: "Chest", equipment: "Barbell", format_id: "pyramid", type: "pyramid", oneRM: 185, rest_timer: "heavy" },
  { id: "demo-incline", name: "Incline Dumbbell Press", category: "Chest", equipment: "Dumbbell", format_id: "standard", type: "standard", same_weight_value: 50, set_notes: "8-12", rest_timer: "light" },
  { id: "demo-lateral", name: "Lateral Raise", category: "Shoulders", equipment: "Dumbbell", format_id: "standard", type: "standard", same_weight_value: 20, set_notes: "12-15", rest_timer: "light" },
  { id: "demo-pushdown", name: "Tricep Pushdown", category: "Triceps", equipment: "Cable", format_id: "standard", type: "standard", same_weight_value: 50, set_notes: "10-12", rest_timer: "light" },
].map((e) => ({ set_overrides: {}, warmup_sets: null, metadata: {}, ...e }));

const WORKOUT = { id: WORKOUT_ID, name: "Push Day", exerciseIds: ["demo-bench", "demo-incline", "demo-lateral", "demo-pushdown"], format_overrides: {}, is_1rm: false, bench_variant: "upf" };

const NUMERIC = new Set(["oneRM", "sixRM", "threeRM", "same_weight_value"]);

// Follow along: the whole app is these few taps
const TRY = [
  [Play, "Tap Start", "Your first set lights up. The weight and reps are already there."],
  [CheckCircle2, "Tap Set complete", "That's the whole log. No typing numbers in."],
  [Timer, "Rest", "A timer counts down and shows what's next, so you can load the bar."],
  [Calculator, "Tap a weight", "See exactly which plates go on each side."],
  [Pencil, "Change a max", "Open an exercise, change the number, and every set updates."],
];

// What a color swatch looks like in a design: Modern's gradient, Retro's flat color
const swatchLook = (design, id) => {
  const hex = choiceHex(design, id);
  if (!hex) return design === "retro" ? "linear-gradient(135deg, #f3f1ec 0 50%, #1d1d1c 50% 100%)" : "linear-gradient(135deg, #3b82f6, #06b6d4 55%, #10b981)";
  if (design === "retro") return hex;
  const [a, b, c] = modernStops(hex).map((s) => `rgb(${s.map(Math.round).join(" ")})`);
  return `linear-gradient(135deg, ${a}, ${b} 55%, ${c})`;
};

/** Try the looks: Modern or Retro, nine colors, light or dark. Nothing is saved. */
const TryLook = ({ look, change }) => {
  const seg = (on) => `flex-1 inline-flex items-center justify-center gap-1.5 rounded-btn px-3 py-2 text-sm font-semibold transition-colors ${on ? "bg-primary text-on-accent" : "text-gray-dark hover:text-black"}`;
  return (
    <div id="looks" className="card p-5 scroll-mt-24">
      <h2 className="text-lg font-bold">Try a look</h2>
      <p className="text-sm text-gray-dark mt-1">Change it here and the whole demo follows. Nothing is saved.</p>
      <div className="mt-4 flex gap-1 p-1 rounded-btn border border-gray" role="radiogroup" aria-label="Design">
        {[
          ["glow", "Modern"],
          ["retro", "Retro"],
        ].map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={look.design === id} onClick={() => change({ design: id })} className={seg(look.design === id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Color">
        {ACCENT_CHOICES.map(([id, name]) => {
          const on = look.color === id;
          return (
            <button key={id} type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={() => change({ color: id })} className={`w-8 h-8 rounded-btn border grid place-items-center ${on ? "ring-2 ring-offset-2 ring-offset-white ring-black/60 border-transparent" : "border-gray"}`} style={{ background: swatchLook(look.design, id) }}>
              {on && <Check className="w-4 h-4" style={{ color: "#fff", filter: "drop-shadow(0 0 2px rgb(0 0 0 / .6))" }} aria-hidden />}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex gap-1 p-1 rounded-btn border border-gray" role="radiogroup" aria-label="Light or dark">
        {[
          ["light", "Light", Sun],
          ["dark", "Dark", Moon],
        ].map(([id, label, Icon]) => (
          <button key={id} type="button" role="radio" aria-checked={look.mode === id} onClick={() => change({ mode: id })} className={seg(look.mode === id)}>
            <Icon className="w-4 h-4" aria-hidden /> {label}
          </button>
        ))}
      </div>
    </div>
  );
};

const DemoPage = () => {
  usePageMeta({ title: "Try the free demo", description: "Run a real Push Day in your browser: every set worked out for you, one tap to check it off, a rest timer and a plate calculator. No spreadsheet, no sign-up." });
  const [look, changeLook] = useTryLook();
  // /demo#looks (from the landing page's themes section) goes straight to the look switcher
  useEffect(() => {
    if (window.location.hash === "#looks") document.getElementById("looks")?.scrollIntoView({ block: "start" });
  }, []);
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
            Your <span className="text-gradient">Push Day</span>, already planned
          </h1>
          <p className="mt-3 text-lg text-gray-dark max-w-2xl mx-auto">This is the real app. Tap Start and follow the highlighted set. Nothing is saved.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
          {/* The real day view */}
          <section className="card glow p-4 sm:p-6 min-w-0" aria-label="Demo workout">
            <WorkoutOverride value={demo}>
              <DailyCalendar key={run} weekDays={[today]} currentDayIndex={0} onDayChange={() => {}} hideDayNav />
            </WorkoutOverride>
          </section>

          <aside className="space-y-4 min-w-0">
            <TryLook look={look} change={changeLook} />
            {finished ? (
              <div className="rounded-xl p-[1.5px]" style={{ background: "var(--brand-gradient)", boxShadow: "var(--glow-strong)" }}>
                <div className="rounded-[11px] bg-white p-5 text-center">
                  <PartyPopper className="w-8 h-8 mx-auto text-secondary" />
                  <h2 className="text-xl font-bold mt-2">That's a workout.</h2>
                  <p className="text-sm text-gray-dark mt-1">That's all there is to it. Sign up and every workout runs like this, with your own lifts and your own week.</p>
                  <button onClick={() => navigate("/login?mode=signup")} className="btn w-full mt-4 inline-flex items-center justify-center">
                    Start free <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="card p-5">
                <h2 className="text-lg font-bold mb-3">Follow along</h2>
                <ol className="space-y-3">
                  {TRY.map(([Icon, title, copy]) => (
                    <li key={title} className="flex gap-3">
                      <span className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center bg-primary/10 border border-primary/25">
                        <Icon className="w-4 h-4 text-primary" />
                      </span>
                      <span className="text-sm">
                        <strong className="block">{title}</strong>
                        <span className="text-gray-dark">{copy}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <div className="card p-5">
              <p className="text-sm text-gray-dark">Like it? Add your lifts, pick your days, and the app plans every set from here on.</p>
              <button onClick={() => navigate("/login?mode=signup")} className="btn w-full mt-3">
                Sign up free
              </button>
              <button onClick={reset} className="btn btn-secondary w-full mt-2 inline-flex items-center justify-center">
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
