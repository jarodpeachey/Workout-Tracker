import React, { useState } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { Plus, Repeat, BookOpen } from "lucide-react";
import Sheet from "./Sheet";
import Modal from "./Modal";
import SortableList from "./SortableList";
import ExercisePicker from "./ExercisePicker";
import WorkoutExerciseRow from "./WorkoutExerciseRow";
import { CycleEditor } from "./Cycles";
import { useWorkout } from "../context/WorkoutContext";
import { findFormat, getExerciseFormatId, getWorkoutOverrideId, canTestOneRM, ONE_RM_TEST_FORMAT } from "../lib/formats";
import { startLibraryTrip, LIBRARY_PATH } from "../lib/libraryTrip";

/**
 * Create or edit a workout template. Pass `workout` to edit.
 * Workouts only take your own exercises; "Add one from the Exercise Library" goes
 * there and back. Coming back, `draft` is what you'd picked so far and `offer` the
 * exercise you added (it asks whether to put it in).
 */
const WorkoutEditor = ({ open, onClose, workout = null, draft = null, offer = null }) => {
  const { exercises, cycles, findEntry, customFormats, addWorkout, updateWorkout, schemaStatus } = useWorkout();
  const navigate = useNavigate();
  const [name, setName] = useState(draft?.name ?? workout?.name ?? "");
  // Exercises and cycles (a cycle goes in a workout like an exercise)
  const [selected, setSelected] = useState(() => (draft?.selected || workout?.exerciseIds || []).filter((id) => findEntry(id)));
  // Existing overrides, including legacy bench_variant ones, become explicit.
  // 1RM tests are per exercise; an older whole-workout "1RM test day" becomes a
  // test on every exercise that can be tested (same result as before).
  const [overrides, setOverrides] = useState(() => {
    if (draft?.overrides) return draft.overrides;
    const map = {};
    for (const id of workout?.exerciseIds || []) {
      const ex = exercises.find((e) => e.id === id);
      const o = ex ? getWorkoutOverrideId(ex, workout) : null;
      if (o && o !== ONE_RM_TEST_FORMAT.id) map[id] = o;
    }
    return map;
  });
  const [tests, setTests] = useState(() => {
    if (draft?.tests) return new Set(draft.tests);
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
  // Back from the library with a new exercise: put it in?
  const [offering, setOffering] = useState(() => (offer && exercises.some((e) => String(e.id) === offer.id) && !selected.includes(offer.id) ? offer : null));
  const toLibrary = () => {
    startLibraryTrip({
      kind: "workout",
      workoutId: workout?.id ?? null,
      label: name.trim() || workout?.name || "your new workout",
      path: "/workouts",
      draft: { name, selected, overrides, tests: [...tests] },
    });
    onClose();
    navigate(LIBRARY_PATH);
  };
  const [addingCycle, setAddingCycle] = useState(false);
  const [saving, setSaving] = useState(false);
  const pickable = [...exercises, ...cycles.filter((c) => c.members.length >= 2)];
  const canMakeCycle = !!schemaStatus?.cycles && exercises.length >= 2;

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
          {/* A workout needs a name and at least one exercise */}
          <button className="btn flex-1" data-tour="wk-save" onClick={save} disabled={saving || !name.trim() || !selected.length}>
            {saving ? "Saving…" : workout ? "Save" : "Create"}
          </button>
        </div>
      }
    >
      <Modal
        isOpen={!!offering}
        onClose={() => setOffering(null)}
        onConfirm={() => {
          setSelected((s) => (s.includes(offering.id) ? s : [...s, offering.id]));
          setOffering(null);
        }}
        title={offering ? `Add ${offering.name} to ${name.trim() || "this workout"}?` : ""}
        message="It's in My Exercises now. Put it at the end of this workout?"
        confirmText="Add it"
        cancelText="Not now"
      />
      {canMakeCycle && <CycleEditor open={addingCycle} onClose={() => setAddingCycle(false)} onSaved={(row) => row?.id && setSelected((s) => [...s, String(row.id)])} />}
      <div className="space-y-5">
        <div>
          <label htmlFor="wk-name" className="block mb-1">
            Name
          </label>
          <input id="wk-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Push, Legs, Monday" className="w-full" />
        </div>

        <div>
          <p className="font-semibold mb-2">
            Exercises{canMakeCycle || cycles.length ? " & cycles" : ""} <span className="text-gray-dark font-normal">({selected.length})</span>
          </p>
          {selected.length === 0 && <p className="text-sm text-gray-dark mb-2">
              Pick exercises{canMakeCycle || cycles.length ? " or cycles" : ""} below. Drag to reorder.
            </p>}
          <ol className="space-y-1" data-tour="wk-selected">
            <SortableList ids={selected} onReorder={setSelected} getLabel={(id) => findEntry(id)?.name || "exercise"}>
              {(id, { itemProps, handle }) => {
                const ex = findEntry(id);
                if (!ex) return null;
                return (
                  <WorkoutExerciseRow
                    entry={ex}
                    index={selected.indexOf(id)}
                    handle={handle}
                    itemProps={itemProps}
                    variation={overrides[id] || ""}
                    onVariation={(f) => setOverrides((o) => ({ ...o, [id]: f }))}
                    test={{ on: tests.has(id), onToggle: () => toggleTest(id) }}
                    onRemove={() => remove(id)}
                  />
                );
              }}
            </SortableList>
          </ol>
        </div>

        <ExercisePicker
          data-tour="wk-picker"
          entries={pickable}
          excludeIds={selected}
          onPick={(ex) => setSelected((s) => [...s, ex.id])}
          placeholder={canMakeCycle || cycles.length ? "Find an exercise or cycle to add" : undefined}
          showCyclesChip={canMakeCycle}
          emptyCycles={cycles.length > 0 ? null : (
            <div className="px-3 py-3 text-sm">
              <p className="text-gray-dark mb-2">No cycles yet. A cycle runs exercises back to back, round after round.</p>
              <button type="button" onClick={() => setAddingCycle(true)} className="text-primary inline-flex items-center gap-1 hover:underline">
                <Plus className="w-4 h-4" /> New cycle
              </button>
            </div>
          )}
        >
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <button type="button" onClick={toLibrary} className="text-sm text-primary inline-flex items-center gap-1 hover:underline">
              <BookOpen className="w-4 h-4" /> Add one from the Exercise Library
            </button>
            {canMakeCycle && (
              <button type="button" onClick={() => setAddingCycle(true)} className="text-sm text-primary inline-flex items-center gap-1 hover:underline">
                <Repeat className="w-4 h-4" /> New cycle
              </button>
            )}
          </div>
        </ExercisePicker>
      </div>
    </Sheet>
  );
};

export default WorkoutEditor;
