import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ChevronLeft, ChevronRight, CheckCircle2, TrendingUp, Moon, Target, Undo2, Play, Scale, Clock, ChevronDown, XCircle } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import { SET_KINDS, roundTo, oneRMTestConfig, deloadPercent, withFormatDetails, planWeightLabel, weightWord } from "../lib/formats";
import { formatWeight } from "../lib/settings";
import Modal from "./Modal";
import Sheet from "./Sheet";
import WorkoutPicker from "./WorkoutPicker";
import WeightInput from "./WeightInput";
import PlateCalculator from "./PlateCalculator";
import ExerciseCard from "./ExerciseCard";
import { isBarbellExercise } from "../lib/barbell";
import { setWorkoutOnScreen } from "../lib/restState";
import RestScreen from "./RestScreen";
import LiveWorkout, { setText } from "./LiveWorkout";
import SortableList from "./SortableList";
import { useTour } from "./tour/TourProvider";
import { restAfterSet, getRestTimer, restSecondsFromSettings, isFullRestAfterWarmup } from "../lib/rest";
import { setLabel, cycleSummary } from "../lib/cycles";
import { estimateSecondsForItems, formatDuration, big3ExerciseIds, workoutDurationMinutes } from "../lib/stats";
import { hapticTap } from "../lib/native";
import { getWorkoutMode, setWorkoutMode, clockSince } from "../lib/workoutMode";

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

const clockText = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** What the update-weight sheet calls the number: "1RM", or the plan's weight ("Bench 3x6-8 Weight"). */
const rmLabel = (m) => (m.test || m.basis?.key === "oneRM" || !m.format ? (m.basis?.key === "oneRM" || m.test ? "1RM" : "weight") : planWeightLabel(m.format));

/** Inline prompt when the weight a format needs hasn't been entered yet. */
const MissingWeight = ({ exercise, basis, format, owner, disabled }) => {
  const { updateExerciseFields } = useWorkout();
  const [value, setValue] = useState("");
  return (
    <div className="rounded-md border border-secondary bg-secondary/10 p-3 mb-2">
      <p className="text-sm mb-2">
        Enter your <strong>{basis.key === "oneRM" ? "1 rep max" : planWeightLabel(format)}</strong> to see today's weights.
      </p>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <WeightInput basisKey={basis.key} value={value} onChange={setValue} showHelp={false} id={`missing-${exercise.id}`} label={basis.key === "oneRM" ? "1RM" : planWeightLabel(format)} />
        </div>
        <button className="btn btn-sm mb-[22px]" disabled={disabled || !value} onClick={() => updateExerciseFields(exercise.id, owner ? { set_overrides: withFormatDetails(exercise, owner, { weight: Number(value) }) } : { [basis.field]: value })}>
          Save
        </button>
      </div>
    </div>
  );
};

/** Time since the workout started, ticking every second. */
const ElapsedClock = ({ since }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="tabular-nums">{clockSince(since, now)}</span>;
};

const DailyCalendar = ({ weekDays, currentDayIndex, onDayChange, hideDayNav = false }) => {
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
    findEntry,
  } = useWorkout();

  const date = weekDays[currentDayIndex];
  const key = getDateKey(date, profileData?.timezone);
  const entry = schedule[key];
  const workoutId = entry?.workout_id || null;
  const workout = workouts.find((w) => w.id === workoutId) || null;
  const isCompleted = !!entry?.completed;
  const isDeload = !!entry?.deload;
  const today = startOfDay(new Date());
  const isPast = startOfDay(date) < today;
  const isFuture = startOfDay(date) > today;
  const isToday = !isPast && !isFuture;
  const locked = isPast || isCompleted || isFuture;
  const startedAt = startedAtFor?.(key) || null;
  const started = !!startedAt;
  // A finished workout looks the same today as it will on later days: subtle green / red, no glow
  const review = isPast || isCompleted;
  const storageKey = `workout-${key}-${workoutId}`;

  const [completedSets, setCompletedSets] = useState({});
  const [prIncrements, setPrIncrements] = useState({});
  // 1RM tests: more attempts after the first, as jumps from the one before ({ exerciseId: [5, 10, ...] })
  const [moreAttempts, setMoreAttempts] = useState({});
  const [tested, setTested] = useState({}); // exerciseId -> new 1RM on test days
  const [rmModal, setRmModal] = useState(null); // { exercise, basis, value, test }
  const [plateFor, setPlateFor] = useState(null);
  const [editingId, setEditingId] = useState(null); // live view: edit an exercise without leaving
  const [editingFormatId, setEditingFormatId] = useState(null); // ...on the variation this workout uses
  const [showComplete, setShowComplete] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [restRequest, setRestRequest] = useState(null);
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const [live, setLive] = useState(false);
  // Live (one set at a time) or Standard (the list): the switch at the top right
  const [mode, setModeState] = useState(getWorkoutMode);
  const setMode = (m) => {
    setModeState(m);
    setWorkoutMode(m);
  };
  const [resting, setResting] = useState(false);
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
      const all = {};
      baseItems.forEach(({ exercise, plan }) => plan.forEach((_, i) => (all[`${exercise.id}-${i}`] = true)));
      setCompletedSets(all);
    } else {
      setCompletedSets(readJSON(storageKey, {}));
    }
    setPrIncrements(readJSON(`${storageKey}-1rm`, {}));
    setMoreAttempts(readJSON(`${storageKey}-1rm-more`, {}));
    setTested({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, workoutId, isCompleted]);

  // Per-exercise progress
  const exProgress = (it) => {
    const done = it.plan.filter((_, i) => completedSets[`${it.exercise.id}-${i}`]).length;
    const finished = done === it.plan.length || (it.source === "test" && tested[it.exercise.id] !== undefined);
    return { done, total: it.plan.length, status: finished ? "complete" : done > 0 ? "partial" : "todo" };
  };

  // Today's order: dragged order for this day (kept on this device, like checked sets;
  // the saved workout isn't changed), with finished exercises locked at the top.
  // Everything downstream (live view, rest "up next", time left) follows this order.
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

  // First ever workout: a short tour of reordering and the live view (once; skippable)
  const { active: tourActive, start: startTour } = useTour();
  const firstEver = !Object.values(schedule).some((r) => r?.completed);
  useEffect(() => {
    if (tourActive || !workout || !isToday || isCompleted || !items.length || !firstEver || settings.tours?.firstWorkout) return;
    // Opened straight into the live view (Start workout on Home): start the tour there
    startTour("firstWorkout", live || params.get("live") ? "fw-current" : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout?.id, isToday, isCompleted, items.length, firstEver, settings.tours?.firstWorkout, tourActive]);
  const reorderDay = (ids) => {
    writeJSON(`${storageKey}-order`, ids);
    setOrderRev((n) => n + 1);
  };

  const totalSets = items.reduce((n, it) => n + it.plan.length, 0);
  const doneSets = items.reduce((n, it) => n + it.plan.filter((_, i) => completedSets[`${it.exercise.id}-${i}`]).length, 0);

  // Exercise cards: which are expanded. By default only the exercise you're on is open;
  // finished ones fold away. Tapping a card header overrides that until you change day or workout.
  const [openCards, setOpenCards] = useState({});
  useEffect(() => setOpenCards({}), [key, workoutId]);
  const currentExId = isCompleted || isPast ? null : items.find((it) => exProgress(it).status !== "complete")?.exercise.id ?? null;
  const isCardOpen = (id) => openCards[id] ?? id === currentExId;
  const toggleCard = (id) => setOpenCards((o) => ({ ...o, [id]: !isCardOpen(id) }));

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
        setResting(true);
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
        setResting(true); // hold the live view on this set until rest is over
        setRestRequest({
          id: `${Date.now()}-${++restSeq}`, // unique even if two rests start in the same millisecond
          timer,
          seconds,
          next: {
            exercise: upcoming.set.member || upcoming.it.exercise.name,
            set: upcoming.set.member
              ? `${upcoming.it.exercise.name} · round ${upcoming.set.round} of ${upcoming.set.rounds}`
              : `Set ${upcoming.j + 1} of ${upcoming.it.plan.length}${upcoming.set.kind !== "work" ? ` · ${SET_KINDS[upcoming.set.kind]?.label}` : ""}`,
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

  const finish = async () => {
    setBusy(true);
    const result = await saveSchedule(key, workoutId, { completed: true, completedAt: isPast ? new Date(`${key}T18:00:00`).toISOString() : new Date().toISOString() });
    if (result) {
      saveSession(
        key,
        workout,
        items.flatMap(({ exercise, format, plan }) => {
          const sets = plan.map((s, i) => ({ reps: s.reps, weight: s.weight, kind: s.kind, done: !!completedSets[`${exercise.id}-${i}`], memberId: s.memberId }));
          // A cycle is saved as each of its exercises, so history and set counts see them
          if (exercise.isCycle)
            return exercise.members.map((m) => ({
              exercise_id: m.exercise.id,
              name: m.exercise.name,
              format: `Cycle: ${exercise.name}`,
              cycle_id: exercise.id,
              sets: sets.filter((s) => s.memberId === String(m.exercise.id)).map(({ memberId, ...s }) => s),
            }));
          return [{ exercise_id: exercise.id, name: exercise.name, format: format.name, sets: sets.map(({ memberId, ...s }) => s) }];
        })
      );
      toast.success("Workout complete 💪");
    } else {
      toast.error("Couldn't save — check your connection");
    }
    setBusy(false);
    setShowComplete(false);
    setRestRequest(null);
    setLive(false);
  };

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

  const progress = (exercise, basis, increment, current, owner = null, format = null) => {
    const value = roundTo(Number(current) + increment, settings.rounding);
    setRmModal({ exercise, basis, value: String(value), test: false, owner, format });
  };

  // Today's workout in progress is on screen: the bottom workout bar steps aside
  const workoutShown = !!workout && isToday && !isCompleted;
  useEffect(() => {
    if (!workoutShown) return undefined;
    setWorkoutOnScreen(true);
    return () => setWorkoutOnScreen(false);
  }, [workoutShown]);

  // How long a finished workout took (first set -> Finish)
  const tookMinutes = isCompleted ? workoutDurationMinutes(entry, startedAtFor?.(key)) : null;

  const dayLabel = date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

  // Time left, from the real sets + the user's rest timers
  const secondsLeft = useMemo(
    () => estimateSecondsForItems(items, settings, (exId, i) => !!completedSets[`${exId}-${i}`]),
    [items, settings, completedSets]
  );
  const minutesLeft = Math.round(secondsLeft / 60);
  const finishAt = minutesLeft ? new Date(Date.now() + secondsLeft * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : null;

  // ?live=1 (the in-progress bar's play button) opens the live view directly,
  // starting the workout like Start in live mode
  useEffect(() => {
    if (params.get("live") && workout && !locked && isToday) {
      setLive(true);
      if (!started) markWorkoutStarted?.(key);
      params.delete("live");
      setParams(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout?.id]);

  const openUpdateWeight = (it) => setRmModal({ exercise: it.exercise, basis: it.basis, value: String(it.basisValue ?? ""), test: false, owner: it.weightOwner, format: it.format });

  return (
    <>
      <RestScreen
        request={restRequest}
        hidden={isCompleted || showComplete}
        compact={!live}
        buzz={buzzOn}
        onShowPlates={setPlateFor}
        onOpenChange={setResting}
      />
      {live && workout && (
        <LiveWorkout
          workoutName={workout.name}
          items={items}
          completedSets={completedSets}
          locked={locked}
          settings={settings}
          onToggle={toggleSet}
          onClose={() => setLive(false)}
          onUpdateWeight={openUpdateWeight}
          onEditExercise={(ex, formatId) => {
            setEditingFormatId(formatId || null);
            setEditingId(ex.id);
          }}
          onShowPlates={setPlateFor}
          isBarbell={(ex) => isBarbellExercise(ex, settings)}
          attemptWeight={attemptWeight}
          prIncrements={prIncrements}
          onChoosePr={choosePr}
          tested={tested}
          resting={resting}
          onFinish={() => setShowComplete(true)}
          onSaveTest={saveTestResult}
          awaitingNextAttempt={awaitingNextAttempt}
          onAddAttempt={addAttempt}
        />
      )}
      <WorkoutPicker
        open={showPicker}
        onClose={() => setShowPicker(false)}
        date={date}
        currentId={workoutId}
        onPick={(id) => {
          setShowPicker(false);
          if (id !== workoutId) setScheduleWorkout(key, id);
        }}
      />
      <Modal
        isOpen={showComplete}
        onClose={() => setShowComplete(false)}
        onConfirm={finish}
        title={isPast ? "Log this workout as done?" : "Done with your workout?"}
        message={isPast ? "We'll count it toward your streak." : "Nice work. It'll be saved to your history."}
        confirmText={busy ? "Saving…" : "Finish workout"}
        cancelText="Not yet"
        confirmDisabled={busy}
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
      <Sheet open={plateFor !== null} onClose={() => setPlateFor(null)} title={plateFor !== null ? `Load ${formatWeight(plateFor, settings)}` : ""}>
        {plateFor !== null && <PlateCalculator weight={plateFor} />}
      </Sheet>

      {/* Day navigation */}
      <div className={`flex justify-between items-center mb-4 ${hideDayNav ? "hidden" : ""}`}>
        <button
          onClick={() => onDayChange(currentDayIndex - 1)}
          aria-label="Previous day"
          className="p-2 rounded-md border border-gray disabled:opacity-30 hover:bg-gray-light"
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
          className="p-2 rounded-md border border-gray disabled:opacity-30 hover:bg-gray-light"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {!workout ? (
        <div className="text-center py-10">
          <Moon className="w-8 h-8 mx-auto text-gray-dark mb-2" />
          <p className="font-semibold">Rest day</p>
          {!isPast && (
            <button onClick={() => setShowPicker(true)} className="btn btn-sm mt-4">
              {workouts.length ? "Add a workout" : "Create a workout"}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Workout header: name and progress on the left, mode switch top right */}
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
                    <Clock className="w-3.5 h-3.5 inline -mt-0.5" aria-hidden /> <ElapsedClock since={startedAt} />
                  </>
                ) : null}
                {tookMinutes ? ` · Took ${formatDuration(tookMinutes)}` : ""}
                {isDeload ? ` · Deload (−${deloadPercent(settings.deloadPct)}%)` : ""}
                {minutesLeft > 0 && !isCompleted ? ` · ~${formatDuration(minutesLeft)}${isToday && doneSets > 0 ? " left" : ""}` : ""}
                {finishAt && isToday && !isCompleted ? ` · done ≈ ${finishAt}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {isCompleted ? (
                <>
                  <span className="text-success font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-5 h-5" /> Complete
                  </span>
                  {!isPast && (
                    <button onClick={undoComplete} className="text-xs text-gray-dark inline-flex items-center gap-1 hover:text-black">
                      <Undo2 className="w-3 h-3" /> Undo
                    </button>
                  )}
                </>
              ) : isPast ? (
                <span className="text-danger font-semibold inline-flex items-center gap-1">
                  <XCircle className="w-5 h-5" /> Missed
                </span>
              ) : (
                <div className="flex flex-col items-end gap-1.5">
                  {isToday && (
                    <div className="flex rounded-md border border-gray bg-white p-0.5" role="radiogroup" aria-label="Workout mode">
                      {[
                        ["standard", "Standard"],
                        ["live", "Live"],
                      ].map(([m, label]) => (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={mode === m}
                          onClick={() => {
                            setMode(m);
                            // Already under way: Live opens the live view
                            if (m === "live" && started) setLive(true);
                          }}
                          className={`px-2.5 py-1 rounded text-xs ${mode === m ? "chip-active" : "text-gray-dark hover:text-black hover:bg-gray-light"}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  <button onClick={() => setShowPicker(true)} className="text-xs text-gray-dark hover:text-primary">
                    Change
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Start: the clock starts here (and only here). Live mode opens the
              lyrics-style view, one set at a time; Standard stays on this list. */}
          {!isPast && !isCompleted && (!started || mode === "live") && (
            <button
              onClick={() => {
                if (!started) markWorkoutStarted?.(key);
                if (mode === "live") setLive(true);
              }}
              disabled={isFuture}
              data-tour="start-live"
              className="btn w-full flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Play className="w-4 h-4" /> {started ? "Resume live workout" : "Start"}
            </button>
          )}
          {isToday && !started && !isCompleted && <p className="text-xs text-gray-dark -mt-3 text-center">Tap Start to begin. The workout timer starts then.</p>}
          {!isPast && isCompleted && totalSets > 0 && (
            <button onClick={() => setLive(true)} className="btn btn-secondary btn-sm">
              View in live mode
            </button>
          )}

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
            getLabel={(id) => items.find((it) => it.exercise.id === id)?.exercise.name || "exercise"}
            locked={isPast || isCompleted ? items.map((it) => it.exercise.id) : doneExIds}
          >
          {(itemId, { itemProps, handle, locked: pinned }) => {
            const { exercise, effective, weightOwner, format, baseFormat, source, basis, basisValue, plan, topSetIndex } = items.find((it) => it.exercise.id === itemId);
            const isTest = source === "test";
            const missing = basis.field && basisValue === null;
            const warmupsDone = isTest && plan.slice(0, format.attemptIndex).every((_, i) => completedSets[`${exercise.id}-${i}`]);
            const attempt = isTest ? attemptWeight(exercise) : null;
            const testedValue = tested[exercise.id];
            const canEdit = !isPast && !isCompleted;
            const inc = Number(baseFormat?.progression?.increment) || 0;
            const prog = exProgress({ exercise, plan, source });
            const status = prog.status === "complete" ? "complete" : isPast && !isCompleted ? "missed" : prog.status;
            const open = isCardOpen(exercise.id);
            const bodyId = `ex-body-${exercise.id}`;
            // Past day: read-only, every card washed subtle green (finished) or subtle red (not finished)
            const PAST = {
              complete: { label: "Complete", pill: "bg-success/15 text-success", ring: "ex-complete", bar: "transparent", head: "ex-complete-fill", body: "ex-complete-fill" },
              missed: { label: prog.done ? `${prog.done}/${prog.total} · missed` : "Missed", pill: "bg-danger/15 text-danger", ring: "ex-missed", bar: "rgb(var(--c-success))", head: "ex-missed-fill", body: "ex-missed-fill" },
            };
            const STATUS = review ? PAST[status === "complete" ? "complete" : "missed"] : {
              complete: { label: "Complete", pill: "bg-on-accent/20 text-on-accent", ring: open ? "ex-complete" : "border-transparent", bar: "transparent" },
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
                className={`rounded-xl border bg-white overflow-hidden transition-shadow ${STATUS.ring} ${open ? "shadow-lg" : ""} ${exercise.id === currentExId && !open ? "glow" : ""}`}
              >
                {/* Whole header is tappable; the chevron is the accessible toggle.
                    Completed: solid deep-green fill with white text (≈5:1 contrast). */}
                <div
                  onClick={() => toggleCard(exercise.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left cursor-pointer select-none ${solid ? "text-white" : STATUS.head || ""}`}
                  style={solid ? { background: "var(--complete-bg)" } : undefined}
                >
                  {/* Grip only where it can move: finished exercises are pinned at the top */}
                  {!pinned && (itemId === firstMovableId ? <span data-tour="day-grip" className="inline-flex shrink-0">{handle}</span> : handle)}
                  <span
                    aria-hidden
                    className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-xs font-semibold ${
                      solid
                        ? "bg-white/20 text-white"
                        : done
                        ? "bg-success text-on-accent"
                        : review
                        ? "border-2 border-danger text-danger"
                        : status === "partial"
                        ? "border-2 border-primary text-primary"
                        : "border border-gray text-gray-dark"
                    }`}
                    style={
                      review && !done && prog.done
                        ? { background: `conic-gradient(rgb(var(--c-success) / 0.35) ${(prog.done / prog.total) * 360}deg, transparent 0)` }
                        : status === "partial" && !review
                        ? { background: `conic-gradient(rgb(var(--c-primary) / 0.25) ${(prog.done / prog.total) * 360}deg, transparent 0)` }
                        : undefined
                    }
                  >
                    {done ? <CheckCircle2 className="w-5 h-5" /> : prog.done || prog.total}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h5 className={`text-lg leading-tight line-clamp-2 break-words ${solid ? "text-white" : ""}`}>{exercise.name}</h5>
                  </div>
                  <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 shrink-0 ${STATUS.pill}`}>{STATUS.label}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCard(exercise.id);
                    }}
                    aria-expanded={open}
                    aria-controls={bodyId}
                    aria-label={`${open ? "Hide" : "Show"} sets for ${exercise.name}`}
                    className={`p-1 -mr-1 rounded-full shrink-0 ${solid ? "hover:bg-on-accent/15" : "hover:bg-gray-light"}`}
                  >
                    <ChevronDown aria-hidden className={`w-4 h-4 transition-transform ${solid ? "text-white/75" : "text-gray-dark"} ${open ? "rotate-180" : ""}`} />
                  </button>
                </div>
                {/* Thin per-exercise progress line under the header (the green fill says it all once complete) */}
                {!done && (
                  <div className={`mx-4 h-0.5 rounded-full overflow-hidden ${review ? "bg-danger/40" : "bg-gray-light"}`} aria-hidden>
                    <div className="h-full transition-all" style={{ width: `${(prog.done / prog.total) * 100}%`, background: STATUS.bar }} />
                  </div>
                )}

                {open && (
                <div id={bodyId} className={`px-4 pt-3 pb-4 ${review ? STATUS.body : done ? "ex-complete-fill" : ""}`}>
                {/* Format and weight: inside, so folded cards stay short */}
                <span className={`block text-xs truncate mb-1 ${solid ? "text-white/75" : source === "override" ? "text-primary" : "text-gray-dark"}`}>
                  {isTest ? `1RM test · current ${formatWeight(exercise.oneRM, settings)}` : exercise.isCycle ? (cycleSummary(exercise) === exercise.name ? format.name : `${cycleSummary(exercise)} · ${format.name.replace("Cycle · ", "")}`) : format.name}
                  {!isTest && basis.field && basisValue !== null ? ` · ${basis.key === "oneRM" ? "1RM " : ""}${formatWeight(basisValue, settings)}` : ""}
                </span>
                <div className="flex items-center justify-between gap-3 mb-2">
                  {exercise.isCycle ? (
                    <p className="text-[11px] text-gray-dark">
                      {exercise.cycle.rest_between ? `Rest ${clockText(exercise.cycle.rest_between)} between exercises · ` : "No rest between exercises · "}
                      {clockText(exercise.cycle.rest_after)} after each round
                    </p>
                  ) : (() => {
                    const t = getRestTimer(effective || exercise);
                    const s = restSecondsFromSettings(settings)[t];
                    return (
                      <p className="text-[11px] text-gray-dark">
                        {t[0].toUpperCase() + t.slice(1)} rest {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
                        {format.customized ? " · custom %" : ""}
                      </p>
                    );
                  })()}
                  {canEdit && basis.field && !isTest && !missing && (
                    <button onClick={() => setRmModal({ exercise, basis, value: String(basisValue ?? ""), test: false, owner: weightOwner, format })} className="btn btn-sm btn-secondary shrink-0 inline-flex items-center gap-1" aria-label={`Update weight for ${exercise.name}`}>
                      <Scale className="w-3.5 h-3.5" />
                      Update weight
                    </button>
                  )}
                </div>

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
                          className={`flex items-center gap-3 ${fade ? "opacity-40" : ""} ${review ? `rounded-md px-2 -mx-2 ${checked ? "bg-success/10" : "bg-danger/10"}` : ""}`}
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
                              {set.kind !== "work" && (
                                <span className={`text-[10px] uppercase tracking-wider rounded px-1 no-underline ${i === topSetIndex ? "bg-primary/10 text-primary" : "bg-gray-light text-gray-dark"}`}>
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

                {!isTest && canEdit && basis.field && !missing && (format.progression?.tip || inc > 0) && (
                  <div className="mt-2 flex items-center justify-between gap-3 flex-wrap">
                    {format.progression?.tip && <p className="text-xs text-gray-dark flex-1">💡 {format.progression.tip}</p>}
                    {inc > 0 && (
                      <button onClick={() => progress(exercise, basis, inc, basisValue, weightOwner, format)} className="text-xs text-success font-semibold inline-flex items-center gap-1 hover:underline">
                        <TrendingUp className="w-3.5 h-3.5" /> Hit it? +{inc} to {weightWord(basis)}
                      </button>
                    )}
                  </div>
                )}
                </div>
                )}
              </section>
            );
          }}
          </SortableList>

          {!locked && doneSets > 0 && doneSets < totalSets && (
            <button onClick={() => setShowComplete(true)} className="btn btn-secondary w-full">
              Finish early
            </button>
          )}
        </div>
      )}
    </>
  );
};

export default DailyCalendar;
