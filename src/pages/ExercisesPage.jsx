import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import AddExerciseSheet from "../components/AddExerciseSheet";
import ExerciseList from "../components/ExerciseList";
import { useWorkout } from "../context/WorkoutContext";

const ExercisesPage = () => {
  const [open, setOpen] = useState(false);
  const [prefilledName, setPrefilledName] = useState("");
  const [params, setParams] = useSearchParams();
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
      <div className="flex justify-between items-center mb-1">
        <h2>Exercises</h2>
        <button onClick={() => openAdd("")} className="btn btn-sm flex items-center gap-2">
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>
      <p className="text-gray-dark mb-5">
        Each exercise has a format (how sets are built) and the weight that format is based on.{" "}
        <Link to="/exercises/library" className="text-primary hover:underline whitespace-nowrap">
          Browse the built-in library
        </Link>
      </p>
      <AddExerciseSheet open={open} onClose={() => setOpen(false)} initialName={prefilledName} />
      <ExerciseList onAdd={openAdd} />
    </div>
  );
};

export default ExercisesPage;
