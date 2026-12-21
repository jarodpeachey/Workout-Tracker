import React from "react";
import { BASES } from "../lib/formats";
import { unitLabel } from "../lib/settings";
import { useWorkout } from "../context/WorkoutContext";

/** Number input for a rep-max / working weight. */
const WeightInput = ({ basisKey, value, onChange, label, showHelp = true, autoFocus = false, id, placeholder }) => {
  const { settings } = useWorkout();
  const basis = BASES[basisKey];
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
    </div>
  );
};

export default WeightInput;
