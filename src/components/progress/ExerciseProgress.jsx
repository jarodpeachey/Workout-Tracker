import React, { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { TrendingUp, TrendingDown } from "lucide-react";
import { useWorkout } from "../../context/WorkoutContext";
import { trackedWeights } from "../../lib/progress";
import { formatWeight } from "../../lib/settings";
import HistoryChart from "../HistoryChart";
import ExerciseSearch from "./ExerciseSearch";
import { Stat, changeColor, signed } from "./ProgressParts";

/** The exercise and variation being charted. They live in the address, so "More" and Back keep them. */
export const useChartedExercise = () => {
  const { exercises, workouts, customFormats, liftHistory, big3 } = useWorkout();
  const [params, setParams] = useSearchParams();
  const wanted = params.get("exercise");
  const exercise = useMemo(
    () => exercises.find((e) => String(e.id) === wanted) || big3.lifts.find((l) => l.exercise)?.exercise || exercises[0] || null,
    [exercises, big3, wanted]
  );
  const tracked = useMemo(() => trackedWeights(exercise, { workouts, customFormats, liftHistory }), [exercise, workouts, customFormats, liftHistory]);
  const selected = tracked.find((t) => t.key === params.get("plan")) || tracked[0] || null;
  const pick = (next) => setParams(next, { replace: true });
  return {
    exercise,
    tracked,
    selected,
    pickExercise: (id) => pick({ exercise: id }),
    pickPlan: (key) => pick({ exercise: exercise.id, plan: key }),
    query: exercise ? `?${new URLSearchParams({ exercise: exercise.id, ...(selected ? { plan: selected.key } : {}) })}` : "",
  };
};

const prettyDate = (at) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Dates the weight changed, newest first. */
const Changes = ({ changes, settings, limit }) => {
  const shown = limit ? changes.slice(0, limit) : changes;
  if (!shown.length) return <p className="text-sm text-gray-dark">No increases yet. They show up here with their dates.</p>;
  return (
    <ul className="divide-y divide-gray-light" aria-label="Weight changes">
      {shown.map((c, i) => {
        const Icon = c.diff > 0 ? TrendingUp : TrendingDown;
        return (
          <li key={`${c.at}-${i}`} className="py-2 flex items-center justify-between gap-3 text-sm">
            <span>{prettyDate(c.at)}</span>
            <span className="flex items-center gap-3 tabular-nums">
              <span className="text-gray-dark">
                {formatWeight(c.from, settings, { withUnit: false })} → <strong className="text-black">{formatWeight(c.value, settings)}</strong>
              </span>
              <span className={`inline-flex items-center gap-1 font-semibold w-14 justify-end ${changeColor(c.diff)}`}>
                <Icon className="w-3.5 h-3.5" aria-hidden />
                {signed(c.diff, formatWeight(Math.abs(c.diff), settings, { withUnit: false }))}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
};

/** Search bar, a tab per variation, then the weight's numbers, chart and dated changes. */
const ExerciseProgress = ({ charted, limit = null }) => {
  const { exercises, settings } = useWorkout();
  const { exercise, tracked, selected, pickExercise, pickPlan } = charted;
  if (!exercise) {
    return (
      <p className="text-sm text-gray-dark">
        <Link to="/exercises" className="text-primary hover:underline">
          Add an exercise
        </Link>{" "}
        to track its progress.
      </p>
    );
  }
  const increases = selected ? selected.changes.filter((c) => c.diff > 0).length : 0;
  return (
    <div className="space-y-4">
      <ExerciseSearch exercises={exercises} value={exercise.id} onPick={pickExercise} />
      {tracked.length > 1 && (
        // Loose chips, not a tab bar: the picked one's fill eases in (no gliding pill)
        <div key={exercise.id} className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label={`${exercise.name} variations`}>
          {tracked.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t === selected}
              onClick={() => pickPlan(t.key)}
              className={`chip-fade px-3 py-1 rounded-btn text-sm whitespace-nowrap border ${t === selected ? "chip-active" : "border-gray hover:bg-gray-light"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      <div key={`${exercise.id}-${selected?.key}`} className="fade-swap space-y-4">
      {!selected ? (
        <p className="text-sm text-gray-dark">{exercise.name} uses your bodyweight, so there's no weight to chart.</p>
      ) : !selected.current && !selected.points.length ? (
        <p className="text-sm text-gray-dark">
          No {selected.key === "oneRM" ? "1RM" : "weight"} saved for {exercise.name} yet.
        </p>
      ) : (
        <>
          <div>
            <p className="text-sm text-gray-dark mb-1">
              {selected.label}
              {selected.note ? ` · ${selected.note}` : ""}
            </p>
            <div className="grid grid-cols-3 gap-3">
              <Stat label="Now" value={selected.current ? formatWeight(selected.current, settings) : "—"} />
              <Stat label="Started" value={selected.starting ? formatWeight(selected.starting, settings) : "—"} />
              <Stat
                label={selected.pct ? `Change · ${signed(selected.pct, `${Math.abs(selected.pct).toFixed(1)}%`)}` : "Change"}
                value={selected.gain === null ? "—" : signed(selected.gain, formatWeight(Math.abs(selected.gain), settings))}
                className={changeColor(selected.gain)}
              />
            </div>
          </div>
          <HistoryChart key={`${exercise.id}-${selected.key}`} points={selected.points} format={(v) => formatWeight(v, settings)} label={`${exercise.name} ${selected.label}`} />
          <div>
            <div className="flex items-center justify-between gap-3 mb-1">
              <h4 className="text-sm font-semibold">
                Weight changes{increases ? <span className="text-gray-dark font-normal"> · {increases} increase{increases === 1 ? "" : "s"}</span> : null}
              </h4>
              {selected.key === "oneRM" && (
                <Link to={`/settings/1rm-history?exercise=${encodeURIComponent(exercise.id)}`} className="text-xs text-primary hover:underline">
                  Edit 1RM history
                </Link>
              )}
            </div>
            <Changes changes={selected.changes} settings={settings} limit={limit} />
          </div>
        </>
      )}
      </div>
    </div>
  );
};

export default ExerciseProgress;
