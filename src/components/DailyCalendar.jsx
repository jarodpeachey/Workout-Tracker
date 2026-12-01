import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ChevronLeft, ChevronRight, CheckCircle2, TrendingUp, Moon, Target, Undo2, Play, Scale, Clock } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import { SET_KINDS, roundTo, oneRMTestConfig } from "../lib/formats";
import { formatWeight } from "../lib/settings";
import Modal from "./Modal";
import Sheet from "./Sheet";
import WorkoutPicker from "./WorkoutPicker";
import WeightInput from "./WeightInput";
import PlateCalculator from "./PlateCalculator";
import RestScreen from "./RestScreen";
import LiveWorkout, { setText } from "./LiveWorkout";
import { restAfterSet, getRestTimer, restSecondsFromSettings } from "../lib/rest";
import { unlockAudio } from "../lib/sound";
import { estimateSecondsForItems, formatDuration } from "../lib/stats";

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

/** Inline prompt when the weight a format needs hasn't been entered yet. */
const MissingWeight = ({ exercise, basis, disabled }) => {
  const { updateExerciseFields } = useWorkout();
  const [value, setValue] = useState("");
  return (
    <div className="rounded-md border border-secondary bg-secondary/10 p-3 mb-2">
      <p className="text-sm mb-2">
        Enter your <strong>{basis.label}</strong> to see today's weights.
      </p>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <WeightInput basisKey={basis.key} value={value} onChange={setValue} showHelp={false} id={`missing-${exercise.id}`} label={basis.short} />
        </div>
        <button className="btn btn-sm mb-[22px]" disabled={disabled || !value} onClick={() => updateExerciseFields(exercise.id, { [basis.field]: value })}>
          Save
        </button>
      </div>
    </div>
  );
};

const DailyCalendar = ({ weekDays, currentDayIndex, onDayChange }) => {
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
  const storageKey = `workout-${key}-${workoutId}`;

  const [completedSets, setCompletedSets] = useState({});
  const [prIncrements, setPrIncrements] = useState({});
  const [tested, setTested] = useState({}); // exerciseId -> new 1RM on test days
  const [rmModal, setRmModal] = useState(null); // { exercise, basis, value, test }
  const [plateFor, setPlateFor] = useState(null);
  const [showComplete, setShowComplete] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [restRequest, setRestRequest] = useState(null);
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const [live, setLive] = useState(false);
  const [resting, setResting] = useState(false);
  const soundOn = settings.restSound !== false;

  // Exercises with their plan for this day
  const items = useMemo(() => {
    if (!workout) return [];
    return (workout.exerciseIds || [])
      .map((id) => exercises.find((e) => e.id === id))
      .filter(Boolean)
      .map((exercise) => ({ exercise, ...getPlan(exercise, { workout, deload: isDeload }) }));
  }, [workout, exercises, getPlan, isDeload]);

  useEffect(() => {
    if (isCompleted && workout) {
      const all = {};
      items.forEach(({ exercise, plan }) => plan.forEach((_, i) => (all[`${exercise.id}-${i}`] = true)));
      setCompletedSets(all);
    } else {
      setCompletedSets(readJSON(storageKey, {}));
    }
    setPrIncrements(readJSON(`${storageKey}-1rm`, {}));
    setTested({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, workoutId, isCompleted]);

  const totalSets = items.reduce((n, it) => n + it.plan.length, 0);
  const doneSets = items.reduce((n, it) => n + it.plan.filter((_, i) => completedSets[`${it.exercise.id}-${i}`]).length, 0);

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
    unlockAudio(); // browsers only allow timer sounds after a tap
    const k = `${exerciseId}-${i}`;
    const next = { ...completedSets, [k]: !completedSets[k] };
    setCompletedSets(next);
    writeJSON(storageKey, next);
    const done = items.reduce((n, it) => n + it.plan.filter((_, j) => next[`${it.exercise.id}-${j}`]).length, 0);
    const finished = done === totalSets && totalSets > 0;
    if (next[k] && finished) {
      // Workout complete: no rest timer, close any that's running
      setRestRequest(null);
      setShowComplete(true);
      return;
    }
    if (next[k] && settings.restTimerAuto) {
      const item = items.find((it) => it.exercise.id === exerciseId);
      const upcoming = nextOpenSet(next);
      if (item && upcoming) {
        const { timer, seconds } = restAfterSet(item.exercise, item.plan[i], settings);
        const weight = upcoming.it.source === "test" && upcoming.j === upcoming.it.format.attemptIndex ? attemptWeight(upcoming.it.exercise) : null;
        setResting(true); // hold the live view on this set until rest is over
        setRestRequest({
          id: Date.now(),
          timer,
          seconds,
          next: {
            exercise: upcoming.it.exercise.name,
            set: `Set ${upcoming.j + 1} of ${upcoming.it.plan.length}${upcoming.set.kind !== "work" ? ` · ${SET_KINDS[upcoming.set.kind]?.label}` : ""}`,
            detail: setText(upcoming.set, { weight, basis: upcoming.it.basis, settings }),
            note: upcoming.it !== item ? "New exercise" : null,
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
        items.map(({ exercise, format, plan }) => ({
          exercise_id: exercise.id,
          name: exercise.name,
          format: format.name,
          sets: plan.map((s, i) => ({ reps: s.reps, weight: s.weight, kind: s.kind, done: !!completedSets[`${exercise.id}-${i}`] })),
        }))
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
    const { exercise, basis, value, test } = rmModal;
    if (!value || Number(value) <= 0) return toast.error(`Enter a valid ${basis.short}`);
    setBusy(true);
    const ok = await updateExerciseFields(exercise.id, { [basis.field]: value }, { silent: true });
    setBusy(false);
    if (!ok) return;
    toast.success(`${exercise.name} ${basis.short} → ${formatWeight(value, settings)}`);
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

  const progress = (exercise, basis, increment) => {
    const current = Number(exercise[basis.field]);
    const value = roundTo(current + increment, settings.rounding);
    setRmModal({ exercise, basis, value: String(value), test: false });
  };

  const dayLabel = date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

  // Time left, from the real sets + the user's rest timers
  const secondsLeft = useMemo(
    () => estimateSecondsForItems(items, settings, (exId, i) => !!completedSets[`${exId}-${i}`]),
    [items, settings, completedSets]
  );
  const minutesLeft = Math.round(secondsLeft / 60);
  const finishAt = minutesLeft ? new Date(Date.now() + secondsLeft * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : null;

  // Dashboard "Start workout" opens the live view directly (?live=1)
  useEffect(() => {
    if (params.get("live") && workout && !locked) {
      setLive(true);
      params.delete("live");
      setParams(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout?.id]);

  const openUpdateWeight = (it) => setRmModal({ exercise: it.exercise, basis: it.basis, value: String(it.basisValue ?? ""), test: false });

  return (
    <>
      <RestScreen
        request={restRequest}
        hidden={isCompleted || showComplete}
        sound={soundOn}
        onToggleSound={() => updateSettings({ restSound: !soundOn }, { silent: true })}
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
          attemptWeight={attemptWeight}
          prIncrements={prIncrements}
          onChoosePr={choosePr}
          tested={tested}
          resting={resting}
          onFinish={() => setShowComplete(true)}
          onSaveTest={(it) =>
            setRmModal({
              exercise: it.exercise,
              basis: { ...it.basis, key: "oneRM", field: "oneRM", short: "1RM", label: "1 Rep Max" },
              value: String(attemptWeight(it.exercise) || it.exercise.oneRM || ""),
              test: true,
            })
          }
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
        message={isPast ? "We'll count it toward your streak." : "Nice work. We'll mark it complete and save it to your history."}
        confirmText={busy ? "Saving…" : "Finish workout"}
        cancelText="Not yet"
        confirmDisabled={busy}
      />
      <Sheet open={!!rmModal} onClose={() => setRmModal(null)} title={rmModal ? `Update ${rmModal.basis.short}` : ""}>
        {rmModal && (
          <div className="space-y-4">
            <p className="text-gray-dark">
              New {rmModal.basis.label.toLowerCase()} for <strong className="text-black">{rmModal.exercise.name}</strong>. Every set's weight updates from this.
            </p>
            <WeightInput basisKey={rmModal.basis.key} value={rmModal.value} onChange={(v) => setRmModal({ ...rmModal, value: v })} autoFocus showHelp={false} />
            <button className="btn w-full" onClick={saveRm} disabled={busy}>
              {busy ? "Saving…" : `Save ${rmModal.basis.short}`}
            </button>
          </div>
        )}
      </Sheet>
      <Sheet open={plateFor !== null} onClose={() => setPlateFor(null)} title={plateFor !== null ? `Load ${formatWeight(plateFor, settings)}` : ""}>
        {plateFor !== null && <PlateCalculator weight={plateFor} />}
      </Sheet>

      {/* Day navigation */}
      <div className="flex justify-between items-center mb-4">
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
          {/* Workout header */}
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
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
                {isDeload ? " · Deload (−25%)" : ""}
                {minutesLeft > 0 && !isCompleted ? ` · ~${formatDuration(minutesLeft)}${isToday && doneSets > 0 ? " left" : ""}` : ""}
                {finishAt && isToday && !isCompleted ? ` · done ≈ ${finishAt}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {isCompleted ? (
                <>
                  <span className="text-success font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-5 h-5" /> Complete
                  </span>
                  <button onClick={undoComplete} className="text-xs text-gray-dark inline-flex items-center gap-1 hover:text-black">
                    <Undo2 className="w-3 h-3" /> Undo
                  </button>
                </>
              ) : isPast ? (
                <>
                  <span className="text-danger text-sm">Missed</span>
                  <button onClick={() => setShowComplete(true)} className="btn btn-sm btn-secondary">
                    Log as done
                  </button>
                </>
              ) : (
                <button onClick={() => setShowPicker(true)} className="text-sm text-gray-dark hover:text-primary">
                  Change
                </button>
              )}
            </div>
          </div>

          {/* Live view: lyrics-style, one set at a time */}
          {!isPast && !isCompleted && (
            <button onClick={() => { unlockAudio(); setLive(true); }} disabled={isFuture} className="btn w-full flex items-center justify-center gap-2 disabled:opacity-50">
              <Play className="w-4 h-4" /> {doneSets > 0 ? "Resume live workout" : "Start live workout"}
            </button>
          )}
          {(isPast || isCompleted) && totalSets > 0 && (
            <button onClick={() => setLive(true)} className="btn btn-secondary btn-sm">
              View in live mode
            </button>
          )}

          {/* Progress bar */}
          <div className="h-2 rounded-full bg-gray-light overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={totalSets} aria-valuenow={doneSets} aria-label="Sets completed">
            <div className="h-full transition-all" style={{ background: "var(--brand-gradient)", boxShadow: "0 0 10px rgb(34 211 238 / 0.5)", width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }} />
          </div>

          {!locked && (
            <label className="flex items-center gap-3 cursor-pointer w-fit">
              <input type="checkbox" checked={isDeload} onChange={(e) => setDeload(key, e.target.checked)} className="w-5 h-5" />
              <span>
                <span className="font-semibold">Deload</span>
                <span className="text-sm text-gray-dark"> — lighten today's weights by 25%</span>
              </span>
            </label>
          )}
          {isFuture && <p className="text-sm bg-gray-light rounded-md px-3 py-2">Preview — you can check off sets on {date.toLocaleDateString("en-US", { weekday: "long" })}.</p>}

          {items.map(({ exercise, format, baseFormat, source, basis, basisValue, plan, topSetIndex }) => {
            const isTest = source === "test";
            const missing = basis.field && basisValue === null;
            const warmupsDone = isTest && plan.slice(0, format.attemptIndex).every((_, i) => completedSets[`${exercise.id}-${i}`]);
            const attempt = isTest ? attemptWeight(exercise) : null;
            const testedValue = tested[exercise.id];
            const exDone = plan.every((_, i) => completedSets[`${exercise.id}-${i}`]) || testedValue !== undefined;
            const canEdit = !isPast && !isCompleted;
            const inc = Number(baseFormat?.progression?.increment) || 0;

            return (
              <section key={exercise.id} className={`border-l-4 pl-4 ${exDone ? "border-success" : isPast && !isCompleted ? "border-danger" : "border-primary"}`}>
                <div className="flex items-start justify-between gap-3 mb-1">
                  <div className="min-w-0">
                    <h5 className="text-lg truncate">{exercise.name}</h5>
                    <p className={`text-xs ${source === "override" ? "text-primary" : "text-gray-dark"}`}>
                      {isTest ? `1RM test · current ${formatWeight(exercise.oneRM, settings)}` : format.name}
                      {!isTest && basis.field && basisValue !== null ? ` · ${basis.short} ${formatWeight(basisValue, settings)}` : ""}
                    </p>
                    {(() => {
                      const t = getRestTimer(exercise);
                      const s = restSecondsFromSettings(settings)[t];
                      return (
                        <p className="text-[11px] text-gray-dark">
                          {t[0].toUpperCase() + t.slice(1)} rest {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
                          {format.customized ? " · custom %" : ""}
                        </p>
                      );
                    })()}
                  </div>
                  {canEdit && basis.field && !isTest && !missing && (
                    <button onClick={() => setRmModal({ exercise, basis, value: String(basisValue ?? ""), test: false })} className="btn btn-sm btn-secondary shrink-0 inline-flex items-center gap-1" aria-label={`Update weight for ${exercise.name}`}>
                      <Scale className="w-3.5 h-3.5" />
                      Update weight
                    </button>
                  )}
                </div>

                {missing && <MissingWeight exercise={exercise} basis={basis} disabled={isPast} />}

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
                        <li className={`flex items-center gap-3 ${fade ? "opacity-40" : ""}`}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked || fade}
                            onChange={() => toggleSet(exercise.id, i)}
                            aria-label={`Set ${i + 1} of ${exercise.name}`}
                            className="w-5 h-5 shrink-0"
                            style={isCompleted ? { accentColor: "rgb(var(--c-success))" } : undefined}
                          />
                          <span className={`flex-1 flex items-center justify-between gap-2 py-1.5 ${checked ? "line-through opacity-50" : ""}`}>
                            <span className="flex items-center gap-2">
                              Set {i + 1}
                              {set.kind !== "work" && (
                                <span className={`text-[10px] uppercase tracking-wider rounded px-1 no-underline ${i === topSetIndex ? "bg-primary/10 text-primary" : "bg-gray-light text-gray-dark"}`}>
                                  {SET_KINDS[set.kind]?.label}
                                </span>
                              )}
                            </span>
                            <span className="font-medium text-right">
                              {weight !== null && weight !== undefined ? (
                                <button
                                  type="button"
                                  onClick={() => setPlateFor(weight)}
                                  className="underline decoration-dotted underline-offset-4 hover:text-primary"
                                  title="Show plates"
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
                  ) : (
                    <button
                      onClick={() => setRmModal({ exercise, basis: { ...basis, key: "oneRM", field: "oneRM", short: "1RM", label: "1 Rep Max" }, value: String(attempt || exercise.oneRM || ""), test: true })}
                      className="btn btn-sm mt-3"
                    >
                      Save 1RM result
                    </button>
                  ))}

                {!isTest && canEdit && basis.field && !missing && (format.progression?.tip || inc > 0) && (
                  <div className="mt-2 flex items-center justify-between gap-3 flex-wrap">
                    {format.progression?.tip && <p className="text-xs text-gray-dark flex-1">💡 {format.progression.tip}</p>}
                    {inc > 0 && (
                      <button onClick={() => progress(exercise, basis, inc)} className="text-xs text-success font-semibold inline-flex items-center gap-1 hover:underline">
                        <TrendingUp className="w-3.5 h-3.5" /> Hit it? +{inc} to {basis.short}
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })}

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
