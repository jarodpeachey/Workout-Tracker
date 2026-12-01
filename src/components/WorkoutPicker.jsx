import React from "react";
import { Check, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Sheet from "./Sheet";
import { useWorkout } from "../context/WorkoutContext";
import { isOneRMTestWorkout } from "../lib/formats";

/** Choose which workout goes on a day. */
const WorkoutPicker = ({ open, onClose, date, currentId, onPick }) => {
  const { workouts } = useWorkout();
  const navigate = useNavigate();
  const label = date?.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  const option = (id, text, sub) => (
    <button
      key={id || "none"}
      onClick={() => onPick(id)}
      className={`w-full flex items-center justify-between px-3 py-3 rounded-md border text-left ${
        (currentId || null) === id ? "border-primary bg-primary/5" : "border-gray hover:bg-gray-light"
      }`}
    >
      <span>
        <span className="font-medium">{text}</span>
        {sub && <span className="block text-xs text-gray-dark">{sub}</span>}
      </span>
      {(currentId || null) === id && <Check className="w-4 h-4 text-primary" />}
    </button>
  );
  return (
    <Sheet open={open} onClose={onClose} title={label ? `Workout for ${label}` : "Pick a workout"}>
      <div className="space-y-2">
        {option(null, "Rest day", "No workout")}
        {workouts.map((w) => option(w.id, w.name, `${(w.exerciseIds || []).length} exercises${isOneRMTestWorkout(w) ? " · includes 1RM test" : ""}`))}
        <button onClick={() => navigate("/workouts?new=1")} className="w-full flex items-center gap-2 px-3 py-3 text-primary text-sm hover:underline">
          <Plus className="w-4 h-4" /> Create a new workout
        </button>
      </div>
    </Sheet>
  );
};

export default WorkoutPicker;
