import React, { useId, useState } from "react";
import { Search, X, SlidersHorizontal } from "lucide-react";
import Collapse from "./motion/Collapse";

const Chip = ({ on, onClick, children, count }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={on}
    className={`chip-fade shrink-0 rounded-btn border px-3 py-1.5 text-sm whitespace-nowrap ${on ? "chip-active font-semibold" : "border-gray text-gray-dark hover:text-black hover:bg-gray-light"}`}
  >
    {children}
    {count !== undefined && <span className="ml-1.5 opacity-70 tabular-nums">{count}</span>}
  </button>
);

const toggle = (set, v) => {
  const next = new Set(set);
  if (next.has(v)) next.delete(v);
  else next.add(v);
  return next;
};

export const NO_FILTERS = { groups: new Set(), equipment: new Set(), hideAdded: false };

/**
 * Search plus a filter button. The button opens a panel under it (pushing the list
 * down) with muscle group and equipment chips, and with `hideAddedLabel` one checkbox.
 * filters: { groups: Set, equipment: Set, hideAdded }.
 */
const ExerciseFilters = ({ query, onQuery, placeholder, searchLabel, filters, onFilters, groups, equipment, countFor, hideAddedLabel }) => {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const active = filters.groups.size + filters.equipment.size + (hideAddedLabel && filters.hideAdded ? 1 : 0);

  return (
    <div>
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark pointer-events-none" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onQuery("")}
            placeholder={placeholder}
            aria-label={searchLabel}
            className="w-full pl-9 pr-9"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => onQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-btn hover:bg-gray-light text-gray-dark">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label={active ? `Filters (${active} on)` : "Filters"}
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen((o) => !o)}
          // Looks like the search box beside it; outlined in the accent only while a filter is on
          className={`relative shrink-0 inline-flex items-center justify-center w-[var(--control-h)] h-[var(--control-h)] rounded-[var(--radius-input)] border bg-white retro:bg-inset transition-colors ${
            active ? "border-primary text-primary" : "border-gray retro:border-control text-gray-dark hover:text-black"
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" aria-hidden />
          {active > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[1.25rem] h-5 px-1 rounded-full bg-primary text-on-accent text-[11px] font-semibold leading-5 text-center tabular-nums" aria-hidden>
              {active}
            </span>
          )}
        </button>
      </div>

      <Collapse open={open}>
        <div id={panel} className="pt-4 space-y-4" data-filters>
          <div>
            <h5 className="subheading mb-2">Muscle group</h5>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Muscle group">
              {groups.map((g) => (
                <Chip key={g} on={filters.groups.has(g)} onClick={() => onFilters({ ...filters, groups: toggle(filters.groups, g) })} count={countFor?.(g)}>
                  {g}
                </Chip>
              ))}
            </div>
          </div>
          {equipment.length > 0 && (
            <div>
              <h5 className="subheading mb-2">Equipment</h5>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Equipment">
                {equipment.map((q) => (
                  <Chip key={q} on={filters.equipment.has(q)} onClick={() => onFilters({ ...filters, equipment: toggle(filters.equipment, q) })}>
                    {q}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          {hideAddedLabel && (
            <label className="flex items-center gap-2.5 text-sm cursor-pointer select-none">
              <input type="checkbox" checked={filters.hideAdded} onChange={(e) => onFilters({ ...filters, hideAdded: e.target.checked })} className="w-5 h-5" />
              {hideAddedLabel}
            </label>
          )}
          {active > 0 && (
            <button type="button" onClick={() => onFilters(NO_FILTERS)} className="btn btn-sm btn-secondary">
              Clear filters
            </button>
          )}
        </div>
      </Collapse>
    </div>
  );
};

export default ExerciseFilters;
