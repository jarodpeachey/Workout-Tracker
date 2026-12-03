import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { X, Search, Plus, Shuffle, Target } from "lucide-react";
import Sheet from "./Sheet";
import SortableList from "./SortableList";
import AddExerciseSheet from "./AddExerciseSheet";
import { useWorkout } from "../context/WorkoutContext";
import { findFormat, getExerciseFormatId, getWorkoutOverrideId, canTestOneRM, ONE_RM_TEST_FORMAT, getVariationIds, summarizeFormat } from "../lib/formats";
import { getExerciseCategory } from "../lib/exerciseLibrary";

/** Create or edit a workout template. Pass `workout` to edit. */
const WorkoutEditor = ({ open, onClose, workout = null }) => {
  const { exercises, workouts, customFormats, addWorkout, updateWorkout } = useWorkout();
  const [name, setName] = useState(workout?.name || "");
  const [selected, setSelected] = useState(() => (workout?.exerciseIds || []).filter((id) => exercises.some((e) => e.id === id)));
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
      if (o === ONE_RM_TEST_FORMAT.id || ((workout?.is_1rm || workout?.is1rm) && canTestOneRM(f))) ids.add(id);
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
  const [expanded, setExpanded] = useState(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises
      .filter((e) => !selected.includes(e.id))
      .filter((e) => !q || e.name.toLowerCase().includes(q) || getExerciseCategory(e).toLowerCase().includes(q));
  }, [exercises, selected, query]);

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
          <button className="btn flex-1" onClick={save} disabled={saving}>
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
          <ol className="space-y-2">
            <SortableList ids={selected} onReorder={setSelected} getLabel={(id) => exercises.find((e) => e.id === id)?.name || "exercise"}>
            {(id, { itemProps, handle }) => {
              const i = selected.indexOf(id);
              const ex = exercises.find((e) => e.id === id);
              if (!ex) return null;
              const own = findFormat(getExerciseFormatId(ex), customFormats);
              const override = overrides[id] ? findFormat(overrides[id], customFormats) : null;
              const testable = canTestOneRM(override || own);
              const isTest = tests.has(id) && testable;
              // Only the exercise's variations (plus one this workout already uses)
              const variationIds = getVariationIds(ex, workouts);
              if (overrides[id] && !variationIds.includes(String(overrides[id]))) variationIds.push(String(overrides[id]));
              const variations = variationIds.map((v) => findFormat(v, customFormats)).filter(Boolean);
              return (
                <li {...itemProps} className="border border-gray rounded-md bg-white">
                  <div className="flex items-center gap-2 px-3 py-2">
                    {handle}
                    <span className="text-gray-dark text-sm w-5">{i + 1}.</span>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{ex.name}</p>
                      <p className={`text-xs truncate ${override || isTest ? "text-primary" : "text-gray-dark"}`}>
                        {isTest ? "1RM test in this workout" : override ? `${override.name} in this workout` : own?.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => testable && toggleTest(id)}
                      disabled={!testable}
                      aria-pressed={isTest}
                      aria-label={`1RM test for ${ex.name}`}
                      title={testable ? "Ramp up to a new max attempt for this exercise" : "Standard and bodyweight exercises don't have a 1RM to test"}
                      className={`text-[11px] font-semibold uppercase tracking-wider rounded-full px-2 py-1 border inline-flex items-center gap-1 disabled:opacity-30 ${
                        isTest ? "border-primary bg-primary/10 text-primary" : "border-gray text-gray-dark hover:bg-gray-light"
                      }`}
                    >
                      <Target className="w-3 h-3" /> 1RM
                    </button>
                    <button
                      aria-label={`Variation of ${ex.name} in this workout`}
                      aria-expanded={expanded === id}
                      onClick={() => setExpanded(expanded === id ? null : id)}
                      className={`p-1.5 rounded hover:bg-gray-light ${variations.length ? "" : "opacity-40"}`}
                      title={variations.length ? "Pick a variation for this workout" : `${ex.name} has no variations`}
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                    <button aria-label={`Remove ${ex.name}`} onClick={() => remove(id)} className="p-1.5 rounded hover:bg-gray-light text-danger">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {expanded === id && (
                    <div className="px-3 pb-3">
                      {variations.length ? (
                        <>
                          <label htmlFor={`variation-${id}`} className="block mb-1 text-sm">
                            Variation in this workout
                          </label>
                          <select
                            id={`variation-${id}`}
                            value={overrides[id] || ""}
                            onChange={(e) => setOverrides((o) => ({ ...o, [id]: e.target.value || null }))}
                            className="w-full"
                          >
                            <option value="">Default ({own?.name})</option>
                            {variations.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                          {override && <p className="text-xs text-gray-dark mt-1">{summarizeFormat(override)}</p>}
                        </>
                      ) : (
                        <p className="text-sm text-gray-dark">
                          {ex.name} always uses {own?.name}. To switch formats in some workouts, add variations to it on the Exercises page (Basics → Variations).
                        </p>
                      )}
                    </div>
                  )}
                </li>
              );
            }}
            </SortableList>
          </ol>
        </div>

        <div>
          <div className="relative mb-2">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark" />
            <input type="search" placeholder="Find an exercise to add" aria-label="Find an exercise to add" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full pl-9" />
          </div>
          <div className="max-h-64 overflow-y-auto border border-gray-light rounded-md divide-y divide-gray-light">
            {available.map((ex) => (
              <button key={ex.id} onClick={() => setSelected((s) => [...s, ex.id])} className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-gray-light">
                <span>
                  {ex.name} <span className="text-xs text-gray-dark">· {getExerciseCategory(ex)}</span>
                </span>
                <Plus className="w-4 h-4 text-primary" />
              </button>
            ))}
            {available.length === 0 && <p className="text-sm text-gray-dark px-3 py-2">No more exercises{query ? ` matching “${query}”` : ""}.</p>}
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
