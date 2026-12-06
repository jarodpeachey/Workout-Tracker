import React from "react";
import { Flame } from "lucide-react";
import Stepper from "./Stepper";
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
      <p className="mb-1 text-sm flex items-center gap-1.5">
        <Flame className="w-4 h-4 text-gray-dark" /> Warm-up sets
      </p>
      <div className="flex items-center gap-3">
        <Stepper
          label="Warm-up sets"
          value={current}
          onLess={() => set(current - 1)}
          onMore={() => set(current + 1)}
          lessDisabled={current <= 0}
          moreDisabled={current >= MAX_WARMUPS}
          lessLabel="Fewer warm-up sets"
          moreLabel="More warm-up sets"
        />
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
      <p className="text-xs text-gray-dark mt-1">1–3 warm-ups follow your warm-up scheme (Settings → Warm-ups): 10, 5 and 3 reps building up to your first working set.</p>
    </div>
  );
};

export default WarmupPicker;
