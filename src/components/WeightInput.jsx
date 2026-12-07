import React, { useState } from "react";
import { Calculator } from "lucide-react";
import { BASES, estimateOneRM, repMaxFromOneRM, roundTo } from "../lib/formats";
import { unitLabel } from "../lib/settings";
import { useWorkout } from "../context/WorkoutContext";

/**
 * Number input for a rep-max / working weight, with an optional
 * "don't know it? estimate from a recent set" helper (Epley).
 */
const WeightInput = ({ basisKey, value, onChange, label, showHelp = true, autoFocus = false, id, placeholder }) => {
  const { settings } = useWorkout();
  const basis = BASES[basisKey];
  const [showEstimate, setShowEstimate] = useState(false);
  const [estWeight, setEstWeight] = useState("");
  const [estReps, setEstReps] = useState("");
  const canEstimate = !!basis?.repsForEstimate;

  const estimate = (() => {
    const oneRM = estimateOneRM(estWeight, estReps);
    if (!oneRM || !basis?.repsForEstimate) return null;
    return roundTo(repMaxFromOneRM(oneRM, basis.repsForEstimate), settings.rounding);
  })();

  const inputId = id || `w-${basisKey}`;
  return (
    <div>
      <label htmlFor={inputId} className="block mb-1">
        {label || basis?.label} ({unitLabel(settings)})
      </label>
      {showHelp && basis?.help && <p className="text-xs text-gray-dark mb-1">{basis.help}</p>}
      <input
        id={inputId}
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full"
        autoFocus={autoFocus}
      />
      {canEstimate && (
        <button type="button" onClick={() => setShowEstimate((s) => !s)} className="mt-1 text-xs text-primary inline-flex items-center gap-1 hover:underline">
          <Calculator className="w-3 h-3" /> Don't know it? Estimate from a recent set
        </button>
      )}
      {showEstimate && canEstimate && (
        <div className="mt-2 p-3 bg-gray-light rounded-md">
          <p className="text-xs text-gray-dark mb-2">Enter a set you did recently with good form.</p>
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              placeholder="Weight"
              aria-label="Weight lifted"
              value={estWeight}
              onChange={(e) => setEstWeight(e.target.value)}
              className="w-full input-sm"
            />
            <span className="text-gray-dark">×</span>
            <input
              type="number"
              inputMode="numeric"
              placeholder="Reps"
              aria-label="Reps done"
              value={estReps}
              onChange={(e) => setEstReps(e.target.value)}
              className="w-24 input-sm"
            />
          </div>
          {estimate ? (
            <div className="flex items-center justify-between mt-2">
              <p className="text-sm">
                Estimated {basis.key === "oneRM" ? "1RM" : "weight"}: <strong>{estimate} {unitLabel(settings)}</strong>
              </p>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onChange(String(estimate));
                  setShowEstimate(false);
                }}
              >
                Use it
              </button>
            </div>
          ) : (
            Number(estReps) > 12 && <p className="text-xs text-gray-dark mt-2">Estimates are most accurate under 12 reps.</p>
          )}
        </div>
      )}
    </div>
  );
};

export default WeightInput;
