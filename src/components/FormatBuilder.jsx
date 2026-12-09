import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Plus, X, Copy } from "lucide-react";
import Sheet from "./Sheet";
import SortableList from "./SortableList";
import PlanPreview from "./PlanPreview";
import { useWorkout } from "../context/WorkoutContext";
import { BASES, SET_KINDS, FORMAT_TEMPLATES, BUILT_IN_FORMATS, validateFormat, buildPlan, getTopSetIndex, summarizeFormat, toNumber } from "../lib/formats";
import { unitLabel, formatWeight } from "../lib/settings";
import { findBig3Exercise } from "../lib/stats";

// Each set in the editor carries a temporary _key so it can be dragged; it's stripped before saving.
let keySeq = 0;
const nk = () => `set-${++keySeq}`;

const blank = () => ({
  name: "",
  description: "",
  basis: "oneRM",
  sets: [
    { reps: 5, pct: 85, kind: "top", _key: nk() },
    { reps: 8, pct: 75, kind: "backoff", _key: nk() },
  ],
  progression: { tip: "", increment: 5 },
});

const copyOf = (f) => ({
  name: f.name,
  description: f.description || "",
  basis: f.basis,
  // No warm-up sets (people warm up on their own)
  sets: f.sets.filter((s) => s.kind !== "warmup").map((s) => ({ reps: s.reps ?? "", pct: s.pct, kind: s.kind || "work", _key: nk() })),
  progression: { tip: f.progression?.tip || "", increment: f.progression?.increment ?? 5 },
});

/** Create or edit a custom format. `format` = existing custom format to edit. */
const FormatBuilder = ({ open, onClose, format = null, template = null }) => {
  const { addFormat, updateFormat, exercises, settings } = useWorkout();
  const [draft, setDraft] = useState(() => (format ? copyOf(format) : template ? { ...copyOf(template), name: `${template.name} (custom)` } : blank()));
  const [saving, setSaving] = useState(false);
  const basis = BASES[draft.basis];

  // Preview always uses your Bench Press (the Big 3 bench), with its weight for this
  // format's basis. No bench, or no weight of that kind on it -> a sample weight.
  const bench = findBig3Exercise("bench", exercises, settings);
  const benchValue = basis.field ? toNumber(bench?.[basis.field]) : null;
  const sampleValue = benchValue ?? (settings.units === "kg" ? 100 : 225);
  const sampleExercise = basis.field ? { [basis.field]: sampleValue } : {};
  const normalized = useMemo(
    () => ({ ...draft, sets: draft.sets.map(({ _key, ...s }) => ({ ...s, reps: s.reps === "" ? null : isNaN(Number(s.reps)) ? s.reps : Number(s.reps), pct: Number(s.pct) })) }),
    [draft]
  );
  const preview = buildPlan(normalized, sampleExercise, { rounding: settings.rounding });

  const setSet = (i, patch) => setDraft((d) => ({ ...d, sets: d.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const reorderSets = (keys) => setDraft((d) => ({ ...d, sets: keys.map((k) => d.sets.find((x) => x._key === k)) }));

  const save = async () => {
    const error = validateFormat(normalized);
    if (error) return toast.error(error);
    setSaving(true);
    const ok = format ? await updateFormat(format.id, normalized) : await addFormat(normalized);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title={format ? `Edit ${format.name}` : "New format"}
      footer={
        <div className="flex gap-2">
          <button className="btn btn-secondary flex-1" onClick={onClose}>
            Cancel
          </button>
          <button className="btn flex-1" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save format"}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {!format && (
          <div>
            <label htmlFor="fmt-template" className="block mb-1">
              Start from
            </label>
            <select
              id="fmt-template"
              defaultValue=""
              onChange={(e) => {
                const t = [...FORMAT_TEMPLATES, ...BUILT_IN_FORMATS].find((x) => x.id === e.target.value);
                setDraft(t ? { ...copyOf(t), name: BUILT_IN_FORMATS.includes(t) ? `${t.name} (custom)` : t.name } : blank());
              }}
              className="w-full"
            >
              <option value="">Blank format</option>
              <optgroup label="Templates">
                {FORMAT_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Copy a standard format">
                {BUILT_IN_FORMATS.filter((f) => f.basis !== "none").map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="fmt-name" className="block mb-1">
              Name
            </label>
            <input id="fmt-name" value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Heavy Triples" className="w-full" />
          </div>
          <div>
            <label htmlFor="fmt-basis" className="block mb-1">
              Weights are based on
            </label>
            <select id="fmt-basis" value={draft.basis} onChange={(e) => setDraft({ ...draft, basis: e.target.value })} className="w-full">
              {Object.values(BASES).map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-xs text-gray-dark -mt-3">
          {basis.help} Every set is a % of it.
        </p>

        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="font-semibold">Sets</p>
            <p className="text-xs text-gray-dark">{summarizeFormat(normalized)}</p>
          </div>
          <div className="space-y-2">
            <SortableList ids={draft.sets.map((x) => x._key)} onReorder={reorderSets} getLabel={(k) => `set ${draft.sets.findIndex((x) => x._key === k) + 1}`}>
            {(k, { itemProps, handle }) => {
              const i = draft.sets.findIndex((x) => x._key === k);
              const set = draft.sets[i];
              return (
              <div {...itemProps} className="flex items-center gap-2 flex-wrap sm:flex-nowrap border border-gray-light rounded-md p-2 bg-white">
                {handle}
                <span className="text-sm text-gray-dark w-8">#{i + 1}</span>
                <label className="sr-only" htmlFor={`set-${i}-reps`}>
                  Reps
                </label>
                <input id={`set-${i}-reps`} value={set.reps ?? ""} onChange={(e) => setSet(i, { reps: e.target.value })} placeholder="reps" className="w-20 input-sm" />
                {draft.basis !== "none" && (
                  <>
                    <span className="text-gray-dark text-sm">@</span>
                    <label className="sr-only" htmlFor={`set-${i}-pct`}>
                      Percent
                    </label>
                    <input id={`set-${i}-pct`} type="number" inputMode="decimal" value={set.pct} onChange={(e) => setSet(i, { pct: e.target.value })} className="w-20 input-sm" />
                    <span className="text-gray-dark text-sm">%</span>
                  </>
                )}
                <label className="sr-only" htmlFor={`set-${i}-kind`}>
                  Set type
                </label>
                <select id={`set-${i}-kind`} value={set.kind} onChange={(e) => setSet(i, { kind: e.target.value })} className="input-sm flex-1 min-w-[110px]">
                  {Object.entries(SET_KINDS).filter(([k]) => k !== "warmup").map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <div className="flex">
                  <button aria-label="Duplicate set" onClick={() => setDraft((d) => ({ ...d, sets: [...d.sets.slice(0, i + 1), { ...set, _key: nk() }, ...d.sets.slice(i + 1)] }))} className="p-1.5 hover:bg-gray-light rounded">
                    <Copy className="w-4 h-4" />
                  </button>
                  <button aria-label="Remove set" onClick={() => setDraft((d) => ({ ...d, sets: d.sets.filter((_, j) => j !== i) }))} className="p-1.5 hover:bg-gray-light rounded text-danger">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              );
            }}
            </SortableList>
          </div>
          <button
            onClick={() => setDraft((d) => ({ ...d, sets: [...d.sets, { ...(d.sets[d.sets.length - 1] || { reps: 5, pct: 75 }), kind: "work", _key: nk() }] }))}
            className="mt-2 text-sm text-primary inline-flex items-center gap-1 hover:underline"
          >
            <Plus className="w-4 h-4" /> Add set
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="fmt-tip" className="block mb-1">
              Progression rule <span className="text-gray-dark font-normal">(shown during the workout)</span>
            </label>
            <input
              id="fmt-tip"
              value={draft.progression.tip}
              onChange={(e) => setDraft({ ...draft, progression: { ...draft.progression, tip: e.target.value } })}
              placeholder="e.g. Hit 5 reps on every set? Add 5 lbs."
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor="fmt-inc" className="block mb-1">
              Increase by ({unitLabel(settings)})
            </label>
            <input
              id="fmt-inc"
              type="number"
              inputMode="decimal"
              value={draft.progression.increment}
              onChange={(e) => setDraft({ ...draft, progression: { ...draft.progression, increment: Number(e.target.value) } })}
              className="w-full"
            />
          </div>
        </div>

        {draft.basis !== "none" && (
          <div className="bg-gray-light/60 rounded-md p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs uppercase tracking-wider text-gray-dark">Preview</p>
              <span className="text-xs text-gray-dark" data-testid="preview-basis">
                Bench Press · {benchValue !== null ? "" : "sample "}
                {basis.short} {formatWeight(sampleValue, settings)}
              </span>
            </div>
            <PlanPreview plan={preview} compact topSetIndex={getTopSetIndex(normalized)} />
          </div>
        )}
      </div>
    </Sheet>
  );
};

export default FormatBuilder;
