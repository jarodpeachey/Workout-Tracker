import React, { useEffect, useMemo, useRef, useState } from "react";
import { Trash2, ChevronDown, Plus, X, Star } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import Modal from "./Modal";
import Sheet from "./Sheet";
import WeightInput from "./WeightInput";
import PlanPreview from "./PlanPreview";
import RestTimerPicker from "./RestTimerPicker";
import SetOverridesEditor from "./SetOverridesEditor";
import WarmupPicker from "./WarmupPicker";
import { WEIGHT_FIELDS, BASES, findFormat, getExerciseFormatId, getWorkoutOverrideId, toNumber, getVariationIds, withVariations, canonicalFormatId, BUILT_IN_FORMATS, FORMAT_TEMPLATES, summarizeFormat, legacyColumnsFor } from "../lib/formats";
import { CATEGORIES, SUBCATEGORIES, getExerciseCategory, getExerciseMuscles, hasOwnMuscles } from "../lib/exerciseLibrary";
import { formatWeight } from "../lib/settings";
import { guessBarbell, isBarbellExercise } from "../lib/barbell";
import { isFullRestAfterWarmup, fullRestPolicyDefault, REST_TIER_LABELS, getRestTimer } from "../lib/rest";
import { big3ExerciseIds } from "../lib/stats";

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

/** A titled block inside a tab; blocks are separated by a hairline. */
const Block = ({ title, hint, children, className = "" }) => (
  <section className={`pt-4 first:pt-0 border-t border-gray-light first:border-t-0 ${className}`}>
    {title && <h5 className="text-[11px] uppercase tracking-[0.14em] text-gray-dark font-semibold mb-2">{title}</h5>}
    {hint && <p className="text-xs text-gray-dark -mt-1 mb-2">{hint}</p>}
    <div className="space-y-3">{children}</div>
  </section>
);

/**
 * On/off option as a row: label + one-line description on the left, a switch on
 * the right, and whether it's automatic or your choice (with a way back) below.
 */
const SwitchRow = ({ label, description, checked, onChange, auto, autoValue, onReset }) => (
  <div className="flex items-start gap-3">
    <div className="flex-1 min-w-0">
      <p className="font-medium text-sm">{label}</p>
      <p className="text-xs text-gray-dark">{description}</p>
      <p className="text-[11px] mt-0.5">
        {auto ? (
          <span className="text-gray-dark">Automatic</span>
        ) : (
          <>
            <span className="text-primary">Set by you</span>
            <span className="text-gray-dark"> · </span>
            <button type="button" onClick={onReset} className="text-gray-dark underline hover:text-black">
              Back to automatic ({autoValue ? "on" : "off"})
            </button>
          </>
        )}
      </p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative shrink-0 w-11 h-6 rounded-full transition-colors mt-0.5 ${checked ? "" : "bg-gray-light border border-gray"}`}
      style={checked ? { background: "var(--brand-gradient)" } : undefined}
    >
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-[#ffffff] shadow transition-all retro:shadow-none ${checked ? "left-[1.375rem] retro:bg-on-accent" : "left-0.5 retro:bg-gray-dark"}`} />
    </button>
  </div>
);

/** Is this lifted on a barbell? Barbell exercises get plate loading in the day view. */
const BarbellToggle = ({ exercise }) => {
  const { settings, updateSettings } = useWorkout();
  const chosen = typeof settings?.barbell?.[exercise.id] === "boolean";
  const save = (value) => {
    const next = { ...(settings.barbell || {}) };
    if (value === null) delete next[exercise.id];
    else next[exercise.id] = value;
    updateSettings({ barbell: next }, { silent: true });
  };
  return (
    <SwitchRow
      label="Barbell exercise"
      description="Tap a weight in the day view to see the plates to load."
      checked={isBarbellExercise(exercise, settings)}
      onChange={save}
      auto={!chosen}
      autoValue={guessBarbell(exercise.name)}
      onReset={() => save(null)}
    />
  );
};

/** Rest the full working rest after the last warm-up (default on for the Big 3). */
const FullRestToggle = ({ exercise }) => {
  const { settings, updateSettings, exercises } = useWorkout();
  const big3 = big3ExerciseIds(exercises, settings);
  const chosen = typeof settings?.fullRestAfterWarmup?.[exercise.id] === "boolean";
  const save = (value) => {
    const next = { ...(settings.fullRestAfterWarmup || {}) };
    if (value === null) delete next[exercise.id];
    else next[exercise.id] = value;
    updateSettings({ fullRestAfterWarmup: next }, { silent: true });
  };
  const tier = REST_TIER_LABELS[getRestTimer(exercise)]?.toLowerCase() || "working rest";
  return (
    <SwitchRow
      label="Full rest after the last warm-up"
      description={`Rest the full ${tier} before your first working set.`}
      checked={isFullRestAfterWarmup(exercise, settings, big3)}
      onChange={save}
      auto={!chosen}
      autoValue={fullRestPolicyDefault(exercise, settings, big3)}
      onReset={() => save(null)}
    />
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
      <p className="mb-1 text-sm">Muscles</p>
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
        {muscles.length ? `Counts toward ${subs.filter((m) => muscles.includes(m)).join(", ")}` : `Counts toward ${group} in general`}
        {hasOwnMuscles(exercise) ? "." : " (from the exercise library)."}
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
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(null); // format id to remove
  const own = canonicalFormatId(String(getExerciseFormatId(exercise)), customFormats);
  const ownName = findFormat(own, customFormats)?.name || "the default";
  const ids = getVariationIds(exercise, workouts, customFormats);
  const usedIn = (id) =>
    workouts.filter((w) => (w.exerciseIds || []).includes(exercise.id) && canonicalFormatId(getWorkoutOverrideId(exercise, w), customFormats) === String(id));
  // Standard formats, the classic bench ones (Bench 3x6-8, 3x3-5...) you have no copy of, and your own
  const classic = FORMAT_TEMPLATES.filter((t) => t.legacyKey && canonicalFormatId(t.id, customFormats) === t.id);
  const groups = [
    ["Standard formats", BUILT_IN_FORMATS],
    ["Classic bench formats", classic],
    ["My formats", customFormats],
  ].map(([label, list]) => [label, list.filter((f) => String(f.id) !== own)]).filter(([, list]) => list.length);
  const save = (next) => updateExerciseFields(exercise.id, { set_overrides: withVariations(exercise, next) }, { silent: true });
  const add = (id) => id && !ids.includes(String(id)) && save([...ids, String(id)]);
  const remove = async (id) => {
    for (const w of usedIn(id)) {
      const overrides = { ...(w.format_overrides || {}) };
      delete overrides[exercise.id];
      await updateWorkout(w.id, { format_overrides: overrides, bench_variant: "upf" }, { silent: true });
    }
    save(ids.filter((x) => x !== String(id)));
  };
  // Make another format the default: the old default stays as a variation
  const makeDefault = (id) => {
    const next = [...ids.filter((x) => x !== String(id)), own];
    updateExerciseFields(exercise.id, { format_id: String(id), ...legacyColumnsFor(String(id)), set_overrides: withVariations(exercise, next) }, { silent: true });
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
            ? `${confirmUsed.map((w) => w.name).join(", ")} will go back to ${ownName}. Your set changes for it are kept if you add it back.`
            : `${exercise.name} won't be able to use it in a workout. Your set changes for it are kept if you add it back.`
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
                className={`p-1 rounded-full ${isDefault ? "" : "text-gray-dark hover:text-black hover:bg-gray-light"}`}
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
                  className="p-1 rounded-full text-gray-dark hover:text-black hover:bg-gray-light"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => setPicking(true)} className="btn btn-secondary btn-sm inline-flex items-center gap-1.5">
        <Plus className="w-4 h-4" /> Add variation
      </button>

      <Sheet open={picking} onClose={() => setPicking(false)} title={`${exercise.name} variations`} footer={<button className="btn w-full" onClick={() => setPicking(false)}>Done</button>}>
        <p className="text-sm text-gray-dark mb-3">
          Tick the formats {exercise.name} can use in a workout. Its default is <strong className="text-black">{ownName}</strong>. Each workout then picks one in Workouts.
        </p>
        <div className="space-y-4" role="group" aria-label={`Formats ${exercise.name} can use`}>
          {groups.map(([label, list]) => (
            <fieldset key={label}>
              <legend className="text-[11px] uppercase tracking-[0.14em] text-gray-dark font-semibold mb-1">{label}</legend>
              <div className="divide-y divide-gray-light">
                {list.map((f) => {
                  const on = ids.includes(String(f.id));
                  const used = usedIn(f.id);
                  return (
                    <label key={f.id} className="flex items-start gap-3 py-2 cursor-pointer">
                      <input type="checkbox" className="w-5 h-5 mt-0.5 shrink-0" checked={on} onChange={(e) => (e.target.checked ? add(f.id) : remove(f.id))} />
                      <span className="min-w-0">
                        <span className="text-sm font-medium">{f.name}</span>
                        <span className="block text-xs text-gray-dark">{summarizeFormat(f)}</span>
                        {used.length > 0 && <span className="block text-xs text-primary">Used in {used.map((w) => w.name).join(", ")}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      </Sheet>
    </div>
  );
};

const TABS = [
  ["plan", "Plan"],
  ["sets", "Sets"],
  ["setup", "Setup"],
];

const ExerciseCard = ({ exercise, defaultExpanded = false }) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [tab, setTab] = useState("plan");
  const { workouts, customFormats, settings, updateExerciseFields, deleteExercise, getPlan } = useWorkout();

  const formatId = getExerciseFormatId(exercise);
  const format = findFormat(formatId, customFormats);
  const basis = BASES[format?.basis] || BASES.none;
  const { plan, topSetIndex } = getPlan(exercise);
  const category = getExerciseCategory(exercise);
  const headerMuscles = getExerciseMuscles(exercise);

  const [name, setName] = useAutosave(exercise.name, (v) => v.trim() && v.trim() !== exercise.name && updateExerciseFields(exercise.id, { name: v.trim() }));
  const [notes, setNotes] = useAutosave(exercise.set_notes, (v) => v !== (exercise.set_notes || "") && updateExerciseFields(exercise.id, { set_notes: v }));

  // Which weight fields are used, and by what: own format + per-workout variations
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
  const tabId = (key) => `${exercise.id}-tab-${key}`;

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
      <div className={`card p-0 overflow-hidden ${isExpanded ? "ring-1 ring-primary/30" : ""}`}>
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
          className="w-full flex items-center gap-3 px-4 py-3 text-left"
        >
          <ChevronDown className={`w-5 h-5 shrink-0 text-gray-dark transition-transform ${isExpanded ? "rotate-180" : ""}`} />
          <div className="min-w-0 flex-1">
            <h4 className="truncate">{exercise.name}</h4>
            <p className="text-sm text-gray-dark truncate">
              {format?.name}
              {/* The list is already grouped, so name the muscle only when it's short (Biceps, Quads...) */}
              {headerMuscles.length > 0 && headerMuscles.length <= 2 ? ` · ${headerMuscles.join(", ")}` : ""}
            </p>
          </div>
          {basis.field && (
            <div className="text-right shrink-0">
              <p className="font-mono text-sm">{formatWeight(exercise[basis.field], settings)}</p>
              <p className="text-[10px] uppercase tracking-wider text-gray-dark">{basis.short}</p>
            </div>
          )}
        </button>

        {isExpanded && (
          <div className="border-t border-gray-light">
            {/* Tabs: full width, equal */}
            <div className="px-4 pt-3">
              <div className="grid grid-cols-3 gap-1 p-1 bg-gray-light rounded-lg" role="tablist" aria-label={`${exercise.name} settings`}>
                {TABS.map(([key, label]) => (
                  <button
                    key={key}
                    id={tabId(key)}
                    role="tab"
                    aria-selected={tab === key}
                    onClick={() => setTab(key)}
                    className={`py-1.5 rounded-md text-sm ${tab === key ? "bg-white shadow-sm font-semibold" : "text-gray-dark hover:text-black"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 pt-4 pb-5 space-y-4" role="tabpanel" aria-labelledby={tabId(tab)}>
              {tab === "plan" && (
                <>
                  {usedFields.length > 0 && (
                    <Block title={usedFields.length > 1 ? "Your maxes" : "Your max"}>
                      {usedFields.map((b) => (
                        <WeightField
                          key={b.key}
                          exercise={exercise}
                          basis={b}
                          onSave={saveWeight}
                          note={usage[b.key].length > 1 || usage[b.key][0] !== "this exercise's format" ? `Used by ${usage[b.key].join(", ")}` : null}
                        />
                      ))}
                    </Block>
                  )}

                  {format?.usesNotes && (
                    <Block title="Rep target">
                      <input
                        id={`${exercise.id}-notes`}
                        aria-label="Rep target"
                        value={notes}
                        placeholder='e.g. "8-12 reps" or "AMRAP on the last set"'
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full"
                      />
                    </Block>
                  )}

                  <Block title="Workout plan" hint={`${format?.name || "Format"}${plan.length ? ` · ${plan.length} sets` : ""}. Change sets in the Sets tab.`}>
                    <PlanPreview plan={plan} topSetIndex={topSetIndex} />
                    {format?.progression?.tip && <p className="text-xs text-gray-dark">💡 {format.progression.tip}</p>}
                  </Block>

                  {unusedFields.length > 0 && (
                    <details className="pt-4 border-t border-gray-light">
                      <summary className="cursor-pointer select-none text-sm font-medium">
                        Other maxes <span className="text-gray-dark font-normal">({unusedFields.length})</span>
                      </summary>
                      <p className="text-xs text-gray-dark mt-1 mb-3">Not used by this format. Keep them up to date for variations and 1RM tests.</p>
                      <div className="space-y-3">
                        {unusedFields.map((b) => (
                          <WeightField key={b.key} exercise={exercise} basis={b} onSave={saveWeight} />
                        ))}
                      </div>
                    </details>
                  )}
                </>
              )}

              {tab === "sets" && (
                <>
                  <Block hint="Change any set's %, weight or reps for this exercise only.">
                    <SetOverridesEditor
                      exercise={exercise}
                      beforeTable={<WarmupPicker format={format} value={exercise.warmup_sets} onChange={(n) => updateExerciseFields(exercise.id, { warmup_sets: n })} />}
                    />
                  </Block>
                </>
              )}

              {tab === "setup" && (
                <>
                  <Block title="Details">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={`${exercise.id}-name`} className="block mb-1 text-sm">
                          Name
                        </label>
                        <input id={`${exercise.id}-name`} value={name} onChange={(e) => setName(e.target.value)} className="w-full" />
                      </div>
                      <div>
                        <label htmlFor={`${exercise.id}-cat`} className="block mb-1 text-sm">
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
                    </div>
                    <MusclePicker exercise={exercise} />
                  </Block>
                  <Block title="Formats" hint="The default is used in every workout. A workout can switch to a variation (heavy 3x3-5 bench on Fridays). Tap ☆ to make one the default.">
                    <VariationsPicker exercise={exercise} />
                  </Block>
                  <Block title="Rest">
                    <RestTimerPicker compact exercise={exercise} onChange={(t) => updateExerciseFields(exercise.id, { rest_timer: t })} />
                  </Block>
                  <Block title="Options">
                    <BarbellToggle exercise={exercise} />
                    <FullRestToggle exercise={exercise} />
                  </Block>
                  <Block>
                    <button
                      type="button"
                      onClick={() => setShowDeleteModal(true)}
                      aria-label={`Delete ${exercise.name}`}
                      className="inline-flex items-center gap-2 text-sm text-danger rounded-md border border-danger/40 px-3 py-2 hover:bg-danger/10"
                    >
                      <Trash2 className="w-4 h-4" /> Delete exercise
                    </button>
                  </Block>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default ExerciseCard;
