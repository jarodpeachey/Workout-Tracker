import React, { useEffect, useMemo, useRef, useState } from "react";
import { Trash2, ChevronDown, Plus, X, Shuffle } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import Modal from "./Modal";
import FormatSelect from "./FormatSelect";
import WeightInput from "./WeightInput";
import PlanPreview from "./PlanPreview";
import RestTimerPicker from "./RestTimerPicker";
import SetOverridesEditor from "./SetOverridesEditor";
import WarmupPicker from "./WarmupPicker";
import { WEIGHT_FIELDS, BASES, findFormat, getExerciseFormatId, getWorkoutOverrideId, toNumber, getVariationIds, withVariations, BUILT_IN_FORMATS, FORMAT_TEMPLATES } from "../lib/formats";
import { CATEGORIES, SUBCATEGORIES, getExerciseCategory, getExerciseMuscles, hasOwnMuscles } from "../lib/exerciseLibrary";
import { formatWeight } from "../lib/settings";
import { guessBarbell, isBarbellExercise } from "../lib/barbell";
import { isFullRestAfterWarmup, fullRestPolicyDefault, REST_TIER_LABELS, getRestTimer } from "../lib/rest";
import { big3ExerciseIds } from "../lib/stats";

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

/** Advanced: is this lifted on a barbell? Barbell exercises get plate loading in the day view. */
const BarbellToggle = ({ exercise }) => {
  const { settings, updateSettings } = useWorkout();
  const on = isBarbellExercise(exercise, settings);
  const chosen = typeof settings?.barbell?.[exercise.id] === "boolean";
  const save = (value) => {
    const next = { ...(settings.barbell || {}) };
    if (value === null) delete next[exercise.id];
    else next[exercise.id] = value;
    updateSettings({ barbell: next }, { silent: true });
  };
  return (
    <div className="rounded-lg border border-gray-light p-3">
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" checked={on} onChange={(e) => save(e.target.checked)} className="w-5 h-5 mt-0.5" />
        <span>
          <span className="font-medium">Barbell exercise</span>
          <span className="block text-xs text-gray-dark">Tap a weight in the day view to see which plates to load.</span>
        </span>
      </label>
      <p className="text-xs text-gray-dark mt-2 ml-8">
        {chosen ? (
          <>
            Set by you.{" "}
            <button type="button" className="underline hover:text-black" onClick={() => save(null)}>
              Go back to automatic ({guessBarbell(exercise.name) ? "barbell" : "not a barbell"})
            </button>
          </>
        ) : (
          "Automatic: guessed from the name (bench, squat, deadlift, military press…)."
        )}
      </p>
    </div>
  );
};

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
      <p className="mb-1 text-sm font-medium">Muscles</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={`${exercise.name} muscles`}>
        {subs.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={muscles.includes(m)}
            onClick={() => toggle(m)}
            className={`rounded-full border px-3 py-1 text-sm ${muscles.includes(m) ? "chip-active font-semibold" : "border-gray text-gray-dark hover:bg-gray-light"}`}
          >
            {m}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-dark mt-1">
        {muscles.length ? `Counts toward ${subs.filter((m) => muscles.includes(m)).join(", ")} in Sets by muscle group.` : `Counts toward ${group} in general.`}
        {!hasOwnMuscles(exercise) ? " Picked from the exercise library; tap to change." : ""}
      </p>
    </div>
  );
};

/**
 * Variations: other formats this exercise may run in a workout. A workout picks
 * one of these when you add the exercise (Workouts -> edit -> the shuffle button).
 * Removing one a workout uses puts that workout back on the default format.
 */
const VariationsPicker = ({ exercise }) => {
  const { workouts, customFormats, updateExerciseFields, updateWorkout } = useWorkout();
  const own = String(getExerciseFormatId(exercise));
  const ids = getVariationIds(exercise, workouts);
  const usedIn = (id) => workouts.filter((w) => (w.exerciseIds || []).includes(exercise.id) && String(getWorkoutOverrideId(exercise, w)) === String(id));
  // Standard formats, the classic bench ones (Bench 3x6-8, 3x3-5...), and your own
  const classic = FORMAT_TEMPLATES.filter((t) => t.legacyKey);
  const choices = [...BUILT_IN_FORMATS, ...classic, ...customFormats].filter((f) => String(f.id) !== own && !ids.includes(String(f.id)));
  const save = (next) => updateExerciseFields(exercise.id, { set_overrides: withVariations(exercise, next) }, { silent: true });
  const add = (id) => id && save([...ids, id]);
  const remove = async (id) => {
    for (const w of usedIn(id)) {
      const overrides = { ...(w.format_overrides || {}) };
      delete overrides[exercise.id];
      await updateWorkout(w.id, { format_overrides: overrides, bench_variant: "upf" }, { silent: true });
    }
    save(ids.filter((x) => x !== id));
  };
  return (
    <div>
      <p className="mb-1 font-medium text-sm flex items-center gap-1.5">
        <Shuffle className="w-4 h-4" /> Variations
      </p>
      <p className="text-xs text-gray-dark mb-2">Other formats {exercise.name} can use in a workout, e.g. heavy 3x3-5 on Fridays. Pick one per workout in Workouts.</p>
      {ids.length > 0 && (
        <ul className="flex flex-wrap gap-2 mb-2" aria-label={`${exercise.name} variations`}>
          {ids.map((id) => {
            const f = findFormat(id, customFormats);
            const used = usedIn(id);
            return (
              <li key={id} className="inline-flex items-center gap-1 rounded-full border border-gray pl-3 pr-1 py-1 text-sm">
                <span>{f?.name || "Deleted format"}</span>
                {used.length > 0 && <span className="text-xs text-gray-dark">· {used.map((w) => w.name).join(", ")}</span>}
                <button
                  type="button"
                  onClick={() => remove(id)}
                  aria-label={`Remove variation ${f?.name || id}`}
                  title={used.length ? `${used.map((w) => w.name).join(", ")} will go back to ${findFormat(own, customFormats)?.name || "the default"}` : undefined}
                  className="p-1 rounded-full hover:bg-gray-light text-gray-dark"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex items-center gap-2">
        <Plus className="w-4 h-4 text-gray-dark shrink-0" aria-hidden />
        <select aria-label={`Add a variation to ${exercise.name}`} value="" onChange={(e) => add(e.target.value)} className="w-full">
          <option value="">{ids.length ? "Add another variation…" : "Add a variation…"}</option>
          {choices.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};

/** Advanced: rest the full working rest after the last warm-up (default on for the Big 3). */
const FullRestToggle = ({ exercise }) => {
  const { settings, updateSettings, exercises } = useWorkout();
  const big3 = big3ExerciseIds(exercises, settings);
  const on = isFullRestAfterWarmup(exercise, settings, big3);
  const chosen = typeof settings?.fullRestAfterWarmup?.[exercise.id] === "boolean";
  const auto = fullRestPolicyDefault(exercise, settings, big3);
  const save = (value) => {
    const next = { ...(settings.fullRestAfterWarmup || {}) };
    if (value === null) delete next[exercise.id];
    else next[exercise.id] = value;
    updateSettings({ fullRestAfterWarmup: next }, { silent: true });
  };
  const tier = REST_TIER_LABELS[getRestTimer(exercise)]?.toLowerCase() || "working rest";
  return (
    <div className="rounded-lg border border-gray-light p-3">
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" checked={on} onChange={(e) => save(e.target.checked)} className="w-5 h-5 mt-0.5" />
        <span>
          <span className="font-medium">Full rest after the last warm-up</span>
          <span className="block text-xs text-gray-dark">Before your first working set, rest the full {tier} instead of the short warm-up rest.</span>
        </span>
      </label>
      <p className="text-xs text-gray-dark mt-2 ml-8">
        {chosen ? (
          <>
            Set by you.{" "}
            <button type="button" className="underline hover:text-black" onClick={() => save(null)}>
              Use the default ({auto ? "on" : "off"})
            </button>
          </>
        ) : (
          "Default from Settings → Warm-ups (on for the Big 3)."
        )}
      </p>
    </div>
  );
};

const ExerciseCard = ({ exercise, defaultExpanded = false }) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [tab, setTab] = useState("basics");
  const { workouts, customFormats, settings, updateExerciseFields, setExerciseFormat, deleteExercise, getPlan } = useWorkout();

  const formatId = getExerciseFormatId(exercise);
  const format = findFormat(formatId, customFormats);
  const basis = BASES[format?.basis] || BASES.none;
  const { plan, topSetIndex } = getPlan(exercise);
  const category = getExerciseCategory(exercise);

  const [name, setName] = useAutosave(exercise.name, (v) => v.trim() && v.trim() !== exercise.name && updateExerciseFields(exercise.id, { name: v.trim() }));
  const [notes, setNotes] = useAutosave(exercise.set_notes, (v) => v !== (exercise.set_notes || "") && updateExerciseFields(exercise.id, { set_notes: v }));

  // Which weight fields are used, and by what: own format + per-workout overrides
  const usage = useMemo(() => {
    const map = {};
    if (basis.field) map[basis.key] = ["this exercise's format"];
    for (const w of workouts) {
      if (!(w.exerciseIds || []).includes(exercise.id)) continue;
      const overrideId = getWorkoutOverrideId(exercise, w);
      const f = overrideId ? findFormat(overrideId, customFormats) : null;
      if (f && BASES[f.basis]?.field) (map[f.basis] ||= []).push(`${w.name} (${f.name})`);
    }
    return map;
  }, [workouts, exercise, customFormats, basis]);

  const usedFields = WEIGHT_FIELDS.filter((b) => usage[b.key]);
  const unusedFields = WEIGHT_FIELDS.filter((b) => !usage[b.key]);
  const saveWeight = (field, value) => updateExerciseFields(exercise.id, { [field]: value });

  return (
    <>
      <Modal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={() => deleteExercise(exercise.id)}
        title={`Delete ${exercise.name}?`}
        message="Its history will be deleted and it will be removed from any workouts that use it."
        confirmText="Delete exercise"
        cancelText="Keep it"
        danger
      />
      <div className="card p-0 overflow-hidden">
        <div className="flex items-center">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            aria-expanded={isExpanded}
            className="flex items-center gap-3 p-4 flex-1 text-left min-w-0"
          >
            <ChevronDown className={`w-5 h-5 shrink-0 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
            <div className="min-w-0">
              <h4 className="truncate">{exercise.name}</h4>
              <p className="text-sm text-gray-dark truncate">
                {format?.name}
                {exercise.set_notes && format?.usesNotes ? ` · ${exercise.set_notes}` : ""}
              </p>
            </div>
          </button>
          {basis.field && (
            <div className="text-right pr-2 shrink-0">
              <p className="font-mono text-sm">{formatWeight(exercise[basis.field], settings)}</p>
              <p className="text-[10px] uppercase tracking-wider text-gray-dark">{basis.short}</p>
            </div>
          )}
          <button
            onClick={() => setShowDeleteModal(true)}
            aria-label={`Delete ${exercise.name}`}
            className="text-danger hover:bg-gray-light p-4 transition-colors"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </div>

        {isExpanded && (
          <div className="px-4 pb-5 pt-3 border-t border-gray-light space-y-4">
            <div className="flex gap-1 p-1 bg-gray-light rounded-md w-fit" role="tablist" aria-label={`${exercise.name} settings`}>
              {[
                ["basics", "Basics"],
                ["advanced", "Advanced"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`px-4 py-1.5 rounded text-sm ${tab === key ? "bg-white shadow-sm font-semibold" : "text-gray-dark"}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === "advanced" ? (
              <>
                <BarbellToggle exercise={exercise} />
                <FullRestToggle exercise={exercise} />
                <SetOverridesEditor exercise={exercise} />
              </>
            ) : (
            <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${exercise.id}-name`} className="block mb-1">
                  Name
                </label>
                <input id={`${exercise.id}-name`} value={name} onChange={(e) => setName(e.target.value)} className="w-full" />
              </div>
              <div>
                <label htmlFor={`${exercise.id}-cat`} className="block mb-1">
                  Category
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
            </div>

            <MusclePicker exercise={exercise} />

            <div>
              <label htmlFor={`${exercise.id}-format`} className="block mb-1">
                Format
              </label>
              <FormatSelect id={`${exercise.id}-format`} value={formatId} onChange={(v) => v && setExerciseFormat(exercise.id, v)} />
            </div>

            <VariationsPicker exercise={exercise} />

            <RestTimerPicker exercise={exercise} onChange={(t) => updateExerciseFields(exercise.id, { rest_timer: t })} />

            <WarmupPicker format={format} value={exercise.warmup_sets} onChange={(n) => updateExerciseFields(exercise.id, { warmup_sets: n })} />

            {format?.usesNotes && (
              <div>
                <label htmlFor={`${exercise.id}-notes`} className="block mb-1">
                  Rep target
                </label>
                <input
                  id={`${exercise.id}-notes`}
                  value={notes}
                  placeholder='e.g. "8-12 reps" or "AMRAP on the last set"'
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full"
                />
              </div>
            )}

            {usedFields.length > 0 && (
              <div className="space-y-3">
                {usedFields.map((b) => (
                  <WeightField
                    key={b.key}
                    exercise={exercise}
                    basis={b}
                    onSave={saveWeight}
                    note={usage[b.key].length > 1 || usage[b.key][0] !== "this exercise's format" ? `Used by ${usage[b.key].join(", ")}` : null}
                  />
                ))}
              </div>
            )}

            <div>
              <h5 className="mb-2">Workout plan</h5>
              <PlanPreview plan={plan} topSetIndex={topSetIndex} />
              {format?.progression?.tip && <p className="text-xs text-gray-dark mt-2">💡 {format.progression.tip}</p>}
            </div>

            <details className="pt-3 border-t border-gray-light group">
              <summary className="cursor-pointer select-none font-semibold text-sm">
                Not used in current format <span className="text-gray-dark font-normal">({unusedFields.length})</span>
              </summary>
              <p className="text-xs text-gray-dark mt-1 mb-3">Keep these up to date for when you switch formats or run a 1RM test.</p>
              <div className="space-y-3">
                {unusedFields.map((b) => (
                  <WeightField key={b.key} exercise={exercise} basis={b} onSave={saveWeight} />
                ))}
              </div>
            </details>
            </>
            )}
          </div>
        )}
      </div>
    </>
  );
};

export default ExerciseCard;
