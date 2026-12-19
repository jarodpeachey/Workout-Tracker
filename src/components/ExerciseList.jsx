import React, { useMemo, useState } from "react";
import { Search, Dumbbell } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import ExerciseCard from "./ExerciseCard";
import Glide from "./motion/Glide";
import { CATEGORIES, getExerciseCategory } from "../lib/exerciseLibrary";

const ExerciseList = ({ onAdd }) => {
  const { exercises, big3 } = useWorkout();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(null);

  const missingLifts = big3.lifts.filter((l) => !l.exercise);
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = exercises
      .filter((ex) => !q || ex.name.toLowerCase().includes(q))
      .filter((ex) => !category || getExerciseCategory(ex) === category);
    // "All": one alphabetical list, no headings. A group: just that group.
    const sorted = [...filtered].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    return sorted.length ? [[category, sorted]] : [];
  }, [exercises, query, category]);

  const presentCategories = useMemo(() => new Set(exercises.map(getExerciseCategory)), [exercises]);

  return (
    <div className="space-y-4">
      {missingLifts.map((lift) => (
        <button
          key={lift.key}
          onClick={() => onAdd(lift.fullName)}
          className="card w-full border-2 border-dashed border-primary hover:bg-gray-light transition-colors text-left"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="font-bold text-primary">Add {lift.fullName}</p>
              <p className="text-sm text-gray-dark">It counts toward your 1,000 lb total</p>
            </div>
            <Dumbbell className="w-6 h-6 text-primary" />
          </div>
        </button>
      ))}

      {exercises.length > 6 && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark" />
            <input
              type="search"
              placeholder={`Search ${exercises.length} exercises`}
              aria-label="Search your exercises"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9"
            />
          </div>
          <Glide className="flex gap-2 overflow-x-auto no-scrollbar pb-1" role="group" aria-label="Filter by group">
            {[null, ...[...CATEGORIES, "Other"].filter((c) => presentCategories.has(c))].map((c) => (
              <button
                key={c || "all"}
                onClick={() => setCategory(c)}
                aria-pressed={category === c}
                className={`px-3 py-1 rounded-btn text-sm whitespace-nowrap border ${category === c ? "chip-active" : "border-gray hover:bg-gray-light"}`}
              >
                {c || "All"}
              </button>
            ))}
          </Glide>
        </div>
      )}

      {groups.map(([cat, list]) => (
        <section key={cat || "all"} className="rise-in" aria-labelledby={cat ? `cat-${cat}` : undefined} aria-label={cat ? undefined : "All exercises"}>
          {cat && (
            <h5 id={`cat-${cat}`} className="text-xs uppercase tracking-wider text-gray-dark mb-2 mt-2">
              {cat} <span className="font-normal">· {list.length}</span>
            </h5>
          )}
          <div className="space-y-2">
            {list.map((exercise) => (
              <ExerciseCard key={exercise.id} exercise={exercise} />
            ))}
          </div>
        </section>
      ))}

      {exercises.length > 0 && groups.length === 0 && <p className="text-gray-dark text-center py-8">No exercises match “{query}”.</p>}
      {exercises.length === 0 && (
        <div className="card text-center py-10">
          <p className="text-gray-dark mb-4">No exercises yet. Pick from 80+ common lifts or create your own.</p>
          <button className="btn" onClick={() => onAdd("")}>
            Add your first exercise
          </button>
        </div>
      )}
    </div>
  );
};

export default ExerciseList;
