import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { X, Check, ChevronLeft, ChevronRight, Plus, Timer, Layers, Dumbbell, CalendarDays, ListChecks, Sparkles } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getTodayLocalDate } from "../utils/timezoneUtils";
import WeightInput from "./WeightInput";
import AddExerciseSheet from "./AddExerciseSheet";
import SortableList from "./SortableList";
import { UNIT_PRESETS } from "../lib/settings";
import { BIG3 } from "../lib/stats";
import { EXERCISE_LIBRARY } from "../lib/exerciseLibrary";
import { BUILT_IN_FORMATS, BASES, SET_KINDS } from "../lib/formats";
import { restSecondsFromSettings } from "../lib/rest";
import { buildProgramSchedule } from "../lib/programs";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const REST_CHOICES = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
const fmtSecs = (s) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`);

export const SLIDES = [
  { key: "welcome", title: "Welcome to Project 1,000", icon: Sparkles },
  { key: "exercises", title: "1. Add your exercises", icon: Dumbbell },
  { key: "workout", title: "2. Build a workout", icon: ListChecks },
  { key: "schedule", title: "3. Schedule it", icon: CalendarDays },
  { key: "formats", title: "How workout types work", icon: Layers },
  { key: "timers", title: "Light & heavy rest timers", icon: Timer },
  { key: "done", title: "You're ready", icon: Check },
];

/** Which setup steps the account has actually done. */
export const useSetupProgress = () => {
  const { exercises, workouts, schedule, profileData } = useWorkout();
  const today = getTodayLocalDate(profileData?.timezone);
  return {
    exercises: exercises.length > 0,
    workout: workouts.length > 0,
    schedule: Object.values(schedule).some((r) => r?.workout_id && (r.date || r.id) >= today),
  };
};

const GettingStartedGuide = ({ open, onClose, startAt = 0 }) => {
  const navigate = useNavigate();
  const { settings, updateSettings, exercises, workouts, addExercise, addWorkout, setScheduleWorkout, schedule, profileData } = useWorkout();
  const progress = useSetupProgress();
  const [i, setI] = useState(startAt);
  // Slide direction for the transition: next slides in from the right, back from the left
  const [dir, setDir] = useState(null);
  const goTo = (n) => {
    if (n === i || n < 0 || n >= SLIDES.length) return;
    setDir(n > i ? "right" : "left");
    setI(n);
  };
  const slideIndex = (key) => SLIDES.findIndex((s) => s.key === key);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);

  // Step 1: big 3 templates
  const [big3, setBig3] = useState(() => Object.fromEntries(BIG3.map((l) => [l.key, { include: true, oneRM: "" }])));
  // Step 2: workout draft
  const [workoutName, setWorkoutName] = useState("Day 1");
  const [picked, setPicked] = useState([]);
  // Step 3: schedule draft
  const [scheduleWorkoutId, setScheduleWorkoutId] = useState("");
  const [days, setDays] = useState([1, 3, 5]);
  const [scheduledMsg, setScheduledMsg] = useState("");

  useEffect(() => {
    if (open) {
      setI(startAt);
      setDir(null);
    }
  }, [open, startAt]);

  // Until the user touches the checkboxes, every exercise they've added (up to 8) is selected
  const [pickTouched, setPickTouched] = useState(false);
  const selectedIds = pickTouched ? picked : exercises.slice(0, 8).map((e) => e.id);
  const togglePick = (id) => {
    setPickTouched(true);
    setPicked(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  };
  // Workout order: drag to rearrange (new exercises join at the bottom)
  const [pickOrder, setPickOrder] = useState([]);
  const orderIds = [...pickOrder.filter((id) => exercises.some((e) => e.id === id)), ...exercises.map((e) => e.id).filter((id) => !pickOrder.includes(id))];
  useEffect(() => {
    if (!scheduleWorkoutId && workouts.length) setScheduleWorkoutId(workouts[0].id);
  }, [workouts, scheduleWorkoutId]);

  const existingByName = useMemo(() => new Set(exercises.map((e) => e.name.toLowerCase())), [exercises]);
  const secs = restSecondsFromSettings(settings);

  if (!open) return null;
  const slide = SLIDES[i];
  const Icon = slide.icon;
  const last = i === SLIDES.length - 1;

  const finish = async (go) => {
    await updateSettings({ onboardedAt: settings.onboardedAt || new Date().toISOString() }, { silent: true });
    onClose();
    if (go) navigate(go);
  };

  const addBig3 = async () => {
    setBusy(true);
    const ids = { ...settings.big3 };
    let added = 0;
    for (const lift of BIG3) {
      const choice = big3[lift.key];
      if (!choice.include || existingByName.has(lift.fullName.toLowerCase())) continue;
      const lib = EXERCISE_LIBRARY.find((e) => e.name === lift.fullName);
      const row = { name: lift.fullName, category: lib.category, format_id: lib.format, type: "tensets", rest_timer: lib.rest };
      if (choice.oneRM) row.oneRM = choice.oneRM;
      const created = await addExercise(row);
      if (created) {
        ids[lift.key] = created.id;
        added++;
      }
    }
    await updateSettings({ big3: ids }, { silent: true });
    setBusy(false);
    if (added) {
      toast.success("Big 3 added");
      // Step complete: on to building a workout (Back still works to add more)
      goTo(slideIndex("workout"));
    }
  };

  const createWorkout = async () => {
    if (!workoutName.trim() || !selectedIds.length) return toast.error("Name it and pick at least one exercise");
    setBusy(true);
    const ordered = orderIds.filter((id) => selectedIds.includes(id));
    const w = await addWorkout({ name: workoutName.trim(), exerciseIds: ordered, is_1rm: false, format_overrides: {}, bench_variant: "upf" });
    setBusy(false);
    if (w) {
      setScheduleWorkoutId(w.id);
      toast.success(`${w.name} created`);
      // Straight on to scheduling the workout they just made
      goTo(slideIndex("schedule"));
    }
  };

  const scheduleIt = async (weeks) => {
    const w = workouts.find((x) => x.id === scheduleWorkoutId);
    if (!w) return;
    setBusy(true);
    const today = getTodayLocalDate(profileData?.timezone);
    const dates =
      weeks === 0 ? [today] : buildProgramSchedule({ workouts: [{ name: w.name }] }, days, { weeks }).map((d) => d.date);
    let count = 0;
    for (const date of dates) {
      if (!schedule[date]?.completed) {
        await setScheduleWorkout(date, w.id, { silent: true });
        count++;
      }
    }
    setBusy(false);
    setScheduledMsg(`Scheduled ${w.name} on ${count} day${count === 1 ? "" : "s"}.`);
    toast.success(weeks === 0 ? `${w.name} is on for today` : `Scheduled ${w.name} on ${count} day${count === 1 ? "" : "s"}`);
    // Step complete: on to how workout types work
    goTo(slideIndex("formats"));
  };

  // Don't call a step done (or allow leaving the slide) while it's still saving
  const stepDone = !busy && { exercises: progress.exercises, workout: progress.workout, schedule: progress.schedule }[slide.key];

  return createPortal(
    <div className="fixed inset-0 z-[55] flex items-center justify-center p-3 sm:p-4 backdrop-blur-[2px]" style={{ background: "rgba(0,0,0,0.6)" }}>
      <AddExerciseSheet
        open={adding}
        onClose={() => setAdding(false)}
        // Adding an exercise completes step 1 too: move on behind the sheet
        onAdded={() => slide.key === "exercises" && goTo(slideIndex("workout"))}
      />
      <div role="dialog" aria-modal="true" aria-label="Getting started" className="bg-white w-full max-w-lg rounded-xl border border-gray shadow-2xl flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[92vh]">
        {/* Header: progress dots + close */}
        <div className="flex items-center justify-between px-5 pt-4">
          <div className="flex gap-1.5" aria-label={`Slide ${i + 1} of ${SLIDES.length}`}>
            {SLIDES.map((s, j) => (
              <button
                key={s.key}
                onClick={() => !busy && goTo(j)}
                aria-label={`Go to: ${s.title}`}
                className={`h-1.5 rounded-full transition-all ${j === i ? "w-6 bg-primary" : j < i ? "w-3 bg-primary/50" : "w-3 bg-gray"}`}
              />
            ))}
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Finish later" className="p-1.5 -mr-1.5 rounded-md hover:bg-gray-light text-gray-dark">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          key={i}
          className={`px-5 pt-3 pb-2 flex-1 overflow-y-auto overflow-x-hidden ${dir === "right" ? "slide-in-right" : dir === "left" ? "slide-in-left" : ""}`}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Icon className="w-4 h-4" />
            </span>
            <h3>{slide.title}</h3>
            {stepDone && (
              <span className="ml-auto text-xs text-success font-semibold inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Done
              </span>
            )}
          </div>

          {slide.key === "welcome" && (
            <div className="space-y-4 mt-3">
              <p className="text-gray-dark">
                Project 1,000 calculates every set from your maxes and tracks your road to a 1,000 lb Big 3 total. Three quick steps and you're training:
              </p>
              <ol className="space-y-2 text-sm">
                {["Add your exercises", "Build a workout from them", "Put it on your schedule"].map((t, n) => (
                  <li key={t} className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-gray-light flex items-center justify-center text-xs font-semibold">{n + 1}</span>
                    {t}
                  </li>
                ))}
              </ol>
              <div>
                <p className="font-semibold text-sm mb-2">I lift in</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["lb", "Pounds"],
                    ["kg", "Kilograms"],
                  ].map(([u, label]) => (
                    <button
                      key={u}
                      aria-pressed={settings.units === u}
                      onClick={() => {
                        const p = UNIT_PRESETS[u];
                        updateSettings({ units: u, rounding: p.rounding, goalTotal: p.goalTotal, barWeight: p.barWeight }, { silent: true });
                      }}
                      className={`rounded-md border-2 px-3 py-2 ${settings.units === u ? "border-primary bg-primary/10 font-semibold" : "border-gray"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {slide.key === "exercises" && (
            <div className="space-y-4 mt-3">
              <p className="text-sm text-gray-dark">
                Start with the Big 3 — they count toward your 1,000 lb total. Enter your 1 rep max if you know it (or estimate it), then add them.
              </p>
              {BIG3.map((lift) => {
                const exists = existingByName.has(lift.fullName.toLowerCase());
                const c = big3[lift.key];
                return (
                  <div key={lift.key} className={`rounded-lg border p-3 ${exists ? "border-success bg-success/5" : "border-gray"}`}>
                    <label className="flex items-center gap-2 font-semibold">
                      {exists ? (
                        <Check className="w-4 h-4 text-success" />
                      ) : (
                        <input
                          type="checkbox"
                          checked={c.include}
                          onChange={(e) => setBig3((b) => ({ ...b, [lift.key]: { ...c, include: e.target.checked } }))}
                          className="w-4 h-4"
                        />
                      )}
                      {lift.fullName}
                      <span className="text-xs font-normal text-gray-dark">· UFpwrLifter · heavy rest</span>
                    </label>
                    {!exists && c.include && (
                      <div className="mt-2">
                        <WeightInput
                          basisKey="oneRM"
                          label="1 Rep Max"
                          showHelp={false}
                          value={c.oneRM}
                          id={`guide-${lift.key}`}
                          onChange={(v) => setBig3((b) => ({ ...b, [lift.key]: { ...c, oneRM: v } }))}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
              <div className="flex flex-wrap gap-2">
                {BIG3.some((l) => big3[l.key].include && !existingByName.has(l.fullName.toLowerCase())) && (
                  <button className="btn btn-sm" onClick={addBig3} disabled={busy}>
                    {busy ? "Adding…" : "Add Big 3"}
                  </button>
                )}
                <button className="btn btn-sm btn-secondary flex items-center gap-1" onClick={() => setAdding(true)}>
                  <Plus className="w-4 h-4" /> Add another exercise
                </button>
              </div>
              {exercises.length > 0 && <p className="text-xs text-gray-dark">You have {exercises.length} exercise{exercises.length === 1 ? "" : "s"}.</p>}
            </div>
          )}

          {slide.key === "workout" && (
            <div className="space-y-4 mt-3">
              <p className="text-sm text-gray-dark">A workout is a list of exercises you do in one session, like “Push” or “Legs”. Tick what's in it and drag the grip to set the order. You can make more later.</p>
              {exercises.length === 0 ? (
                <p className="text-sm bg-gray-light rounded-md px-3 py-2">Add an exercise first (step 1).</p>
              ) : (
                <>
                  <div>
                    <label htmlFor="guide-wk-name" className="block mb-1">
                      Workout name
                    </label>
                    <input id="guide-wk-name" value={workoutName} onChange={(e) => setWorkoutName(e.target.value)} className="w-full" />
                  </div>
                  <div className="max-h-48 overflow-y-auto border border-gray-light rounded-md divide-y divide-gray-light">
                    <SortableList ids={orderIds} onReorder={setPickOrder} getLabel={(id) => exercises.find((e) => e.id === id)?.name || "exercise"}>
                      {(id, { itemProps, handle }) => {
                        const e = exercises.find((x) => x.id === id);
                        return (
                          <div {...itemProps} className="flex items-center gap-2 pl-3 pr-3 py-1 bg-white">
                            {handle}
                            <label className="flex flex-1 items-center gap-3 py-1 cursor-pointer">
                              <input type="checkbox" checked={selectedIds.includes(id)} onChange={() => togglePick(id)} className="w-4 h-4" />
                              {e.name}
                            </label>
                          </div>
                        );
                      }}
                    </SortableList>
                  </div>
                  <button className="btn btn-sm" onClick={createWorkout} disabled={busy}>
                    {busy ? "Creating…" : "Create workout"}
                  </button>
                  {workouts.length > 0 && <p className="text-xs text-gray-dark">Created: {workouts.map((w) => w.name).join(", ")}</p>}
                </>
              )}
            </div>
          )}

          {slide.key === "schedule" && (
            <div className="space-y-4 mt-3">
              <p className="text-sm text-gray-dark">Pick the days you train. You can change any day later from the Schedule tab.</p>
              {workouts.length === 0 ? (
                <p className="text-sm bg-gray-light rounded-md px-3 py-2">Create a workout first (step 2).</p>
              ) : (
                <>
                  <div>
                    <label htmlFor="guide-sched-workout" className="block mb-1">
                      Workout
                    </label>
                    <select id="guide-sched-workout" value={scheduleWorkoutId} onChange={(e) => setScheduleWorkoutId(e.target.value)} className="w-full">
                      {workouts.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <p className="font-medium text-sm mb-1">Training days</p>
                    <div className="flex gap-1">
                      {WEEKDAYS.map((d, n) => (
                        <button
                          key={d}
                          aria-pressed={days.includes(n)}
                          onClick={() => setDays((c) => (c.includes(n) ? c.filter((x) => x !== n) : [...c, n]))}
                          className={`flex-1 py-2 rounded-md text-xs border ${days.includes(n) ? "chip-active" : "border-gray"}`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn btn-sm" onClick={() => scheduleIt(4)} disabled={busy || !days.length}>
                      {busy ? "Scheduling…" : "Schedule next 4 weeks"}
                    </button>
                    <button className="btn btn-sm btn-secondary" onClick={() => scheduleIt(0)} disabled={busy}>
                      Just today
                    </button>
                  </div>
                  {scheduledMsg && !busy && <p className="text-sm text-success">{scheduledMsg}</p>}
                </>
              )}
            </div>
          )}

          {slide.key === "formats" && (
            <div className="space-y-3 mt-3">
              <p className="text-sm text-gray-dark">
                Every exercise has a <strong className="text-black">workout type</strong> (format). It decides your sets, and every weight is a % of one number you keep updated.
              </p>
              {BUILT_IN_FORMATS.map((f) => (
                <div key={f.id} className="rounded-lg border border-gray p-3">
                  <p className="font-semibold text-sm">
                    {f.name} <span className="font-normal text-gray-dark">· based on {BASES[f.basis].field ? BASES[f.basis].label : "bodyweight"}</span>
                  </p>
                  <p className="text-xs text-gray-dark">{f.description}</p>
                  <ol className="mt-2 text-xs divide-y divide-gray-light border-t border-gray-light" aria-label={`${f.name} sets`}>
                    {f.sets.map((set, n) => {
                      const reps = set.reps === null || set.reps === undefined || set.reps === "" ? "Your rep target" : `${set.reps} rep${String(set.reps) === "1" ? "" : "s"}`;
                      const load =
                        f.basis === "none"
                          ? "Bodyweight"
                          : f.basis === "weight" && Number(set.pct) === 100
                            ? "Working weight"
                            : `${set.pct}% of ${BASES[f.basis].short}`;
                      return (
                        <li key={n} className="flex items-center justify-between gap-3 py-1">
                          <span className="flex items-center gap-2">
                            <span className="w-10 text-gray-dark">Set {n + 1}</span>
                            {set.kind !== "work" && (
                              <span
                                className={`text-[10px] uppercase tracking-wider rounded px-1 ${set.kind === "top" ? "bg-primary/10 text-primary" : "bg-gray-light text-gray-dark"}`}
                              >
                                {SET_KINDS[set.kind]?.label}
                              </span>
                            )}
                          </span>
                          <span className="text-right">
                            {reps} <span className="text-gray-dark">·</span> <span className="font-semibold">{load}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
              <p className="text-xs text-gray-dark">
                Need something else? Build your own in Settings → Workout formats, give an exercise variations to use in certain workouts (e.g. heavy bench on Fridays), or tweak
                percentages per exercise in its <strong>Advanced</strong> tab.
              </p>
            </div>
          )}

          {slide.key === "timers" && (
            <div className="space-y-4 mt-3">
              <p className="text-sm text-gray-dark">
                Check off a set and a full-screen rest timer starts, showing what's up next. Rest matches the set:
              </p>
              {[
                ["restWarmupSeconds", "warmup", "Warm-up", "After every warm-up set."],
                ["restLightSeconds", "light", "Light", "Accessories — curls, raises, cable work."],
                ["restMediumSeconds", "medium", "Medium", "Compound lifts — bench, presses, rows, pull-ups."],
                ["restHeavySeconds", "heavy", "Heavy", "CNS-taxing lifts — heavy squats & deadlifts, and any 1–3 rep set at 85%+."],
              ].map(([key, tier, label, help]) => (
                <div key={key} className="rounded-lg border border-gray p-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm flex items-center gap-1.5">
                      <Timer className="w-4 h-4" /> {label} rest
                    </p>
                    <p className="text-xs text-gray-dark">{help}</p>
                  </div>
                  <select
                    aria-label={`${label} rest length`}
                    value={secs[tier]}
                    onChange={(e) => updateSettings({ [key]: Number(e.target.value) }, { silent: true })}
                    className="input-sm"
                  >
                    {REST_CHOICES.map((s) => (
                      <option key={s} value={s}>
                        {fmtSecs(s)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <p className="text-xs text-gray-dark">
                Each exercise picks light, medium or heavy for its working sets (Exercises → open one). Sounds and all four times are in Settings.
              </p>
            </div>
          )}

          {slide.key === "done" && (
            <div className="space-y-3 mt-3">
              <ul className="space-y-2 text-sm">
                {[
                  ["Exercises added", progress.exercises],
                  ["Workout created", progress.workout],
                  ["Workout scheduled", progress.schedule],
                ].map(([label, ok]) => (
                  <li key={label} className="flex items-center gap-2">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center ${ok ? "bg-success text-on-accent" : "bg-gray-light text-gray-dark"}`}>
                      {ok ? <Check className="w-3 h-3" /> : "–"}
                    </span>
                    {label}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-gray-dark">
                Tip: on workout days, open <strong className="text-black">Schedule → Day</strong>, check off sets as you go, and tap any weight to see the plates to load.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 px-5 py-4 border-t border-gray-light">
          {i > 0 ? (
            <button className="btn btn-secondary btn-sm flex items-center gap-1" onClick={() => goTo(i - 1)} disabled={busy}>
              <ChevronLeft className="w-4 h-4" /> Back
            </button>
          ) : (
            <button className="text-sm text-gray-dark hover:text-black" onClick={onClose}>
              Finish later
            </button>
          )}
          <div className="flex-1" />
          {last ? (
            <button className="btn btn-sm" onClick={() => finish(progress.schedule ? "/schedule?view=daily" : "/")}>
              {progress.schedule ? "Start training" : "Go to dashboard"}
            </button>
          ) : (
            <button className="btn btn-sm flex items-center gap-1" onClick={() => goTo(i + 1)} disabled={busy}>
              {["exercises", "workout", "schedule"].includes(slide.key) && !stepDone ? "Skip" : "Next"} <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default GettingStartedGuide;
