import React, { useMemo, useState } from "react";
import { Trophy, Plus, CheckCircle2 } from "lucide-react";
import { EXERCISE_LIBRARY, FILTER_GROUPS, EQUIPMENT, searchLibrary, isAlreadyAdded, filterGroupsOf, passesFilters } from "../lib/exerciseLibrary";
import { BUILT_IN_FORMATS } from "../lib/formats";
import ExerciseFilters, { NO_FILTERS } from "./ExerciseFilters";

const FORMAT_NAME = Object.fromEntries(BUILT_IN_FORMATS.map((f) => [f.id, f.name]));

/** One built-in exercise. With `onAdd`: an Add button, or "Added" once it's yours. */
const ExerciseTile = ({ item, added, onAdd }) => {
  return (
    <li className={`card relative px-3 pb-2.5 flex items-center gap-3 ${added ? "!border-success/50 pt-4" : "pt-2.5"}`} data-exercise={item.key} data-added={added || undefined}>
      {/* Already yours: a green pill on the card's top edge (like the workouts' 1RM test pill) */}
      {onAdd && added && (
        <span
          className="absolute top-0 left-3 -translate-y-1/2 whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider rounded-full px-2.5 py-1 inline-flex items-center gap-1 text-white shadow-sm"
          style={{ background: "var(--complete-bg)" }}
          data-badge="added"
        >
          <CheckCircle2 className="w-3 h-3" aria-hidden /> Added
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <h4 className="leading-tight truncate">{item.name}</h4>
          {item.big3 && (
            <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-[11px] font-semibold px-2 py-0.5">
              <Trophy className="w-3 h-3" aria-hidden /> Big 3
            </span>
          )}
        </div>
        {/* Biceps / Triceps are their own groups already; legs still say which muscles */}
        {item.category !== "Arms" && item.muscles?.length > 0 && <p className="text-xs text-primary truncate" data-muscles>{item.muscles.join(" · ")}</p>}
        <p className="text-xs text-gray-dark truncate">{[...new Set([item.equipment, FORMAT_NAME[item.format] || "Reverse Pyramid"])].join(" · ")}</p>
      </div>
      {onAdd && !added && (
        <button type="button" onClick={() => onAdd(item)} aria-label={`Add to library: ${item.name}`} className="btn btn-sm btn-secondary shrink-0">
          <Plus className="w-4 h-4" aria-hidden /> Add to Library
        </button>
      )}
    </li>
  );
};

/**
 * Every built-in exercise, with search and filters. Signed in, pass `exercises`
 * (yours), `onAdd(item)` and `onCustom(name)` to add from it.
 */
const ExerciseLibrary = ({ exercises = [], onAdd, onCustom }) => {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const isAdded = (item) => isAlreadyAdded(item, exercises);

  const results = useMemo(
    () => searchLibrary(query).filter((x) => passesFilters(x, filters) && !(onAdd && filters.hideAdded && isAlreadyAdded(x, exercises))),
    [query, filters, onAdd, exercises]
  );
  const grouped = useMemo(() => {
    // With a search, keep relevance order in one list; otherwise group by muscle (Biceps and Triceps apart)
    if (query.trim()) return [["Results", results]];
    return FILTER_GROUPS.map((g) => [g, results.filter((x) => filterGroupsOf(x).includes(g))]).filter(([, list]) => list.length);
  }, [results, query]);
  const countFor = (g) => EXERCISE_LIBRARY.filter((x) => filterGroupsOf(x).includes(g) && passesFilters(x, { equipment: filters.equipment })).length;

  return (
    <>
      <div className="space-y-3 mb-6">
        <ExerciseFilters
          query={query}
          onQuery={setQuery}
          placeholder="Search exercises — e.g. incline, curl, RDL"
          searchLabel="Search exercises"
          filters={filters}
          onFilters={setFilters}
          groups={FILTER_GROUPS}
          equipment={EQUIPMENT}
          countFor={countFor}
          hideAddedLabel={onAdd ? "Don't show exercises already in my library" : null}
        />
        <p className="text-sm text-gray-dark" role="status" aria-live="polite">
          {results.length} exercise{results.length === 1 ? "" : "s"}
          {onAdd && ` · ${results.filter(isAdded).length} added`}
        </p>
      </div>

      {results.length === 0 ? (
        <div className="card text-center text-gray-dark py-8">
          <p>Nothing built in matches. You can still add it as a custom exercise.</p>
          {onCustom && (
            <button type="button" onClick={() => onCustom(query.trim())} className="btn btn-sm mt-4">
              Add custom exercise
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {grouped.map(([group, list]) => (
            <section key={group} aria-labelledby={`lib-${group}`}>
              <h3 id={`lib-${group}`} className="mb-3 flex items-baseline gap-2">
                {group} <span className="text-sm font-normal text-gray-dark">{list.length}</span>
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-3 gap-y-4 pt-2">
                {list.map((item) => (
                  <ExerciseTile key={item.key} item={item} added={!!onAdd && isAdded(item)} onAdd={onAdd} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
};

export default ExerciseLibrary;
