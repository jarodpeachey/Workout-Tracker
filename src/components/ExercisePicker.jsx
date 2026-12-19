import React, { useMemo, useState } from "react";
import { Search, Plus, Repeat } from "lucide-react";
import { CATEGORIES, getExerciseCategory } from "../lib/exerciseLibrary";
import Glide from "./motion/Glide";

const groupOf = (e) => (e.isCycle ? "Cycles" : getExerciseCategory(e));
const cycleLine = (c) => {
  const names = c.members.map((m) => m.exercise.name).join(" + ");
  const rounds = `${c.cycle.rounds} round${c.cycle.rounds === 1 ? "" : "s"}`;
  return names === c.name ? `Cycle · ${rounds}` : `Cycle · ${rounds}: ${names}`;
};

/**
 * Search, group chips and a tap-to-add list: the same picker for workouts and cycles.
 * `entries` are exercises and (for workouts) cycle entries; cycles list first.
 */
const ExercisePicker = ({ entries, excludeIds = [], onPick, searchLabel = "Find an exercise to add", placeholder, showCyclesChip = false, emptyCycles = null, children, ...rest }) => {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(null);

  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((e) => !excludeIds.includes(e.id))
      .filter((e) => !category || groupOf(e) === category)
      .filter((e) => !q || e.name.toLowerCase().includes(q) || groupOf(e).toLowerCase().includes(q))
      .sort((a, b) => (b.isCycle ? 1 : 0) - (a.isCycle ? 1 : 0) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }, [entries, excludeIds, query, category]);

  // Cycles first (when offered), then only the groups you have exercises in
  const categories = useMemo(() => {
    const present = new Set(entries.filter((e) => !e.isCycle).map(getExerciseCategory));
    return [...(showCyclesChip || entries.some((e) => e.isCycle) ? ["Cycles"] : []), ...[...CATEGORIES, "Other"].filter((c) => present.has(c))];
  }, [entries, showCyclesChip]);

  return (
    <div {...rest}>
      <div className="relative mb-2">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark" />
        <input type="search" placeholder={placeholder || searchLabel} aria-label={searchLabel} value={query} onChange={(e) => setQuery(e.target.value)} className="w-full pl-9" />
      </div>
      {categories.length > 1 && (
        <Glide className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-2" role="group" aria-label="Filter by group">
          {[null, ...categories].map((c) => (
            <button
              key={c || "all"}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={`px-2.5 py-0.5 rounded-btn text-xs whitespace-nowrap border inline-flex items-center gap-1 ${category === c ? "chip-active" : "border-gray hover:bg-gray-light"}`}
            >
              {c === "Cycles" && <Repeat className="w-3 h-3" />}
              {c || "All"}
            </button>
          ))}
        </Glide>
      )}
      <div key={category || "all"} className="rise-in max-h-64 overflow-y-auto border border-gray-light rounded-md divide-y divide-gray-light">
        {available.map((ex) => (
          <button key={ex.id} type="button" onClick={() => onPick(ex)} className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-gray-light">
            <span className="min-w-0 flex items-center gap-2">
              {ex.isCycle && <Repeat className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />}
              <span className="min-w-0">
                {ex.name}{" "}
                <span className="text-xs text-gray-dark">
                  · {ex.isCycle ? cycleLine(ex) : getExerciseCategory(ex)}
                </span>
              </span>
            </span>
            <Plus className="w-4 h-4 text-primary shrink-0" />
          </button>
        ))}
        {available.length === 0 &&
          (category === "Cycles" && emptyCycles && !query ? (
            emptyCycles
          ) : (
            <p className="text-sm text-gray-dark px-3 py-2">
              No more {category === "Cycles" ? "cycles" : "exercises"}
              {category && category !== "Cycles" ? ` in ${category}` : ""}
              {query ? ` matching “${query}”` : ""}.
            </p>
          ))}
      </div>
      {children}
    </div>
  );
};

export default ExercisePicker;
