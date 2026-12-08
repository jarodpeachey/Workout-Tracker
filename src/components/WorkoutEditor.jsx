import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { X, Search, Plus, Target } from "lucide-react";
import Sheet from "./Sheet";
import SortableList from "./SortableList";
import AddExerciseSheet from "./AddExerciseSheet";
import { useWorkout } from "../context/WorkoutContext";
import { findFormat, getExerciseFormatId, getWorkoutOverrideId, canTestOneRM, whyNoOneRMTest, ONE_RM_TEST_FORMAT, getVariationIds, canonicalFormatId } from "../lib/formats";
import { CATEGORIES, getExerciseCategory } from "../lib/exerciseLibrary";

/** Create or edit a workout template. Pass `workout` to edit. */
const WorkoutEditor = ({ open, onClose, workout = null }) => {
  const { exercises, cycles, findEntry, workouts, customFormats, addWorkout, updateWorkout } = useWorkout();
  const [name, setName] = useState(workout?.name || "");
  // Exercises and cycles (a cycle goes in a workout like an exercise)
  const [selected, setSelected] = useState(() => (workout?.exerciseIds || []).filter((id) => findEntry(id)));
  // Existing overrides, including legacy bench_variant ones, become explicit.
  // 1RM tests are per exercise; an older whole-workout "1RM test day" becomes a
  // test on every exercise that can be tested (same result as before).
  const [overrides, setOverrides] = useState(() => {
    const map = {};
    for (const id of workout?.exerciseIds || []) {
      const ex = exercises.find((e) => e.id === id);
      const o = ex ? getWorkoutOverrideId(ex, workout) : null;
      if (o && o !== ONE_RM_TEST_FORMAT.id) map[id] = o;
    }
    return map;
  });
  const [tests, setTests] = useState(() => {
    const ids = new Set();
    for (const id of workout?.exerciseIds || []) {
      const ex = exercises.find((e) => e.id === id);
      if (!ex) continue;
      const o = getWorkoutOverrideId(ex, workout);
      const f = findFormat(o && o !== ONE_RM_TEST_FORMAT.id ? o : getExerciseFormatId(ex), customFormats);
      if (o === ONE_RM_TEST_FORMAT.id || ((workout?.is_1rm || workout?.is1rm) && canTestOneRM(f, ex))) ids.add(id);
    }
    return ids;
  });
  const toggleTest = (id) =>
    setTests((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  const groupOf = (e) => (e.isCycle ? "Cycles" : getExerciseCategory(e));
  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...exercises, ...cycles.filter((c) => c.members.length >= 2)]
      .filter((e) => !selected.includes(e.id))
      .filter((e) => !category || groupOf(e) === category)
      .filter((e) => !q || e.name.toLowerCase().includes(q) || groupOf(e).toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercises, cycles, selected, query, category]);
  // Filter chips: only the groups you have exercises in (and Cycles, if you have any)
  const categories = useMemo(() => {
    const present = new Set(exercises.map(getExerciseCategory));
    return [...[...CATEGORIES, "Other"].filter((c) => present.has(c)), ...(cycles.some((c) => c.members.length >= 2) ? ["Cycles"] : [])];
  }, [exercises, cycles]);

  const remove = (id) => {
    setSelected((s) => s.filter((x) => x !== id));
    setOverrides((o) => {
      const c = { ...o };
      delete c[id];
      return c;
    });
  };

  const save = async () => {
    if (!name.trim()) return toast.error("Give the workout a name");
    if (!selected.length) return toast.error("Add at least one exercise");
    setSaving(true);
    const cleanOverrides = Object.fromEntries(Object.entries(overrides).filter(([id, f]) => f && selected.includes(id)));
    // A 1RM test is this exercise's format for this workout
    for (const id of tests) if (selected.includes(id)) cleanOverrides[id] = ONE_RM_TEST_FORMAT.id;
    // format_overrides is authoritative from here on; neutralise the legacy columns
    const payload = { name: name.trim(), exerciseIds: selected, is_1rm: false, format_overrides: cleanOverrides, bench_variant: "upf" };
    const ok = workout ? await updateWorkout(workout.id, payload) : await addWorkout(payload);
    setSaving(false);
    if (ok) {
      if (!workout) toast.success("Workout created");
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title={workout ? `Edit ${workout.name}` : "New workout"}
      footer={
        <div className="flex gap-2">
          <button className="btn btn-secondary flex-1" onClick={onClose}>
            Cancel
          </button>
          <button className="btn flex-1" data-tour="wk-save" onClick={save} disabled={saving}>
            {saving ? "Saving…" : workout ? "Save changes" : "Create workout"}
          </button>
        </div>
      }
    >
      <AddExerciseSheet open={adding} onClose={() => setAdding(false)} onAdded={(ex) => setSelected((s) => [...s, ex.id])} />
      <div className="space-y-5">
        <div>
          <label htmlFor="wk-name" className="block mb-1">
            Name
          </label>
          <input id="wk-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Push, Legs, Monday" className="w-full" />
        </div>

        <div>
          <p className="font-semibold mb-2">
            Exercises <span className="text-gray-dark font-normal">({selected.length})</span>
          </p>
          {selected.length === 0 && <p className="text-sm text-gray-dark mb-2">Pick exercises below. They'll run in this order — drag the grip to rearrange.</p>}
          <ol className="space-y-1" data-tour="wk-selected">
            <SortableList ids={selected} onReorder={setSelected} getLabel={(id) => findEntry(id)?.name || "exercise"}>
            {(id, { itemProps, handle }) => {
              const i = selected.indexOf(id);
              const ex = findEntry(id);
              if (!ex) return null;
              if (ex.isCycle)
                return (
                  <li {...itemProps} className="border border-gray rounded-md bg-white">
                    <div className="flex items-center gap-1.5 pl-1 pr-1 py-1">
                      {handle}
                      <span className="text-gray-dark text-xs w-4 text-right shrink-0">{i + 1}.</span>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm leading-5 truncate">{ex.name}</p>
                        <p className="text-xs leading-4 truncate text-gray-dark">
                          Cycle · {ex.cycle.rounds} round{ex.cycle.rounds === 1 ? "" : "s"} · {ex.members.map((m) => m.exercise.name).join(" + ")}
                        </p>
                      </div>
                      <button aria-label={`Remove ${ex.name}`} onClick={() => remove(id)} className="shrink-0 p-1 rounded hover:bg-gray-light text-danger">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              const own = findFormat(getExerciseFormatId(ex), customFormats);
              const override = overrides[id] ? findFormat(overrides[id], customFormats) : null;
              const testable = canTestOneRM(override || own, ex);
              const isTest = tests.has(id) && testable;
              // Only the exercise's variations (plus one this workout already uses)
              const variationIds = getVariationIds(ex, workouts, customFormats);
              const chosen = overrides[id] ? canonicalFormatId(overrides[id], customFormats) : "";
              if (chosen && !variationIds.includes(chosen)) variationIds.push(chosen);
              const variations = variationIds.map((v) => findFormat(v, customFormats)).filter(Boolean);
              return (
                <li {...itemProps} className="border border-gray rounded-md bg-white">
                  <div className="flex items-center gap-1.5 pl-1 pr-1 py-1">
                    {handle}
                    <span className="text-gray-dark text-xs w-4 text-right shrink-0">{i + 1}.</span>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm leading-5 truncate">{ex.name}</p>
                      {/* An exercise with variations picks its format here; otherwise its format, small */}
                      {variations.length > 0 && !isTest ? (
                        <select
                          aria-label={`Variation of ${ex.name} in this workout`}
                          value={chosen}
                          onChange={(e) => setOverrides((o) => ({ ...o, [id]: e.target.value || null }))}
                          className={`block h-7 min-h-0 w-full max-w-xs px-2 py-0 text-xs rounded-sm ${override ? "border-primary text-primary" : ""}`}
                        >
                          <option value="">{own?.name} (default)</option>
                          {variations.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className={`text-xs leading-4 truncate ${override || isTest ? "text-primary" : "text-gray-dark"}`}>
                          {isTest ? "1RM test" : override ? override.name : own?.name}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => testable && toggleTest(id)}
                      disabled={!testable}
                      aria-pressed={isTest}
                      aria-label={`1RM test for ${ex.name}`}
                      title={testable ? "Ramp up to a new max attempt for this exercise" : whyNoOneRMTest(override || own, ex)}
                      className={`shrink-0 text-[10px] font-semibold uppercase tracking-wider rounded-full px-1.5 py-0.5 border inline-flex items-center gap-1 disabled:opacity-30 ${
                        isTest ? "border-primary bg-primary/10 text-primary" : "border-gray text-gray-dark hover:bg-gray-light"
                      }`}
                    >
                      <Target className="w-3 h-3" /> 1RM
                    </button>
                    <button aria-label={`Remove ${ex.name}`} onClick={() => remove(id)} className="shrink-0 p-1 rounded hover:bg-gray-light text-danger">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            }}
            </SortableList>
          </ol>
        </div>

        <div data-tour="wk-picker">
          <div className="relative mb-2">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark" />
            <input type="search" placeholder="Find an exercise to add" aria-label="Find an exercise to add" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full pl-9" />
          </div>
          {categories.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1 mb-2" role="group" aria-label="Filter by group">
              {[null, ...categories].map((c) => (
                <button
                  key={c || "all"}
                  type="button"
                  onClick={() => setCategory(c)}
                  aria-pressed={category === c}
                  className={`px-2.5 py-0.5 rounded-full text-xs whitespace-nowrap border ${category === c ? "chip-active" : "border-gray bg-white hover:bg-gray-light"}`}
                >
                  {c || "All"}
                </button>
              ))}
            </div>
          )}
          <div className="max-h-64 overflow-y-auto border border-gray-light rounded-md divide-y divide-gray-light">
            {available.map((ex) => (
              <button key={ex.id} onClick={() => setSelected((s) => [...s, ex.id])} className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-gray-light">
                <span>
                  {ex.name} <span className="text-xs text-gray-dark">· {ex.isCycle ? `Cycle: ${ex.members.map((m) => m.exercise.name).join(" + ")}` : getExerciseCategory(ex)}</span>
                </span>
                <Plus className="w-4 h-4 text-primary" />
              </button>
            ))}
            {available.length === 0 && (
              <p className="text-sm text-gray-dark px-3 py-2">
                No more exercises{category ? ` in ${category}` : ""}
                {query ? ` matching “${query}”` : ""}.
              </p>
            )}
          </div>
          <button onClick={() => setAdding(true)} className="mt-2 text-sm text-primary inline-flex items-center gap-1 hover:underline">
            <Plus className="w-4 h-4" /> New exercise
          </button>
        </div>
      </div>
    </Sheet>
  );
};

export default WorkoutEditor;
