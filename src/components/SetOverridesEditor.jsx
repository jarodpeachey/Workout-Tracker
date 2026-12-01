import React, { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { formatsUsedBy, getSetOverrides, applySetOverrides, buildPlan, SET_KINDS, BASES } from "../lib/formats";
import { formatWeight } from "../lib/settings";

/** Keep only fields that differ from the format; trailing empties trimmed. */
const compact = (rows, baseSets) => {
  const out = rows.map((r, i) => {
    const base = baseSets[i] || {};
    const o = {};
    if (r.pct !== "" && r.pct !== undefined && Number(r.pct) !== Number(base.pct)) o.pct = Number(r.pct);
    if (r.reps !== "" && r.reps !== undefined && String(r.reps) !== String(base.reps ?? "")) o.reps = isNaN(Number(r.reps)) ? r.reps : Number(r.reps);
    return Object.keys(o).length ? o : null;
  });
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
};

/**
 * "Advanced" tab: change the % and reps of each set for this exercise only.
 * Saved per format in exercises.set_overrides, so each format keeps its own tweaks.
 */
const SetOverridesEditor = ({ exercise }) => {
  const { workouts, customFormats, settings, updateExerciseFields, schemaStatus } = useWorkout();
  const formats = useMemo(() => formatsUsedBy(exercise, workouts, customFormats, settings.oneRMTest), [exercise, workouts, customFormats, settings.oneRMTest]);
  const [formatId, setFormatId] = useState(formats[0]?.id);
  const format = formats.find((f) => f.id === formatId) || formats[0];
  const saved = getSetOverrides(exercise, format?.id);

  const toRows = () => (format?.sets || []).map((s, i) => ({ pct: saved[i]?.pct ?? s.pct, reps: saved[i]?.reps ?? s.reps ?? "" }));
  const [rows, setRows] = useState(toRows);
  const dirty = useRef(false);

  // Reload when switching format or when saved data changes elsewhere
  useEffect(() => {
    if (!dirty.current) setRows(toRows());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format?.id, JSON.stringify(saved)]);

  // Autosave shortly after edits
  useEffect(() => {
    if (!dirty.current || !format) return;
    const t = setTimeout(() => {
      dirty.current = false;
      const all = { ...(typeof exercise.set_overrides === "object" && exercise.set_overrides ? exercise.set_overrides : {}) };
      const c = compact(rows, format.sets);
      if (c.length) all[format.id] = c;
      else delete all[format.id];
      updateExerciseFields(exercise.id, { set_overrides: all }, { silent: true });
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  if (!format) return null;
  const basis = BASES[format.basis];
  const preview = buildPlan(applySetOverrides(format, { ...exercise, set_overrides: { [format.id]: compact(rows, format.sets) } }), exercise, {
    rounding: settings.rounding,
  });
  const changed = compact(rows, format.sets).some(Boolean);
  const edit = (i, patch) => {
    dirty.current = true;
    setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-dark">
        Fine-tune the percentages and reps for <strong className="text-black">{exercise.name}</strong> only. Other exercises using the same format aren't affected.
      </p>
      {!schemaStatus.formats && (
        <p className="text-xs bg-secondary/10 border border-secondary rounded-md px-3 py-2">Saving custom percentages needs the latest database update.</p>
      )}
      {formats.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Format to customize">
          {formats.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={f.id === format.id}
              onClick={() => {
                dirty.current = false;
                setFormatId(f.id);
              }}
              className={`px-3 py-1 rounded-full text-sm border ${f.id === format.id ? "bg-black text-white border-black" : "border-gray hover:bg-gray-light"}`}
            >
              {f.name}
              {getSetOverrides(exercise, f.id).some(Boolean) ? " •" : ""}
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-dark text-xs">
              <th className="font-normal py-1 pr-2">Set</th>
              <th className="font-normal py-1 pr-2">Reps</th>
              {basis.field && <th className="font-normal py-1 pr-2">% of {basis.short}</th>}
              {basis.field && <th className="font-normal py-1 text-right">Weight</th>}
            </tr>
          </thead>
          <tbody>
            {format.sets.map((set, i) => {
              const row = rows[i] || {};
              const pctChanged = Number(row.pct) !== Number(set.pct);
              const repsChanged = String(row.reps) !== String(set.reps ?? "");
              return (
                <tr key={i} className="border-t border-gray-light">
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    {i + 1}
                    {set.kind !== "work" && <span className="ml-1.5 text-[10px] uppercase tracking-wider text-gray-dark">{SET_KINDS[set.kind]?.label}</span>}
                  </td>
                  <td className="py-1.5 pr-2">
                    <input
                      aria-label={`Set ${i + 1} reps`}
                      value={row.reps ?? ""}
                      placeholder={String(set.reps ?? "")}
                      onChange={(e) => edit(i, { reps: e.target.value })}
                      className={`w-20 input-sm ${repsChanged ? "border-primary" : ""}`}
                    />
                  </td>
                  {basis.field && (
                    <td className="py-1.5 pr-2">
                      <input
                        aria-label={`Set ${i + 1} percent`}
                        type="number"
                        inputMode="decimal"
                        min="1"
                        max="150"
                        value={row.pct ?? ""}
                        placeholder={String(set.pct)}
                        onChange={(e) => edit(i, { pct: e.target.value })}
                        className={`w-20 input-sm ${pctChanged ? "border-primary" : ""}`}
                      />
                    </td>
                  )}
                  {basis.field && <td className="py-1.5 text-right tabular-nums">{preview[i]?.weight !== null && preview[i]?.weight !== undefined ? formatWeight(preview[i].weight, settings) : "—"}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs text-gray-dark">Highlighted fields differ from {format.name}. The number of sets comes from the format.</p>
        <button
          disabled={!changed}
          onClick={() => {
            dirty.current = true;
            setRows(format.sets.map((s) => ({ pct: s.pct, reps: s.reps ?? "" })));
          }}
          className="text-sm text-primary inline-flex items-center gap-1 disabled:opacity-40 hover:underline"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset to format
        </button>
      </div>
    </div>
  );
};

export default SetOverridesEditor;
