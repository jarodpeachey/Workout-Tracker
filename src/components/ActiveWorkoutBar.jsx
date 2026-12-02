import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Play } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import { formatWeight } from "../lib/settings";

const readJSON = (k, fallback) => {
  try {
    const v = JSON.parse(localStorage.getItem(k));
    return v ?? fallback;
  } catch {
    return fallback;
  }
};

/**
 * Today's workout, if it's under way (at least one set checked, not finished):
 * name, sets done, time so far and the next set. Null otherwise.
 * Re-reads on every route change and every 30 seconds.
 */
export const useActiveWorkout = () => {
  const { schedule, workouts, exercises, profileData, getPlan, startedAtFor, settings } = useWorkout();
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
    if (!Object.values(done).some(Boolean)) return null;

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
      const exercise = exercises.find((e) => e.id === id);
      if (!exercise) continue;
      const { plan } = getPlan(exercise, { workout, deload: !!entry.deload });
      plan.forEach((set, i) => {
        total += 1;
        if (done[`${id}-${i}`]) doneCount += 1;
        else if (!next) next = { exercise, set, i };
      });
    }
    const startedAt = startedAtFor?.(key);
    const minutes = startedAt ? Math.max(0, Math.round((Date.now() - new Date(startedAt).getTime()) / 60000)) : null;
    return { key, workout, total, doneCount, next, minutes, settings };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedule, workouts, exercises, getPlan, startedAtFor, profileData?.timezone, location.pathname, tick]);
};

const elapsed = (m) => (m === null ? null : m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`);

/**
 * "Workout in progress" bar, docked on top of the bottom navigation on every
 * page except Schedule (where the workout itself is). Tap to jump back in.
 */
const ActiveWorkoutBar = ({ active }) => {
  const navigate = useNavigate();
  const location = useLocation();
  if (!active || location.pathname.startsWith("/schedule")) return null;
  const { workout, doneCount, total, next, minutes, settings } = active;
  const nextText = next
    ? `${next.exercise.name} · ${next.set.weight !== null && next.set.weight !== undefined ? formatWeight(next.set.weight, settings) : "Bodyweight"}${next.set.reps ? ` × ${next.set.reps}` : ""}`
    : "All sets done: finish your workout";
  return (
    <div className="border-b border-gray/70" data-active-workout>
      <div className="max-w-5xl mx-auto flex items-center gap-3 px-4 py-2">
        <button
          type="button"
          onClick={() => navigate("/schedule?view=daily")}
          className="min-w-0 flex-1 flex items-center gap-3 text-left"
          aria-label={`Workout in progress: ${workout.name}, ${doneCount} of ${total} sets${minutes !== null ? `, ${elapsed(minutes)}` : ""}. Next: ${nextText}. Open workout`}
        >
          <span className="relative flex w-2.5 h-2.5 shrink-0" aria-hidden>
            <span className="absolute inset-0 rounded-full bg-success opacity-60 animate-ping" />
            <span className="relative w-2.5 h-2.5 rounded-full bg-success" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold truncate">
              {workout.name}
              <span className="font-normal text-gray-dark">
                {" "}
                · {doneCount}/{total} sets{minutes !== null ? ` · ${elapsed(minutes)}` : ""}
              </span>
            </span>
            <span className="block text-xs text-gray-dark truncate">Next: {nextText}</span>
          </span>
        </button>
        {/* Live view straight away */}
        <button
          type="button"
          onClick={() => navigate("/schedule?view=daily&live=1")}
          aria-label="Resume live workout"
          className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-on-accent"
          style={{ background: "var(--brand-gradient)", boxShadow: "var(--glow)" }}
        >
          <Play className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default ActiveWorkoutBar;
