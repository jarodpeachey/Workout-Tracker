import React from "react";
import { Minus, Plus, Flame } from "lucide-react";
import { countWarmups, MAX_WARMUPS } from "../lib/formats";
import { useWorkout } from "../context/WorkoutContext";

/**
 * How many warm-up sets an exercise does. null = the default: Settings -> Warm-ups,
 * or the format's own number when that's not set.
 * Fewer drops the lightest warm-ups; more adds lighter ramp-up sets.
 */
const WarmupPicker = ({ format, value, onChange }) => {
  const { settings } = useWorkout();
  if (!format || format.basis === "none") return null;
  const globalDefault = settings?.defaultWarmups;
  const hasGlobal = globalDefault !== null && globalDefault !== undefined && globalDefault !== "";
  const formatDefault = hasGlobal ? Math.max(0, Math.min(MAX_WARMUPS, Number(globalDefault))) : countWarmups(format);
  const current = value === null || value === undefined ? formatDefault : value;
  const set = (n) => onChange(n === formatDefault ? null : Math.max(0, Math.min(MAX_WARMUPS, n)));
  return (
    <div>
      <p className="mb-1 font-medium text-sm flex items-center gap-1.5">
        <Flame className="w-4 h-4" /> Warm-up sets
      </p>
      <div className="flex items-center gap-3">
        <div className="inline-flex items-center rounded-md border border-gray" role="group" aria-label="Warm-up sets">
          <button type="button" aria-label="Fewer warm-up sets" disabled={current <= 0} onClick={() => set(current - 1)} className="p-2 disabled:opacity-30 hover:bg-gray-light rounded-l-md">
            <Minus className="w-4 h-4" />
          </button>
          <output aria-live="polite" className="w-10 text-center font-semibold tabular-nums">
            {current}
          </output>
          <button type="button" aria-label="More warm-up sets" disabled={current >= MAX_WARMUPS} onClick={() => set(current + 1)} className="p-2 disabled:opacity-30 hover:bg-gray-light rounded-r-md">
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <span className="text-xs text-gray-dark">
          {value === null || value === undefined ? (
            hasGlobal ? "Your default (Settings → Warm-ups)" : `${format.name} default`
          ) : (
            <>
              Custom ·{" "}
              <button type="button" onClick={() => onChange(null)} className="text-primary hover:underline">
                reset to {formatDefault}
              </button>
            </>
          )}
        </span>
      </div>
      <p className="text-xs text-gray-dark mt-1">Fewer drops the lightest warm-ups; more adds lighter ramp-up sets. Applies on every day this exercise is trained.</p>
    </div>
  );
};

export default WarmupPicker;
