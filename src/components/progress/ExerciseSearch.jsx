import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Check } from "lucide-react";
import { getExerciseCategory, matchExercises } from "../../lib/exerciseLibrary";
import SearchField from "../SearchField";

/**
 * The shared search box (SearchField) as a dropdown: it opens a list of your
 * exercises and shows the one you picked. Same matching as every exercise search.
 */
const ExerciseSearch = ({ exercises, value, onPick, label = "Choose exercise" }) => {
  const id = useId();
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const selected = exercises.find((e) => e.id === value);

  const matches = useMemo(() => matchExercises(exercises, query), [exercises, query]);

  const show = () => {
    if (open) return;
    setQuery("");
    setActive(Math.max(0, exercises.findIndex((e) => e.id === value)));
    setOpen(true);
  };
  const pick = (ex) => {
    if (!ex) return;
    onPick(ex.id);
    setOpen(false);
    inputRef.current?.blur();
  };
  useEffect(() => {
    // Scroll inside the list only, never the page
    const list = listRef.current;
    const el = open ? list?.children[active] : null;
    if (!el) return;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
  }, [open, active]);

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => Math.max(Math.min(i + step, matches.length - 1), 0));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      pick(matches[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <SearchField
        ref={inputRef}
        role="combobox"
        label={label}
        placeholder="Search exercises"
        clearable={false}
        trailing={<ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${id}-${active}` : undefined}
        value={open ? query : selected?.name || ""}
        onFocus={show}
        onClick={show}
        onBlur={() => setOpen(false)}
        onValueChange={(v) => {
          setOpen(true);
          setQuery(v);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label="Exercises"
          className="dropdown-menu absolute z-30 left-0 right-0 top-full mt-1 max-h-72 overflow-y-auto shadow-lg divide-y divide-gray-light"
          onMouseDown={(e) => e.preventDefault()} // keep the search focused, so the list stays open while you scroll it
        >
          {matches.map((ex, i) => (
            <li
              key={ex.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={ex.id === value}
              onClick={() => pick(ex)}
              onMouseEnter={() => setActive(i)}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer ${i === active ? "bg-gray-light" : ""}`}
            >
              <span className="min-w-0">
                {ex.name} <span className="text-xs text-gray-dark">· {getExerciseCategory(ex)}</span>
              </span>
              {ex.id === value && <Check className="w-4 h-4 text-primary shrink-0" aria-hidden />}
            </li>
          ))}
          {!matches.length && <li className="text-sm text-gray-dark px-3 py-2.5">No exercises match “{query}”.</li>}
        </ul>
      )}
    </div>
  );
};

export default ExerciseSearch;
