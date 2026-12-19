import React, { useMemo, useState } from "react";
import { useWorkout } from "../../context/WorkoutContext";
import { scheduleDateOf, trainedMinutes, formatDuration } from "../../lib/stats";
import { isWorkoutDay, dayWorkout } from "../../lib/dayWorkout";
import { isTrained, sessionSets } from "../../lib/session";

const PAGE = 20;

/** Days trained (finished, or with some sets checked off), newest first, each opening to its sets. `limit` shows only the latest few. */
const WorkoutLog = ({ limit = null }) => {
  const { schedule, workouts, sessions, startedAtFor } = useWorkout();
  const [count, setCount] = useState(limit || PAGE);
  const days = useMemo(
    () =>
      Object.values(schedule)
        .filter((r) => isWorkoutDay(r) && isTrained(r, sessions[scheduleDateOf(r)]))
        .sort((a, b) => (scheduleDateOf(a) < scheduleDateOf(b) ? 1 : -1)),
    [schedule, sessions]
  );
  if (!days.length) return <p className="text-sm text-gray-dark">Workouts show up here once you check off a set.</p>;
  return (
    <>
      <ul className="divide-y divide-gray-light">
        {days.slice(0, count).map((r) => {
          const date = scheduleDateOf(r);
          const w = dayWorkout(r, workouts);
          const s = sessions[date];
          const sets = sessionSets(s);
          const took = trainedMinutes(r, r.started_at || startedAtFor?.(date), s);
          return (
            <li key={date} className="py-3">
              <details>
                <summary className="flex items-center justify-between gap-3 cursor-pointer list-none">
                  <span>
                    <span className="font-medium">{w?.name || "Deleted workout"}</span>
                    {sets.done < sets.total && (
                      <span className="text-xs text-gray-dark">
                        {" "}
                        · {sets.done}/{sets.total} sets
                      </span>
                    )}
                    {r.deload && <span className="text-xs text-gray-dark"> · deload</span>}
                    {took && <span className="text-xs text-gray-dark"> · {formatDuration(took)}</span>}
                  </span>
                  <span className="text-sm text-gray-dark shrink-0">
                    {new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: limit ? undefined : "numeric" })}
                  </span>
                </summary>
                {s?.performed ? (
                  <ul className="mt-2 space-y-1 text-sm">
                    {s.performed.map((p, i) => (
                      <li key={`${p.exercise_id}-${i}`} className="flex justify-between gap-3">
                        <span>{p.name}</span>
                        <span className="text-gray-dark text-right">
                          {p.sets
                            .filter((x) => x.kind !== "warmup" && x.done)
                            .map((x) => `${x.weight ?? "BW"}${x.reps ? `×${x.reps}` : ""}`)
                            .join(", ") || "Not done"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-gray-dark mt-2">No set details were saved for this workout.</p>
                )}
              </details>
            </li>
          );
        })}
      </ul>
      {!limit && days.length > count && (
        <button type="button" onClick={() => setCount(count + PAGE)} className="btn btn-secondary w-full mt-3">
          Show more ({days.length - count} left)
        </button>
      )}
    </>
  );
};

export default WorkoutLog;
