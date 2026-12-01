import React, { useState } from "react";
import { Play, CheckCircle2, Moon } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import WorkoutPicker from "./WorkoutPicker";
import Modal from "./Modal";
import { estimateWorkoutMinutes, formatDuration } from "../lib/stats";

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const WeeklyCalendar = ({ weekDays, onStartWorkout }) => {
  const { workouts, schedule, setScheduleWorkout, setDeload, profileData, exercises, customFormats, settings } = useWorkout();
  const [pickerDay, setPickerDay] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const today = startOfDay(new Date());

  const pick = (workoutId) => {
    const date = pickerDay;
    const key = getDateKey(date, profileData?.timezone);
    const current = schedule[key];
    setPickerDay(null);
    if ((current?.workout_id || null) === workoutId) return;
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
        onPick={pick}
      />
      <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
        {weekDays.map((date, idx) => {
          const key = getDateKey(date, profileData?.timezone);
          const entry = schedule[key];
          const workout = entry?.workout_id ? workouts.find((w) => w.id === entry.workout_id) : null;
          const day = startOfDay(date);
          const isToday = day.getTime() === today.getTime();
          const isPast = day < today;
          const done = !!entry?.completed && !!workout;
          const editable = !isPast && !done;

          return (
            <div
              key={key}
              className={`rounded-lg border p-3 flex md:flex-col gap-3 md:gap-2 items-center md:items-stretch transition ${
                isToday ? "border-primary border-2 bg-white" : done ? "border-success bg-success/5" : isPast ? "border-gray-light bg-gray-light/50" : "border-gray bg-white"
              }`}
            >
              <button
                onClick={() => editable && setPickerDay(date)}
                disabled={!editable}
                className={`flex-1 text-left min-w-0 ${editable ? "cursor-pointer" : "cursor-default"}`}
                aria-label={`${date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}: ${workout ? workout.name : "rest day"}${editable ? ". Change workout" : ""}`}
              >
                <p className={`text-xs ${isToday ? "text-primary font-semibold" : "text-gray-dark"}`}>
                  {isToday ? "Today" : date.toLocaleDateString("en-US", { weekday: "short" })} · {date.getDate()}
                </p>
                <p className={`font-semibold truncate ${isPast && !done ? "text-gray-dark" : ""}`}>
                  {workout ? workout.name : <span className="text-gray-dark font-normal inline-flex items-center gap-1"><Moon className="w-3.5 h-3.5" /> Rest</span>}
                </p>
                {workout && !done && !isPast && (
                  <p className="text-[11px] text-gray-dark">
                    ~{formatDuration(estimateWorkoutMinutes(workout, exercises, { customFormats, rounding: settings.rounding, settings, deload: !!entry?.deload }))}
                  </p>
                )}
                <p className="text-xs mt-0.5">
                  {done ? (
                    <span className="text-success inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Done
                    </span>
                  ) : isPast && workout ? (
                    <span className="text-danger">Missed</span>
                  ) : editable ? (
                    <span className="text-primary">{workout ? "Change" : "Add workout"}</span>
                  ) : null}
                </p>
              </button>
              {workout && editable && (
                <div className="flex md:flex-col items-end md:items-stretch gap-2 shrink-0">
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer text-gray-dark">
                    <input type="checkbox" checked={!!entry?.deload} onChange={(e) => setDeload(key, e.target.checked)} className="w-3.5 h-3.5" />
                    Deload
                  </label>
                  {isToday && (
                    <button onClick={() => onStartWorkout(idx)} className="btn btn-sm flex items-center justify-center gap-1">
                      <Play className="w-3.5 h-3.5" /> Start
                    </button>
                  )}
                </div>
              )}
              {workout && (done || isPast) && (
                <button onClick={() => onStartWorkout(idx)} className="text-xs text-gray-dark hover:text-black shrink-0">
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
