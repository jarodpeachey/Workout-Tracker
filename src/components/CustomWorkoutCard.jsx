import React, { useState } from "react";
import { Trash2, Pencil, Copy, Target } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import Modal from "./Modal";
import WorkoutEditor from "./WorkoutEditor";
import { findFormat, getExerciseFormatId, getWorkoutOverrideId, isOneRMTestWorkout } from "../lib/formats";
import { typicalWorkoutMinutes, formatDuration } from "../lib/stats";

const CustomWorkoutCard = ({ workout }) => {
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editing, setEditing] = useState(false);
  const { exercises, cycles, findEntry, customFormats, settings, deleteWorkout, addWorkout, getPlan, schedule, startedAtFor } = useWorkout();

  const items = (workout.exerciseIds || []).map((id) => findEntry(id)).filter(Boolean);
  const minutes = typicalWorkoutMinutes(workout, exercises, { customFormats, rounding: settings.rounding, settings, cycles, schedule, startedAtFor });

  const duplicate = () =>
    addWorkout({
      name: `${workout.name} (copy)`,
      exerciseIds: workout.exerciseIds,
      is_1rm: workout.is_1rm,
      format_overrides: workout.format_overrides || {},
      bench_variant: workout.bench_variant || "upf",
    });

  return (
    <div className="card">
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={() => deleteWorkout(workout.id)}
        title={`Delete ${workout.name}?`}
        message="It will also be removed from every day it's scheduled."
        confirmText="Delete workout"
        cancelText="Keep it"
        danger
      />
      {editing && <WorkoutEditor open onClose={() => setEditing(false)} workout={workout} />}

      <div className="flex justify-between items-start gap-3">
        <div>
          <h3 className="flex items-center gap-2">
            {workout.name}
            {isOneRMTestWorkout(workout) && (
              <span className="text-[10px] uppercase tracking-wider bg-secondary/20 text-black rounded px-1.5 py-0.5 inline-flex items-center gap-1">
                <Target className="w-3 h-3" /> 1RM test
              </span>
            )}
          </h3>
          <p className="text-sm text-gray-dark">
            {items.length} exercises{minutes ? ` · ~${formatDuration(minutes)}` : ""}
          </p>
        </div>
        <div className="flex gap-1">
          <button onClick={() => setEditing(true)} aria-label={`Edit ${workout.name}`} className="p-2 rounded-btn hover:bg-gray-light">
            <Pencil className="w-4 h-4" />
          </button>
          <button onClick={duplicate} aria-label={`Duplicate ${workout.name}`} className="p-2 rounded-btn hover:bg-gray-light">
            <Copy className="w-4 h-4" />
          </button>
          <button onClick={() => setShowDeleteModal(true)} aria-label={`Delete ${workout.name}`} className="p-2 rounded-btn hover:bg-gray-light text-danger">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ol className="mt-3 space-y-1">
        {items.map((it, i) => {
          if (it.isCycle)
            return (
              <li key={it.id} className="flex justify-between gap-3 text-sm">
                <span>
                  <span className="text-gray-dark mr-2">{i + 1}.</span>
                  {it.name}
                </span>
                <span className="text-right text-gray-dark">
                  Cycle · {it.cycle.rounds} round{it.cycle.rounds === 1 ? "" : "s"}
                </span>
              </li>
            );
          const overrideId = getWorkoutOverrideId(it, workout);
          const f = findFormat(overrideId || getExerciseFormatId(it), customFormats);
          return (
            <li key={it.id} className="flex justify-between gap-3 text-sm">
              <span>
                <span className="text-gray-dark mr-2">{i + 1}.</span>
                {it.name}
              </span>
              <span className={`text-right ${overrideId ? "text-primary" : "text-gray-dark"}`}>{getPlan(it, { workout }).source === "test" ? "1RM test" : f?.name}</span>
            </li>
          );
        })}
      </ol>
      {items.length === 0 && <p className="text-sm text-gray-dark mt-3">No exercises — edit to add some.</p>}
    </div>
  );
};

export default CustomWorkoutCard;
