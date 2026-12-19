import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import AddExerciseSheet from "../components/AddExerciseSheet";
import ExerciseList from "../components/ExerciseList";
import CycleList from "../components/Cycles";
import Glide from "../components/motion/Glide";
import { useWorkout } from "../context/WorkoutContext";

const ExercisesPage = () => {
  const [open, setOpen] = useState(false);
  const [prefilledName, setPrefilledName] = useState("");
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "cycles" ? "cycles" : "exercises";
  const showTab = (t) => {
    const next = new URLSearchParams(params);
    if (t === "cycles") next.set("tab", "cycles");
    else next.delete("tab");
    setParams(next, { replace: true });
  };
  const { shouldOpenAddExercise, setShouldOpenAddExercise, prefilledExerciseName, setPrefilledExerciseName, exercises, schemaStatus } = useWorkout();
  const [cycleEditing, setCycleEditing] = useState(null); // null | "new" | cycle entry

  const openAdd = (name = "") => {
    setPrefilledName(name);
    setOpen(true);
  };

  // Deep links: /exercises?add=Bench%20Press, or the legacy context flag
  useEffect(() => {
    const add = params.get("add");
    if (add !== null) {
      openAdd(add);
      params.delete("add");
      setParams(params, { replace: true });
    }
  }, [params, setParams]);

  useEffect(() => {
    if (shouldOpenAddExercise) {
      openAdd(prefilledExerciseName || "");
      setPrefilledExerciseName("");
      setShouldOpenAddExercise(false);
    }
  }, [shouldOpenAddExercise, setShouldOpenAddExercise, prefilledExerciseName, setPrefilledExerciseName]);

  return (
    <div className="max-w-4xl mx-auto p-4 pt-6">
      <div className="flex justify-between items-center gap-3 mb-3">
        <h2>Exercises</h2>
        {tab === "exercises" ? (
          <button onClick={() => openAdd("")} data-tour="add-exercise" className="btn btn-sm flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add
          </button>
        ) : (
          <button
            onClick={() => setCycleEditing("new")}
            disabled={!schemaStatus.cycles || exercises.length < 2}
            className="btn btn-sm flex items-center gap-2"
            aria-label="Add cycle"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        )}
      </div>
      <Glide className="flex w-full sm:w-auto sm:inline-flex rounded-md border border-gray bg-white p-1 mb-3" role="tablist" aria-label="Exercises or cycles">
        {[
          ["exercises", "Exercises"],
          ["cycles", "Cycles"],
        ].map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => showTab(k)}
            className={`flex-1 sm:flex-none px-4 py-1.5 rounded-btn text-sm ${tab === k ? "chip-active" : "text-gray-dark hover:text-black hover:bg-gray-light"}`}
          >
            {label}
          </button>
        ))}
      </Glide>
      <div key={tab} className="rise-in">
      {tab === "cycles" ? (
      <>
      <p className="text-gray-dark mb-5">Exercises done back to back, round after round.</p>
      <CycleList editing={cycleEditing} setEditing={setCycleEditing} />
      </>
      ) : (
      <>
      <p className="text-gray-dark mb-5">
        Tap an exercise to edit it.{" "}
        <Link to="/exercises/library" className="text-primary hover:underline whitespace-nowrap">
          Browse the built-in library
        </Link>
      </p>
      <AddExerciseSheet open={open} onClose={() => setOpen(false)} initialName={prefilledName} />
      <ExerciseList onAdd={openAdd} />
      </>
      )}
      </div>
    </div>
  );
};

export default ExercisesPage;
