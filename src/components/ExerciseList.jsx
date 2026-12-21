import React, { useMemo, useState } from "react";
import { Dumbbell } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import ExerciseCard from "./ExerciseCard";
import ExerciseFilters, { NO_FILTERS } from "./ExerciseFilters";
import { FILTER_GROUPS, EQUIPMENT, filterGroupsOf, equipmentOf, passesFilters } from "../lib/exerciseLibrary";

const ExerciseList = ({ onAdd }) => {
  const { exercises, big3 } = useWorkout();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);

  const missingLifts = big3.lifts.filter((l) => !l.exercise);
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = exercises
      .filter((ex) => !q || ex.name.toLowerCase().includes(q))
      .filter((ex) => passesFilters(ex, filters));
    // One alphabetical list, no headings; just one group picked: headed by that group
    const sorted = [...filtered].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    const only = filters.groups.size === 1 && !filters.equipment.size ? [...filters.groups][0] : null;
    return sorted.length ? [[only, sorted]] : [];
  }, [exercises, query, filters]);

  // The same filters as the library, showing only groups and equipment you have
  const present = useMemo(() => ({ groups: new Set(exercises.flatMap(filterGroupsOf)), equipment: new Set(exercises.map(equipmentOf)) }), [exercises]);
  const filtered = !!query.trim() || filters.groups.size > 0 || filters.equipment.size > 0;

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
        <ExerciseFilters
          query={query}
          onQuery={setQuery}
          placeholder={`Search ${exercises.length} exercises`}
          searchLabel="Search your exercises"
          filters={filters}
          onFilters={setFilters}
          groups={[...FILTER_GROUPS, "Other"].filter((g) => present.groups.has(g))}
          equipment={[...EQUIPMENT, "Other"].filter((q) => present.equipment.has(q))}
          countFor={(g) => exercises.filter((ex) => filterGroupsOf(ex).includes(g)).length}
        />
      )}

      {groups.map(([cat, list]) => (
        <section key={cat || "all"} className="fade-swap" aria-labelledby={cat ? `cat-${cat}` : undefined} aria-label={cat ? undefined : filtered ? "Matching exercises" : "All exercises"}>
          {cat && (
            <h5 id={`cat-${cat}`} className="subheading mb-2 mt-2">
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

      {exercises.length > 0 && groups.length === 0 && <p className="text-gray-dark text-center py-8">{query.trim() ? `No exercises match “${query.trim()}”.` : "No exercises match these filters."}</p>}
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
