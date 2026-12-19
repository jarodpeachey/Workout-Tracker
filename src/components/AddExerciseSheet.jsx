import React, { useEffect, useMemo, useState } from "react";
import { Search, Check, Plus, ChevronLeft } from "lucide-react";
import Sheet from "./Sheet";
import Glide from "./motion/Glide";
import FormatSelect from "./FormatSelect";
import WeightInput from "./WeightInput";
import RestTimerPicker from "./RestTimerPicker";
import { defaultRestTimerFor } from "../lib/rest";
import PlanPreview from "./PlanPreview";
import { useWorkout } from "../context/WorkoutContext";
import { CATEGORIES, searchLibrary, isAlreadyAdded, matchLibraryExercise } from "../lib/exerciseLibrary";
import { findFormat, BASES, getPlanFor, parseRepTarget, cleanRepTargetInput, planWeightLabel } from "../lib/formats";

/**
 * Two steps: 1) pick from the library (or type a custom name), 2) choose a
 * format and enter only the weight that format uses. `item` (a library
 * exercise) skips straight to step 2 for that one.
 */
const AddExerciseSheet = ({ open, onClose, initialName = "", item = null, onAdded }) => {
  const { exercises, addExercise, customFormats, settings } = useWorkout();
  const [step, setStep] = useState("pick");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  const startDraft = (item, customName) => {
    setDraft({
      name: item?.name || customName,
      category: item?.category || "Other",
      format_id: item?.format || "reverse",
      rest_timer: item?.rest || defaultRestTimerFor(customName),
      weight: "",
      warmup_sets: null, // null = your default (Settings -> Warm-ups) or the format's
      notes: item?.format === "standard" ? "8-12" : "",
    });
    setStep("setup");
  };

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setCategory(null);
    setSaving(false);
    if (item) {
      startDraft(item);
    } else if (initialName) {
      const match = matchLibraryExercise(initialName);
      startDraft(match && match.name.toLowerCase() === initialName.toLowerCase() ? match : null, initialName);
    } else {
      setDraft(null);
      setStep("pick");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialName, item]);

  const results = useMemo(() => searchLibrary(query, category), [query, category]);
  const exact = results.some((r) => r.name.toLowerCase() === query.trim().toLowerCase());
  const format = draft ? findFormat(draft.format_id, customFormats) : null;
  const basis = format ? BASES[format.basis] : null;

  const previewExercise = draft && basis?.field ? { name: draft.name, [basis.field]: draft.weight, set_notes: draft.notes } : { set_notes: draft?.notes };
  const preview = draft
    ? getPlanFor({ ...previewExercise, format_id: draft.format_id, warmup_sets: draft.warmup_sets }, { customFormats, rounding: settings.rounding, defaultWarmups: settings.defaultWarmups, warmupScheme: settings.warmupScheme })
    : null;

  const save = async (another) => {
    if (!draft?.name?.trim()) return;
    setSaving(true);
    const row = {
      name: draft.name.trim(),
      category: draft.category,
      format_id: draft.format_id,
      type: ["reverse", "tensets"].includes(draft.format_id) ? draft.format_id : "reverse",
      set_notes: format?.usesNotes ? draft.notes || null : null,
      rest_timer: draft.rest_timer,
    };
    if (format?.basis !== "none" && draft.warmup_sets !== null) row.warmup_sets = draft.warmup_sets;
    if (basis?.field && draft.weight !== "") row[basis.field] = draft.weight;
    const created = await addExercise(row);
    setSaving(false);
    if (!created) return;
    onAdded?.(created);
    if (another) {
      setDraft(null);
      setQuery("");
      setStep("pick");
    } else {
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={step === "pick" ? "Add exercise" : draft?.name || "New exercise"}
      footer={
        step === "setup" ? (
          <div className="flex gap-2">
            {!item && (
              <button className="btn btn-secondary flex-1" onClick={() => save(true)} disabled={saving}>
                Save & add another
              </button>
            )}
            <button className="btn flex-1" data-tour="ex-save" onClick={() => save(false)} disabled={saving || !draft?.name?.trim() || (draft?.notes !== "" && !parseRepTarget(draft?.notes))}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        ) : null
      }
    >
      {step === "pick" ? (
        <div>
          <div className="relative mb-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark" />
            <input
              autoFocus
              type="search"
              placeholder="Search exercises"
              aria-label="Search exercises"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9"
            />
          </div>
          <Glide className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-2 -mx-1 px-1" role="tablist" aria-label="Categories">
            {[null, ...CATEGORIES].map((c) => (
              <button
                key={c || "all"}
                role="tab"
                aria-selected={category === c}
                onClick={() => setCategory(c)}
                className={`px-3 py-1 rounded-btn text-sm whitespace-nowrap border ${category === c ? "chip-active" : "border-gray hover:bg-gray-light"}`}
              >
                {c || "All"}
              </button>
            ))}
          </Glide>

          {query.trim() && !exact && (
            <button
              onClick={() => startDraft(null, query.trim().replace(/\b\w/g, (m) => m.toUpperCase()))}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-btn border-2 border-dashed border-primary text-left mb-2 hover:bg-primary/5"
            >
              <Plus className="w-4 h-4 text-primary" />
              <span>
                Create “<strong>{query.trim()}</strong>”
              </span>
            </button>
          )}

          <ul key={category || "all"} className="rise-in divide-y divide-gray-light">
            {results.map((item) => {
              const added = isAlreadyAdded(item, exercises);
              return (
                <li key={item.key}>
                  <button onClick={() => startDraft(item)} data-tour={`lib-${item.name}`} className="w-full flex items-center justify-between gap-3 px-1 py-3 text-left hover:bg-gray-light rounded-btn">
                    <span>
                      <span className="font-medium">{item.name}</span>
                      <span className="block text-xs text-gray-dark">
                        {item.category} · {item.equipment}
                        {item.big3 ? " · Big 3" : ""}
                      </span>
                    </span>
                    {added && (
                      <span className="text-xs text-success inline-flex items-center gap-1">
                        <Check className="w-3 h-3" /> Added
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {results.length === 0 && !query.trim() && <p className="text-gray-dark text-sm">No exercises in this category.</p>}
        </div>
      ) : (
        draft && (
          <div className="space-y-4">
            {!initialName && !item && (
              <button onClick={() => setStep("pick")} className="text-sm text-gray-dark inline-flex items-center gap-1 hover:text-black">
                <ChevronLeft className="w-4 h-4" /> Back to library
              </button>
            )}
            <div>
              <label htmlFor="ex-name" className="block mb-1">
                Name
              </label>
              <input id="ex-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="w-full" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="ex-cat" className="block mb-1">
                  Category
                </label>
                <select id="ex-cat" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} className="w-full">
                  {[...CATEGORIES, "Other"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div data-tour="ex-format">
                <label htmlFor="ex-format" className="block mb-1">
                  Format
                </label>
                <FormatSelect id="ex-format" value={draft.format_id} onChange={(v) => setDraft({ ...draft, format_id: v || "reverse" })} showManage={false} />
              </div>
            </div>
            {basis?.field && (
              <div data-tour="ex-weight">
                <WeightInput basisKey={basis.key} label={planWeightLabel(format)} value={draft.weight} onChange={(v) => setDraft({ ...draft, weight: v })} />
              </div>
            )}
            <div data-tour="ex-rest">
              <RestTimerPicker exercise={{ name: draft.name }} value={draft.rest_timer} onChange={(t) => setDraft({ ...draft, rest_timer: t })} />
            </div>
            {format?.usesNotes && (
              <div>
                <label htmlFor="ex-notes" className="block mb-1">
                  Rep target
                </label>
                <input
                  id="ex-notes"
                  inputMode="numeric"
                  value={draft.notes}
                  placeholder="e.g. 8 or 8-12"
                  onChange={(e) => setDraft({ ...draft, notes: cleanRepTargetInput(e.target.value) })}
                  className={`w-full ${draft.notes !== "" && !parseRepTarget(draft.notes) ? "border-danger" : ""}`}
                />
                {draft.notes !== "" && !parseRepTarget(draft.notes) && <p className="text-xs text-danger mt-1">Use a number (8) or a range (8-12).</p>}
              </div>
            )}
            {preview && (basis?.key === "none" || draft.weight !== "") && (
              <div className="bg-gray-light/60 rounded-md p-3">
                <p className="text-xs uppercase tracking-wider text-gray-dark mb-2">Your sets</p>
                <PlanPreview plan={preview.plan} compact topSetIndex={preview.topSetIndex} />
              </div>
            )}
          </div>
        )
      )}
    </Sheet>
  );
};

export default AddExerciseSheet;
