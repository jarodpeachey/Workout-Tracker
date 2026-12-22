import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, CheckCircle2, CircleDashed, Moon, Target, Undo2, Play, Pause, Pencil, Clock, ChevronDown, XCircle, Plus, Check, X, BookOpen } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import { SET_KINDS, getWorkoutOverrideId, oneRMTestConfig, deloadPercent, withFormatDetails, planWeightLabel } from "../lib/formats";
import { formatWeight, unitLabel } from "../lib/settings";
import Modal from "./Modal";
import Sheet from "./Sheet";
import WorkoutPicker from "./WorkoutPicker";
import WeightInput from "./WeightInput";
import PlateCalculator from "./PlateCalculator";
import ExerciseCard from "./ExerciseCard";
import { isBarbellExercise } from "../lib/barbell";
import { setWorkoutOnScreen } from "../lib/restState";
import RestScreen from "./RestScreen";
import SortableList from "./SortableList";
import { useTour } from "./tour/TourProvider";
import { restAfterSet, isFullRestAfterWarmup } from "../lib/rest";
import { setLabel, cycleSummary } from "../lib/cycles";
import { typicalWorkoutMinutes, formatDuration, big3ExerciseIds, workoutDurationMinutes } from "../lib/stats";
import ExercisePicker from "./ExercisePicker";
import { hapticTap, keepScreenOn } from "../lib/native";
import { clockSince, setText } from "../lib/clock";
import { buildPerformed, doneFromPerformed, sessionSets } from "../lib/session";
import Collapse from "./motion/Collapse";
import { motionOff, EXIT_MS } from "../lib/motion";
import { elapsedSeconds } from "../lib/workoutTimer";
import { extrasOf, extraEntry, entryId } from "../lib/dayWorkout";
import WorkoutExerciseRow from "./WorkoutExerciseRow";
import { startLibraryTrip, useLibraryTrip, LIBRARY_PATH } from "../lib/libraryTrip";

let restSeq = 0;

const readJSON = (k, fallback) => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};
const writeJSON = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
};

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const prefersReducedMotion = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/** What the update-weight sheet calls the number: "1RM", or the plan's weight ("Bench 3x6-8 Weight"). */
const rmLabel = (m) => (m.test || m.basis?.key === "oneRM" || !m.format ? (m.basis?.key === "oneRM" || m.test ? "1RM" : "weight") : planWeightLabel(m.format));

/** Inline prompt when the weight a format needs hasn't been entered yet. */
const MissingWeight = ({ exercise, basis, format, owner, disabled }) => {
  const { updateExerciseFields } = useWorkout();
  const { settings } = useWorkout();
  const [value, setValue] = useState("");
  const id = `missing-${exercise.id}`;
  const name = basis.key === "oneRM" ? "1RM" : planWeightLabel(format);
  const save = () => updateExerciseFields(exercise.id, owner ? { set_overrides: withFormatDetails(exercise, owner, { weight: Number(value) }) } : { [basis.field]: value });
  // The input and its Save button share one row and one height, like every other control
  return (
    <div className="rounded-md border border-gray p-3 mb-2">
      <label htmlFor={id} className="block mb-2">
        Enter your {basis.key === "oneRM" ? "1 rep max" : planWeightLabel(format)} to see today's weights
      </label>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled && value) save();
        }}
      >
        <input id={id} type="number" inputMode="decimal" min="0" step="any" value={value} placeholder={`${name} (${unitLabel(settings)})`} onChange={(e) => setValue(e.target.value)} className="flex-1 min-w-0" />
        <button type="submit" className="btn shrink-0 h-[var(--control-h)] flex items-center" disabled={disabled || !value}>
          Save
        </button>
      </form>
    </div>
  );
};

/** Time since the workout started, ticking every second (stopped at `until` while paused). */
const ElapsedClock = ({ since, until }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="tabular-nums">{clockSince(since, until ?? now)}</span>;
};

const DailyCalendar = ({ weekDays, currentDayIndex, onDayChange, hideDayNav = false, openOneTime = false, onOneTimeOpened }) => {
  const {
    workouts,
    exercises,
    schedule,
    profileData,
    settings,
    getPlan,
    saveSchedule,
    saveSession,
    setDeload,
    setScheduleWorkout,
    updateExerciseFields,
    updateSettings,
    startedAtFor,
    markWorkoutStarted,
    timerFor,
    pauseWorkout,
    resumeWorkout,
    noteSetDone,
    sessions,
    findEntry,
    dayWorkoutFor,
    setDayExercises,
    makeDayCustom,
    cycles,
    customFormats,
  } = useWorkout();

  const date = weekDays[currentDayIndex];
  const key = getDateKey(date, profileData?.timezone);
  const entry = schedule[key];
  const workoutId = entry?.workout_id || null; // the saved workout (null on a custom day)
  // The day's workout: the scheduled one plus exercises added for today, or a one-time custom one
  const workout = dayWorkoutFor(key);
  const extraIds = workout?.extraIds || [];
  const isCompleted = !!entry?.completed;
  const isDeload = !!entry?.deload;
  const today = startOfDay(new Date());
  const isPast = startOfDay(date) < today;
  const isFuture = startOfDay(date) > today;
  const isToday = !isPast && !isFuture;
  const locked = isPast || isCompleted || isFuture;
  const startedAt = startedAtFor?.(key) || null;
  const started = !!startedAt;
  const timer = timerFor?.(key) || { startedAt, pausedAt: null, auto: false };
  const paused = isToday && !isCompleted && !!timer.pausedAt;
  const session = sessions?.[key];
  // A finished workout looks the same today as it will on later days: subtle green / red, no glow
  const review = isPast || isCompleted;
  const storageKey = `workout-${key}-${workout?.id ?? workoutId}`;

  const [completedSets, setCompletedSets] = useState({});
  const [prIncrements, setPrIncrements] = useState({});
  // 1RM tests: more attempts after the first, as jumps from the one before ({ exerciseId: [5, 10, ...] })
  const [moreAttempts, setMoreAttempts] = useState({});
  const [tested, setTested] = useState({}); // exerciseId -> new 1RM on test days
  const [rmModal, setRmModal] = useState(null); // { exercise, basis, value, test }
  const [plateFor, setPlateFor] = useState(null);
  const [editingId, setEditingId] = useState(null); // Edit exercise, without leaving the workout
  const [editingFormatId, setEditingFormatId] = useState(null); // ...on the variation this workout uses
  const [showComplete, setShowComplete] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [restRequest, setRestRequest] = useState(null);
  const [busy, setBusy] = useState(false);
  const buzzOn = settings.restSound !== false; // "restSound" now means vibrate (no sound)

  // Exercises with their plan for this day, in the workout's saved order
  const baseItems = useMemo(() => {
    if (!workout) return [];
    return (workout.exerciseIds || [])
      .map((id) => findEntry(id))
      .filter(Boolean)
      .map((exercise) => {
        const it = { exercise, ...getPlan(exercise, { workout, deload: isDeload }) };
        // 1RM test: each extra attempt is another single, the jump above the last one
        const extra = it.source === "test" ? moreAttempts[exercise.id] || [] : [];
        if (!extra.length) return it;
        const max = Number(exercise.oneRM) || 0;
        let w = max && prIncrements[exercise.id] ? max + prIncrements[exercise.id] : it.plan[it.format.attemptIndex]?.weight || max;
        const attempts = extra.map((jump) => {
          w += jump;
          return { reps: 1, weight: w, pct: max ? Math.round((w / max) * 100) : 100, kind: "top", notes: "", extraAttempt: true };
        });
        return { ...it, plan: [...it.plan, ...attempts] };
      });
  }, [workout, exercises, findEntry, getPlan, isDeload, moreAttempts, prIncrements]);

  useEffect(() => {
    if (isCompleted && workout) {
      // Finished: what was checked off (days from before sets were saved: all of it)
      setCompletedSets(doneFromPerformed(baseItems, session?.performed, true));
    } else {
      // Checked off on this device, else what was saved from another one
      let saved = readJSON(storageKey, null);
      if (!saved && session && String(session.workout_id || "custom") === String(workout?.id)) {
        saved = doneFromPerformed(baseItems, session.performed);
        if (isToday) writeJSON(storageKey, saved);
      }
      setCompletedSets(saved || {});
    }
    setPrIncrements(readJSON(`${storageKey}-1rm`, {}));
    setMoreAttempts(readJSON(`${storageKey}-1rm-more`, {}));
    setTested({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, isCompleted, isCompleted && session]);

  /** Save what's checked off so far: sets count even if the workout is never finished. */
  const track = (done, times = readJSON(`${storageKey}-times`, {})) =>
    // a custom workout isn't a saved one
    saveSession(key, workout.custom ? { ...workout, id: null } : workout, buildPerformed(items, done, times));

  // Per-exercise progress
  const exProgress = (it) => {
    const done = it.plan.filter((_, i) => completedSets[`${it.exercise.id}-${i}`]).length;
    // A 1RM test today is done once the new max is saved (after the last attempt it asks "go again?")
    const testing = it.source === "test" && !isCompleted && !isPast;
    const finished = (it.source === "test" && tested[it.exercise.id] !== undefined) || (done === it.plan.length && !testing);
    return { done, total: it.plan.length, status: finished ? "complete" : done > 0 ? "partial" : "todo" };
  };

  // Today's order: dragged order for this day (kept on this device, like checked sets;
  // the saved workout isn't changed), with finished exercises locked at the top.
  // Everything downstream (next set, rest "up next", time left) follows this order.
  // Read synchronously so the saved order is there on first paint (no reshuffle flash)
  const [orderRev, setOrderRev] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dayOrder = useMemo(() => readJSON(`${storageKey}-order`, []), [storageKey, orderRev]);
  const items = useMemo(() => {
    const rank = (id) => {
      const i = dayOrder.indexOf(id);
      return i < 0 ? Number.MAX_SAFE_INTEGER : i;
    };
    const ordered = baseItems
      .map((it, i) => ({ it, i }))
      .sort((a, b) => rank(a.it.exercise.id) - rank(b.it.exercise.id) || a.i - b.i)
      .map((x) => x.it);
    const done = ordered.filter((it) => exProgress(it).status === "complete");
    return [...done, ...ordered.filter((it) => !done.includes(it))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseItems, dayOrder, completedSets, tested]);
  const doneExIds = items.filter((it) => exProgress(it).status === "complete").map((it) => it.exercise.id);
  // The guide points at the first grip you can drag
  const firstMovableId = isPast || isCompleted ? null : items.map((it) => it.exercise.id).find((id) => !doneExIds.includes(id)) ?? null;

  // First ever workout: a short tour of reordering and checking off sets (once; skippable)
  const { active: tourActive, start: startTour } = useTour();
  const firstEver = !Object.values(schedule).some((r) => r?.completed);
  useEffect(() => {
    if (tourActive || !workout || !isToday || isCompleted || !items.length || !firstEver || settings.tours?.firstWorkout) return;
    startTour("firstWorkout");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout?.id, isToday, isCompleted, items.length, firstEver, settings.tours?.firstWorkout, tourActive]);
  const reorderDay = (ids) => {
    writeJSON(`${storageKey}-order`, ids);
    setOrderRev((n) => n + 1);
  };

  const totalSets = items.reduce((n, it) => n + it.plan.length, 0);
  const doneSets = items.reduce((n, it) => n + it.plan.filter((_, i) => completedSets[`${it.exercise.id}-${i}`]).length, 0);

  // Exercise cards: which are expanded. The exercise you're on is always open
  // (it can't fold); others are folded, and tapping one opens it until you
  // move on to the next exercise (or change day or workout).
  const [openCards, setOpenCards] = useState({});
  const currentExId = isCompleted || isPast ? null : items.find((it) => exProgress(it).status !== "complete")?.exercise.id ?? null;
  useLayoutEffect(() => setOpenCards({}), [storageKey, currentExId]); // before paint, so a quick tap is never undone
  // Grabbing a card's grip folds every card at once (the one you're on too), so
  // they're all one small size to drag past; the grabbed card stays under your finger.
  const [grabbing, setGrabbing] = useState(null); // { el, top, pad } of the pressed handle
  const isCardOpen = (id) => !grabbing && (id === currentExId || !!openCards[id]);
  const toggleCard = (id) => id !== currentExId && setOpenCards((o) => ({ ...o, [id]: !isCardOpen(id) }));
  const grabCard = (_id, el) => setGrabbing({ el, top: el.getBoundingClientRect().top });
  useLayoutEffect(() => {
    if (!grabbing?.el?.isConnected || grabbing.pad !== undefined) return;
    // Cards above it folded, so it moved up: scroll up with it. Near the top of the
    // page there isn't that much to scroll; a spacer over the list makes up the rest.
    const moved = grabbing.el.getBoundingClientRect().top - grabbing.top;
    const scroll = Math.max(moved, -window.scrollY);
    if (scroll) window.scrollBy(0, scroll);
    setGrabbing((g) => g && { ...g, pad: Math.max(0, scroll - moved) });
  }, [grabbing]);

  /** First set (in workout order) not yet checked off, given a completed map. */
  const nextOpenSet = (done) => {
    for (const it of items) {
      for (let j = 0; j < it.plan.length; j++) {
        const skip = it.source === "test" && tested[it.exercise.id] !== undefined;
        if (!done[`${it.exercise.id}-${j}`] && !skip) return { it, j, set: it.plan[j] };
      }
    }
    return null;
  };

  const toggleSet = (exerciseId, i) => {
    if (locked) return;
    // The clock (and checking off sets) starts with Start, on this view
    if (isToday && !started) {
      toast("Tap Start to begin your workout");
      return;
    }
    const k = `${exerciseId}-${i}`;
    // Sets go in order: no checking one off while an earlier one is open,
    // and no un-checking one while a later one is done
    const it = items.find((x) => x.exercise.id === exerciseId);
    if (it && !completedSets[k]) {
      const open = it.plan.findIndex((_, j) => j < i && !completedSets[`${exerciseId}-${j}`]);
      if (open >= 0) {
        toast(`Finish ${setLabel(it.plan[open], open)} first`);
        return;
      }
    }
    if (it && completedSets[k] && it.plan.some((_, j) => j > i && completedSets[`${exerciseId}-${j}`])) {
      toast("Un-check the later sets first");
      return;
    }
    if (!completedSets[k]) hapticTap();
    const next = { ...completedSets, [k]: !completedSets[k] };
    setCompletedSets(next);
    writeJSON(storageKey, next);
    const times = { ...readJSON(`${storageKey}-times`, {}) };
    if (next[k]) {
      times[k] = { at: new Date().toISOString(), t: elapsedSeconds(timer) };
      // Back at it: a paused workout carries on, and the 15 minutes start over
      if (paused) {
        resumeWorkout(key);
        toast("Workout resumed");
      } else noteSetDone?.(key);
    } else delete times[k];
    writeJSON(`${storageKey}-times`, times);
    track(next, times);
    const done = items.reduce((n, it) => n + it.plan.filter((_, j) => next[`${it.exercise.id}-${j}`]).length, 0);
    const finished = done === totalSets && totalSets > 0;
    // A 1RM test still deciding (go again, or save the new max) isn't done yet
    const testPending = items.some((it) => it.source === "test" && tested[it.exercise.id] === undefined);
    if (next[k] && finished && !testPending) {
      // Workout complete: no rest timer, close any that's running
      setRestRequest(null);
      setShowComplete(true);
      return;
    }
    if (next[k] && settings.restTimerAuto) {
      const item = items.find((it) => it.exercise.id === exerciseId);
      const upcoming = nextOpenSet(next);
      // Just made a 1RM attempt: rest, then decide on another one
      if (item?.source === "test" && i >= item.format.attemptIndex && tested[item.exercise.id] === undefined) {
        const { timer, seconds } = restAfterSet(item.effective || item.exercise, item.plan[i], settings);
        setRestRequest({
          id: `${Date.now()}-${++restSeq}`,
          timer,
          seconds,
          next: { exercise: item.exercise.name, set: "Next attempt?", detail: "Go again, or save your new 1RM", note: null, weight: null, barbell: false },
        });
        return;
      }
      if (item && upcoming) {
        const { timer, seconds } = restAfterSet(item.effective || item.exercise, item.plan[i], settings, {
          nextSet: item.plan[i + 1] || null,
          fullRest: isFullRestAfterWarmup(item.exercise, settings, big3ExerciseIds(exercises, settings)),
        });
        const weight = upcoming.it.source === "test" && upcoming.j === upcoming.it.format.attemptIndex ? attemptWeight(upcoming.it.exercise) : null;
        // A cycle with no rest between its exercises: straight on to the next one
        if (!(seconds > 0)) return;
        setRestRequest({
          id: `${Date.now()}-${++restSeq}`, // unique even if two rests start in the same millisecond
          timer,
          seconds,
          next: {
            exercise: upcoming.set.member || upcoming.it.exercise.name,
            set: upcoming.set.member
              ? `${upcoming.it.exercise.name} · round ${upcoming.set.round} of ${upcoming.set.rounds}`
              : `Set ${upcoming.j + 1} of ${upcoming.it.plan.length}${upcoming.set.kind === "warmup" ? ` · ${SET_KINDS[upcoming.set.kind]?.label}` : ""}`,
            detail: setText(upcoming.set, { weight, basis: upcoming.it.basis, settings }),
            note: upcoming.it !== item ? "New exercise" : upcoming.set.memberId && upcoming.set.memberId !== item.plan[i]?.memberId ? "Next in the cycle" : null,
            weight: weight ?? upcoming.set.weight ?? null,
            barbell: isBarbellExercise(upcoming.set.memberExercise || upcoming.it.exercise, settings),
          },
        });
      }
    }
  };

  const choosePr = (exerciseId, inc) => {
    const next = { ...prIncrements, [exerciseId]: inc };
    setPrIncrements(next);
    writeJSON(`${storageKey}-1rm`, next);
  };

  // 1RM test: after an attempt, go again (+5 / +10) or stop and save the new 1RM
  const addAttempt = (exerciseId, jump) => {
    const next = { ...moreAttempts, [exerciseId]: [...(moreAttempts[exerciseId] || []), jump] };
    setMoreAttempts(next);
    writeJSON(`${storageKey}-1rm-more`, next);
  };
  /** Weight of attempt row i (the first uses the chosen jump; extra ones carry their own). */
  const attemptRowWeight = (it, i) => (i === it.format.attemptIndex ? attemptWeight(it.exercise) ?? it.plan[i]?.weight : it.plan[i]?.weight);
  /** A test whose latest attempt is checked off and no 1RM saved yet: ask "go again?" */
  const awaitingNextAttempt = (it) =>
    it.source === "test" &&
    tested[it.exercise.id] === undefined &&
    it.format.attemptIndex !== undefined &&
    it.plan.length > it.format.attemptIndex &&
    !!completedSets[`${it.exercise.id}-${it.plan.length - 1}`];
  /** Heaviest attempt checked off: the starting point for the new 1RM. */
  const bestAttempt = (it) => {
    let best = null;
    for (let i = it.format.attemptIndex; i < it.plan.length; i++) {
      if (completedSets[`${it.exercise.id}-${i}`]) best = Math.max(best || 0, Number(attemptRowWeight(it, i)) || 0);
    }
    return best;
  };
  const saveTestResult = (it) =>
    setRmModal({
      exercise: it.exercise,
      basis: { ...it.basis, key: "oneRM", field: "oneRM", short: "1RM", label: "1 Rep Max" },
      value: String(bestAttempt(it) || it.exercise.oneRM || ""),
      test: true,
    });

  const attemptWeight = (exercise) => {
    const inc = prIncrements[exercise.id];
    const cur = Number(exercise.oneRM);
    return inc && cur ? cur + inc : null;
  };

  /** Finish with just the sets checked off, or mark the rest done too. */
  const finish = async (markAll = false) => {
    setBusy(true);
    const before = completedSets;
    const done = { ...completedSets };
    if (markAll) items.forEach(({ exercise, plan }) => plan.forEach((_, i) => (done[`${exercise.id}-${i}`] = true)));
    track(done);
    const result = await saveSchedule(key, workoutId, { completed: true, completedAt: isPast ? new Date(`${key}T18:00:00`).toISOString() : new Date(paused ? timer.pausedAt : Date.now()).toISOString() });
    if (result) {
      if (markAll) writeJSON(storageKey, done);
      toast.success(markAll || !unfinished ? "Workout complete 💪" : `Workout saved: ${doneSets}/${totalSets} sets`);
    } else {
      if (markAll) track(before);
      toast.error("Couldn't save — check your connection");
    }
    setBusy(false);
    setShowComplete(false);
    setRestRequest(null);
  };

  // Sets still to do (a saved 1RM test doesn't need its leftover attempts)
  const unfinished = !!nextOpenSet(completedSets);
  const testPending = items.some((it) => it.source === "test" && tested[it.exercise.id] === undefined);

  const undoComplete = async () => {
    const result = await saveSchedule(key, workoutId, { completed: false });
    if (result) toast.success("Marked as not done");
  };

  const saveRm = async () => {
    const { exercise, basis, value, test, owner } = rmModal;
    const label = rmLabel(rmModal);
    if (!value || Number(value) <= 0) return toast.error(`Enter a valid ${label}`);
    setBusy(true);
    // A variation with its own weight keeps it apart from the exercise's max
    const patch = owner ? { set_overrides: withFormatDetails(exercise, owner, { weight: Number(value) }) } : { [basis.field]: value };
    const ok = await updateExerciseFields(exercise.id, patch, { silent: true });
    setBusy(false);
    if (!ok) return;
    toast.success(`${exercise.name}: ${label} → ${formatWeight(value, settings)}`);
    setRmModal(null);
    if (test) {
      const next = { ...tested, [exercise.id]: value };
      setTested(next);
      const testItems = items.filter((it) => it.source === "test");
      const othersDone = items
        .filter((it) => it.source !== "test")
        .every((it) => it.plan.every((_, i) => completedSets[`${it.exercise.id}-${i}`]));
      if (testItems.every((it) => next[it.exercise.id] !== undefined) && othersDone) setShowComplete(true);
    }
  };

  // Sets checked off before they were saved one by one (or while offline): save them now
  useEffect(() => {
    if (!isToday || isCompleted || !workout || !items.length) return;
    const saved = readJSON(storageKey, {});
    const n = items.reduce((sum, it) => sum + it.plan.filter((_, i) => saved[`${it.exercise.id}-${i}`]).length, 0);
    if (n > 0 && n !== sessionSets(session).done) track(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, isToday]);

  // Today's workout in progress is on screen: the bottom workout bar steps aside
  const workoutShown = !!workout && isToday && !isCompleted;
  // Keep the screen on while today's workout is under way
  const keepAwake = workoutShown && started && !paused;
  useEffect(() => (keepAwake ? keepScreenOn() : undefined), [keepAwake]);
  useEffect(() => {
    if (!workoutShown) return undefined;
    setWorkoutOnScreen(true);
    return () => setWorkoutOnScreen(false);
  }, [workoutShown]);

  // How long a finished workout took (first set -> Finish)
  const tookMinutes = isCompleted ? workoutDurationMinutes(entry, startedAtFor?.(key)) : null;

  const dayLabel = date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

  // How long this workout usually takes (its average; new and custom ones: sets + rest, +30%)
  const usualMinutes = useMemo(
    () => (workout ? typicalWorkoutMinutes(workout, exercises, { customFormats, rounding: settings.rounding, settings, deload: isDeload, cycles, schedule, startedAtFor }) : 0),
    [workout, exercises, customFormats, settings, isDeload, cycles, schedule, startedAtFor]
  );

  // Adding exercises to this day only (or a one-time custom workout on a rest day)
  const [adding, setAdding] = useState(false);
  const pickable = useMemo(() => [...exercises, ...cycles.filter((c) => c.members.length >= 2)], [exercises, cycles]);
  const addExercise = (entryToAdd) => setDayExercises(key, [...extrasOf(entry), String(entryToAdd.id)]);
  const dropExtra = (id) => setDayExercises(key, extrasOf(entry).filter((x) => entryId(x) !== String(id)));
  const hasCheckedSets = (id) => items.some((it) => it.exercise.id === id && it.plan.some((_, i) => completedSets[`${id}-${i}`]));
  const removeExercise = (id) => {
    if (hasCheckedSets(id)) {
      toast("Un-check its sets first");
      return;
    }
    dropExtra(id);
  };
  // The variation an added exercise uses today (saved with it as "id@format")
  const setExtraVariation = (id, formatId) => {
    if (hasCheckedSets(id)) {
      toast("Un-check its sets first");
      return;
    }
    setDayExercises(key, extrasOf(entry).map((x) => (entryId(x) === String(id) ? extraEntry(id, formatId) : x)));
  };

  // Days only take your own exercises: a new one comes from the Exercise Library,
  // and back here it asks whether to add it
  const location = useLocation();
  const navigate = useNavigate();
  const canVisitLibrary = !location.pathname.startsWith("/demo");
  const toLibrary = () => {
    startLibraryTrip({
      kind: "day",
      dateKey: key,
      date: date.toISOString(),
      label: workout && !workout.custom ? workout.name : isToday ? "today's workout" : "this day's workout",
      path: location.pathname + location.search,
    });
    setAdding(false);
    navigate(LIBRARY_PATH);
  };
  const [trip] = useLibraryTrip((t) => t.kind === "day" && t.dateKey === key);
  const [offering, setOffering] = useState(null);
  useEffect(() => {
    if (!trip) return;
    setAdding(true);
    const ex = trip.added && exercises.find((e) => String(e.id) === trip.added.id);
    if (ex && !(workout?.exerciseIds || []).map(String).includes(String(ex.id))) setOffering(ex);
  }, [trip]);
  const customDay = !workout || workout.custom;

  // Taking an exercise off today's workout (the X by its fold arrow). One of the
  // scheduled workout's own makes today a one-time custom workout of the rest
  // (each keeping its variation); the saved workout doesn't change.
  const [removing, setRemoving] = useState(null); // exercise to confirm
  const isAdded = (id) => extraIds.map(String).includes(String(id));
  const lastOne = items.length <= 1;
  const removeFromDay = async () => {
    const exercise = removing;
    setRemoving(null);
    if (!exercise) return;
    const id = String(exercise.id);
    const name = exercise.name;
    const left = lastOne;
    let ok = true;
    if (customDay || isAdded(id)) dropExtra(id);
    else {
      const rest = items.filter((it) => String(it.exercise.id) !== id);
      ok = (await makeDayCustom(key, rest.map((it) => extraEntry(it.exercise.id, getWorkoutOverrideId(it.exercise, workout))))) !== false;
    }
    if (ok) toast.success(left ? "Removed. It's a rest day now" : `${name} removed`);
  };
  // Opened from the week view's "One-time workout"
  useEffect(() => {
    if (!openOneTime) return;
    setAdding(true);
    onOneTimeOpened?.();
  }, [openOneTime]);

  // The set you're on: highlighted, and kept in view as you check sets off
  const nextUp = isToday && started && !locked ? nextOpenSet(completedSets) : null;
  const nextKey = nextUp ? `${nextUp.it.exercise.id}-${nextUp.j}` : null;
  const scrollToNext = () =>
    document.querySelector("[data-next-set]")?.scrollIntoView?.({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  const lastExId = useRef(currentExId);
  useEffect(() => {
    if (!nextKey) return undefined;
    // after the card it's in has opened
    const raf = requestAnimationFrame(scrollToNext);
    // Moved to the next exercise: the cards are still folding, so settle once they're done
    const folded = lastExId.current !== currentExId && !motionOff() ? setTimeout(scrollToNext, EXIT_MS + 30) : null;
    lastExId.current = currentExId;
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(folded);
    };
  }, [nextKey]);

  return (
    <>
      <RestScreen
        request={restRequest}
        hidden={isCompleted || showComplete || paused}
        buzz={buzzOn}
        onShowPlates={setPlateFor}
        // Rest over (or skipped): back to the set you're on
        onOpenChange={(showing) => !showing && requestAnimationFrame(scrollToNext)}
      />
      <WorkoutPicker
        open={showPicker}
        onClose={() => setShowPicker(false)}
        date={date}
        currentId={workoutId}
        custom={!!workout?.custom}
        started={started && !isCompleted}
        onPick={(id) => {
          setShowPicker(false);
          if (id !== workoutId || (id === null && workout?.custom)) setScheduleWorkout(key, id);
        }}
        onOneTime={async () => {
          setShowPicker(false);
          // A saved workout makes way for the one-time one
          if (workoutId) await setScheduleWorkout(key, null, { silent: true });
          setAdding(true);
        }}
      />
      <Modal
        isOpen={showComplete}
        onClose={() => setShowComplete(false)}
        onConfirm={() => finish(false)}
        title={unfinished ? "Finish early?" : isPast ? "Log this workout as done?" : "Done with your workout?"}
        message={
          unfinished
            ? `You've done ${doneSets} of ${totalSets} sets. Finish with just those, or mark the rest complete too.`
            : isPast
            ? "We'll count it toward your streak."
            : "Every set is checked off. Finish now, or add another exercise and keep going."
        }
        confirmText={busy ? "Saving…" : unfinished ? "Finish incomplete" : "Finish workout"}
        // All sets done: room for one more exercise before it's saved
        extraText={unfinished ? "Mark all sets complete" : !isPast ? "Add another exercise" : undefined}
        onExtra={() => {
          if (unfinished) return finish(true);
          setShowComplete(false);
          setAdding(true);
        }}
        cancelText={unfinished || !isPast ? "Keep going" : "Not yet"}
        confirmDisabled={busy}
      />
      <Modal
        isOpen={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={removeFromDay}
        title={removing ? `Remove ${removing.name}?` : ""}
        message={
          !removing
            ? ""
            : lastOne
            ? "It's the only exercise left, so this day becomes a rest day."
            : customDay
            ? "It comes off this one-time custom workout."
            : isAdded(removing.id)
            ? "It was added for this day only. Your saved workout doesn't change."
            : `Today becomes a one-time custom workout without it. Your saved workout, ${workout?.name}, doesn't change.`
        }
        confirmText="Remove"
        cancelText="Keep it"
        variant="danger"
      />
      <Sheet open={!!rmModal} onClose={() => setRmModal(null)} title={rmModal ? `Update ${rmLabel(rmModal)}` : ""}>
        {rmModal && (
          <div className="space-y-4">
            <p className="text-gray-dark">
              New {rmLabel(rmModal)} for <strong className="text-black">{rmModal.exercise.name}</strong>. Every set's weight updates from this.
            </p>
            <WeightInput basisKey={rmModal.basis.key} label={rmLabel(rmModal)} value={rmModal.value} onChange={(v) => setRmModal({ ...rmModal, value: v })} autoFocus showHelp={false} />
            <button className="btn w-full" onClick={saveRm} disabled={busy}>
              {busy ? "Saving…" : `Save ${rmLabel(rmModal)}`}
            </button>
          </div>
        )}
      </Sheet>
      <Sheet
        open={!!editingId}
        onClose={() => setEditingId(null)}
        title="Edit exercise"
        wide
        footer={
          <button type="button" className="btn w-full" onClick={() => setEditingId(null)}>
            Done
          </button>
        }
      >
        {editingId && exercises.find((e) => e.id === editingId) && <ExerciseCard key={`${editingId}-${editingFormatId}`} exercise={exercises.find((e) => e.id === editingId)} defaultExpanded initialFormatId={editingFormatId} />}
      </Sheet>
      <Sheet
        open={adding}
        onClose={() => setAdding(false)}
        title={customDay ? "Custom workout" : "Add exercises"}
        footer={
          <button type="button" className="btn w-full" onClick={() => setAdding(false)}>
            Done
          </button>
        }
      >
        <p className="text-sm text-gray-dark mb-3">
          {customDay ? "A one-time set of exercises for this day. It isn't saved as a workout." : "For this day only. Your saved workout doesn't change."}
        </p>
        {extraIds.length > 0 && (
          <ul className="mb-4 space-y-1" aria-label="Added exercises">
            {extraIds.map((id) => {
              const e = findEntry(id);
              if (!e) return null;
              return (
                <WorkoutExerciseRow
                  key={id}
                  entry={e}
                  variation={workout?.format_overrides?.[id] || ""}
                  onVariation={(f) => setExtraVariation(id, f)}
                  onRemove={() => removeExercise(id)}
                  where={customDay ? "in this custom workout" : "for this day"}
                />
              );
            })}
          </ul>
        )}
        <ExercisePicker entries={pickable} excludeIds={workout?.exerciseIds || []} onPick={addExercise} placeholder={cycles.length ? "Find an exercise or cycle to add" : undefined}>
          {canVisitLibrary && (
            <button type="button" onClick={toLibrary} className="mt-2 text-sm text-primary inline-flex items-center gap-1 hover:underline">
              <BookOpen className="w-4 h-4" /> Add one from the Exercise Library
            </button>
          )}
        </ExercisePicker>
      </Sheet>
      <Modal
        isOpen={!!offering}
        onClose={() => setOffering(null)}
        onConfirm={() => {
          addExercise(offering);
          setOffering(null);
        }}
        title={offering ? `Add ${offering.name} to ${customDay ? (isToday ? "today" : "this day") : workout?.name}?` : ""}
        message={customDay ? "It's in My Exercises now. Add it to this custom workout?" : "It's in My Exercises now. Add it for this day only? Your saved workout doesn't change."}
        confirmText="Add it"
        cancelText="Not now"
      />
      <Sheet open={plateFor !== null} onClose={() => setPlateFor(null)} title={plateFor !== null ? `Load ${formatWeight(plateFor, settings)}` : ""}>
        {plateFor !== null && <PlateCalculator weight={plateFor} />}
      </Sheet>

      {/* Day navigation */}
      <div className={`flex justify-between items-center mb-4 ${hideDayNav ? "hidden" : ""}`}>
        <button
          onClick={() => onDayChange(currentDayIndex - 1)}
          aria-label="Previous day"
          className="btn btn-sm btn-secondary !px-3 disabled:opacity-30"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="text-center">
          <h3 className={isCompleted ? "text-success" : ""}>{isToday ? "Today" : dayLabel}</h3>
          {isToday && <p className="text-xs text-gray-dark">{dayLabel}</p>}
        </div>
        <button
          onClick={() => onDayChange(currentDayIndex + 1)}
          aria-label="Next day"
          className="btn btn-sm btn-secondary !px-3 disabled:opacity-30"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {!workout ? (
        <div className="text-center py-10">
          <Moon className="w-8 h-8 mx-auto text-gray-dark mb-2" />
          <p className="font-semibold">Rest day</p>
          {!isPast && (
            <>
              <button onClick={() => setShowPicker(true)} className="btn btn-sm mt-4">
                {workouts.length ? "Add a workout" : "Create a workout"}
              </button>
              <div className="mt-8 pt-6 border-t border-gray-light">
                <p className="text-sm text-gray-dark">Want a custom workout {isToday ? "today" : "this day"}? Create a one-time set of exercises.</p>
                <button onClick={() => setAdding(true)} className="btn btn-sm btn-secondary mt-3 inline-flex items-center">
                  <Plus className="w-4 h-4" /> Custom workout
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Workout header: name and progress on the left, status top right */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h4 className="text-xl flex items-center gap-2">
                {workout.name}
                {items.some((it) => it.source === "test") && (
                  <span className="text-[10px] uppercase tracking-wider bg-secondary/20 rounded px-1.5 py-0.5 inline-flex items-center gap-1">
                    <Target className="w-3 h-3" /> 1RM test
                  </span>
                )}
              </h4>
              <p className="text-sm text-gray-dark">
                {doneSets}/{totalSets} sets
                {started && isToday && !isCompleted ? (
                  <>
                    {" · "}
                    <Clock className="w-3.5 h-3.5 inline -mt-0.5" aria-hidden /> <ElapsedClock since={startedAt} until={paused ? timer.pausedAt : null} />
                    {paused ? " · Paused" : ""}
                  </>
                ) : null}
                {tookMinutes ? ` · Took ${formatDuration(tookMinutes)}` : ""}
                {isDeload ? ` · Deload (−${deloadPercent(settings.deloadPct)}%)` : ""}
                {usualMinutes > 0 && !isCompleted ? ` · ~${formatDuration(usualMinutes)}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {isCompleted ? (
                <>
                  <span className={`${doneSets < totalSets ? "text-partial" : "text-success"} font-semibold inline-flex items-center gap-1`}>
                    <CheckCircle2 className="w-5 h-5" /> {doneSets < totalSets ? "Finished" : "Complete"}
                  </span>
                  {!isPast && (
                    <button onClick={undoComplete} className="text-xs text-gray-dark inline-flex items-center gap-1 hover:text-black">
                      <Undo2 className="w-3 h-3" /> Undo
                    </button>
                  )}
                </>
              ) : isPast && doneSets > 0 ? (
                <span className="text-partial font-semibold inline-flex items-center gap-1">
                  <CircleDashed className="w-5 h-5" /> Not finished
                </span>
              ) : isPast ? (
                <span className="text-danger font-semibold inline-flex items-center gap-1">
                  <XCircle className="w-5 h-5" /> Missed
                </span>
              ) : (
                <div className="flex flex-col items-end gap-1.5">
                  <button onClick={() => setShowPicker(true)} className="text-xs text-gray-dark hover:text-primary">
                    Change
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Start: the workout timer starts here (and only here) */}
          {!isPast && !isCompleted && !started && (
            <button
              onClick={() => markWorkoutStarted?.(key)}
              disabled={isFuture}
              data-tour="start-workout"
              className="btn w-full flex items-center justify-center disabled:opacity-50"
            >
              <Play className="w-4 h-4" /> Start
            </button>
          )}
          {/* ...and the same button pauses and resumes it */}
          {isToday && !isCompleted && started && (
            <div>
              <button
                onClick={() => {
                  if (paused) return resumeWorkout(key);
                  setRestRequest(null);
                  pauseWorkout(key);
                }}
                className={`btn w-full flex items-center justify-center ${paused ? "" : "btn-secondary"}`}
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />} {paused ? "Resume workout" : "Pause workout"}
              </button>
              {paused && timer.auto && <p className="text-xs text-gray-dark mt-2 text-center">Paused after 15 minutes without a set. 5 minutes were taken off.</p>}
            </div>
          )}
          {isToday && !started && !isCompleted && <p className="text-xs text-gray-dark -mt-3 text-center">Tap Start to begin. The workout timer starts then.</p>}

          {/* Progress bar (not on a finished workout: the cards already show what got done) */}
          {!isCompleted && (
          <div className={`h-2 rounded-full overflow-hidden ${review ? "bg-danger/40" : "bg-gray-light"}`} role="progressbar" aria-valuemin={0} aria-valuemax={totalSets} aria-valuenow={doneSets} aria-label="Sets completed">
            <div
              className="h-full transition-all"
              style={
                review
                  ? { background: "rgb(var(--c-success))", width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }
                  : { background: "var(--brand-gradient)", boxShadow: "0 0 10px rgb(var(--c-glow) / 0.5)", width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }
              }
            />
          </div>
          )}

          {!locked && (
            <label className="flex items-center gap-3 cursor-pointer w-fit">
              <input type="checkbox" checked={isDeload} onChange={(e) => setDeload(key, e.target.checked)} className="w-5 h-5" />
              <span>
                <span className="font-semibold">Deload</span>
                <span className="text-sm text-gray-dark"> — lighten today's weights by {deloadPercent(settings.deloadPct)}%</span>
              </span>
            </label>
          )}
          {isFuture && <p className="text-sm bg-gray-light rounded-md px-3 py-2">Preview — you can check off sets on {date.toLocaleDateString("en-US", { weekday: "long" })}.</p>}

          {/* Drag the grip to reorder today's exercises; finished ones stay locked at the top.
              Upcoming days can be rearranged ahead of time; past/completed days are fixed. */}
          <SortableList
            ids={items.map((it) => it.exercise.id)}
            onReorder={reorderDay}
            onGrab={grabCard}
            onRelease={() => setGrabbing(null)}
            before={grabbing?.pad ? <div aria-hidden style={{ height: grabbing.pad }} /> : null}
            getLabel={(id) => items.find((it) => it.exercise.id === id)?.exercise.name || "exercise"}
            locked={isPast || isCompleted ? items.map((it) => it.exercise.id) : doneExIds}
          >
          {(itemId, { itemProps, handle, locked: pinned }) => {
            const { exercise, weightOwner, format, source, basis, basisValue, plan } = items.find((it) => it.exercise.id === itemId);
            const isTest = source === "test";
            const missing = basis.field && basisValue === null;
            const warmupsDone = isTest && plan.slice(0, format.attemptIndex).every((_, i) => completedSets[`${exercise.id}-${i}`]);
            const attempt = isTest ? attemptWeight(exercise) : null;
            const testedValue = tested[exercise.id];
            const canEdit = !isPast && !isCompleted;
            const prog = exProgress({ exercise, plan, source });
            const status = prog.status === "complete" ? "complete" : isPast && !isCompleted ? "missed" : prog.status;
            const open = isCardOpen(exercise.id);
            const bodyId = `ex-body-${exercise.id}`;
            // Past day: read-only, every card washed subtle green (finished), yellow (partly done) or red (not started)
            const PAST = {
              partial: { label: `${prog.done}/${prog.total} · partly done`, pill: "bg-partial/15 text-partial", ring: "ex-partial", bar: "rgb(var(--c-partial))", head: "ex-partial-fill", body: "ex-partial-fill" },
              complete: { label: "Complete", pill: "bg-success/15 text-success", ring: "ex-complete", bar: "transparent", head: "ex-complete-fill", body: "ex-complete-fill" },
              missed: { label: "Missed", pill: "bg-danger/15 text-danger", ring: "ex-missed", bar: "rgb(var(--c-danger))", head: "ex-missed-fill", body: "ex-missed-fill" },
            };
            const STATUS = review ? PAST[status === "complete" ? "complete" : prog.done ? "partial" : "missed"] : {
              complete: { label: "Complete", pill: "fill-chip", ring: open ? "ex-complete" : "border-transparent", bar: "transparent" },
              partial: { label: `${prog.done}/${prog.total} sets`, pill: "bg-primary/15 text-primary", ring: "border-primary/50", bar: "var(--brand-gradient)" },
              missed: { label: prog.done ? `${prog.done}/${prog.total} · missed` : "Missed", pill: "bg-danger/15 text-danger", ring: "border-danger/40", bar: "rgb(var(--c-danger))" },
              todo: { label: `${prog.total} sets`, pill: "bg-gray-light text-gray-dark", ring: "border-gray", bar: "transparent" },
            }[status];
            const done = status === "complete";
            const solid = done && !review; // finished exercise in a workout still going: solid green header

            return (
              <section
                {...itemProps}
                data-status={status}
                className={`rounded-xl border surface-sunk overflow-hidden transition-shadow ${STATUS.ring} ${open ? "shadow-lg" : ""} ${exercise.id === currentExId && !open ? "glow" : ""}`}
              >
                {/* Whole header is tappable; the chevron is the accessible toggle.
                    Completed: the global success fill, with its readable text. */}
                <div
                  onClick={() => toggleCard(exercise.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left select-none ${exercise.id === currentExId ? "" : "cursor-pointer"} ${solid ? "fill-success" : STATUS.head || ""}`}
                >
                  {/* Grip only where it can move: finished exercises are pinned at the top */}
                  {!pinned && (itemId === firstMovableId ? <span data-tour="day-grip" className="inline-flex shrink-0">{handle}</span> : handle)}
                  <div className="min-w-0 flex-1">
                    <h5 className={`text-lg leading-tight line-clamp-2 break-words `}>{exercise.name}</h5>
                  </div>
                  <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 shrink-0 ${STATUS.pill}`}>{STATUS.label}</span>
                  {/* Take it off today (nothing checked off yet) */}
                  {canEdit && !prog.done && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRemoving(exercise);
                      }}
                      aria-label={`Remove ${exercise.name} from this workout`}
                      className={`p-1 rounded-btn shrink-0 ${solid ? "hover:bg-black/10" : "hover:bg-gray-light"} ${exercise.id === currentExId ? "-mr-1" : ""}`}
                    >
                      <X aria-hidden className={`w-4 h-4 ${solid ? "opacity-75" : "text-gray-dark"}`} />
                    </button>
                  )}
                  {/* The exercise you're on stays open: no fold toggle */}
                  {exercise.id !== currentExId && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCard(exercise.id);
                      }}
                      aria-expanded={open}
                      aria-controls={bodyId}
                      aria-label={`${open ? "Hide" : "Show"} sets for ${exercise.name}`}
                      className={`p-1 -mr-1 rounded-btn shrink-0 ${solid ? "hover:bg-black/10" : "hover:bg-gray-light"}`}
                    >
                      <ChevronDown aria-hidden className={`w-4 h-4 transition-transform ${solid ? "opacity-75" : "text-gray-dark"} ${open ? "rotate-180" : ""}`} />
                    </button>
                  )}
                </div>
                {/* Thin per-exercise progress line under the header (the green fill says it all once complete) */}
                {!done && (
                  <div className={`mx-4 h-0.5 rounded-full overflow-hidden ${review ? (prog.done ? "bg-partial/30" : "bg-danger/40") : "bg-gray-light"}`} aria-hidden>
                    <div className="h-full transition-all" style={{ width: `${(prog.done / prog.total) * 100}%`, background: STATUS.bar }} />
                  </div>
                )}

                <Collapse open={open} instant={!!grabbing}>
                <div id={bodyId} className={`px-4 pt-3 pb-4 ${review ? STATUS.body : done ? "ex-complete-fill" : ""}`}>
                {/* Past / finished: what was done, read-only */}
                {!canEdit && (
                  <span className={`block text-xs truncate mb-2 ${solid ? "opacity-75" : source === "override" ? "text-primary" : "text-gray-dark"}`}>
                    {isTest ? `1RM test · current ${formatWeight(exercise.oneRM, settings)}` : exercise.isCycle ? (cycleSummary(exercise) === exercise.name ? format.name : `${cycleSummary(exercise)} · ${format.name.replace("Cycle · ", "")}`) : format.name}
                    {!isTest && basis.field && basisValue !== null ? ` · ${basis.key === "oneRM" ? "1RM " : ""}${formatWeight(basisValue, settings)}` : ""}
                  </span>
                )}

                {missing && <MissingWeight exercise={exercise} basis={basis} format={format} owner={weightOwner} disabled={isPast} />}

                <ol className="space-y-1 text-sm">
                  {plan.map((set, i) => {
                    const k = `${exercise.id}-${i}`;
                    const checked = !!completedSets[k];
                    const isAttempt = isTest && i === format.attemptIndex;
                    const weight = isAttempt && attempt ? attempt : set.weight;
                    const fade = isTest && testedValue !== undefined && !checked;
                    return (
                      <React.Fragment key={i}>
                        {isAttempt && (
                          <li className="py-2" aria-hidden={false}>
                            <div className="flex items-center gap-2">
                              <div className={`flex-1 border-t-2 ${testedValue !== undefined ? "border-success" : "border-primary"}`} />
                              <span className={`text-xs font-bold ${testedValue !== undefined ? "text-success" : "text-primary"}`}>1RM PR ATTEMPT</span>
                              <div className={`flex-1 border-t-2 ${testedValue !== undefined ? "border-success" : "border-primary"}`} />
                            </div>
                            {warmupsDone && canEdit && testedValue === undefined && (
                              <div className="text-center mt-2">
                                <p className="text-sm mb-2">How much over your current PR ({formatWeight(exercise.oneRM, settings)})?</p>
                                <div className="flex justify-center gap-2">
                                  {oneRMTestConfig(settings.oneRMTest).jumps.map((n) => (
                                    <button
                                      key={n}
                                      onClick={() => choosePr(exercise.id, n)}
                                      aria-pressed={prIncrements[exercise.id] === n}
                                      className={`btn btn-sm ${prIncrements[exercise.id] === n ? "" : "btn-secondary"}`}
                                    >
                                      +{n} {settings.units === "kg" ? "kg" : "lbs"}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                            {attempt && <p className="text-center text-sm font-bold text-primary mt-2">Attempt: {formatWeight(attempt, settings)}</p>}
                          </li>
                        )}
                        <li
                          data-set-status={review ? (checked ? "done" : "missed") : undefined}
                          {...(k === nextKey ? { "data-next-set": "", "data-tour": "next-set", "aria-current": "step" } : {})}
                          className={`flex items-center gap-3 ${fade ? "opacity-40" : ""} ${review ? `rounded-md px-2 -mx-2 ${checked ? "bg-success/10" : "bg-danger/10"}` : ""} ${
                            k === nextKey ? "rounded-md px-2 -mx-2 bg-primary/10 ring-1 ring-primary/50 font-semibold scroll-my-24" : ""
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked || fade || (isToday && !started)}
                            onChange={() => toggleSet(exercise.id, i)}
                            aria-label={`Set ${i + 1} of ${exercise.name}`}
                            className="w-5 h-5 shrink-0 set-check"
                          />
                          <span className={`flex-1 flex items-center justify-between gap-2 py-1.5 ${checked ? "line-through opacity-50" : ""}`}>
                            <span className="flex items-center gap-2">
                              {setLabel(set, i)}
                              {set.kind === "warmup" && (
                                <span className="text-[10px] uppercase tracking-wider rounded px-1 no-underline bg-gray-light text-gray-dark">
                                  {SET_KINDS[set.kind]?.label}
                                </span>
                              )}
                            </span>
                            <span className="font-medium text-right">
                              {weight !== null && weight !== undefined && !isBarbellExercise(set.memberExercise || exercise, settings) ? (
                                formatWeight(weight, settings)
                              ) : weight !== null && weight !== undefined ? (
                                <button
                                  type="button"
                                  onClick={() => setPlateFor(weight)}
                                  className="underline decoration-dotted underline-offset-4 hover:text-primary"
                                  title="Show plates"
                                  aria-label={`${formatWeight(weight, settings)}: show plates`}
                                >
                                  {formatWeight(weight, settings)}
                                </button>
                              ) : basis.key === "none" ? (
                                "Bodyweight"
                              ) : (
                                "—"
                              )}
                              {set.reps !== null && set.reps !== undefined ? ` × ${set.reps}` : set.notes ? ` — ${set.notes}` : ""}
                            </span>
                          </span>
                        </li>
                      </React.Fragment>
                    );
                  })}
                </ol>

                {isTest && canEdit && warmupsDone &&
                  (testedValue !== undefined ? (
                    <p className="mt-3 px-3 py-2 bg-success/10 text-success text-sm rounded-md border border-success">New 1RM — {formatWeight(testedValue, settings)}</p>
                  ) : awaitingNextAttempt(items.find((x) => x.exercise.id === itemId)) ? (
                    // Latest attempt done: go again, or stop and save the new 1RM
                    <div className="mt-3 rounded-md border border-primary/40 bg-primary/5 px-3 py-3 text-center" data-next-attempt>
                      <p className="text-sm mb-2">
                        <strong>{formatWeight(attemptRowWeight(items.find((x) => x.exercise.id === itemId), plan.length - 1), settings)}</strong> done. Go again?
                      </p>
                      <div className="flex justify-center gap-2 flex-wrap">
                        {oneRMTestConfig(settings.oneRMTest).jumps.map((n) => (
                          <button key={n} onClick={() => addAttempt(exercise.id, n)} className="btn btn-sm">
                            +{n} {settings.units === "kg" ? "kg" : "lbs"}
                          </button>
                        ))}
                        <button onClick={() => saveTestResult(items.find((x) => x.exercise.id === itemId))} className="btn btn-sm btn-secondary">
                          No, save my new 1RM
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => saveTestResult(items.find((x) => x.exercise.id === itemId))} className="btn btn-sm mt-3">
                      Save 1RM result
                    </button>
                  ))}

                {/* The set you're on is in this exercise: check it off from here */}
                {nextUp && nextUp.it.exercise.id === exercise.id && (
                  <button type="button" onClick={() => toggleSet(exercise.id, nextUp.j)} className="btn btn-sm w-full mt-3 inline-flex items-center" aria-label={`Set complete: ${setLabel(nextUp.set, nextUp.j)} of ${exercise.name}`}>
                    <Check className="w-4 h-4" />
                    Set complete
                  </button>
                )}

                {/* Today / upcoming: edit the exercise without leaving the workout */}
                {canEdit && !exercise.isCycle && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFormatId(String(format?.id ?? ""));
                      setEditingId(exercise.id);
                    }}
                    className={`btn btn-sm btn-secondary w-full ${nextUp && nextUp.it.exercise.id === exercise.id ? "mt-2" : "mt-3"} inline-flex items-center`}
                    aria-label={`Edit ${exercise.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit exercise
                  </button>
                )}
                </div>
                </Collapse>
              </section>
            );
          }}
          </SortableList>

          {/* Add an exercise to this day only (even mid-workout) */}
          {!isPast && !isCompleted && (
            <div>
              <button type="button" onClick={() => setAdding(true)} className="btn btn-sm btn-secondary inline-flex items-center">
                <Plus className="w-4 h-4" /> Add exercise
              </button>
            </div>
          )}

          {!locked && doneSets > 0 && (unfinished || !testPending) && (
            <button onClick={() => setShowComplete(true)} className="btn btn-secondary w-full">
              {unfinished ? "Finish early" : "Finish workout"}
            </button>
          )}
        </div>
      )}
    </>
  );
};

export default DailyCalendar;
