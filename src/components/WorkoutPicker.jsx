import React, { useEffect, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Sheet from "./Sheet";
import { useWorkout } from "../context/WorkoutContext";
import { isOneRMTestWorkout } from "../lib/formats";

/**
 * Choose which workout goes on a day: rest, a one-time workout (onOneTime), or a saved one.
 * `custom`: the day already has a one-time workout. `started`: its workout is under way,
 * so it can't become a one-time one (add exercises to it instead).
 */
const WorkoutPicker = ({ open, onClose, date, currentId, custom = false, started = false, onPick, onOneTime }) => {
  const { workouts } = useWorkout();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (open) setQuery("");
  }, [open]);
  const label = date?.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  const selected = custom ? "one-time" : currentId || null;
  const option = (id, text, sub, onClick = () => onPick(id)) => (
    <button
      key={id || "none"}
      type="button"
      onClick={onClick}
      aria-pressed={selected === id}
      data-tour="pick-workout"
      className={`w-full flex items-center justify-between px-3 py-3 rounded-btn border text-left ${
        selected === id ? "border-primary bg-primary/5" : "border-gray hover:bg-gray-light"
      }`}
    >
      <span>
        <span className="font-medium">{text}</span>
        {sub && <span className="block text-xs text-gray-dark">{sub}</span>}
      </span>
      {selected === id && <Check className="w-4 h-4 text-primary" />}
    </button>
  );
  const q = query.trim().toLowerCase();
  const shown = q ? workouts.filter((w) => w.name.toLowerCase().includes(q)) : workouts;
  return (
    <Sheet open={open} onClose={onClose} title={label ? `Workout for ${label}` : "Pick a workout"}>
      <div className="grid grid-cols-2 gap-2 mb-3">
        {[
          [null, "Rest day", () => onPick(null), false],
          ...(onOneTime ? [["one-time", "One-time", custom ? onClose : onOneTime, started && !custom]] : []),
        ].map(([id, text, onClick, disabled]) => (
          <button
            key={id || "rest"}
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-pressed={selected === id}
            className={`btn ${selected === id ? "" : "btn-secondary"} w-full inline-flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed ${onOneTime ? "" : "col-span-2"}`}
          >
            {selected === id && <Check className="w-4 h-4" />} {text}
          </button>
        ))}
      </div>
      {onOneTime && started && !custom && <p className="text-xs text-gray-dark -mt-1 mb-3">Workout started: use Add exercise to add to it.</p>}
      {workouts.length > 0 && (
        <div className="relative mb-3">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark" />
          <input type="search" placeholder="Find a workout" aria-label="Find a workout" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full pl-9" />
        </div>
      )}
      <div className="space-y-2">
        {shown.map((w) => option(w.id, w.name, `${(w.exerciseIds || []).length} exercise${(w.exerciseIds || []).length === 1 ? "" : "s"}${isOneRMTestWorkout(w) ? " · includes 1RM test" : ""}`))}
        {q && !shown.length && <p className="text-sm text-gray-dark text-center py-4">No workouts match “{query.trim()}”.</p>}
        <button type="button" onClick={() => navigate("/workouts?new=1")} className="w-full flex items-center gap-2 px-3 py-3 text-primary text-sm hover:underline">
          <Plus className="w-4 h-4" /> Create a new workout
        </button>
      </div>
    </Sheet>
  );
};

export default WorkoutPicker;
