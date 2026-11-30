import React from "react";
import { SET_KINDS } from "../lib/formats";
import { formatWeight } from "../lib/settings";
import { useWorkout } from "../context/WorkoutContext";

const KIND_STYLE = {
  warmup: "text-gray-dark",
  top: "text-primary font-semibold",
  backoff: "",
  work: "",
};

/** Read-only list of sets for an exercise. */
const PlanPreview = ({ plan, compact = false, topSetIndex = -1 }) => {
  const { settings } = useWorkout();
  if (!plan?.length) return null;
  return (
    <ol className={compact ? "space-y-0.5" : "divide-y divide-gray-light"}>
      {plan.map((set, i) => (
        <li key={i} className={`flex items-center justify-between gap-3 ${compact ? "text-sm" : "py-2"} ${KIND_STYLE[set.kind] || ""}`}>
          <span className="flex items-center gap-2">
            <span className="w-12 shrink-0">Set {i + 1}</span>
            {set.kind !== "work" && (
              <span className={`text-[10px] uppercase tracking-wider rounded px-1 ${i === topSetIndex || set.kind === "top" ? "bg-primary/10 text-primary" : "bg-gray-light text-gray-dark"}`}>
                {SET_KINDS[set.kind]?.label}
              </span>
            )}
          </span>
          <span className="text-right">
            {set.weight !== null && set.weight !== undefined ? formatWeight(set.weight, settings) : set.pct === 0 ? "Bodyweight" : "—"}
            {set.reps !== null && set.reps !== undefined ? ` × ${set.reps}` : set.notes ? ` · ${set.notes}` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
};

export default PlanPreview;
