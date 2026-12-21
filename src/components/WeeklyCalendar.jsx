import React from "react";
import { Play, CheckCircle2, CircleDashed, XCircle, Moon } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import useDayPicker from "./useDayPicker";
import { typicalWorkoutMinutes, formatDuration } from "../lib/stats";
import { dayWorkout } from "../lib/dayWorkout";
import { sessionSets } from "../lib/session";
import { useActiveWorkout } from "./ActiveWorkoutBar";

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const WeeklyCalendar = ({ weekDays, onStartWorkout, onOneTime }) => {
  const { workouts, schedule, profileData, exercises, cycles, customFormats, settings, startedAtFor, sessions, resumeWorkout } = useWorkout();
  const today = startOfDay(new Date());
  const active = useActiveWorkout(); // today's workout, if it's under way
  const picker = useDayPicker({ onOneTime: onOneTime && ((date) => onOneTime(date)) });

  return (
    <>
      {picker.element}
      <div className="grid grid-cols-1 md:grid-cols-7 gap-2" data-tour="week-grid">
        {weekDays.map((date, idx) => {
          const key = getDateKey(date, profileData?.timezone);
          const entry = schedule[key];
          const workout = dayWorkout(entry, workouts); // scheduled (+ added exercises) or a custom one
          const day = startOfDay(date);
          const isToday = day.getTime() === today.getTime();
          const isPast = day < today;
          const done = !!entry?.completed && !!workout;
          const editable = !isPast && !done;
          const sets = sessionSets(sessions[key]);
          // Only some sets done: marked done anyway, or a past day never finished
          const partial = !!workout && (done ? sets.done < sets.total : isPast && sets.done > 0);
          const missed = isPast && !done && !!workout && !partial;
          // Finished days: success green; partly done: partial yellow; missed: error red (global status fills, each with its own readable text).
          const filled = done || partial || missed;

          return (
            <div
              key={key}
              data-tour={isToday ? "today" : undefined}
              data-status={partial ? "partial" : done ? "complete" : missed ? "missed" : undefined}
              className={`rounded-lg border p-3 flex md:flex-col gap-3 md:gap-2 items-center md:items-stretch transition ${
                filled
                  ? `border-transparent shadow-md ${partial ? "fill-partial" : done ? "fill-success" : "fill-error"} ${isToday ? "ring-2 ring-primary ring-offset-2 ring-offset-white" : ""}`
                  : isToday
                  ? "border-primary border-2 bg-white"
                  : isPast
                  ? "border-gray-light bg-gray-light/50"
                  : "border-gray bg-white"
              }`}
            >
              <button
                onClick={() => editable && picker.open(date)}
                disabled={!editable}
                className={`flex-1 text-left min-w-0 ${editable ? "cursor-pointer" : "cursor-default"}`}
                aria-label={`${date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}: ${workout ? workout.name : "rest day"}${partial ? `, ${sets.done} of ${sets.total} sets done` : ""}${editable ? ". Change workout" : ""}`}
              >
                <p className={`text-xs ${filled ? `opacity-80 ${isToday ? "font-semibold" : ""}` : isToday ? "text-primary font-semibold" : "text-gray-dark"}`}>
                  {isToday ? "Today" : date.toLocaleDateString("en-US", { weekday: "short" })} · {date.getDate()}
                </p>
                <p className={`font-semibold truncate ${filled ? "" : isPast ? "text-gray-dark" : ""}`}>
                  {workout ? workout.name : <span className="text-gray-dark font-normal inline-flex items-center gap-1"><Moon className="w-3.5 h-3.5" /> Rest</span>}
                </p>
                {workout && !done && !isPast && (
                  <p className="text-[11px] text-gray-dark">
                    ~{formatDuration(typicalWorkoutMinutes(workout, exercises, { customFormats, rounding: settings.rounding, settings, deload: !!entry?.deload, cycles, schedule, startedAtFor }))}
                  </p>
                )}
                <p className="text-xs mt-0.5">
                  {partial ? (
                    <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 fill-chip font-semibold">
                      <CircleDashed className="w-3 h-3 shrink-0" aria-hidden /> {sets.done}/{sets.total} sets
                    </span>
                  ) : done ? (
                    <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 fill-chip font-semibold">
                      <CheckCircle2 className="w-3 h-3" /> Done
                    </span>
                  ) : missed ? (
                    <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 fill-chip font-semibold">
                      <XCircle className="w-3 h-3" /> Missed
                    </span>
                  ) : editable ? (
                    <span className="text-primary">{workout ? "Change" : "Add workout"}</span>
                  ) : null}
                </p>
                {partial && (
                  <span className="block h-1 mt-2 max-w-[10rem] rounded-full fill-chip overflow-hidden" aria-hidden>
                    <span className="block h-full rounded-full bg-current" style={{ width: `${(sets.done / sets.total) * 100}%` }} />
                  </span>
                )}
              </button>
              {/* Opens the day; the workout (and its clock) starts there, with Start */}
              {workout && editable && isToday && (
                <button
                  onClick={() => {
                    if (active?.pausedAt) resumeWorkout(key);
                    onStartWorkout(idx);
                  }}
                  className="btn btn-sm flex items-center justify-center shrink-0"
                >
                  {active?.workout?.id === workout.id ? (
                    <>
                      <Play className="w-3.5 h-3.5" /> Resume
                    </>
                  ) : (
                    "View"
                  )}
                </button>
              )}
              {workout && (done || isPast) && (
                <button onClick={() => onStartWorkout(idx)} className={`text-xs hover:underline shrink-0 ${filled ? "opacity-80 hover:opacity-100" : "text-primary"}`}>
                  View
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};

export default WeeklyCalendar;
