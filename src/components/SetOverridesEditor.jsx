import React, { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Plus, X } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import {
  formatsUsedBy,
  getSetOverrides,
  getWarmupOverrides,
  warmupOverrideKey,
  extraSetsKey,
  getExtraSets,
  applyWarmupCount,
  withDefaultWarmups,
  prepareFormat,
  countWarmups,
  buildPlan,
  SET_KINDS,
  BASES,
  ONE_RM_TEST_FORMAT,
  getBasisValue,
  getFormatDetails,
  withFormatDetails,
  exerciseForFormat,
  withRepTarget,
  applyWorkingSetCount,
  countWorkingSets,
  canonicalFormatId,
  getExerciseFormatId,
  planWeightLabel,
  weightWord,
} from "../lib/formats";

const has = (v) => v !== undefined && v !== null && v !== "";
const num = (v) => (isNaN(Number(v)) ? v : Number(v));

/** Trim trailing empties. */
const trim = (list) => {
  const out = [...list];
  while (out.length && !out[out.length - 1]) out.pop();
  return out;
};

/**
 * "Advanced" tab: change the %, weight (linked: either one updates the other) and reps of each
 * set for this exercise only. Shows the sets the exercise really does, including
 * warm-ups added by its warm-up count.
 *
 * Saved per format in exercises.set_overrides:
 *  - "<format id>": % / reps for sets that come from the format (index-aligned
 *    with the format, same as before, so existing tweaks never move).
 *  - "warmups:<format id>": % / reps for the
 *    extra warm-ups the count added (index-aligned with the final warm-ups).
 */
const SetOverridesEditor = ({ exercise, beforeTable = null, formatId: chosenId = null }) => {
  const { workouts, customFormats, settings } = useWorkout();
  const formats = useMemo(() => formatsUsedBy(exercise, workouts, customFormats, settings.oneRMTest), [exercise, workouts, customFormats, settings.oneRMTest]);
  const [pickedId, setFormatId] = useState(formats[0]?.id);
  // The exercise card picks the variation above its tabs; elsewhere this has its own picker
  const formatId = chosenId ?? pickedId;
  const format = formats.find((f) => String(f.id) === String(formatId)) || formats[0];
  if (!format) return null;
  // Keyed by format: each format's table starts from its own sets (formats have
  // different numbers of sets, so rows from the previous one can't carry over)
  return <FormatTweaks key={format.id} exercise={exercise} format={format} formats={chosenId ? [] : formats} onPickFormat={setFormatId} beforeTable={beforeTable} />;
};

const FormatTweaks = ({ exercise, format: rawFormat, formats, onPickFormat, beforeTable }) => {
  const { settings, updateExerciseFields, schemaStatus, customFormats } = useWorkout();
  const isTest = rawFormat?.id === ONE_RM_TEST_FORMAT.id;
  // A variation has its own weight and rep target
  const isDefault = canonicalFormatId(String(getExerciseFormatId(exercise)), customFormats) === canonicalFormatId(String(rawFormat?.id), customFormats);
  const view = isDefault || isTest ? exercise : exerciseForFormat(exercise, rawFormat);
  // Sets without reps show the rep target ("8-12")
  const format = useMemo(() => (isTest ? rawFormat : withRepTarget(rawFormat, view.set_notes)), [rawFormat, isTest, view.set_notes]);

  // Older saves: a working-set count that drops the last ones (sets are now removed one by one)
  const [setCount, setSetCount] = useState(() => getFormatDetails(exercise, rawFormat?.id).sets ?? null);

  // The sets as the exercise does them, before any of its own tweaks
  const untrimmed = useMemo(
    () => (format && !isTest ? applyWarmupCount(format, withDefaultWarmups(exercise, settings.defaultWarmups), settings.warmupScheme) : format),
    [format, isTest, exercise, settings.defaultWarmups, settings.warmupScheme]
  );
  const counted = useMemo(() => (isTest ? untrimmed : applyWorkingSetCount(untrimmed, setCount)), [untrimmed, setCount, isTest]);
  const have = countWarmups(format);
  const shift = have - countWarmups(counted); // final index i -> format index i + shift (negative = added warm-up)
  // Warm-ups from the warm-up scheme replace the format's: saved apart, like added ones
  const formatIndex = (i) => (counted.sets[i]?.scheme ? -1 : i + shift);

  const saved = getSetOverrides(exercise, format?.id);
  const savedWarmups = getWarmupOverrides(exercise, format?.id);
  // % and weight are linked: change either and the other follows. Weights are
  // saved as a % of the max, so they move with it (the plan rounds to your plates).
  const basisValue = Number(getBasisValue(view, format?.basis)) || null;
  const pctFor = (w) => (basisValue && Number(w) > 0 ? Math.round((Number(w) / basisValue) * 10000) / 100 : null);

  const toRows = () =>
    (counted?.sets || []).map((s, i) => {
      const fi = formatIndex(i);
      const base = fi >= 0 ? saved[fi] || {} : {};
      const w = s.kind === "warmup" ? savedWarmups[i] || {} : {};
      // A weight typed before % and weight were linked becomes its %
      const fromWeight = has(w.weight) ? pctFor(w.weight) : null;
      return {
        pct: fromWeight ?? w.pct ?? base.pct ?? s.pct,
        reps: w.reps ?? base.reps ?? s.reps ?? "",
        weight: has(w.weight) ? String(w.weight) : "",
        skip: s.kind !== "warmup" && !!base.skip,
      };
    });
  const [rows, setRows] = useState(toRows);
  // Sets added after the format's own (working sets by default)
  const savedExtras = getExtraSets(exercise, format?.id);
  const toExtras = () => savedExtras.map((x) => ({ reps: x.reps ?? "", pct: x.pct ?? "", kind: x.kind || "work" }));
  const [extras, setExtras] = useState(toExtras);
  const dirty = useRef(false);

  // Reload when switching format or when saved data changes elsewhere
  useEffect(() => {
    if (!dirty.current) {
      setRows(toRows());
      setExtras(toExtras());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format?.id, counted?.sets?.length, JSON.stringify(saved), JSON.stringify(savedWarmups), JSON.stringify(savedExtras)]);

  /** rows -> { base, warmups } lists to save */
  const toOverrides = (list) => {
    const base = format.sets.map((_, fi) => saved[fi] || null); // keep tweaks for sets not shown (dropped warm-ups)
    const warmups = [];
    list.forEach((r, i) => {
      const ref = counted.sets[i];
      // The warm-up count just changed: rows catch up on the next render
      if (!ref) return;
      const fi = formatIndex(i);
      const pctChanged = has(r.pct) && Number(r.pct) !== Number(fi >= 0 ? format.sets[fi].pct : ref.pct);
      const repsChanged = has(r.reps) && String(r.reps) !== String((fi >= 0 ? format.sets[fi].reps : ref.reps) ?? "");
      const w = {};
      if (fi >= 0) {
        const o = {};
        if (pctChanged) o.pct = Number(r.pct);
        if (repsChanged) o.reps = num(r.reps);
        if (r.skip && ref.kind !== "warmup") o.skip = true;
        base[fi] = Object.keys(o).length ? o : null;
      } else {
        if (pctChanged) w.pct = Number(r.pct);
        if (repsChanged) w.reps = num(r.reps);
      }
      warmups[i] = Object.keys(w).length ? w : null;
    });
    return { base: trim(base), warmups: trim(warmups) };
  };

  const extrasToSave = (list) =>
    list.filter((x) => has(x.pct) || has(x.reps)).map((x) => ({ reps: has(x.reps) ? num(x.reps) : null, pct: Number(x.pct) || 0, ...(x.kind && x.kind !== "work" ? { kind: x.kind } : {}) }));

  const nextOverrides = (list, extraList = extras) => {
    const all = { ...(typeof exercise.set_overrides === "object" && exercise.set_overrides ? exercise.set_overrides : {}) };
    const { base, warmups } = toOverrides(list);
    const added = extrasToSave(extraList);
    if (added.length) all[extraSetsKey(format.id)] = added;
    else delete all[extraSetsKey(format.id)];
    if (base.length) all[format.id] = base;
    else delete all[format.id];
    if (warmups.length) all[warmupOverrideKey(format.id)] = warmups;
    else delete all[warmupOverrideKey(format.id)];
    return isTest ? all : withFormatDetails(exercise, format.id, { sets: setCount }, all);
  };

  // Autosave shortly after edits
  useEffect(() => {
    if (!dirty.current || !format) return;
    const t = setTimeout(() => {
      dirty.current = false;
      updateExerciseFields(exercise.id, { set_overrides: nextOverrides(rows, extras) }, { silent: true });
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, extras, setCount]);

  if (!format) return null;
  const basis = BASES[format.basis];
  const draft = { ...view, set_overrides: nextOverrides(rows) };
  const preview = buildPlan(isTest ? format : prepareFormat(format, draft, { defaultWarmups: settings.defaultWarmups, warmupScheme: settings.warmupScheme }), view, { rounding: settings.rounding });
  const { base: baseNow, warmups: warmupsNow } = toOverrides(rows);
  const changed = baseNow.some(Boolean) || warmupsNow.some(Boolean) || extras.length > 0 || setCount !== null;
  const edit = (i, patch) => {
    dirty.current = true;
    setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  };
  // Typing a weight sets the %; typing a % clears the typed weight so it shows the new one
  const editPct = (i, v) => edit(i, { pct: v, weight: "" });
  const editWeight = (i, v) => edit(i, { weight: v, ...(pctFor(v) !== null ? { pct: pctFor(v) } : {}) });
  const editExtra = (k, patch) => {
    dirty.current = true;
    setExtras((list) => list.map((x, j) => (j === k ? { ...x, ...patch } : x)));
  };
  const addSet = () => {
    dirty.current = true;
    // Start from the last set: same reps and %
    const last = extras[extras.length - 1] || rows[rows.length - 1] || {};
    setExtras((list) => [...list, { reps: last.reps ?? "", pct: last.pct ?? 100, kind: "work" }]);
  };
  const removeExtra = (k) => {
    dirty.current = true;
    setExtras((list) => list.filter((_, j) => j !== k));
  };
  // Remove a set with its X; at least one working set stays
  const removeSet = (i) => edit(i, { skip: true });
  const workingLeft = counted.sets.filter((x, i) => x.kind !== "warmup" && !rows[i]?.skip).length + extras.length;
  // Removed sets aren't shown; the rest are numbered (and previewed) in order
  const shownIndex = [];
  counted.sets.forEach((_, i) => shownIndex.push(rows[i]?.skip ? null : shownIndex.filter((x) => x !== null).length));
  const shownCount = shownIndex.filter((x) => x !== null).length;
  // Warm-ups the format has but the warm-up count leaves out: shown grayed, not done anywhere
  const dropped = counted.schemeWarmups ? format.sets.slice(0, have) : shift > 0 ? format.sets.slice(0, shift) : [];

  return (
    <div className="space-y-3">
      {!schemaStatus.formats && (
        <p className="text-xs bg-secondary/10 border border-secondary rounded-md px-3 py-2">Saving custom percentages needs the latest database update.</p>
      )}
      {/* One table at a time: the default format, or one of the exercise's variations */}
      {formats.length > 1 && (
        <div>
          <label htmlFor={`${exercise.id}-sets-format`} className="block mb-1 text-sm">
            Variation
          </label>
          <select id={`${exercise.id}-sets-format`} value={format.id} onChange={(e) => onPickFormat(e.target.value)} className="w-full">
            {formats.map((f, i) => (
              <option key={f.id} value={f.id}>
                {f.name}
                {i === 0 ? " (default)" : f.id === ONE_RM_TEST_FORMAT.id ? " (1RM test days)" : ""}
                {getSetOverrides(exercise, f.id).some(Boolean) || getWarmupOverrides(exercise, f.id).some(Boolean) || getExtraSets(exercise, f.id).length ? " · changed" : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {formats.length === 1 && (
        <p className="text-sm">
          <span className="text-gray-dark">Format:</span> <span className="font-medium">{format.name}</span>
        </p>
      )}
      {beforeTable}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-dark text-xs">
              <th className="font-normal py-1 pr-2">Set</th>
              <th className="font-normal py-1 pr-2">Reps</th>
              {basis.field && <th className="font-normal py-1 pr-2">%<span className="hidden sm:inline"> of {weightWord(basis)}</span></th>}
              {basis.field && <th className="font-normal py-1 text-right">Weight</th>}
              <th className="w-8" aria-label="Remove" />
            </tr>
          </thead>
          <tbody>
            {/* Left out by the warm-up count (Basics): kept here so you can see them, not done anywhere */}
            {dropped.map((set, j) => (
              <tr key={`dropped-${j}`} className="border-t border-gray-light opacity-40" data-set-row="dropped" title="Not done: the warm-up count in Basics leaves this warm-up out">
                <td className="py-1.5 pr-2 whitespace-nowrap">
                  –<span className="ml-1.5 text-[10px] uppercase tracking-wider text-gray-dark">
                    <span className="sm:hidden">Off</span>
                    <span className="hidden sm:inline">Warm-up · off</span>
                  </span>
                </td>
                <td className="py-1.5 pr-2">
                  <input aria-label={`Unused warm-up ${j + 1} reps`} value={saved[j]?.reps ?? set.reps ?? ""} disabled className="w-[4.25rem] sm:w-20 input-sm px-2" />
                </td>
                {basis.field && (
                  <td className="py-1.5 pr-2">
                    <input aria-label={`Unused warm-up ${j + 1} percent`} value={saved[j]?.pct ?? set.pct} disabled className="w-[3.75rem] sm:w-20 input-sm px-2" />
                  </td>
                )}
                {basis.field && <td className="py-1.5 text-right text-xs text-gray-dark">Not done</td>}
                <td />
              </tr>
            ))}
            {counted.sets.map((set, i) => {
              const fi = formatIndex(i);
              const ref = fi >= 0 ? format.sets[fi] : set;
              const row = rows[i] || { pct: ref.pct, reps: ref.reps ?? "", weight: "" };
              const pctChanged = Number(row.pct) !== Number(ref.pct);
              const repsChanged = String(row.reps) !== String(ref.reps ?? "");
              if (shownIndex[i] === null) return null;
              const n = shownIndex[i];
              const computed = preview[n]?.weight;
              const removable = !isTest && set.kind !== "warmup" && workingLeft > 1;
              return (
                <tr key={i} className="border-t border-gray-light">
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    {n + 1}
                    {set.kind !== "work" && (
                      <span className="ml-1.5 text-[10px] uppercase tracking-wider text-gray-dark" title={SET_KINDS[set.kind]?.label}>
                        <span className="sm:hidden">{SET_KINDS[set.kind]?.short}</span>
                        <span className="hidden sm:inline">{SET_KINDS[set.kind]?.label}</span>
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 pr-2">
                    <input
                      aria-label={`Set ${n + 1} reps`}
                      value={row.reps ?? ""}
                      placeholder={String(ref.reps ?? "")}
                      onChange={(e) => edit(i, { reps: e.target.value })}
                      className={`w-[4.25rem] sm:w-20 input-sm px-2 ${repsChanged ? "border-primary" : ""}`}
                    />
                  </td>
                  {basis.field && (
                    <td className="py-1.5 pr-2">
                      <input
                        aria-label={`Set ${n + 1} percent`}
                        type="number"
                        inputMode="decimal"
                        min="1"
                        max="150"
                        step="any"
                        value={row.pct ?? ""}
                        placeholder={String(ref.pct)}
                        onChange={(e) => editPct(i, e.target.value)}
                        className={`w-[3.75rem] sm:w-20 input-sm px-2 ${pctChanged ? "border-primary" : ""}`}
                      />
                    </td>
                  )}
                  {basis.field && (
                    <td className="py-1.5 text-right tabular-nums">
                      <span className="inline-flex items-center gap-1 justify-end">
                        <input
                          aria-label={`Set ${n + 1} weight`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          disabled={!basisValue}
                          title={basisValue ? undefined : `Set the ${basis.key === "oneRM" ? "1RM" : planWeightLabel(format)} first`}
                          value={has(row.weight) ? row.weight : computed ?? ""}
                          onChange={(e) => editWeight(i, e.target.value)}
                          className={`w-16 sm:w-20 input-sm px-2 text-right disabled:opacity-40 ${pctChanged ? "border-primary" : ""}`}
                        />
                        <span className="hidden sm:inline text-xs text-gray-dark w-6 text-left">{settings.units === "kg" ? "kg" : "lbs"}</span>
                      </span>
                    </td>
                  )}
                  <td className="py-1.5 pl-1 text-right">
                    {removable && (
                      <button type="button" onClick={() => removeSet(i)} aria-label={`Remove set ${n + 1}`} className="p-1 rounded-full hover:bg-gray-light text-gray-dark align-middle">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {/* Sets you added */}
            {extras.map((x, k) => {
              const n = shownCount + k;
              const computed = preview[n]?.weight;
              return (
                <tr key={`extra-${k}`} className="border-t border-gray-light" data-set-row="added">
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    {n + 1}
                    <span className="ml-1.5 text-[10px] uppercase tracking-wider text-primary">
                      <span className="sm:hidden">+</span>
                      <span className="hidden sm:inline">Added</span>
                    </span>
                  </td>
                  <td className="py-1.5 pr-2">
                    <input aria-label={`Set ${n + 1} reps`} value={x.reps ?? ""} onChange={(e) => editExtra(k, { reps: e.target.value })} className="w-[4.25rem] sm:w-20 input-sm px-2 border-primary" />
                  </td>
                  {basis.field && (
                    <td className="py-1.5 pr-2">
                      <input
                        aria-label={`Set ${n + 1} percent`}
                        type="number"
                        inputMode="decimal"
                        min="1"
                        max="150"
                        step="any"
                        value={x.pct ?? ""}
                        onChange={(e) => editExtra(k, { pct: e.target.value, weight: "" })}
                        className="w-[3.75rem] sm:w-20 input-sm px-2 border-primary"
                      />
                    </td>
                  )}
                  {basis.field && (
                  <td className="py-1.5 text-right tabular-nums whitespace-nowrap">
                      <input
                        aria-label={`Set ${n + 1} weight`}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        disabled={!basisValue}
                        value={has(x.weight) ? x.weight : computed ?? ""}
                        onChange={(e) => editExtra(k, { weight: e.target.value, ...(pctFor(e.target.value) !== null ? { pct: pctFor(e.target.value) } : {}) })}
                        className="w-16 sm:w-20 input-sm px-2 text-right border-primary align-middle"
                      />
                      <span className="hidden sm:inline-block text-xs text-gray-dark w-6 ml-1 text-left">{settings.units === "kg" ? "kg" : "lbs"}</span>
                  </td>
                  )}
                  <td className="py-1.5 pl-1 text-right">
                    {workingLeft > 1 && (
                      <button type="button" onClick={() => removeExtra(k)} aria-label={`Remove set ${n + 1}`} className="p-1 rounded-full hover:bg-gray-light text-gray-dark align-middle">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!isTest && (
        <button type="button" onClick={addSet} className="btn btn-secondary btn-sm inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Add set
        </button>
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs text-gray-dark">
          Change a % or a weight and the other follows. Highlighted = changed from {format.name}. Tap × to remove a set.
          {dropped.length ? ` Grayed out: the format's own warm-ups that aren't done (your warm-up count or scheme replaces them).` : ""}
        </p>
        <button
          disabled={!changed}
          onClick={() => {
            dirty.current = true;
            setRows(counted.sets.map((s, i) => {
              const fi = formatIndex(i);
              const ref = fi >= 0 ? format.sets[fi] : s;
              return { pct: ref.pct, reps: ref.reps ?? "", weight: "", skip: false };
            }));
            setExtras([]);
            setSetCount(null);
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
