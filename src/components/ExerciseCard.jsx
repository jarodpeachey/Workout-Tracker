import React, { useEffect, useMemo, useRef, useState } from "react";
import { Trash2, ChevronDown, Plus, X, Star, Pencil } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import Modal from "./Modal";
import Sheet from "./Sheet";
import WeightInput from "./WeightInput";
import PlanPreview from "./PlanPreview";
import RestTimerPicker from "./RestTimerPicker";
import SetOverridesEditor from "./SetOverridesEditor";
import Stepper from "./Stepper";
import Glide from "./motion/Glide";
import Collapse from "./motion/Collapse";
import { motionOff } from "../lib/motion";
import {
  BASES,
  findFormat,
  getExerciseFormatId,
  getWorkoutOverrideId,
  toNumber,
  getVariationIds,
  withVariations,
  canonicalFormatId,
  BUILT_IN_FORMATS,
  FORMAT_TEMPLATES,
  summarizeFormat,
  legacyColumnsFor,
  formatsUsedBy,
  getFormatDetails,
  withFormatDetails,
  hasOwnWeight,
  planWeightLabel,
  weightWord,
  parseRepTarget,
  cleanRepTargetInput,
  usesRepTarget,
  countWorkingSets,
  extraSetsKey,
  roundTo,
  repMaxFromOneRM,
  ONE_RM_TEST_FORMAT,
} from "../lib/formats";
import { CATEGORIES, SUBCATEGORIES, getExerciseCategory, getExerciseMuscles, hasOwnMuscles, equipmentOf } from "../lib/exerciseLibrary";
import EquipmentPicker from "./EquipmentPicker";
import { formatWeight } from "../lib/settings";
import { getRestTimer, normalizeTimer } from "../lib/rest";

/*
 * One exercise on the Exercises page. Collapsed: name, format, muscles, max.
 * Expanded, three tabs in the order you need them:
 *   Plan   - your max and the sets it gives you (what you change most)
 *   Sets   - format, warm-up count, per-set % / weight / reps, variations
 *   Setup  - name, group & muscles, rest timer, on/off options, delete
 */

/** Local input state that saves after a pause or on blur. */
const useAutosave = (value, save, delay = 1200) => {
  const [local, setLocal] = useState(value ?? "");
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) setLocal(value ?? "");
  }, [value]);
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(() => {
      dirty.current = false;
      save(local);
    }, delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local]);
  return [
    local,
    (v) => {
      dirty.current = true;
      setLocal(v);
    },
  ];
};

const WeightField = ({ exercise, basis, onSave, note }) => {
  const [local, setLocal] = useAutosave(exercise[basis.field], (v) => {
    if (v === "" || toNumber(v) === toNumber(exercise[basis.field])) return;
    onSave(basis.field, v);
  });
  return (
    <div>
      <WeightInput basisKey={basis.key} value={local} onChange={setLocal} showHelp={false} id={`${exercise.id}-${basis.key}`} />
      {note && <p className="text-xs text-gray-dark mt-1">{note}</p>}
    </div>
  );
};

/**
 * Rep target: a number (8) or a range (8-12), nothing else. Fills the sets that
 * have no reps of their own (Sets tab). An older free-text note stays until replaced.
 */
const RepTargetField = ({ id, value, onSave }) => {
  const parsed = parseRepTarget(value);
  const legacy = value && !parsed ? value : null;
  const [local, setLocal] = useAutosave(parsed || "", (v) => {
    const clean = parseRepTarget(v);
    if (v === "" && !legacy && value) onSave(null);
    else if (clean && clean !== parsed) onSave(clean);
  }, 900);
  const invalid = local !== "" && !parseRepTarget(local);
  return (
    <div>
      <input
        id={id}
        aria-label="Rep target"
        inputMode="numeric"
        pattern="[0-9]{1,3}(-[0-9]{1,3})?"
        value={local}
        placeholder="e.g. 8 or 8-12"
        onChange={(e) => setLocal(cleanRepTargetInput(e.target.value))}
        aria-invalid={invalid || undefined}
        className={`w-full ${invalid ? "border-danger" : ""}`}
      />
      <p className={`text-xs mt-1 ${invalid ? "text-danger" : "text-gray-dark"}`}>
        {invalid ? "Use a number (8) or a range (8-12)." : legacy ? `Saved note: “${legacy}”. Type a number or range to replace it.` : "Reps for each working set."}
      </p>
    </div>
  );
};

/**
 * A plan's weight, named after it ("Bench 3x6-8 Weight") and filled with the
 * number it uses. Each plan keeps its own; plans built on the 1RM all use the
 * exercise's 1RM. The default plan's weight also lives in the exercise's own
 * columns (lift history, totals), so it saves there.
 */
const FormatWeightField = ({ exercise, format, isDefault }) => {
  const { updateExerciseFields, settings } = useWorkout();
  const basis = BASES[format.basis];
  const onOneRM = basis.key === "oneRM";
  const toColumn = isDefault || onOneRM;
  const ownWeight = !toColumn && hasOwnWeight(exercise, format.id, format) ? toNumber(getFormatDetails(exercise, format.id).weight) : null;
  const column = exercise[basis.field];
  const current = ownWeight ?? column;
  const [local, setLocal] = useAutosave(current ?? "", (v) => {
    const n = v === "" ? null : toNumber(v);
    if (toColumn) {
      if (n === null || n === toNumber(column)) return;
      updateExerciseFields(exercise.id, { [basis.field]: v });
      return;
    }
    if (n === (ownWeight ?? toNumber(column) ?? null)) return;
    if (n === null && ownWeight === null) return;
    updateExerciseFields(exercise.id, { set_overrides: withFormatDetails(exercise, format.id, { weight: n }) }, { silent: true });
  });
  // Nothing saved yet: suggest one from the 1RM
  const oneRM = toNumber(exercise.oneRM);
  const estimate = !toNumber(current) && oneRM && basis.repsForEstimate && !onOneRM ? roundTo(repMaxFromOneRM(oneRM, basis.repsForEstimate), settings.rounding) : null;
  return (
    <div>
      <WeightInput
        basisKey={basis.key}
        label={planWeightLabel(format)}
        value={local}
        onChange={setLocal}
        showHelp={false}
        placeholder={estimate ? `~${estimate}` : undefined}
        id={`${exercise.id}-${format.id}-weight`}
      />
    </div>
  );
};

/** A titled block inside a tab; blocks are separated by a hairline. */
const Block = ({ title, hint, action, children, className = "", id }) => (
  <section id={id} className={`pt-4 first:pt-0 border-t border-gray-light first:border-t-0 ${className}`}>
    {title && (
      <div className="flex items-center justify-between gap-2 mb-2">
        <h5 className="subheading">{title}</h5>
        {action}
      </div>
    )}
    {hint && <p className="text-xs text-gray-dark -mt-1 mb-2">{hint}</p>}
    <div className="space-y-3">{children}</div>
  </section>
);

/** Muscles inside the group (Arms: biceps / triceps; Legs: quads, hamstrings, glutes). */
const MusclePicker = ({ exercise }) => {
  const { updateExerciseFields } = useWorkout();
  const group = getExerciseCategory(exercise);
  const subs = SUBCATEGORIES[group];
  if (!subs) return null;
  const muscles = getExerciseMuscles(exercise);
  const toggle = (m) => {
    const next = muscles.includes(m) ? muscles.filter((x) => x !== m) : subs.filter((x) => x === m || muscles.includes(x));
    updateExerciseFields(exercise.id, { muscles: next }, { silent: true });
  };
  return (
    <div>
      <p className="mb-1 text-sm">Muscles</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={`${exercise.name} muscles`}>
        {subs.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={muscles.includes(m)}
            onClick={() => toggle(m)}
            className={`rounded-btn border px-3 py-1 text-sm ${muscles.includes(m) ? "chip-active font-semibold" : "border-gray text-gray-dark hover:bg-gray-light"}`}
          >
            {m}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-dark mt-1">
        {muscles.length ? `Counts toward ${subs.filter((m) => muscles.includes(m)).join(", ")}` : `Counts toward ${group} in general`}
        {hasOwnMuscles(exercise) ? "." : " (from the exercise library)."}
      </p>
    </div>
  );
};

/** Format groups to pick a variation from: standard, classic bench ones you have no copy of, your own. */
const useFormatGroups = (exclude) => {
  const { customFormats } = useWorkout();
  const classic = FORMAT_TEMPLATES.filter((t) => t.legacyKey && canonicalFormatId(t.id, customFormats) === t.id);
  return [
    ["Standard formats", BUILT_IN_FORMATS],
    ["Classic bench formats", classic],
    ["My formats", customFormats],
  ]
    .map(([label, list]) => [label, list.filter((f) => !exclude.includes(String(f.id)))])
    .filter(([, list]) => list.length);
};

/**
 * Add a variation: pick the format, then its own working weight, rep target,
 * working sets and rest timer.
 */
const AddVariationCard = ({ exercise, open, onClose, onAdded }) => {
  const { workouts, customFormats, updateExerciseFields, settings } = useWorkout();
  const own = canonicalFormatId(String(getExerciseFormatId(exercise)), customFormats);
  const ownFormat = findFormat(own, customFormats);
  const ids = getVariationIds(exercise, workouts, customFormats);
  const groups = useFormatGroups([own, ...ids]);
  const [fid, setFid] = useState("");
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [sets, setSets] = useState(null);
  const [rest, setRest] = useState(null);
  const format = fid ? findFormat(fid, customFormats) : null;
  const basis = BASES[format?.basis] || BASES.none;
  const formatWork = countWorkingSets(format);

  // A new pick starts from the exercise's own numbers
  useEffect(() => {
    if (!format) return;
    // Starts from the exercise's last weight of this kind, else an estimate from the 1RM
    const shared = basis.field && basis.key !== "oneRM" ? toNumber(exercise[basis.field]) : null;
    const est = !shared && toNumber(exercise.oneRM) && basis.repsForEstimate ? roundTo(repMaxFromOneRM(toNumber(exercise.oneRM), basis.repsForEstimate), settings.rounding) : null;
    setWeight(shared || est ? String(shared || est) : "");
    setReps(parseRepTarget(exercise.set_notes) || "");
    setSets(countWorkingSets(format));
    setRest(getRestTimer(exercise));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fid]);
  useEffect(() => {
    if (open) setFid("");
  }, [open]);

  const repsInvalid = reps !== "" && !parseRepTarget(reps);
  const save = async () => {
    if (!format || repsInvalid) return;
    const id = String(format.id);
    let all = withVariations(exercise, [...ids, id]);
    all = withFormatDetails(
      exercise,
      id,
      {
        weight: basis.field && basis.key !== "oneRM" && toNumber(weight) > 0 ? toNumber(weight) : null,
        reps: usesRepTarget(format) ? parseRepTarget(reps) : null,
        rest: rest && rest !== getRestTimer(exercise) ? rest : null,
        sets: sets < formatWork ? sets : null,
      },
      all
    );
    // More sets than the format has: copies of its last working set
    const last = [...(format.sets || [])].reverse().find((x) => x.kind !== "warmup");
    if (sets > formatWork && last) all[extraSetsKey(id)] = Array.from({ length: sets - formatWork }, () => ({ reps: last.reps ?? null, pct: Number(last.pct) || 100 }));
    else delete all[extraSetsKey(id)];
    const ok = await updateExerciseFields(exercise.id, { set_overrides: all }, { silent: true });
    if (ok !== false) {
      onAdded?.(id);
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Add a variation`}
      footer={
        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary flex-1" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn flex-1" onClick={save} disabled={!format || repsInvalid}>
            Add variation
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-gray-dark">
          Another way to train {exercise.name}. Each workout picks which one to use.
        </p>
        <div>
          <label htmlFor={`${exercise.id}-new-variation`} className="block mb-1">
            Format
          </label>
          <select id={`${exercise.id}-new-variation`} value={fid} onChange={(e) => setFid(e.target.value)} className="w-full">
            <option value="">Pick a format…</option>
            {groups.map(([label, list]) => (
              <optgroup key={label} label={label}>
                {list.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {format && <p className="text-xs text-gray-dark mt-1">{summarizeFormat(format)}</p>}
        </div>
        {format && (
          <>
            {basis.field && basis.key !== "oneRM" && (
              <div>
                <WeightInput basisKey={basis.key} label={planWeightLabel(format)} value={weight} onChange={setWeight} showHelp={false} id={`${exercise.id}-new-variation-weight`} />
                <p className="text-xs text-gray-dark mt-1">Only for {format.name}: changing it never changes {ownFormat?.name || "the default"}'s.</p>
              </div>
            )}
            {basis.key === "oneRM" && (
              <p className="text-xs text-gray-dark">
                {format.name} works from your 1RM{toNumber(exercise.oneRM) ? ` (${formatWeight(exercise.oneRM, settings)})` : ""}, like every plan built on it.
              </p>
            )}
            {usesRepTarget(format) && (
              <div>
                <label htmlFor={`${exercise.id}-new-variation-reps`} className="block mb-1">
                  Rep target
                </label>
                <input
                  id={`${exercise.id}-new-variation-reps`}
                  inputMode="numeric"
                  value={reps}
                  placeholder="e.g. 8 or 8-12"
                  onChange={(e) => setReps(cleanRepTargetInput(e.target.value))}
                  aria-invalid={repsInvalid || undefined}
                  className={`w-full ${repsInvalid ? "border-danger" : ""}`}
                />
                {repsInvalid && <p className="text-xs text-danger mt-1">Use a number (8) or a range (8-12).</p>}
              </div>
            )}
            <div>
              <p className="mb-1 text-sm">Working sets</p>
              <div className="flex items-center gap-3">
                <Stepper
                  label="Working sets"
                  value={sets ?? formatWork}
                  onLess={() => setSets((n) => Math.max(1, (n ?? formatWork) - 1))}
                  onMore={() => setSets((n) => Math.min(20, (n ?? formatWork) + 1))}
                  lessDisabled={(sets ?? formatWork) <= 1}
                  lessLabel="Fewer working sets"
                  moreLabel="More working sets"
                />
                <span className="text-xs text-gray-dark">{format.name} has {formatWork}</span>
              </div>
            </div>
            <div>
              <p className="mb-1 text-sm">Rest timer</p>
              <RestTimerPicker compact exercise={exercise} value={rest} onChange={setRest} />
            </div>
            <p className="text-xs text-gray-dark">Change any set's % or reps later in the Sets tab.</p>
          </>
        )}
      </div>
    </Sheet>
  );
};

/**
 * Variations: other formats this exercise may run in a workout. A workout picks
 * one of these when you add the exercise (Workouts -> edit).
 * Removing one a workout uses puts that workout back on the default format.
 */
const VariationsPicker = ({ exercise, onAdd, onMadeDefault }) => {
  const { workouts, customFormats, updateExerciseFields, updateWorkout } = useWorkout();
  const [confirming, setConfirming] = useState(null); // format id to remove
  const own = canonicalFormatId(String(getExerciseFormatId(exercise)), customFormats);
  const ownName = findFormat(own, customFormats)?.name || "the default";
  const ids = getVariationIds(exercise, workouts, customFormats);
  const usedIn = (id) =>
    workouts.filter((w) => (w.exerciseIds || []).includes(exercise.id) && canonicalFormatId(getWorkoutOverrideId(exercise, w), customFormats) === String(id));
  const save = (next) => updateExerciseFields(exercise.id, { set_overrides: withVariations(exercise, next) }, { silent: true });
  const remove = async (id) => {
    for (const w of usedIn(id)) {
      const overrides = { ...(w.format_overrides || {}) };
      delete overrides[exercise.id];
      await updateWorkout(w.id, { format_overrides: overrides, bench_variant: "upf" }, { silent: true });
    }
    save(ids.filter((x) => x !== String(id)));
  };
  // Make another format the default: the old default stays as a variation, and
  // each keeps its own weight, rep target and rest timer
  const makeDefault = (id) => {
    const next = [...ids.filter((x) => x !== String(id)), own];
    const oldField = BASES[findFormat(own, customFormats)?.basis]?.field;
    const newField = BASES[findFormat(id, customFormats)?.basis]?.field;
    const d = getFormatDetails(exercise, id);
    let all = withVariations(exercise, next);
    all = withFormatDetails(exercise, own, { weight: oldField && oldField !== "oneRM" ? toNumber(exercise[oldField]) : null, reps: exercise.set_notes || null, rest: exercise.rest_timer || null }, all);
    all = withFormatDetails(exercise, id, { weight: null, reps: null, rest: null }, all);
    const patch = { format_id: String(id), ...legacyColumnsFor(String(id)), set_overrides: all };
    if (newField && newField !== "oneRM" && toNumber(d.weight) > 0) patch[newField] = d.weight;
    if (d.reps) patch.set_notes = d.reps;
    if (d.rest) patch.rest_timer = d.rest;
    updateExerciseFields(exercise.id, patch, { silent: true });
    onMadeDefault?.(String(id));
  };
  const confirmFormat = confirming ? findFormat(confirming, customFormats) : null;
  const confirmUsed = confirming ? usedIn(confirming) : [];
  const pills = [own, ...ids];

  return (
    <div className="space-y-3">
      <Modal
        isOpen={!!confirming}
        onClose={() => setConfirming(null)}
        onConfirm={() => {
          remove(confirming);
          setConfirming(null);
        }}
        title={`Remove ${confirmFormat?.name || "this format"}?`}
        message={
          confirmUsed.length
            ? `${confirmUsed.map((w) => w.name).join(", ")} will go back to ${ownName}. Its weight and set changes are kept if you add it back.`
            : `${exercise.name} won't be able to use it in a workout. Its weight and set changes are kept if you add it back.`
        }
        confirmText="Remove"
        cancelText="Keep it"
        danger
      />
      <ul className="flex flex-wrap gap-2" aria-label={`${exercise.name} formats`}>
        {pills.map((id) => {
          const f = findFormat(id, customFormats);
          const isDefault = id === own;
          const used = isDefault ? [] : usedIn(id);
          return (
            <li
              key={id}
              className={`inline-flex items-center gap-1 rounded-full border text-sm pl-1 pr-1 py-0.5 ${isDefault ? "chip-active" : "border-gray"}`}
              title={used.length ? `Used in ${used.map((w) => w.name).join(", ")}` : undefined}
              data-format-pill={isDefault ? "default" : "variation"}
            >
              <button
                type="button"
                onClick={() => !isDefault && makeDefault(id)}
                disabled={isDefault}
                aria-label={isDefault ? `${f?.name} is the default` : `Make ${f?.name || "this format"} the default`}
                title={isDefault ? "Default format" : "Make default"}
                className={`p-1 rounded-btn ${isDefault ? "" : "text-gray-dark hover:text-black hover:bg-gray-light"}`}
              >
                <Star className={`w-3.5 h-3.5 ${isDefault ? "fill-current" : ""}`} aria-hidden />
              </button>
              <span className={isDefault ? "font-semibold" : ""}>{f?.name || "Deleted format"}</span>
              {isDefault ? (
                <span className="text-[10px] uppercase tracking-wider opacity-80 pr-2">Default</span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(id)}
                  aria-label={`Remove variation ${f?.name || id}`}
                  className="p-1 rounded-btn text-gray-dark hover:text-black hover:bg-gray-light"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={onAdd} data-tour="add-variation" className="btn btn-secondary btn-sm inline-flex items-center">
        <Plus className="w-4 h-4" /> Add variation
      </button>
    </div>
  );
};

const TABS = [
  ["plan", "Plan"],
  ["sets", "Sets"],
  ["setup", "Setup"],
];

const ExerciseCard = ({ exercise, defaultExpanded = false, initialFormatId = null }) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [tab, setTab] = useState("plan");
  const [adding, setAdding] = useState(false);
  const { workouts, customFormats, settings, updateExerciseFields, deleteExercise, getPlan } = useWorkout();

  const formatId = getExerciseFormatId(exercise);
  const own = canonicalFormatId(String(formatId), customFormats);
  const format = findFormat(formatId, customFormats);
  const basis = BASES[format?.basis] || BASES.none;
  const category = getExerciseCategory(exercise);
  // Arms are filtered as Biceps / Triceps already, so only other groups name their muscles
  const headerMuscles = getExerciseCategory(exercise) === "Arms" ? [] : getExerciseMuscles(exercise);

  // The default and every variation; the one picked above the tabs is the one being edited
  const formats = useMemo(() => formatsUsedBy(exercise, workouts, customFormats, settings.oneRMTest), [exercise, workouts, customFormats, settings.oneRMTest]);
  // Opened from a workout: start on the variation that workout uses
  const [editingId, setEditingId] = useState(initialFormatId);
  const editing = formats.find((f) => String(f.id) === String(editingId)) || formats[0] || format;
  const editingIsDefault = !editing || canonicalFormatId(String(editing.id), customFormats) === own;
  const editingIsTest = editing?.id === ONE_RM_TEST_FORMAT.id;
  const editingBasis = BASES[editing?.basis] || BASES.none;
  const details = editingIsDefault || editingIsTest ? {} : getFormatDetails(exercise, editing.id);
  // Its plan, as a workout that uses it would show it
  const { plan } = editingIsDefault ? getPlan(exercise) : getPlan(exercise, { workout: { format_overrides: { [exercise.id]: String(editing.id) } } });
  const allNames = formats.filter((f) => f.id !== ONE_RM_TEST_FORMAT.id).map((f) => f.name);

  const [name, setName] = useAutosave(exercise.name, (v) => v.trim() && v.trim() !== exercise.name && updateExerciseFields(exercise.id, { name: v.trim() }));

  const editingWeighted = !editingIsTest && !!editingBasis.field;
  const showOneRM = editingWeighted && editingBasis.key !== "oneRM";
  const saveWeight = (field, value) => updateExerciseFields(exercise.id, { [field]: value });
  const saveDetails = (patch) => updateExerciseFields(exercise.id, { set_overrides: withFormatDetails(exercise, editing.id, patch) }, { silent: true });
  const tabId = (key) => `${exercise.id}-tab-${key}`;
  // The Format pencil: over to Setup, at its Formats
  const [jump, setJump] = useState(null);
  const openSetup = (what) => {
    setTab("setup");
    setJump(what);
  };
  useEffect(() => {
    if (tab !== "setup" || !jump) return;
    setJump(null);
    document.getElementById(`${exercise.id}-${jump}`)?.scrollIntoView?.({ block: "start", behavior: motionOff() ? "auto" : "smooth" });
  }, [tab, jump, exercise.id]);
  const repValue = editingIsDefault ? exercise.set_notes : details.reps ?? "";

  return (
    <>
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={() => deleteExercise(exercise.id)}
        title={`Delete ${exercise.name}?`}
        message="Its history is deleted and it's removed from your workouts."
        confirmText="Delete exercise"
        cancelText="Keep it"
        danger
      />
      <AddVariationCard exercise={exercise} open={adding} onClose={() => setAdding(false)} onAdded={(id) => setEditingId(id)} />
      <div className={`card p-0 overflow-hidden ${isExpanded ? "ring-1 ring-primary/30" : ""}`} data-tour-card={exercise.name}>
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          data-tour={`card-${exercise.name}`}
          aria-expanded={isExpanded}
          className="w-full flex items-center gap-3 px-4 py-3 text-left"
        >
          <ChevronDown className={`w-5 h-5 shrink-0 text-gray-dark transition-transform ${isExpanded ? "rotate-180" : ""}`} />
          <div className="min-w-0 flex-1">
            <h4 className="truncate">{exercise.name}</h4>
            <p className="text-sm text-gray-dark line-clamp-2" data-testid="exercise-formats">
              {/* The default, then its variations */}
              {(allNames.length ? allNames : [format?.name]).join(", ")}
              {/* The list is already grouped, so name the muscle only when it's short (Biceps, Quads...) */}
              {headerMuscles.length > 0 && headerMuscles.length <= 2 ? ` · ${headerMuscles.join(", ")}` : ""}
            </p>
          </div>
          {basis.field && (
            <div className="text-right shrink-0">
              <p className="font-mono text-sm">{formatWeight(exercise[basis.field], settings)}</p>
              {/* A plain weight needs no label; a 1RM says so */}
              {basis.key === "oneRM" && <p className="text-[10px] uppercase tracking-wider text-gray-dark">1RM</p>}
            </div>
          )}
        </button>

        <Collapse open={isExpanded}>
          <div className="border-t border-gray-light">
            {/* Which variation the tabs below edit */}
            {formats.length > 1 && (
              <div className="px-4 pt-3">
                <p className="subheading mb-1.5" id={`${exercise.id}-editing`}>
                  Editing
                </p>
                <Glide ink className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby={`${exercise.id}-editing`}>
                  {formats.map((f, i) => {
                    const on = String(f.id) === String(editing?.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setEditingId(String(f.id))}
                        className={`inline-flex items-center gap-1 rounded-btn border px-3 py-1 text-sm ${on ? "chip-active font-semibold" : "border-gray text-gray-dark hover:bg-gray-light"}`}
                      >
                        {i === 0 && <Star className="w-3 h-3 fill-current" aria-label="Default" />}
                        {f.id === ONE_RM_TEST_FORMAT.id ? "1RM test days" : f.name}
                      </button>
                    );
                  })}
                  <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1 rounded-btn border border-dashed border-gray px-3 py-1 text-sm text-gray-dark hover:bg-gray-light">
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </Glide>
              </div>
            )}

            {/* Tabs: full width, equal */}
            <div className="px-4 pt-3">
              <Glide thumb="soft" className="grid grid-cols-3 gap-1 p-1 bg-gray-light rounded-lg" role="tablist" aria-label={`${exercise.name} settings`}>
                {TABS.map(([key, label]) => (
                  <button
                    key={key}
                    id={tabId(key)}
                    data-tour={`tab-${key}`}
                    role="tab"
                    aria-selected={tab === key}
                    onClick={() => setTab(key)}
                    className={`py-1.5 rounded-btn text-sm ${tab === key ? "chip-soft" : "text-gray-dark hover:text-black"}`}
                  >
                    {label}
                  </button>
                ))}
              </Glide>
            </div>

            <div key={`${tab}-${editing?.id}`} className="fade-swap px-4 pt-4 pb-5 space-y-4" role="tabpanel" aria-labelledby={tabId(tab)}>
              {tab === "plan" && (
                <>
                  {editingWeighted && (
                    <Block title={showOneRM ? "Weights" : "Weight"}>
                      <FormatWeightField key={editing.id} exercise={exercise} format={editing} isDefault={editingIsDefault} />
                      {showOneRM && <WeightField exercise={exercise} basis={BASES.oneRM} onSave={saveWeight} />}
                    </Block>
                  )}
                  {editingIsTest && (
                    <Block title="Your 1RM" hint="1RM test days ramp up from it.">
                      <WeightField exercise={exercise} basis={BASES.oneRM} onSave={saveWeight} />
                    </Block>
                  )}

                  {!editingIsTest && usesRepTarget(editing) && (
                    <Block title="Rep target">
                      <RepTargetField
                        key={editing.id}
                        id={`${exercise.id}-notes`}
                        value={repValue}
                        onSave={(v) => (editingIsDefault ? updateExerciseFields(exercise.id, { set_notes: v }) : saveDetails({ reps: v }))}
                      />
                    </Block>
                  )}

                  <Block
                    title="Format"
                    action={
                      <button type="button" onClick={() => openSetup("formats")} aria-label="Change format" className="p-1 -my-1 rounded-btn hover:bg-gray-light text-gray-dark hover:text-black">
                        <Pencil className="w-4 h-4" aria-hidden />
                      </button>
                    }
                    hint={`${editing?.name || "Format"}${plan.length ? ` · ${plan.length} sets` : ""}. Change sets in the Sets tab.`}>
                    <PlanPreview plan={plan} />
                    {editing?.progression?.tip && <p className="text-xs text-gray-dark">💡 {editing.progression.tip}</p>}
                  </Block>

                </>
              )}

              {tab === "sets" && (
                <>
                  <Block hint={`Change any set's %, weight or reps${formats.length > 1 ? ` for ${editingIsTest ? "1RM test days" : editing?.name}` : " for this exercise only"}.`}>
                    <SetOverridesEditor
                      exercise={exercise}
                      formatId={formats.length > 1 ? String(editing.id) : null}
                    />
                  </Block>
                </>
              )}

              {tab === "setup" && (
                <>
                  <Block title="Details">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={`${exercise.id}-name`} className="block mb-1">
                          Name
                        </label>
                        <input id={`${exercise.id}-name`} value={name} onChange={(e) => setName(e.target.value)} className="w-full" />
                      </div>
                      <div>
                        <label htmlFor={`${exercise.id}-cat`} className="block mb-1">
                          Muscle group
                        </label>
                        <select
                          id={`${exercise.id}-cat`}
                          value={category}
                          // A new group starts from its best-guess muscles again
                          onChange={(e) => updateExerciseFields(exercise.id, { category: e.target.value, muscles: null })}
                          className="w-full"
                        >
                          {[...CATEGORIES, "Other"].map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                      {/* Barbell exercises get plate loading in the day view */}
                      <EquipmentPicker id={`${exercise.id}-equipment`} value={equipmentOf(exercise)} onChange={(v) => updateExerciseFields(exercise.id, { equipment: v }, { silent: true })} />
                    </div>
                    <MusclePicker exercise={exercise} />
                  </Block>
                  <Block id={`${exercise.id}-formats`} className="scroll-mt-24" title="Formats" hint="Workouts use the default unless they pick a variation. Tap ☆ to change the default.">
                    <VariationsPicker exercise={exercise} onAdd={() => setAdding(true)} onMadeDefault={() => setEditingId(null)} />
                  </Block>
                  <Block title={formats.length > 1 && !editingIsTest ? `Rest · ${editing?.name}` : "Rest"}>
                    {editingIsDefault || editingIsTest ? (
                      <RestTimerPicker compact exercise={exercise} onChange={(t) => updateExerciseFields(exercise.id, { rest_timer: t })} />
                    ) : (
                      <RestTimerPicker
                        compact
                        exercise={exercise}
                        value={normalizeTimer(details.rest)}
                        onChange={(t) => saveDetails({ rest: t === getRestTimer(exercise) ? null : t })}
                      />
                    )}
                  </Block>
                  <Block>
                    <button
                      type="button"
                      onClick={() => setShowDeleteModal(true)}
                      aria-label={`Delete ${exercise.name}`}
                      className="btn btn-sm btn-secondary btn-danger"
                    >
                      <Trash2 className="w-4 h-4" /> Delete exercise
                    </button>
                  </Block>
                </>
              )}
            </div>
          </div>
        </Collapse>
      </div>
    </>
  );
};

export default ExerciseCard;
