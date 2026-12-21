import React, { useState } from "react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import WorkoutPicker from "./WorkoutPicker";
import Modal from "./Modal";
import { dayWorkout } from "../lib/dayWorkout";

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

/**
 * Choosing a day's workout, shared by the week and month views: `open(date)` shows
 * the picker; `element` renders it (and the confirm for removing today's workout).
 * `onOneTime(date)` opens that day to build a one-time workout.
 */
const useDayPicker = ({ onOneTime } = {}) => {
  const { workouts, schedule, setScheduleWorkout, profileData, startedAtFor } = useWorkout();
  const [pickerDay, setPickerDay] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const keyOf = (d) => getDateKey(d, profileData?.timezone);
  const pickerKey = pickerDay ? keyOf(pickerDay) : null;

  const pick = (workoutId) => {
    const date = pickerDay;
    const key = keyOf(date);
    const current = schedule[key];
    setPickerDay(null);
    if ((current?.workout_id || null) === workoutId && !(workoutId === null && dayWorkout(current, workouts)?.custom)) return;
    // Removing today's in-progress workout loses checked-off sets: confirm first
    if (workoutId === null && startOfDay(date).getTime() === startOfDay(new Date()).getTime()) {
      setConfirmRemove(key);
      return;
    }
    setScheduleWorkout(key, workoutId);
  };

  const element = (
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
        currentId={pickerKey ? schedule[pickerKey]?.workout_id : null}
        custom={pickerKey ? !!dayWorkout(schedule[pickerKey], workouts)?.custom : false}
        started={pickerKey ? !!startedAtFor(pickerKey) && !schedule[pickerKey]?.completed : false}
        onPick={pick}
        onOneTime={
          onOneTime &&
          (async () => {
            const date = pickerDay;
            const key = keyOf(date);
            setPickerDay(null);
            // A saved workout makes way for the one-time one, then the day view opens to pick exercises
            if (schedule[key]?.workout_id) await setScheduleWorkout(key, null, { silent: true });
            onOneTime(date);
          })
        }
      />
    </>
  );

  return { open: setPickerDay, element };
};

export default useDayPicker;
