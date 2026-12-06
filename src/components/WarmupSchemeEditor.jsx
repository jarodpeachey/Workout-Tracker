import React, { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { DEFAULT_WARMUP_SCHEME, SCHEME_SIZES, warmupSchemeFor } from "../lib/formats";

const ORDINAL = ["1st", "2nd", "3rd"];

/**
 * Warm-up scheme: the % (of your first working set) and reps for each warm-up
 * when an exercise does 1, 2 or 3 of them. Settings -> Warm-ups.
 */
const WarmupSchemeEditor = () => {
  const { settings, updateSettings } = useWorkout();
  const fromSettings = () => Object.fromEntries(SCHEME_SIZES.map((n) => [n, warmupSchemeFor(settings.warmupScheme, n).map((w) => ({ pct: String(w.pct), reps: String(w.reps) }))]));
  const [draft, setDraft] = useState(fromSettings);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setDraft(fromSettings()), [JSON.stringify(settings.warmupScheme)]);

  const edit = (n, i, patch) => setDraft((d) => ({ ...d, [n]: d[n].map((w, j) => (j === i ? { ...w, ...patch } : w)) }));
  const valid = SCHEME_SIZES.every((n) => draft[n].every((w) => Number(w.pct) > 0 && Number(w.pct) <= 100 && /^\d{1,2}$/.test(String(w.reps)) && Number(w.reps) > 0));
  const isDefault = SCHEME_SIZES.every((n) => draft[n].every((w, i) => Number(w.pct) === DEFAULT_WARMUP_SCHEME[n][i].pct && Number(w.reps) === DEFAULT_WARMUP_SCHEME[n][i].reps));
  const save = () => {
    if (!valid) return;
    const scheme = isDefault ? null : Object.fromEntries(SCHEME_SIZES.map((n) => [n, draft[n].map((w) => ({ pct: Number(w.pct), reps: Number(w.reps) }))]));
    updateSettings({ warmupScheme: scheme });
  };

  return (
    <div>
      <p className="mb-1">Warm-up scheme</p>
      <p className="text-xs text-gray-dark mb-3">
        Used when an exercise does 1, 2 or 3 warm-ups: each one as a % of your first working set. Building up to about 80% with fewer reps each time warms
        the lift up without tiring you before your working sets.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {SCHEME_SIZES.map((n) => (
          <fieldset key={n} className="rounded-md border border-gray-light p-3">
            <legend className="text-[11px] uppercase tracking-[0.14em] text-gray-dark font-semibold px-1">
              {n} warm-up{n > 1 ? "s" : ""}
            </legend>
            <div className="space-y-2">
              {draft[n].map((w, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <span className="w-8 text-gray-dark text-xs">{ORDINAL[i]}</span>
                  <input
                    aria-label={`${n} warm-ups: set ${i + 1} reps`}
                    inputMode="numeric"
                    value={w.reps}
                    onChange={(e) => edit(n, i, { reps: e.target.value.replace(/\D/g, "").slice(0, 2) })}
                    className="w-14 input-sm text-right"
                  />
                  <span className="text-gray-dark text-xs">reps @</span>
                  <input
                    aria-label={`${n} warm-ups: set ${i + 1} percent`}
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="100"
                    value={w.pct}
                    onChange={(e) => edit(n, i, { pct: e.target.value })}
                    className="w-16 input-sm text-right"
                  />
                  <span className="text-gray-dark text-xs">%</span>
                </div>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      {!valid && <p className="text-xs text-danger mt-2">Each warm-up needs reps (1-99) and a % from 1 to 100.</p>}
      <div className="flex items-center gap-3 mt-3 flex-wrap">
        <button type="button" className="btn btn-sm" onClick={save} disabled={!valid}>
          Save warm-up scheme
        </button>
        <button
          type="button"
          disabled={isDefault}
          onClick={() => setDraft(Object.fromEntries(SCHEME_SIZES.map((n) => [n, DEFAULT_WARMUP_SCHEME[n].map((w) => ({ pct: String(w.pct), reps: String(w.reps) }))])))}
          className="text-sm text-primary inline-flex items-center gap-1 disabled:opacity-40 hover:underline"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Research defaults
        </button>
      </div>
    </div>
  );
};

export default WarmupSchemeEditor;
