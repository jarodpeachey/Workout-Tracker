import React, { useMemo } from "react";
import { TrendingUp, Trophy, PieChart, Clock, History } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { timeTrainingStats, formatDuration } from "../lib/stats";
import { minutesByWeek } from "../lib/progress";
import { useSetsByCategory, colorOf } from "../components/CategorySetsChart";
import { SegmentedTotal } from "../components/dashboard/Big3Overview";
import { formatWeight } from "../lib/settings";
import ExerciseProgress, { useChartedExercise } from "../components/progress/ExerciseProgress";
import WorkoutLog from "../components/progress/WorkoutLog";
import { ProgressSection, Stat, WeekBars, changeColor, signed, useStatsRange } from "../components/progress/ProgressParts";

/** Biggest muscle groups in the range, as labeled bars. */
const TopGroups = ({ data, rangeLabel }) => {
  const ranked = Object.entries(data.counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return <p className="text-sm text-gray-dark">No completed sets · {rangeLabel}</p>;
  return (
    <>
      <p className="text-sm text-gray-dark mb-3">
        <strong className="text-black text-lg tabular-nums">{data.total}</strong> sets · {rangeLabel}
      </p>
      <ul className="space-y-1.5" aria-label="Most-trained groups">
        {ranked.slice(0, 5).map(([cat, n]) => (
          <li key={cat} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2 text-sm">
            <span className="truncate">{cat}</span>
            <span className="h-2 rounded-full bg-gray-light overflow-hidden" aria-hidden>
              <span className="grow-x block h-full rounded-full" style={{ width: `${(n / ranked[0][1]) * 100}%`, background: colorOf(cat) }} />
            </span>
            <strong className="tabular-nums text-right">{Math.round(n)}</strong>
          </li>
        ))}
      </ul>
    </>
  );
};

/** Progress home: five groups, each with its own page behind "More". */
const ProfilePage = () => {
  const { schedule, sessions, startedAtFor, settings, big3 } = useWorkout();
  const charted = useChartedExercise();
  const [range, , rangeLabel] = useStatsRange();
  const sets = useSetsByCategory(range);
  const time = useMemo(() => timeTrainingStats({ schedule, sessions, startedAtFor, range }), [schedule, sessions, startedAtFor, range]);
  const weeks = useMemo(() => minutesByWeek({ schedule, sessions, startedAtFor, weeks: 8 }), [schedule, sessions, startedAtFor]);

  return (
    <div className="max-w-4xl mx-auto p-4 pt-6 space-y-5">
      <h2>Progress</h2>

      <ProgressSection id="ex-progress" title="Exercise progress" icon={TrendingUp} to={`/stats/exercise${charted.query}`}>
        <ExerciseProgress charted={charted} limit={3} />
      </ProgressSection>

      <ProgressSection id="big3" title="Big 3" icon={Trophy} to="/stats/big3">
        <div className="grid grid-cols-3 gap-3 mb-4">
          <Stat label="Big 3 total" value={big3.total ? formatWeight(big3.total, settings) : "—"} />
          <Stat label="Goal" value={formatWeight(big3.goal, settings)} />
          <Stat label="Since start" value={big3.gained === null ? "—" : signed(big3.gained, formatWeight(Math.abs(big3.gained), settings))} className={changeColor(big3.gained)} />
        </div>
        <SegmentedTotal summary={big3} settings={settings} />
      </ProgressSection>

      <ProgressSection id="sets" title="Sets by muscle group" icon={PieChart} to="/stats/sets">
        <TopGroups data={sets} rangeLabel={rangeLabel} />
      </ProgressSection>

      <ProgressSection id="time" title="Time training" icon={Clock} to="/stats/time">
        <div className="grid grid-cols-3 gap-3 mb-4">
          <Stat label={rangeLabel} value={time.total ? formatDuration(time.total) : "—"} />
          <Stat label="Workouts" value={time.count} />
          <Stat label="Average" value={time.average ? formatDuration(time.average) : "—"} />
        </div>
        <WeekBars weeks={weeks} format={formatDuration} height={72} />
      </ProgressSection>

      <ProgressSection id="log" title="Workout history" icon={History} to="/stats/history">
        <WorkoutLog limit={4} />
      </ProgressSection>
    </div>
  );
};

export default ProfilePage;
