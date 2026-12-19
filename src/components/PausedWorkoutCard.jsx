import React from "react";
import { useNavigate } from "react-router-dom";
import Modal from "./Modal";
import { useWorkout } from "../context/WorkoutContext";
import { clockSince } from "../lib/clock";

/** Pops up when you open the app to a paused workout, or when 15 minutes without a set pauses it. */
const PausedWorkoutCard = ({ active }) => {
  const { pauseSeen, setPauseSeen, resumeWorkout } = useWorkout();
  const navigate = useNavigate();
  if (!active?.pausedAt || pauseSeen === active.pausedAt) return null;
  const { key, workout, startedAt, pausedAt, autoPaused, doneCount, total } = active;
  const close = () => setPauseSeen(pausedAt);
  return (
    <Modal
      isOpen
      onClose={close}
      onConfirm={() => {
        close();
        resumeWorkout(key);
        navigate("/schedule?view=daily");
      }}
      title="Workout paused"
      confirmText="Resume workout"
      cancelText="Not now"
    >
      <div className="mb-6" data-paused-card>
        <p className="font-semibold">
          {workout.name} · {doneCount}/{total} sets · {clockSince(startedAt, pausedAt)}
        </p>
        <p className="text-sm text-gray-dark mt-1">
          {autoPaused ? "15 minutes went by without a set, so the timer was paused and 5 minutes taken off." : "The timer is stopped until you resume."}
        </p>
      </div>
    </Modal>
  );
};

export default PausedWorkoutCard;
