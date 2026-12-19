import React, { useState } from "react";
import { Play, CheckCircle2, CircleDashed, XCircle, Moon } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import WorkoutPicker from "./WorkoutPicker";
import Modal from "./Modal";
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
  const { workouts, schedule, setScheduleWorkout, profileData, exercises, cycles, customFormats, settings, startedAtFor, sessions, resumeWorkout } = useWorkout();
  const [pickerDay, setPickerDay] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const today = startOfDay(new Date());
  const active = useActiveWorkout(); // today's workout, if it's under way

  const pick = (workoutId) => {
    const date = pickerDay;
    const key = getDateKey(date, profileData?.timezone);
    const current = schedule[key];
    setPickerDay(null);
    if ((current?.workout_id || null) === workoutId && !(workoutId === null && dayWorkout(current, workouts)?.custom)) return;
    // Removing today's in-progress workout loses checked-off sets: confirm first
    if (workoutId === null && startOfDay(date).getTime() === today.getTime()) {
      setConfirmRemove(key);
      return;
    }
    setScheduleWorkout(key, workoutId);
  };

  return (
    <>
      <Modal
        isOpen={!!confirmRemove}
        onClose={() => setConfirmRemove(null)}
        onConfirm={() => {
          setScheduleWorkout(confirmRemove, null);
          setConfirmRemove(null);
        }}
        title="Remove today's workout?"
        message="Any sets you've checked off today will be cleared."
        confirmText="Remove"
        cancelText="Cancel"
        danger
      />
      <WorkoutPicker
        open={!!pickerDay}
        onClose={() => setPickerDay(null)}
        date={pickerDay}
        currentId={pickerDay ? schedule[getDateKey(pickerDay, profileData?.timezone)]?.workout_id : null}
        custom={pickerDay ? !!dayWorkout(schedule[getDateKey(pickerDay, profileData?.timezone)], workouts)?.custom : false}
        started={pickerDay ? !!startedAtFor(getDateKey(pickerDay, profileData?.timezone)) && !schedule[getDateKey(pickerDay, profileData?.timezone)]?.completed : false}
        onPick={pick}
        onOneTime={
          onOneTime &&
          (async () => {
            const date = pickerDay;
            const key = getDateKey(date, profileData?.timezone);
            setPickerDay(null);
            // A saved workout makes way for the one-time one, then the day view opens to pick exercises
            if (schedule[key]?.workout_id) await setScheduleWorkout(key, null, { silent: true });
            onOneTime(weekDays.findIndex((d) => getDateKey(d, profileData?.timezone) === key));
          })
        }
      />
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
          // Finished days: solid green; partly done: amber; missed days: solid red. White text, translucent white for secondary bits.
          const filled = done || partial || missed;

          return (
            <div
              key={key}
              data-status={partial ? "partial" : done ? "complete" : missed ? "missed" : undefined}
              className={`rounded-lg border p-3 flex md:flex-col gap-3 md:gap-2 items-center md:items-stretch transition ${
                filled
                  ? `border-transparent text-white shadow-md ${isToday ? "ring-2 ring-primary ring-offset-2 ring-offset-white" : ""}`
                  : isToday
                  ? "border-primary border-2 bg-white"
                  : isPast
                  ? "border-gray-light bg-gray-light/50"
                  : "border-gray bg-white"
              }`}
              style={filled ? { background: partial ? "var(--partial-bg)" : done ? "var(--complete-bg)" : "var(--missed-bg)" } : undefined}
            >
              <button
                onClick={() => editable && setPickerDay(date)}
                disabled={!editable}
                className={`flex-1 text-left min-w-0 ${editable ? "cursor-pointer" : "cursor-default"}`}
                aria-label={`${date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}: ${workout ? workout.name : "rest day"}${partial ? `, ${sets.done} of ${sets.total} sets done` : ""}${editable ? ". Change workout" : ""}`}
              >
                <p className={`text-xs ${filled ? `text-white/80 ${isToday ? "font-semibold" : ""}` : isToday ? "text-primary font-semibold" : "text-gray-dark"}`}>
                  {isToday ? "Today" : date.toLocaleDateString("en-US", { weekday: "short" })} · {date.getDate()}
                </p>
                <p className={`font-semibold truncate ${filled ? "text-white" : isPast ? "text-gray-dark" : ""}`}>
                  {workout ? workout.name : <span className="text-gray-dark font-normal inline-flex items-center gap-1"><Moon className="w-3.5 h-3.5" /> Rest</span>}
                </p>
                {workout && !done && !isPast && (
                  <p className="text-[11px] text-gray-dark">
                    ~{formatDuration(typicalWorkoutMinutes(workout, exercises, { customFormats, rounding: settings.rounding, settings, deload: !!entry?.deload, cycles, schedule, startedAtFor }))}
                  </p>
                )}
                <p className="text-xs mt-0.5">
                  {partial ? (
                    <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 bg-white/20 text-white font-semibold">
                      <CircleDashed className="w-3 h-3 shrink-0" aria-hidden /> {sets.done}/{sets.total} sets
                    </span>
                  ) : done ? (
                    <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 bg-white/20 text-white font-semibold">
                      <CheckCircle2 className="w-3 h-3" /> Done
                    </span>
                  ) : missed ? (
                    <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 bg-white/20 text-white font-semibold">
                      <XCircle className="w-3 h-3" /> Missed
                    </span>
                  ) : editable ? (
                    <span className="text-primary">{workout ? "Change" : "Add workout"}</span>
                  ) : null}
                </p>
                {partial && (
                  <span className="block h-1 mt-2 max-w-[10rem] rounded-full bg-white/25 overflow-hidden" aria-hidden>
                    <span className="block h-full rounded-full bg-[#fff]" style={{ width: `${(sets.done / sets.total) * 100}%` }} />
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
                  className="btn btn-sm flex items-center justify-center gap-1 shrink-0"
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
                <button onClick={() => onStartWorkout(idx)} className={`text-xs hover:underline shrink-0 ${filled ? "text-white/80 hover:text-white" : "text-primary"}`}>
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
