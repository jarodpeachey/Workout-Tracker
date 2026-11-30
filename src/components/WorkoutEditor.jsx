import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ArrowUp, ArrowDown, X, Search, Plus, Settings2 } from "lucide-react";
import Sheet from "./Sheet";
import FormatSelect from "./FormatSelect";
import AddExerciseSheet from "./AddExerciseSheet";
import { useWorkout } from "../context/WorkoutContext";
import { findFormat, getExerciseFormatId, getWorkoutOverrideId } from "../lib/formats";
import { getExerciseCategory } from "../lib/exerciseLibrary";

/** Create or edit a workout template. Pass `workout` to edit. */
const WorkoutEditor = ({ open, onClose, workout = null }) => {
  const { exercises, customFormats, addWorkout, updateWorkout } = useWorkout();
  const [name, setName] = useState(workout?.name || "");
  const [is1RM, setIs1RM] = useState(!!workout?.is_1rm);
  const [selected, setSelected] = useState(() => (workout?.exerciseIds || []).filter((id) => exercises.some((e) => e.id === id)));
  // Existing overrides, including legacy bench_variant ones, become explicit
  const [overrides, setOverrides] = useState(() => {
    const map = {};
    for (const id of workout?.exerciseIds || []) {
      const ex = exercises.find((e) => e.id === id);
      const o = ex ? getWorkoutOverrideId(ex, workout) : null;
      if (o) map[id] = o;
    }
    return map;
  });
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises
      .filter((e) => !selected.includes(e.id))
      .filter((e) => !q || e.name.toLowerCase().includes(q) || getExerciseCategory(e).toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [exercises, selected, query]);

  const move = (i, dir) => {
    const next = [...selected];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setSelected(next);
  };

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
    // format_overrides is authoritative from here on; neutralise the legacy column
    const payload = { name: name.trim(), exerciseIds: selected, is_1rm: is1RM, format_overrides: cleanOverrides, bench_variant: "upf" };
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

        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" checked={is1RM} onChange={(e) => setIs1RM(e.target.checked)} className="w-5 h-5 mt-0.5" />
          <span>
            <span className="font-semibold">1RM test day</span>
            <span className="block text-sm text-gray-dark">Ramps up to a new max attempt instead of the normal format.</span>
          </span>
        </label>

        <div>
          <p className="font-semibold mb-2">
            Exercises <span className="text-gray-dark font-normal">({selected.length})</span>
          </p>
          {selected.length === 0 && <p className="text-sm text-gray-dark mb-2">Pick exercises below. They'll run in this order.</p>}
          <ol className="space-y-2">
            {selected.map((id, i) => {
              const ex = exercises.find((e) => e.id === id);
              if (!ex) return null;
              const own = findFormat(getExerciseFormatId(ex), customFormats);
              const override = overrides[id] ? findFormat(overrides[id], customFormats) : null;
              return (
                <li key={id} className="border border-gray rounded-md">
                  <div className="flex items-center gap-2 px-3 py-2">
                    <span className="text-gray-dark text-sm w-5">{i + 1}.</span>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{ex.name}</p>
                      <p className={`text-xs truncate ${override ? "text-primary" : "text-gray-dark"}`}>
                        {override ? `${override.name} in this workout` : own?.name}
                      </p>
                    </div>
                    <button aria-label="Change format for this workout" onClick={() => setExpanded(expanded === id ? null : id)} className="p-1.5 rounded hover:bg-gray-light">
                      <Settings2 className="w-4 h-4" />
                    </button>
                    <button aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0} className="p-1.5 rounded hover:bg-gray-light disabled:opacity-30">
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button aria-label="Move down" onClick={() => move(i, 1)} disabled={i === selected.length - 1} className="p-1.5 rounded hover:bg-gray-light disabled:opacity-30">
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button aria-label={`Remove ${ex.name}`} onClick={() => remove(id)} className="p-1.5 rounded hover:bg-gray-light text-danger">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {expanded === id && (
                    <div className="px-3 pb-3">
                      <label className="block mb-1 text-sm">Format in this workout</label>
                      <FormatSelect
                        value={overrides[id] || ""}
                        allowDefault
                        defaultLabel={`Default (${own?.name})`}
                        onChange={(v) => setOverrides((o) => ({ ...o, [id]: v }))}
                      />
                      <p className="text-xs text-gray-dark mt-1">e.g. heavy 3x3-5 bench on Fridays, volume on Mondays.</p>
                    </div>
                  )}
                </li>
              );
            })}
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
