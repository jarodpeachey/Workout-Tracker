import React from "react";
import { calculatePlates, formatWeight } from "../lib/settings";
import { useWorkout } from "../context/WorkoutContext";

/** Plates-per-side breakdown for a barbell weight. */
const PlateCalculator = ({ weight }) => {
  const { settings } = useWorkout();
  const result = calculatePlates(weight, settings);
  if (!result) {
    return <p className="text-sm text-gray-dark">Below the bar ({formatWeight(settings.barWeight, settings)}) — use dumbbells or a lighter bar.</p>;
  }
  return (
    <div className="text-left">
      <p className="text-sm text-gray-dark mb-2">
        {formatWeight(result.bar, settings)} bar + per side:
      </p>
      {result.perSide.length === 0 ? (
        <p className="font-semibold">Just the bar</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {result.perSide.map(({ plate, count }) => (
            <span key={plate} className="px-3 py-1 rounded-md bg-gray-light font-mono text-sm">
              {count} × {plate}
            </span>
          ))}
        </div>
      )}
      {result.remainder > 0 && (
        <p className="text-xs text-gray-dark mt-2">
          Closest with standard plates: {formatWeight(result.achieved, settings)} ({result.remainder} short)
        </p>
      )}
    </div>
  );
};

export default PlateCalculator;
