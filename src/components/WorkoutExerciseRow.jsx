import React from "react";
import { X, Target, Repeat } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { findFormat, getExerciseFormatId, canTestOneRM, whyNoOneRMTest, getVariationIds, canonicalFormatId } from "../lib/formats";

/**
 * One exercise (or cycle) in a list of a workout's exercises: its name, the variation
 * it uses there, an optional 1RM test switch and a remove button. The workout editor
 * and a day's added / custom exercises both use it, so they look and work the same.
 *
 *   <WorkoutExerciseRow entry={ex} index={i} handle={handle} itemProps={itemProps}
 *     variation={formatIdOr""} onVariation={(id|null) => …}
 *     test={{ on, onToggle }}   // leave out where there's no 1RM test (a day's list)
 *     onRemove={() => …} where="in this workout" />
 */
const WorkoutExerciseRow = ({ entry: ex, index, handle = null, itemProps = {}, variation = "", onVariation, test = null, onRemove, where = "in this workout", as: Tag = "li" }) => {
  const { workouts, customFormats } = useWorkout();
  const number = index !== undefined && <span className="text-gray-dark text-xs w-4 text-right shrink-0">{index + 1}.</span>;
  const remove = onRemove && (
    <button type="button" aria-label={`Remove ${ex.name}`} onClick={onRemove} className="shrink-0 p-1 rounded-btn hover:bg-gray-light text-danger">
      <X className="w-4 h-4" />
    </button>
  );

  if (ex.isCycle)
    return (
      <Tag {...itemProps} className="border border-gray rounded-md bg-white">
        <div className="flex items-center gap-1.5 pl-1 pr-1 py-1">
          {handle}
          {number}
          <div className="flex-1 min-w-0">
            <p className="font-medium text-sm leading-5 truncate">{ex.name}</p>
            <p className="text-xs leading-4 truncate text-gray-dark">
              {ex.cycle.rounds} round{ex.cycle.rounds === 1 ? "" : "s"} · {ex.members.map((m) => m.exercise.name).join(" + ")}
            </p>
          </div>
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider rounded-full px-1.5 py-0.5 border border-primary bg-primary/10 text-primary inline-flex items-center gap-1">
            <Repeat className="w-3 h-3" /> Cycle
          </span>
          {remove}
        </div>
      </Tag>
    );

  const own = findFormat(getExerciseFormatId(ex), customFormats);
  const override = variation ? findFormat(variation, customFormats) : null;
  const testable = !!test && canTestOneRM(override || own, ex);
  const isTest = !!test?.on && testable;
  // Only the exercise's variations (plus one this list already uses)
  const variationIds = getVariationIds(ex, workouts, customFormats);
  const chosen = variation ? canonicalFormatId(variation, customFormats) : "";
  if (chosen && !variationIds.includes(chosen)) variationIds.push(chosen);
  const variations = variationIds.map((v) => findFormat(v, customFormats)).filter(Boolean);

  return (
    <Tag {...itemProps} className="border border-gray rounded-md bg-white">
      <div className="flex items-center gap-1.5 pl-1 pr-1 py-1">
        {handle}
        {number}
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm leading-5 truncate">{ex.name}</p>
          {/* An exercise with variations picks its format here; otherwise its format, small */}
          {variations.length > 0 && !isTest && onVariation ? (
            <select
              aria-label={`Variation of ${ex.name} ${where}`}
              value={chosen}
              onChange={(e) => onVariation(e.target.value || null)}
              className={`block h-7 min-h-0 w-full max-w-xs px-2 py-0 text-xs rounded-sm ${override ? "border-primary text-primary" : ""}`}
            >
              <option value="">{own?.name} (default)</option>
              {variations.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          ) : (
            <p className={`text-xs leading-4 truncate ${override || isTest ? "text-primary" : "text-gray-dark"}`}>{isTest ? "1RM test" : override ? override.name : own?.name}</p>
          )}
        </div>
        {test && (
          <button
            type="button"
            onClick={() => testable && test.onToggle()}
            disabled={!testable}
            aria-pressed={isTest}
            aria-label={`1RM test for ${ex.name}`}
            title={testable ? "Ramp up to a new max attempt for this exercise" : whyNoOneRMTest(override || own, ex)}
            className={`shrink-0 text-[10px] font-semibold uppercase tracking-wider rounded-btn px-1.5 py-0.5 border inline-flex items-center gap-1 disabled:opacity-30 ${
              isTest ? "border-primary bg-primary/10 text-primary" : "border-gray text-gray-dark hover:bg-gray-light"
            }`}
          >
            <Target className="w-3 h-3" /> 1RM
          </button>
        )}
        {remove}
      </div>
    </Tag>
  );
};

export default WorkoutExerciseRow;
