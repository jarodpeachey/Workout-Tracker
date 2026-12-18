import React from "react";

/** Reps of "AMRAP": as many reps as possible. */
export const AMRAP = "AMRAP";
export const isAmrap = (reps) => String(reps ?? "").trim().toUpperCase() === AMRAP;

/**
 * A rep count, or AMRAP (the checkbox) instead of a number.
 * `stacked` puts the checkbox under the input (narrow table cells).
 */
const RepsInput = ({ value, onChange, label = "Reps", id, placeholder = "reps", inputClassName = "w-20 input-sm", stacked = false }) => {
  const amrap = isAmrap(value);
  return (
    <span className={`inline-flex ${stacked ? "flex-col items-start gap-1" : "items-center gap-2"}`}>
      <input
        id={id}
        aria-label={label}
        value={amrap ? "" : value ?? ""}
        disabled={amrap}
        placeholder={amrap ? "—" : placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClassName} disabled:opacity-60`}
      />
      <label className="inline-flex items-center gap-1 text-[11px] text-gray-dark cursor-pointer select-none whitespace-nowrap">
        <input type="checkbox" checked={amrap} onChange={(e) => onChange(e.target.checked ? AMRAP : "")} className="w-3.5 h-3.5" aria-label={`${label}: AMRAP (as many reps as possible)`} />
        AMRAP
      </label>
    </span>
  );
};

export default RepsInput;
