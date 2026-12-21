import React from "react";
import { Check } from "lucide-react";

/** Reps of "AMRAP": as many reps as possible. */
export const AMRAP = "AMRAP";
export const isAmrap = (reps) => String(reps ?? "").trim().toUpperCase() === AMRAP;

/**
 * A rep count, or AMRAP (the checkbox under it) instead of a number. The checkbox sits
 * on its own line so the reps box lines up with the inputs beside it.
 */
const RepsInput = ({ value, onChange, label = "Reps", id, placeholder = "reps", inputClassName = "w-20 input-sm" }) => {
  const amrap = isAmrap(value);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <input
        id={id}
        aria-label={label}
        value={amrap ? "" : value ?? ""}
        disabled={amrap}
        placeholder={amrap ? "—" : placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClassName} disabled:opacity-60`}
      />
      {/* A checkbox and its label, no border: the box fills in the accent when on */}
      <label
        className={`amrap-toggle inline-flex items-center gap-1.5 py-0.5 text-[11px] font-semibold tracking-wide cursor-pointer select-none whitespace-nowrap transition-colors ${
          amrap ? "text-primary" : "text-gray-dark hover:text-black"
        }`}
        title="As many reps as possible"
      >
        <input type="checkbox" checked={amrap} onChange={(e) => onChange(e.target.checked ? AMRAP : "")} className="sr-only peer" aria-label={`${label}: AMRAP (as many reps as possible)`} />
        <span
          aria-hidden
          className={`w-[15.5px] h-[15.5px] rounded-[4px] border inline-flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50 ${
            amrap ? "bg-primary border-primary text-on-accent" : "border-gray bg-white"
          }`}
        >
          {amrap && <Check className="w-[11px] h-[11px]" strokeWidth={3.5} />}
        </span>
        AMRAP
      </label>
    </span>
  );
};

export default RepsInput;
