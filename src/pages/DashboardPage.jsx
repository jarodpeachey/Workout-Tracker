import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { Play, CalendarPlus, Flame, CheckCircle2, Percent, ChevronRight, Moon, Dumbbell, Check, CalendarDays } from "lucide-react";
import { useTour, useSetupProgress } from "../components/tour/TourProvider";
import { useWorkout } from "../context/WorkoutContext";
import { getTodayLocalDate } from "../utils/timezoneUtils";
import { getConsistencyStats, getWeekStrip, SHOW_COMPLETION_STATS, estimateWorkoutMinutes, formatDuration } from "../lib/stats";
import { isOneRMTestWorkout } from "../lib/formats";
import Big3Overview from "../components/dashboard/Big3Overview";
import TrialBanner from "../components/TrialBanner";
import CollapsibleCard from "../components/dashboard/CollapsibleCard";
import { useActiveWorkout } from "../components/ActiveWorkoutBar";
import { getWorkoutMode } from "../lib/workoutMode";

const STATUS_STYLE = {
  done: { dot: "bg-success", label: "Done" },
  missed: { dot: "bg-danger", label: "Missed" },
  today: { dot: "bg-primary", label: "Today" },
  planned: { dot: "bg-gray-dark", label: "Planned" },
  rest: { dot: "bg-gray-light border border-gray", label: "Rest" },
};

const StatTile = ({ icon: Icon, label, value, sub }) => (
  <div className="card p-4">
    <p className="text-sm text-gray-dark flex items-center gap-1.5">
      <Icon className="w-4 h-4" /> {label}
    </p>
    <p className="text-2xl font-semibold mt-1">{value}</p>
    {sub && <p className="text-xs text-gray-dark">{sub}</p>}
  </div>
);

const DashboardPage = () => {
  const active = useActiveWorkout(); // a workout already under way today
  const navigate = useNavigate();
  const { schedule, exercises, workouts, profileData, settings, big3, customFormats, authUser, cycles, findEntry } = useWorkout();

  const todayKey = getTodayLocalDate(profileData?.timezone);
  const today = schedule[todayKey];
  const todayWorkout = today?.workout_id ? workouts.find((w) => w.id === today.workout_id) : null;
  const stats = useMemo(() => getConsistencyStats(schedule), [schedule]);
  const week = useMemo(() => getWeekStrip(schedule, workouts), [schedule, workouts]);
  const nextUp = week.find((d) => !d.isToday && d.date > new Date() && d.workout);
  const minutes = todayWorkout
    ? estimateWorkoutMinutes(todayWorkout, exercises, { customFormats, rounding: settings.rounding, settings, cycles })
    : 0;
  const name = authUser?.email?.split("@")[0];

  // Setup guide (tab by tab, with highlights): starts once for brand-new accounts,
  // resumes from the checklist card, replays with ?tour=1 (Settings link).
  const [params, setParams] = useSearchParams();
  const progress = useSetupProgress();
  const tour = useTour();
  useEffect(() => {
    if (params.get("tour")) {
      params.delete("tour");
      setParams(params, { replace: true });
      tour.start("setup");
      return;
    }
    if (tour.active) return;
    let seen = false;
    try {
      seen = sessionStorage.getItem(`p1k-guide-auto-${authUser?.id}`) === "1";
      sessionStorage.setItem(`p1k-guide-auto-${authUser?.id}`, "1");
    } catch {
      /* storage unavailable */
    }
    if (!settings.onboardedAt && !settings.tours?.setup && exercises.length === 0 && !seen) tour.start("setup");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const showChecklist = !settings.onboardedAt;
  const resume = (at) => tour.start("setup", at);

  return (
    <div className="p-4 pt-6 max-w-4xl mx-auto space-y-5">
      <TrialBanner />
      {showChecklist && (
        <section className="card border-2 border-primary/40" aria-label="Getting started">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3>Getting started</h3>
              <p className="text-sm text-gray-dark">
                {[progress.exercises, progress.workout, progress.schedule].filter(Boolean).length} of 3 steps done
              </p>
            </div>
            <button className="btn btn-sm" onClick={() => resume(!progress.exercises ? "ex-add" : !progress.workout ? "wk-new" : "sch-week")}>
              {!progress.exercises ? "Start setup" : "Continue setup"}
            </button>
          </div>
          <ol className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
            {[
              ["Add exercises", progress.exercises, 1, "ex-add"],
              ["Build a workout", progress.workout, 2, "wk-new"],
              ["Schedule it", progress.schedule, 3, "sch-week"],
            ].map(([label, ok, slide, at]) => (
              <li key={label}>
                <button
                  onClick={() => resume(at)}
                  className={`w-full flex items-center gap-2 rounded-md border px-3 py-2 text-left ${ok ? "border-success bg-success/5" : "border-gray hover:bg-gray-light"}`}
                >
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${ok ? "bg-success text-on-accent" : "bg-gray-light text-gray-dark"}`}>
                    {ok ? <Check className="w-3 h-3" /> : slide}
                  </span>
                  {label}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div>
        <h2 className="mb-1">{todayWorkout && !today.completed ? "Time to lift." : `Welcome${name ? `, ${name}` : ""}.`}</h2>
        <p className="text-gray-dark">
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        </p>
      </div>

      {/* Schedule: today's workout and this week */}
      <CollapsibleCard id="schedule" title="Schedule" icon={CalendarDays} ariaLabel="Today's workout" className={todayWorkout && !today?.completed ? "glow border-primary/40" : ""}>
        {todayWorkout ? (
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h3>{todayWorkout.name}</h3>
              <p className="text-sm text-gray-dark">
                {(todayWorkout.exerciseIds || []).filter((id) => findEntry(id)).length} exercises
                {minutes ? ` · ~${formatDuration(minutes)}` : ""}
                {isOneRMTestWorkout(todayWorkout) ? " · includes 1RM test" : ""}
                {today.deload ? " · Deload" : ""}
              </p>
            </div>
            {today.completed ? (
              <span className="inline-flex items-center gap-2 text-success font-semibold">
                <CheckCircle2 className="w-5 h-5" /> Completed
              </span>
            ) : (
              <button /* the workout starts on the day view (Start); this just goes there */ onClick={() => navigate(active && getWorkoutMode() === "live" ? "/schedule?view=daily&live=1" : "/schedule?view=daily")} className="btn flex items-center gap-2">
                <Play className="w-5 h-5" /> {active ? "Resume workout" : "View workout"}
              </button>
            )}
          </div>
        ) : workouts.length === 0 ? (
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h3>Build your first workout</h3>
              <p className="text-sm text-gray-dark">Group exercises into a session you can schedule.</p>
            </div>
            <button onClick={() => navigate("/workouts?new=1")} className="btn flex items-center gap-2">
              <Dumbbell className="w-5 h-5" /> Create workout
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h3 className="flex items-center gap-2">
                <Moon className="w-5 h-5 text-gray-dark" /> Rest day
              </h3>
              <p className="text-sm text-gray-dark">
                {nextUp ? `Next: ${nextUp.workout.name} on ${nextUp.date.toLocaleDateString("en-US", { weekday: "long" })}` : "Nothing else planned this week."}
              </p>
            </div>
            <button onClick={() => navigate("/schedule")} className="btn btn-secondary flex items-center gap-2">
              <CalendarPlus className="w-5 h-5" /> Plan week
            </button>
          </div>
        )}

        {/* This week: done green, missed red, past rest days gray, today in the app color */}
        <div className="grid grid-cols-7 gap-1 mt-5 pt-4 border-t border-gray-light">
          {week.map((d) => {
            const style = STATUS_STYLE[d.status];
            const past = !d.isToday && d.date < new Date();
            const fill =
              d.status === "done"
                ? "bg-success text-white"
                : d.status === "missed"
                ? "bg-danger text-white"
                : d.isToday
                ? "bg-primary text-on-accent"
                : past
                ? "bg-gray-light text-gray-dark"
                : "";
            return (
              <Link
                key={d.key}
                to="/schedule"
                className={`flex flex-col items-center gap-1 py-1 rounded-md transition-opacity ${fill ? `${fill} hover:opacity-90` : "hover:bg-gray-light"}`}
                title={d.workout ? `${d.workout.name} — ${d.isToday && d.status !== "done" ? "Today" : style.label}` : d.isToday ? "Today · rest day" : "Rest day"}
                aria-current={d.isToday ? "date" : undefined}
              >
                <span className={`text-xs ${d.isToday ? "font-bold" : fill ? "" : "text-gray-dark"}`}>
                  {d.date.toLocaleDateString("en-US", { weekday: "narrow" })}
                </span>
                {d.status === "done" ? (
                  <CheckCircle2 className="w-3 h-3" aria-hidden />
                ) : (
                  <span className={`w-3 h-3 rounded-full ${fill ? (d.workout ? "bg-white/80" : "bg-current opacity-30") : style.dot}`} aria-hidden />
                )}
                <span className={`text-[10px] truncate max-w-full px-0.5 ${fill ? "" : "text-gray-dark"}`}>{d.workout ? d.workout.name : "—"}</span>
              </Link>
            );
          })}
        </div>
      </CollapsibleCard>

      <Big3Overview summary={big3} settings={settings} />

      {SHOW_COMPLETION_STATS && (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatTile icon={CheckCircle2} label="Workouts completed" value={stats.totalCompleted.toLocaleString()} sub="all time" />
        <StatTile
          icon={Flame}
          label="Week streak"
          value={stats.weekStreak}
          sub={stats.weekStreak === 1 ? "week in a row" : "weeks in a row"}
        />
        <StatTile
          icon={Percent}
          label="Last 30 days"
          value={stats.last30Rate === null ? "—" : `${stats.last30Rate}%`}
          sub={stats.last30Rate === null ? "no scheduled workouts" : `${stats.last30Done} workouts completed`}
        />
      </div>
      )}

      <nav className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="Quick links">
        {[
          ["Schedule", "/schedule", "Plan your week"],
          ["Workouts", "/workouts", `${workouts.length} templates`],
          ["Exercises", "/exercises", `${exercises.length} tracked`],
          ["Progress", "/stats", "History & charts"],
        ].map(([title, to, sub]) => (
          <Link key={to} to={to} className="card p-4 flex items-center justify-between hover:border-gray-dark transition-colors">
            <div>
              <p className="font-semibold">{title}</p>
              <p className="text-xs text-gray-dark">{sub}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-dark" />
          </Link>
        ))}
      </nav>
    </div>
  );
};

export default DashboardPage;
