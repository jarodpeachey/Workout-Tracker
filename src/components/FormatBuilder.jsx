import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Plus, X, ArrowUp, ArrowDown, Copy } from "lucide-react";
import Sheet from "./Sheet";
import PlanPreview from "./PlanPreview";
import { useWorkout } from "../context/WorkoutContext";
import { BASES, SET_KINDS, FORMAT_TEMPLATES, BUILT_IN_FORMATS, validateFormat, buildPlan, getTopSetIndex, summarizeFormat } from "../lib/formats";
import { unitLabel } from "../lib/settings";

const blank = () => ({
  name: "",
  description: "",
  basis: "oneRM",
  sets: [
    { reps: 5, pct: 50, kind: "warmup" },
    { reps: 3, pct: 70, kind: "warmup" },
    { reps: 5, pct: 85, kind: "top" },
  ],
  progression: { tip: "", increment: 5 },
});

const copyOf = (f) => ({
  name: f.name,
  description: f.description || "",
  basis: f.basis,
  sets: f.sets.map((s) => ({ reps: s.reps ?? "", pct: s.pct, kind: s.kind || "work" })),
  progression: { tip: f.progression?.tip || "", increment: f.progression?.increment ?? 5 },
});

/** Create or edit a custom format. `format` = existing custom format to edit. */
const FormatBuilder = ({ open, onClose, format = null, template = null }) => {
  const { addFormat, updateFormat, exercises, settings } = useWorkout();
  const [draft, setDraft] = useState(() => (format ? copyOf(format) : template ? { ...copyOf(template), name: `${template.name} (custom)` } : blank()));
  const [sampleId, setSampleId] = useState("");
  const [saving, setSaving] = useState(false);
  const basis = BASES[draft.basis];

  // Preview against one of the user's exercises that has this weight, or a sample value
  const candidates = exercises.filter((e) => basis.field && e[basis.field]);
  const sample = candidates.find((e) => e.id === sampleId) || candidates[0] || null;
  const sampleExercise = sample || (basis.field ? { [basis.field]: settings.units === "kg" ? 100 : 225 } : {});
  const normalized = useMemo(
    () => ({ ...draft, sets: draft.sets.map((s) => ({ ...s, reps: s.reps === "" ? null : isNaN(Number(s.reps)) ? s.reps : Number(s.reps), pct: Number(s.pct) })) }),
    [draft]
  );
  const preview = buildPlan(normalized, sampleExercise, { rounding: settings.rounding });

  const setSet = (i, patch) => setDraft((d) => ({ ...d, sets: d.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const moveSet = (i, dir) =>
    setDraft((d) => {
      const sets = [...d.sets];
      const j = i + dir;
      if (j < 0 || j >= sets.length) return d;
      [sets[i], sets[j]] = [sets[j], sets[i]];
      return { ...d, sets };
    });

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
          {basis.help} This is the number you update as you get stronger — every set is a percentage of it.
        </p>

        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="font-semibold">Sets</p>
            <p className="text-xs text-gray-dark">{summarizeFormat(normalized)}</p>
          </div>
          <div className="space-y-2">
            {draft.sets.map((set, i) => (
              <div key={i} className="flex items-center gap-2 flex-wrap sm:flex-nowrap border border-gray-light rounded-md p-2">
                <span className="text-sm text-gray-dark w-10">#{i + 1}</span>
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
                  {Object.entries(SET_KINDS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <div className="flex">
                  <button aria-label="Move set up" onClick={() => moveSet(i, -1)} className="p-1.5 hover:bg-gray-light rounded">
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button aria-label="Move set down" onClick={() => moveSet(i, 1)} className="p-1.5 hover:bg-gray-light rounded">
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button aria-label="Duplicate set" onClick={() => setDraft((d) => ({ ...d, sets: [...d.sets.slice(0, i + 1), { ...set }, ...d.sets.slice(i + 1)] }))} className="p-1.5 hover:bg-gray-light rounded">
                    <Copy className="w-4 h-4" />
                  </button>
                  <button aria-label="Remove set" onClick={() => setDraft((d) => ({ ...d, sets: d.sets.filter((_, j) => j !== i) }))} className="p-1.5 hover:bg-gray-light rounded text-danger">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button
            onClick={() => setDraft((d) => ({ ...d, sets: [...d.sets, { ...(d.sets[d.sets.length - 1] || { reps: 5, pct: 75 }), kind: "work" }] }))}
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
              {candidates.length > 0 ? (
                <select aria-label="Preview with exercise" value={sample?.id || ""} onChange={(e) => setSampleId(e.target.value)} className="input-sm text-sm max-w-[60%]">
                  {candidates.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({basis.short} {e[basis.field]})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs text-gray-dark">
                  with a {basis.short} of {sampleExercise[basis.field]}
                </span>
              )}
            </div>
            <PlanPreview plan={preview} compact topSetIndex={getTopSetIndex(normalized)} />
          </div>
        )}
      </div>
    </Sheet>
  );
};

export default FormatBuilder;
