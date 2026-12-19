// The pages behind "More" on Progress.
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useWorkout } from "../../context/WorkoutContext";
import { timeTrainingStats, trainedMinutes, scheduleDateOf, formatDuration, SET_RANGES } from "../../lib/stats";
import { trackedWeights, big3TotalHistory, minutesByWeek } from "../../lib/progress";
import { dayWorkout } from "../../lib/dayWorkout";
import { formatWeight } from "../../lib/settings";
import { getExerciseCategory } from "../../lib/exerciseLibrary";
import CategorySetsChart, { useSetsByCategory } from "../../components/CategorySetsChart";
import { SegmentedTotal, LIFT_COLORS } from "../../components/dashboard/Big3Overview";
import HistoryChart from "../../components/HistoryChart";
import ExerciseProgress, { useChartedExercise } from "../../components/progress/ExerciseProgress";
import WorkoutLog from "../../components/progress/WorkoutLog";
import { ProgressSubpage, RangePicker, Stat, WeekBars, changeColor, signed, useStatsRange } from "../../components/progress/ProgressParts";

export const ExerciseProgressPage = () => {
  const { exercises, workouts, customFormats, liftHistory, settings } = useWorkout();
  const charted = useChartedExercise();
  const rows = useMemo(
    () => exercises.map((ex) => ({ ex, t: trackedWeights(ex, { workouts, customFormats, liftHistory }).find((t) => t.current) })).filter((r) => r.t),
    [exercises, workouts, customFormats, liftHistory]
  );
  const choose = (id) => {
    charted.pickExercise(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <ProgressSubpage title="Exercise progress" back={`/stats${charted.query}`}>
      <section className="card" aria-label="Chart">
        <ExerciseProgress charted={charted} />
      </section>
      {rows.length > 0 && (
        <section className="card" aria-labelledby="all-ex">
          <h3 id="all-ex" className="mb-3">
            All exercises
          </h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-dark border-b border-gray-light">
                <th className="font-normal py-2 pr-2">Exercise</th>
                <th className="font-normal py-2 px-2 text-right">Start</th>
                <th className="font-normal py-2 px-2 text-right">Now</th>
                <th className="font-normal py-2 pl-2 text-right">Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ ex, t }) => (
                <tr key={ex.id} onClick={() => choose(ex.id)} className={`border-b border-gray-light cursor-pointer hover:bg-gray-light ${ex.id === charted.exercise?.id ? "bg-gray-light/60" : ""}`}>
                  <td className="py-2 pr-2">
                    <button type="button" className="font-medium text-left">
                      {ex.name}
                    </button>
                    <span className="block text-xs text-gray-dark">
                      {t.label} · {getExerciseCategory(ex)}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums">{formatWeight(t.starting, settings, { withUnit: false })}</td>
                  <td className="py-2 px-2 text-right tabular-nums font-semibold">{formatWeight(t.current, settings, { withUnit: false })}</td>
                  <td className={`py-2 pl-2 text-right tabular-nums ${changeColor(t.pct)}`}>{t.pct === null ? "—" : signed(t.pct, `${Math.abs(t.pct).toFixed(1)}%`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </ProgressSubpage>
  );
};

export const Big3Page = () => {
  const { big3, settings } = useWorkout();
  const totals = useMemo(() => big3TotalHistory(big3.lifts), [big3]);
  const fmt = (v) => formatWeight(v, settings);
  return (
    <ProgressSubpage title="Big 3">
      <section className="card" aria-labelledby="total-title">
        <h3 id="total-title" className="mb-3">
          Total
        </h3>
        <div className="grid grid-cols-3 gap-3 mb-4">
          <Stat label="Big 3 total" value={big3.total ? fmt(big3.total) : "—"} />
          <Stat label={big3.reached ? "Goal reached" : "To go"} value={fmt(big3.reached ? big3.goal : big3.remaining)} />
          <Stat label="Since start" value={big3.gained === null ? "—" : signed(big3.gained, fmt(Math.abs(big3.gained)))} className={changeColor(big3.gained)} />
        </div>
        <SegmentedTotal summary={big3} settings={settings} />
        {totals.length > 1 && (
          <div className="mt-5">
            <h4 className="text-sm font-semibold mb-2">Total over time</h4>
            <HistoryChart points={totals} format={fmt} label="Big 3 total" />
          </div>
        )}
      </section>
      {big3.lifts.map((l) => (
        <section key={l.key} className="card" aria-labelledby={`lift-${l.key}`}>
          <div className="flex items-center justify-between gap-3 mb-3">
            <h3 id={`lift-${l.key}`} className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm" style={{ background: LIFT_COLORS[l.key].fill }} aria-hidden />
              {l.label}
            </h3>
            {l.exercise && (
              <Link to={`/stats/exercise?exercise=${encodeURIComponent(l.exercise.id)}`} aria-label={`${l.label} details`} className="text-sm text-primary hover:underline">
                Details
              </Link>
            )}
          </div>
          {!l.exercise ? (
            <Link to={`/exercises?add=${encodeURIComponent(l.fullName)}`} className="text-sm text-primary hover:underline">
              Add {l.fullName}
            </Link>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 mb-3">
                <Stat label={l.estimated ? "1RM (estimated)" : "1RM"} value={l.current ? fmt(l.current) : "—"} />
                <Stat label="Started" value={l.starting ? fmt(l.starting) : "—"} />
                <Stat label="Change" value={l.gain === null ? "—" : signed(l.gain, fmt(Math.abs(l.gain)))} className={changeColor(l.gain)} />
              </div>
              {l.history.length > 1 && <HistoryChart points={l.history} format={fmt} label={`${l.label} 1RM`} color={LIFT_COLORS[l.key].fill} height={150} />}
            </>
          )}
        </section>
      ))}
    </ProgressSubpage>
  );
};

export const SetsPage = () => {
  const [range, setRange] = useStatsRange();
  const [withWarmups, setWithWarmups] = useState(false);
  const data = useSetsByCategory(range, withWarmups);
  return (
    <ProgressSubpage title="Sets by muscle group">
      <CategorySetsChart data={data} range={range} onRange={setRange} includeWarmups={withWarmups} onIncludeWarmups={setWithWarmups} />
    </ProgressSubpage>
  );
};

export const TimePage = () => {
  const { schedule, sessions, startedAtFor, workouts } = useWorkout();
  const [range, setRange, rangeLabel] = useStatsRange();
  const time = useMemo(() => timeTrainingStats({ schedule, sessions, startedAtFor, range }), [schedule, sessions, startedAtFor, range]);
  const weeks = useMemo(() => minutesByWeek({ schedule, sessions, startedAtFor, weeks: 12 }), [schedule, sessions, startedAtFor]);
  const byWorkout = useMemo(() => {
    const days = SET_RANGES.find(([k]) => k === range)?.[2];
    const noon = new Date().setHours(12, 0, 0, 0);
    const map = {};
    for (const row of Object.values(schedule)) {
      const date = scheduleDateOf(row);
      const ago = Math.round((noon - new Date(`${date}T12:00:00`)) / 86400000);
      if (ago < 0 || (days && ago >= days)) continue;
      const m = trainedMinutes(row, row.started_at || startedAtFor(date), sessions[date]);
      if (!m) continue;
      const name = dayWorkout(row, workouts)?.name || "Deleted workout";
      const e = map[name] || (map[name] = { name, total: 0, count: 0 });
      e.total += m;
      e.count += 1;
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [schedule, sessions, startedAtFor, workouts, range]);
  return (
    <ProgressSubpage title="Time training">
      <section className="card" aria-labelledby="weeks-title">
        <h3 id="weeks-title" className="mb-3">
          Last 12 weeks
        </h3>
        <WeekBars weeks={weeks} format={formatDuration} height={140} />
      </section>
      <section className="card" aria-labelledby="totals-title">
        <h3 id="totals-title">Totals</h3>
        <p className="text-sm text-gray-dark mb-3">{rangeLabel}</p>
        <RangePicker range={range} onRange={setRange} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          <Stat label="Total" value={time.total ? formatDuration(time.total) : "—"} />
          <Stat label="Workouts" value={time.count} />
          <Stat label="Average" value={time.average ? formatDuration(time.average) : "—"} />
          <Stat label="Longest" value={time.longest ? formatDuration(time.longest) : "—"} />
        </div>
        {byWorkout.length > 0 && (
          <ul className="divide-y divide-gray-light mt-4" aria-label="Time by workout">
            {byWorkout.map((w) => (
              <li key={w.name} className="py-2 flex items-center justify-between gap-3 text-sm">
                <span>
                  <span className="font-medium">{w.name}</span>
                  <span className="text-gray-dark"> · {w.count}×</span>
                </span>
                <span className="tabular-nums text-right">
                  <strong>{formatDuration(w.total)}</strong>
                  <span className="text-gray-dark"> · avg {formatDuration(Math.round(w.total / w.count))}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </ProgressSubpage>
  );
};

export const HistoryPage = () => (
  <ProgressSubpage title="Workout history">
    <section className="card" aria-label="Workouts">
      <WorkoutLog />
    </section>
  </ProgressSubpage>
);
