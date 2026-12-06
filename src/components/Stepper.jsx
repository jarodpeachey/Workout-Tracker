import React from "react";
import { Minus, Plus } from "lucide-react";

/** − value + in one control-height box. */
const Stepper = ({ label, value, onLess, onMore, lessDisabled = false, moreDisabled = false, lessLabel, moreLabel }) => (
  <div className="inline-flex items-stretch rounded-md border border-gray h-[var(--control-h)] sm:h-[var(--control-h-desktop)] shrink-0" role="group" aria-label={label}>
    <button type="button" aria-label={lessLabel} disabled={lessDisabled} onClick={onLess} className="px-3 disabled:opacity-30 hover:bg-gray-light rounded-l-md">
      <Minus className="w-4 h-4" />
    </button>
    <output aria-live="polite" className="w-10 self-center text-center font-semibold tabular-nums">
      {value}
    </output>
    <button type="button" aria-label={moreLabel} disabled={moreDisabled} onClick={onMore} className="px-3 disabled:opacity-30 hover:bg-gray-light rounded-r-md">
      <Plus className="w-4 h-4" />
    </button>
  </div>
);

export default Stepper;
