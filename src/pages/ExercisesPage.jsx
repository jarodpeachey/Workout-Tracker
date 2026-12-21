import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Plus } from "lucide-react";
import AddExerciseSheet from "../components/AddExerciseSheet";
import ExerciseList from "../components/ExerciseList";
import ExerciseLibrary from "../components/ExerciseLibrary";
import CycleList from "../components/Cycles";
import Glide from "../components/motion/Glide";
import { useWorkout } from "../context/WorkoutContext";

const TABS = [
  ["exercises", "My Exercises"],
  ["library", "Exercise Library"],
  ["cycles", "Cycles"],
];

const ExercisesPage = () => {
  const [open, setOpen] = useState(false);
  const [libraryItem, setLibraryItem] = useState(null);
  const [prefilledName, setPrefilledName] = useState("");
  const [addCategory, setAddCategory] = useState(null);
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get("tab")) ? params.get("tab") : "exercises";
  const showTab = (t) => {
    const next = new URLSearchParams(params);
    if (t === "exercises") next.delete("tab");
    else next.set("tab", t);
    setParams(next, { replace: true });
  };
  const { shouldOpenAddExercise, setShouldOpenAddExercise, prefilledExerciseName, setPrefilledExerciseName, exercises, schemaStatus } = useWorkout();
  const [cycleEditing, setCycleEditing] = useState(null); // null | "new" | cycle entry

  const openAdd = (name = "", cat = null) => {
    setLibraryItem(null);
    setAddCategory(cat);
    setPrefilledName(name);
    setOpen(true);
  };

  // From the library: the sheet asks for its format and weight
  const addFromLibrary = (item) => {
    setPrefilledName("");
    setLibraryItem(item);
    setOpen(true);
  };

  // Deep links: /exercises?add=Bench%20Press (or ?add=&cat=Chest), or the legacy context flag
  useEffect(() => {
    const add = params.get("add");
    if (add !== null) {
      openAdd(add, params.get("cat"));
      params.delete("add");
      params.delete("cat");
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
        {tab !== "cycles" ? (
          <button onClick={() => openAdd("")} data-tour="add-exercise" className="btn btn-sm flex items-center">
            <Plus className="w-4 h-4" />
            Add
          </button>
        ) : (
          <button
            onClick={() => setCycleEditing("new")}
            disabled={!schemaStatus.cycles || exercises.length < 2}
            className="btn btn-sm flex items-center"
            aria-label="Add cycle"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        )}
      </div>
      <Glide ink className="flex w-full sm:w-auto sm:inline-flex rounded-md border border-gray bg-white p-1 mb-3" role="tablist" aria-label="Exercises, library or cycles">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => showTab(k)}
            className={`flex-auto sm:flex-none px-2 sm:px-4 py-1.5 rounded-btn text-sm whitespace-nowrap ${tab === k ? "chip-active" : "text-gray-dark hover:text-black hover:bg-gray-light"}`}
          >
            {label}
          </button>
        ))}
      </Glide>
      <AddExerciseSheet open={open} onClose={() => setOpen(false)} initialName={prefilledName} initialCategory={addCategory} item={libraryItem} onAdded={(ex) => toast.success(`${ex.name} added to My Exercises`)} />
      <div key={tab} className="fade-swap">
      {tab === "cycles" ? (
      <>
      <p className="text-gray-dark mb-5">Exercises done back to back, round after round.</p>
      <CycleList editing={cycleEditing} setEditing={setCycleEditing} />
      </>
      ) : tab === "library" ? (
        <ExerciseLibrary exercises={exercises} onAdd={addFromLibrary} onCustom={openAdd} />
      ) : (
        <ExerciseList onAdd={openAdd} />
      )}
      </div>
    </div>
  );
};

export default ExercisesPage;
