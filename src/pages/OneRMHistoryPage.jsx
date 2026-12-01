import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, Pencil, Trash2, Plus, Check, X } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { toNumber } from "../lib/formats";
import { formatWeight, unitLabel } from "../lib/settings";
import HistoryChart from "../components/HistoryChart";
import Modal from "../components/Modal";

/** YYYY-MM-DD in local time (dates are what matter here, not the clock). */
const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const prettyDay = (key) => new Date(`${key}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

/**
 * Settings → 1RM history. 1RM changes are logged automatically when you save them;
 * here you can add the dates you actually hit a max (so the charts show real
 * progress), fix a value or date, or remove a wrong entry.
 */
const OneRMHistoryPage = () => {
  const { exercises, liftHistory, settings, addOneRMEntry, updateOneRMEntry, deleteOneRMEntry } = useWorkout();
  const [params, setParams] = useSearchParams();
  const today = dayKey(new Date());

  // Exercises that have (or had) a 1RM, A–Z
  const options = useMemo(
    () => exercises.filter((ex) => toNumber(ex.oneRM) || liftHistory.some((h) => h.field === "oneRM" && String(h.exercise_id) === String(ex.id))),
    [exercises, liftHistory]
  );
  const exerciseId = params.get("exercise") && options.some((o) => o.id === params.get("exercise")) ? params.get("exercise") : options[0]?.id;
  const exercise = options.find((o) => o.id === exerciseId);
  const current = toNumber(exercise?.oneRM);

  const entries = useMemo(
    () =>
      liftHistory
        .filter((h) => h.field === "oneRM" && String(h.exercise_id) === String(exerciseId))
        .map((h) => ({ id: h.id, value: toNumber(h.value), at: h.recorded_at, day: dayKey(h.recorded_at) }))
        .sort((a, b) => new Date(a.at) - new Date(b.at)),
    [liftHistory, exerciseId]
  );
  const latestDay = entries.length ? entries[entries.length - 1].day : null;

  // Add form
  const [date, setDate] = useState(today);
  const [value, setValue] = useState("");
  const [makeCurrent, setMakeCurrent] = useState(true);
  const [touchedCurrent, setTouchedCurrent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); // { id, date, value }
  const [confirmDelete, setConfirmDelete] = useState(null);
  useEffect(() => {
    // Newest entry? Then it's probably your current 1RM too (until you say otherwise)
    if (!touchedCurrent) setMakeCurrent(!latestDay || date >= latestDay);
  }, [date, latestDay, touchedCurrent]);
  useEffect(() => {
    setValue("");
    setDate(today);
    setTouchedCurrent(false);
    setEditing(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseId]);

  const add = async (e) => {
    e.preventDefault();
    if (!exercise) return;
    setBusy(true);
    const ok = await addOneRMEntry(exercise.id, { value, date, setCurrent: makeCurrent });
    setBusy(false);
    if (ok) {
      setValue("");
      setTouchedCurrent(false);
    }
  };
  const saveEdit = async () => {
    const ok = await updateOneRMEntry(editing.id, { value: editing.value, date: editing.date });
    if (ok) setEditing(null);
  };

  const unit = unitLabel(settings);

  return (
    <div className="max-w-2xl mx-auto p-4 pt-6 space-y-5">
      <Modal
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          await deleteOneRMEntry(confirmDelete.id);
          setConfirmDelete(null);
        }}
        title="Delete this 1RM entry?"
        message={confirmDelete ? `${formatWeight(confirmDelete.value, settings)} on ${prettyDay(confirmDelete.day)} will be removed from your charts. Your current 1RM doesn't change.` : ""}
        confirmText="Delete"
        cancelText="Cancel"
        danger
      />

      <div>
        <Link to="/settings" className="text-sm text-gray-dark hover:text-primary inline-flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Settings
        </Link>
        <h2 className="mt-1">1RM history</h2>
        <p className="text-sm text-gray-dark mt-1">
          Every new 1RM you save is logged automatically with the day you saved it. Add the days you actually hit your maxes, or fix an entry, and your Progress charts follow.
        </p>
      </div>

      {options.length === 0 ? (
        <p className="card text-sm">No exercises with a 1 rep max yet. Add a 1RM to an exercise and it shows up here.</p>
      ) : (
        <>
          <div>
            <label htmlFor="hist-ex" className="block mb-1">
              Exercise
            </label>
            <select id="hist-ex" value={exerciseId} onChange={(e) => setParams({ exercise: e.target.value }, { replace: true })} className="w-full">
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>

          <section className="card" aria-label={`${exercise.name} 1RM chart`}>
            <div className="flex items-baseline justify-between gap-3 mb-2">
              <h3 className="text-lg">{exercise.name}</h3>
              <p className="text-sm text-gray-dark">
                Current 1RM <strong className="text-black">{current ? formatWeight(current, settings) : "—"}</strong>
              </p>
            </div>
            {entries.length > 1 ? (
              <HistoryChart points={entries.map((x) => ({ value: x.value, at: x.at }))} format={(v) => formatWeight(v, settings)} label={`${exercise.name} 1RM`} height={180} />
            ) : (
              <p className="text-sm text-gray-dark">Add another entry to see a chart.</p>
            )}
          </section>

          <form onSubmit={add} className="card space-y-3" aria-label="Add a 1RM">
            <h3 className="text-lg flex items-center gap-2">
              <Plus className="w-4 h-4" /> Add a 1RM
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="hist-date" className="block mb-1">
                  Date
                </label>
                <input id="hist-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} className="w-full" required />
              </div>
              <div>
                <label htmlFor="hist-value" className="block mb-1">
                  1RM ({unit})
                </label>
                <input id="hist-value" type="number" inputMode="decimal" min="1" step="any" value={value} onChange={(e) => setValue(e.target.value)} placeholder={current ? String(current) : ""} className="w-full" required />
              </div>
            </div>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={makeCurrent}
                onChange={(e) => {
                  setTouchedCurrent(true);
                  setMakeCurrent(e.target.checked);
                }}
                className="w-5 h-5 mt-0.5"
              />
              <span>
                Also make this my current 1RM
                <span className="block text-xs text-gray-dark">Your workouts calculate from the current 1RM. Leave off when filling in older maxes.</span>
              </span>
            </label>
            <button className="btn btn-sm" disabled={busy || !value}>
              {busy ? "Saving…" : "Add 1RM"}
            </button>
          </form>

          <section className="card" aria-labelledby="hist-list-title">
            <h3 id="hist-list-title" className="text-lg mb-2">
              Entries <span className="text-gray-dark font-normal text-sm">({entries.length})</span>
            </h3>
            {entries.length === 0 ? (
              <p className="text-sm text-gray-dark">No entries yet.</p>
            ) : (
              <ol className="divide-y divide-gray-light">
                {[...entries].reverse().map((x, i, list) => {
                  const prev = list[i + 1];
                  const delta = prev ? x.value - prev.value : null;
                  const isEditing = editing?.id === x.id;
                  return (
                    <li key={x.id} className="py-2.5 flex items-center gap-3" aria-label={`${prettyDay(x.day)}: ${formatWeight(x.value, settings)}`}>
                      {isEditing ? (
                        <>
                          <label className="sr-only" htmlFor={`edit-date-${x.id}`}>
                            Date
                          </label>
                          <input id={`edit-date-${x.id}`} type="date" max={today} value={editing.date} onChange={(e) => setEditing({ ...editing, date: e.target.value || editing.date })} className="input-sm flex-1 min-w-0" />
                          <label className="sr-only" htmlFor={`edit-value-${x.id}`}>
                            1RM
                          </label>
                          <input id={`edit-value-${x.id}`} type="number" inputMode="decimal" min="1" step="any" value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} className="input-sm w-24" />
                          <button type="button" aria-label="Save entry" onClick={saveEdit} className="p-1.5 rounded hover:bg-gray-light text-success">
                            <Check className="w-4 h-4" />
                          </button>
                          <button type="button" aria-label="Cancel editing" onClick={() => setEditing(null)} className="p-1.5 rounded hover:bg-gray-light">
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm">{prettyDay(x.day)}</span>
                            {i === 0 && x.value === current && <span className="text-[11px] text-primary font-semibold">Current</span>}
                          </span>
                          <span className="font-semibold tabular-nums">{formatWeight(x.value, settings)}</span>
                          <span className={`text-xs w-16 text-right tabular-nums ${delta > 0 ? "text-success" : delta < 0 ? "text-danger" : "text-gray-dark"}`}>
                            {delta === null ? "start" : delta === 0 ? "±0" : `${delta > 0 ? "+" : "−"}${formatWeight(Math.abs(delta), settings, { withUnit: false })}`}
                          </span>
                          <button type="button" aria-label={`Edit entry from ${prettyDay(x.day)}`} onClick={() => setEditing({ id: x.id, date: x.day, value: String(x.value) })} className="p-1.5 rounded hover:bg-gray-light text-gray-dark">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button type="button" aria-label={`Delete entry from ${prettyDay(x.day)}`} onClick={() => setConfirmDelete(x)} className="p-1.5 rounded hover:bg-gray-light text-danger">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default OneRMHistoryPage;
