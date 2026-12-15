import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Play, X, Timer } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import { formatWeight } from "../lib/settings";
import { REST_TIER_LABELS } from "../lib/rest";
import { useRest, setRest, useWorkoutOnScreen } from "../lib/restState";
import { playDone } from "../lib/sound";
import { getWorkoutMode, clockSince } from "../lib/workoutMode";

const readJSON = (k, fallback) => {
  try {
    const v = JSON.parse(localStorage.getItem(k));
    return v ?? fallback;
  } catch {
    return fallback;
  }
};

/**
 * Today's workout, if it's under way (started with Start, not finished):
 * name, sets done, time so far and the next set. Null otherwise.
 * Re-reads on every route change and every 30 seconds.
 */
export const useActiveWorkout = () => {
  const { schedule, workouts, exercises, findEntry, profileData, getPlan, startedAtFor, settings } = useWorkout();
  const location = useLocation();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  return useMemo(() => {
    const key = getDateKey(new Date(), profileData?.timezone);
    const entry = schedule?.[key];
    if (!entry?.workout_id || entry.completed) return null;
    const workout = workouts.find((w) => w.id === entry.workout_id);
    if (!workout) return null;
    const storageKey = `workout-${key}-${workout.id}`;
    const done = readJSON(storageKey, {});
    const startedAt = startedAtFor?.(key);
    if (!startedAt && !Object.values(done).some(Boolean)) return null;

    // Same order as the day view (a saved reorder, else the workout's)
    const order = readJSON(`${storageKey}-order`, []);
    const ids = [...(workout.exerciseIds || [])].sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
    });
    let total = 0;
    let doneCount = 0;
    let next = null;
    for (const id of ids) {
      const exercise = findEntry(id);
      if (!exercise) continue;
      const { plan } = getPlan(exercise, { workout, deload: !!entry.deload });
      plan.forEach((set, i) => {
        total += 1;
        if (done[`${id}-${i}`]) doneCount += 1;
        else if (!next) next = { exercise: set.memberExercise || exercise, set, i };
      });
    }
    const minutes = startedAt ? Math.max(0, Math.round((Date.now() - new Date(startedAt).getTime()) / 60000)) : null;
    return { key, workout, total, doneCount, next, minutes, startedAt, settings };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedule, workouts, exercises, findEntry, getPlan, startedAtFor, profileData?.timezone, location.pathname, tick]);
};

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * The rest timer, carried on with you when you leave the workout: counts down
 * above the workout bar, buzzes at the end, then clears itself.
 */
const RestRow = ({ rest, buzz }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
  const done = left === 0;
  useEffect(() => {
    if (!done) return undefined;
    if (buzz) playDone();
    const t = setTimeout(() => setRest(null), 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  const frac = rest.total ? Math.min(1, Math.max(0, (rest.endsAt - now) / (rest.total * 1000))) : 0;
  const label = REST_TIER_LABELS[rest.timer] || "Rest";
  return (
    <div className="max-w-5xl mx-auto px-4 pt-2" role="timer" aria-live="polite" aria-label={`${label}: ${done ? "done" : `${clock(left)} left`}`} data-rest-row>
      <div className="flex items-center gap-2 text-sm">
        <Timer className="w-4 h-4 text-on-accent/80 shrink-0" aria-hidden />
        <span className="text-[11px] uppercase tracking-[0.14em] text-on-accent/80">{label}</span>
        <span className={`ml-auto font-mono tabular-nums text-base ${done ? "font-semibold" : ""}`}>{done ? "Go" : clock(left)}</span>
        <button type="button" onClick={() => setRest(null)} aria-label="Dismiss rest timer" className="p-1 -mr-1 rounded-full hover:bg-on-accent/15 text-on-accent/80">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="h-1 mt-1.5 rounded-full bg-on-accent/25 overflow-hidden" aria-hidden>
        <div className="h-full rounded-full bg-on-accent" style={{ width: `${frac * 100}%` }} />
      </div>
    </div>
  );
};

/** Workout clock: time since Start, every second. */
const WorkoutClock = ({ since }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="font-mono tabular-nums">{clockSince(since, now)}</span>;
};

const elapsed = (m) => (m === null ? null : m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`);

/** Whether the bar shows: a workout under way that isn't on screen right now. */
export const useWorkoutBarShown = (active) => {
  const onScreen = useWorkoutOnScreen();
  return !!active && !onScreen;
};

/**
 * "Workout in progress" bar, docked on top of the bottom navigation whenever
 * today's workout isn't on screen (and its rest timer, if one is running).
 * Tap to jump back in.
 */
const ActiveWorkoutBar = ({ active }) => {
  const navigate = useNavigate();
  const shown = useWorkoutBarShown(active);
  const rest = useRest();
  if (!shown) return null;
  const { workout, doneCount, total, next, minutes, startedAt, settings } = active;
  const live = getWorkoutMode() === "live";
  const nextText = next
    ? `${next.exercise.name} · ${next.set.weight !== null && next.set.weight !== undefined ? formatWeight(next.set.weight, settings) : "Bodyweight"}${next.set.reps ? ` × ${next.set.reps}` : ""}`
    : "All sets done: finish your workout";
  return (
    <div className="bg-primary text-on-accent" data-active-workout>
      {rest && rest.endsAt > Date.now() - 4000 && <RestRow key={rest.id} rest={rest} buzz={settings?.restSound !== false} />}
      <div className="max-w-5xl mx-auto flex items-center gap-3 px-4 py-2">
        <button
          type="button"
          onClick={() => navigate("/schedule?view=daily")}
          className="min-w-0 flex-1 flex items-center gap-3 text-left"
          aria-label={`Workout in progress: ${workout.name}, ${doneCount} of ${total} sets${minutes !== null ? `, ${elapsed(minutes)}` : ""}. Next: ${nextText}. Open workout`}
        >
          <span className="relative flex w-2.5 h-2.5 shrink-0" aria-hidden>
            <span className="absolute inset-0 rounded-full bg-on-accent opacity-60 animate-ping" />
            <span className="relative w-2.5 h-2.5 rounded-full bg-on-accent" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold truncate">
              {workout.name}
              <span className="font-normal text-on-accent/80">
                {" "}
                · {doneCount}/{total} sets
              </span>
            </span>
            <span className="block text-xs text-on-accent/80 truncate">Next: {nextText}</span>
          </span>
          {startedAt && (
            <span className="shrink-0 text-base font-semibold" aria-hidden>
              <WorkoutClock since={startedAt} />
            </span>
          )}
        </button>
        {/* Live mode: straight back into the live view */}
        {live && (
          <button
            type="button"
            onClick={() => navigate("/schedule?view=daily&live=1")}
            aria-label="Resume live workout"
            className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center bg-on-accent text-primary"
          >
            <Play className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

export default ActiveWorkoutBar;
