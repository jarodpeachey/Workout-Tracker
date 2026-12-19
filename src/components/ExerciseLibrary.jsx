import React, { useMemo, useState } from "react";
import { Search, X, Trophy, Plus, Weight, Timer, CheckCircle2 } from "lucide-react";
import Glide from "./motion/Glide";
import { CATEGORIES, EXERCISE_LIBRARY, searchLibrary, isAlreadyAdded } from "../lib/exerciseLibrary";
import { BUILT_IN_FORMATS } from "../lib/formats";
import { guessBarbell } from "../lib/barbell";

const FORMAT_NAME = Object.fromEntries(BUILT_IN_FORMATS.map((f) => [f.id, f.name]));
const REST_LABEL = { light: "Light rest", heavy: "Heavy rest" };
const EQUIPMENT = [...new Set(EXERCISE_LIBRARY.map((x) => x.equipment))].sort();

const Chip = ({ on, onClick, children, count }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={on}
    className={`shrink-0 rounded-btn border px-3 py-1.5 text-sm whitespace-nowrap transition ${on ? "chip-active font-semibold" : "border-gray text-gray-dark hover:text-black hover:bg-gray-light"}`}
  >
    {children}
    {count !== undefined && <span className="ml-1.5 opacity-70 tabular-nums">{count}</span>}
  </button>
);

/** One built-in exercise. With `onAdd`: an Add button, or "Added" once it's yours. */
const ExerciseTile = ({ item, added, onAdd }) => {
  const barbell = guessBarbell(item.name);
  return (
    <li className={`card p-4 flex flex-col gap-2 ${added ? "!border-success/50" : ""}`} data-exercise={item.key} data-added={added || undefined}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="leading-tight">{item.name}</h4>
        {item.big3 && (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-[11px] font-semibold px-2 py-0.5">
            <Trophy className="w-3 h-3" aria-hidden /> Big 3
          </span>
        )}
      </div>
      {item.muscles?.length > 0 && <p className="text-xs text-primary -mt-1" data-muscles>{item.muscles.join(" · ")}</p>}
      <div className="flex flex-wrap gap-1.5 text-xs">
        <span className="rounded bg-gray-light px-2 py-0.5">{item.equipment}</span>
        <span className="rounded bg-gray-light px-2 py-0.5 inline-flex items-center gap-1">
          <Timer className="w-3 h-3" aria-hidden /> {REST_LABEL[item.rest] || "Light rest"}
        </span>
        {barbell && (
          <span className="rounded bg-gray-light px-2 py-0.5 inline-flex items-center gap-1">
            <Weight className="w-3 h-3" aria-hidden /> Plate loading
          </span>
        )}
      </div>
      <p className="text-xs text-gray-dark mt-auto">Starts as {FORMAT_NAME[item.format] || "Reverse Pyramid"}</p>
      {onAdd &&
        (added ? (
          <div className="text-sm font-semibold text-success flex items-center justify-center gap-1.5 pt-1">
            <CheckCircle2 className="w-4 h-4" aria-hidden /> Added
          </div>
        ) : (
          <button type="button" onClick={() => onAdd(item)} aria-label={`Add exercise: ${item.name}`} className="btn btn-sm btn-secondary w-full inline-flex items-center justify-center gap-1.5">
            <Plus className="w-4 h-4" aria-hidden /> Add exercise
          </button>
        ))}
    </li>
  );
};

/**
 * Every built-in exercise, with search and filters. Signed in, pass `exercises`
 * (yours), `onAdd(item)` and `onCustom(name)` to add from it.
 */
const ExerciseLibrary = ({ exercises = [], onAdd, onCustom }) => {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(null);
  const [equipment, setEquipment] = useState(null);

  const results = useMemo(() => searchLibrary(query, category).filter((x) => !equipment || x.equipment === equipment), [query, category, equipment]);
  const grouped = useMemo(() => {
    // With a search, keep relevance order in one list; otherwise group by muscle
    if (query.trim()) return [["Results", results]];
    return CATEGORIES.map((c) => [c, results.filter((x) => x.category === c)]).filter(([, list]) => list.length);
  }, [results, query]);
  const countFor = (c) => EXERCISE_LIBRARY.filter((x) => x.category === c && (!equipment || x.equipment === equipment)).length;

  const isAdded = (item) => isAlreadyAdded(item, exercises);

  return (
    <>
      {/* Filters */}
      <div className="space-y-3 mb-6">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark pointer-events-none" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Search exercises — e.g. incline, curl, RDL"
            aria-label="Search exercises"
            className="w-full pl-9 pr-9"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-btn hover:bg-gray-light text-gray-dark">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <Glide className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap" role="group" aria-label="Muscle group">
          <Chip on={!category} onClick={() => setCategory(null)}>
            All
          </Chip>
          {CATEGORIES.map((c) => (
            <Chip key={c} on={category === c} onClick={() => setCategory(category === c ? null : c)} count={countFor(c)}>
              {c}
            </Chip>
          ))}
        </Glide>
        <Glide className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap" role="group" aria-label="Equipment">
          <Chip on={!equipment} onClick={() => setEquipment(null)}>
            Any equipment
          </Chip>
          {EQUIPMENT.map((q) => (
            <Chip key={q} on={equipment === q} onClick={() => setEquipment(equipment === q ? null : q)}>
              {q}
            </Chip>
          ))}
        </Glide>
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
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
