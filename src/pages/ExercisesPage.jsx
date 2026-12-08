import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import AddExerciseSheet from "../components/AddExerciseSheet";
import ExerciseList from "../components/ExerciseList";
import CycleList from "../components/Cycles";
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
  const { shouldOpenAddExercise, setShouldOpenAddExercise, prefilledExerciseName, setPrefilledExerciseName } = useWorkout();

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
      <div className="flex justify-between items-center gap-3 mb-1">
        <h2>Exercises</h2>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-gray bg-white p-1" role="tablist" aria-label="Exercises or cycles">
            {[
              ["exercises", "Exercises"],
              ["cycles", "Cycles"],
            ].map(([k, label]) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => showTab(k)}
                className={`px-3 py-1.5 rounded text-sm ${tab === k ? "chip-active" : "text-gray-dark hover:text-black hover:bg-gray-light"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "exercises" && (
            <button onClick={() => openAdd("")} data-tour="add-exercise" className="btn btn-sm flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Add
            </button>
          )}
        </div>
      </div>
      {tab === "cycles" ? (
        <div className="mt-4">
          <CycleList />
        </div>
      ) : (
      <>
      <p className="text-gray-dark mb-5">
        Your exercises with their format and max. Tap one to change it.{" "}
        <Link to="/exercises/library" className="text-primary hover:underline whitespace-nowrap">
          Browse the built-in library
        </Link>
      </p>
      <AddExerciseSheet open={open} onClose={() => setOpen(false)} initialName={prefilledName} />
      <ExerciseList onAdd={openAdd} />
      </>
      )}
    </div>
  );
};

export default ExercisesPage;
