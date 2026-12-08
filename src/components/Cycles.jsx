import React, { useEffect, useState } from "react";
import { Plus, X, Pencil, Trash2, Repeat } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import Sheet from "./Sheet";
import Modal from "./Modal";
import Stepper from "./Stepper";
import SortableList from "./SortableList";
import { formatWeight, unitLabel } from "../lib/settings";
import { cleanRepTargetInput, parseRepTarget, toNumber } from "../lib/formats";
import { CYCLE_DEFAULTS, CYCLE_LIMITS, suggestedCycleWeight } from "../lib/cycles";

const LETTERS = "ABCDEFGH";
const REST_BETWEEN = [0, 10, 15, 20, 30, 45, 60, 90, 120];
const REST_AFTER = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
const clock = (s) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "None");

/**
 * Create or edit a cycle: exercises done back to back, round after round.
 * Each exercise has its own weight and reps here (for this cycle only).
 */
export const CycleEditor = ({ open, onClose, cycle = null }) => {
  const { exercises, addCycle, updateCycle, settings } = useWorkout();
  const blank = () => ({ name: "", members: [], rounds: CYCLE_DEFAULTS.rounds, rest_between: CYCLE_DEFAULTS.rest_between, rest_after: CYCLE_DEFAULTS.rest_after });
  const fromCycle = (c) => ({
    name: c.name,
    members: c.cycle.members.map((m) => ({ exercise_id: m.exercise_id, weight: m.weight ?? "", reps: m.reps ?? "" })),
    rounds: c.cycle.rounds,
    rest_between: c.cycle.rest_between,
    rest_after: c.cycle.rest_after,
  });
  const [draft, setDraft] = useState(() => (cycle ? fromCycle(cycle) : blank()));
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setDraft(cycle ? fromCycle(cycle) : blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cycle?.id]);

  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const exName = (id) => exercises.find((e) => String(e.id) === String(id))?.name || "Exercise";
  const editMember = (id, patch) => set({ members: draft.members.map((m) => (m.exercise_id === id ? { ...m, ...patch } : m)) });
  const addMember = (id) => {
    if (!id || draft.members.some((m) => m.exercise_id === id) || draft.members.length >= CYCLE_LIMITS.members) return;
    const ex = exercises.find((e) => String(e.id) === id);
    const w = suggestedCycleWeight(ex, settings.rounding);
    set({ members: [...draft.members, { exercise_id: id, weight: w ?? "", reps: "10" }] });
  };
  const repsInvalid = draft.members.some((m) => m.reps !== "" && !parseRepTarget(m.reps));
  const autoName = draft.members.map((m) => exName(m.exercise_id)).join(" + ");
  const canSave = draft.members.length >= 2 && !repsInvalid;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const payload = {
      name: draft.name.trim() || autoName.slice(0, 60),
      members: draft.members.map((m) => ({ exercise_id: m.exercise_id, weight: toNumber(m.weight) > 0 ? toNumber(m.weight) : null, reps: parseRepTarget(m.reps) || null })),
      rounds: draft.rounds,
      rest_between: draft.rest_between,
      rest_after: draft.rest_after,
    };
    const ok = cycle ? await updateCycle(cycle.id, payload) : await addCycle(payload);
    setSaving(false);
    if (ok) onClose();
  };

  const unused = exercises.filter((e) => !draft.members.some((m) => m.exercise_id === String(e.id)));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title={cycle ? `Edit ${cycle.name}` : "New cycle"}
      footer={
        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary flex-1" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn flex-1" onClick={save} disabled={!canSave || saving}>
            {saving ? "Saving…" : cycle ? "Save changes" : "Create cycle"}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <p className="text-sm text-gray-dark">
          Exercises done back to back, round after round (a superset or circuit). Each one gets its own weight here, the same every round. It never changes the exercise itself.
        </p>
        <div>
          <label htmlFor="cycle-name" className="block mb-1">
            Name
          </label>
          <input id="cycle-name" value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} placeholder={autoName || "e.g. Shoulder superset"} className="w-full" />
        </div>

        <div>
          <p className="font-semibold mb-2">
            Exercises <span className="text-gray-dark font-normal">({draft.members.length})</span>
          </p>
          {draft.members.length < 2 && <p className="text-sm text-gray-dark mb-2">Add at least two. They run in this order every round; drag the grip to rearrange.</p>}
          <ol className="space-y-2" aria-label="Exercises in this cycle">
            <SortableList ids={draft.members.map((m) => m.exercise_id)} onReorder={(ids) => set({ members: ids.map((id) => draft.members.find((m) => m.exercise_id === id)) })} getLabel={exName}>
              {(id, { itemProps, handle }) => {
                const k = draft.members.findIndex((m) => m.exercise_id === id);
                const m = draft.members[k];
                if (!m) return null;
                const bad = m.reps !== "" && !parseRepTarget(m.reps);
                return (
                  <li {...itemProps} className="border border-gray rounded-md bg-white px-2 py-2">
                    <div className="flex items-center gap-2">
                      {handle}
                      <span className="w-6 h-6 rounded-full bg-gray-light text-xs font-semibold flex items-center justify-center shrink-0">{LETTERS[k]}</span>
                      <span className="flex-1 min-w-0 font-medium text-sm truncate">{exName(id)}</span>
                      <button type="button" onClick={() => set({ members: draft.members.filter((x) => x.exercise_id !== id) })} aria-label={`Remove ${exName(id)}`} className="p-1 rounded hover:bg-gray-light text-danger shrink-0">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-2 pl-8">
                      <label className="text-xs text-gray-dark">
                        Weight ({unitLabel(settings)})
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          aria-label={`${exName(id)} weight`}
                          value={m.weight}
                          onChange={(e) => editMember(id, { weight: e.target.value })}
                          placeholder="Bodyweight"
                          className="w-full mt-0.5 input-sm px-2"
                        />
                      </label>
                      <label className="text-xs text-gray-dark">
                        Reps
                        <input
                          inputMode="numeric"
                          aria-label={`${exName(id)} reps`}
                          value={m.reps}
                          onChange={(e) => editMember(id, { reps: cleanRepTargetInput(e.target.value) })}
                          placeholder="e.g. 12 or 10-12"
                          aria-invalid={bad || undefined}
                          className={`w-full mt-0.5 input-sm px-2 ${bad ? "border-danger" : ""}`}
                        />
                      </label>
                    </div>
                  </li>
                );
              }}
            </SortableList>
          </ol>
          {draft.members.length < CYCLE_LIMITS.members && (
            <select aria-label="Add an exercise to the cycle" value="" onChange={(e) => addMember(e.target.value)} className="w-full mt-2">
              <option value="">+ Add an exercise…</option>
              {unused.map((e) => (
                <option key={e.id} value={String(e.id)}>
                  {e.name}
                </option>
              ))}
            </select>
          )}
          {repsInvalid && <p className="text-xs text-danger mt-1">Reps are a number (12) or a range (10-12).</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <p className="mb-1 text-sm">Rounds</p>
            <Stepper
              label="Rounds"
              value={draft.rounds}
              onLess={() => set({ rounds: Math.max(1, draft.rounds - 1) })}
              onMore={() => set({ rounds: Math.min(CYCLE_LIMITS.rounds, draft.rounds + 1) })}
              lessDisabled={draft.rounds <= 1}
              moreDisabled={draft.rounds >= CYCLE_LIMITS.rounds}
              lessLabel="Fewer rounds"
              moreLabel="More rounds"
            />
          </div>
          <div>
            <label htmlFor="cycle-rest-between" className="block mb-1 text-sm">
              Rest between exercises
            </label>
            <select id="cycle-rest-between" value={draft.rest_between} onChange={(e) => set({ rest_between: Number(e.target.value) })} className="w-full">
              {REST_BETWEEN.map((s) => (
                <option key={s} value={s}>
                  {s ? clock(s) : "None (straight on)"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cycle-rest-after" className="block mb-1 text-sm">
              Rest after each round
            </label>
            <select id="cycle-rest-after" value={draft.rest_after} onChange={(e) => set({ rest_after: Number(e.target.value) })} className="w-full">
              {REST_AFTER.map((s) => (
                <option key={s} value={s}>
                  {clock(s)}
                </option>
              ))}
            </select>
          </div>
        </div>
        {draft.members.length >= 2 && (
          <p className="text-xs text-gray-dark">
            {draft.rounds} round{draft.rounds === 1 ? "" : "s"} of {draft.members.map((m, k) => `${LETTERS[k]}`).join(" → ")}: {draft.members.length * draft.rounds} sets.
          </p>
        )}
      </div>
    </Sheet>
  );
};

const CycleCard = ({ entry, onEdit }) => {
  const { deleteCycle, settings } = useWorkout();
  const [confirming, setConfirming] = useState(false);
  const c = entry.cycle;
  return (
    <div className="card" data-cycle={entry.name}>
      <Modal
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => deleteCycle(entry.id)}
        title={`Delete ${entry.name}?`}
        message="It will be removed from any workouts that use it. The exercises themselves stay."
        confirmText="Delete cycle"
        cancelText="Keep it"
        danger
      />
      <div className="flex items-start gap-3">
        <Repeat className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden />
        <div className="flex-1 min-w-0">
          <h4 className="truncate">{entry.name}</h4>
          <p className="text-sm text-gray-dark">
            {c.rounds} round{c.rounds === 1 ? "" : "s"} · rest {c.rest_between ? `${clock(c.rest_between)} between` : "none between"}, {clock(c.rest_after)} after each round
          </p>
          <ol className="mt-2 space-y-0.5 text-sm">
            {entry.members.map((m, k) => (
              <li key={m.exercise_id} className="flex justify-between gap-3">
                <span className="truncate">
                  <span className="text-gray-dark mr-1.5">{LETTERS[k]}.</span>
                  {m.exercise.name}
                </span>
                <span className="text-gray-dark shrink-0">
                  {m.weight ? formatWeight(m.weight, settings) : "Bodyweight"}
                  {m.reps ? ` × ${m.reps}` : ""}
                </span>
              </li>
            ))}
          </ol>
          {entry.members.length < 2 && <p className="text-xs text-danger mt-1">Needs at least two exercises: edit to add one.</p>}
        </div>
        <div className="flex gap-1 shrink-0">
          <button type="button" onClick={onEdit} aria-label={`Edit ${entry.name}`} className="p-2 rounded-md hover:bg-gray-light">
            <Pencil className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setConfirming(true)} aria-label={`Delete ${entry.name}`} className="p-2 rounded-md hover:bg-gray-light text-danger">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

/** Exercises tab -> Cycles */
const CycleList = () => {
  const { cycles, exercises, schemaStatus } = useWorkout();
  const [editing, setEditing] = useState(null); // null | "new" | cycle entry
  if (!schemaStatus.cycles)
    return (
      <div className="card text-sm">
        <p className="font-semibold mb-1">Cycles need a database update</p>
        <p className="text-gray-dark">Run migration 011 (supabase/migrations/011_cycles.sql) in Supabase, then reload.</p>
      </div>
    );
  return (
    <div className="space-y-3">
      <CycleEditor open={!!editing} onClose={() => setEditing(null)} cycle={editing && editing !== "new" ? editing : null} />
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-dark">Two or more exercises back to back, round after round. Add one to a workout like an exercise.</p>
        <button type="button" onClick={() => setEditing("new")} disabled={exercises.length < 2} className="btn btn-sm inline-flex items-center gap-2 shrink-0">
          <Plus className="w-4 h-4" /> New cycle
        </button>
      </div>
      {cycles.map((c) => (
        <CycleCard key={c.id} entry={c} onEdit={() => setEditing(c)} />
      ))}
      {cycles.length === 0 && (
        <div className="card text-center py-8">
          <p className="text-gray-dark mb-1">No cycles yet.</p>
          <p className="text-sm text-gray-dark">{exercises.length < 2 ? "Add at least two exercises first." : "Pair lateral raises with rear delt flies, or chain a few into a circuit."}</p>
        </div>
      )}
    </div>
  );
};

export default CycleList;
