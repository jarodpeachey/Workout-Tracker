import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Repeat } from "lucide-react";
import toast from "react-hot-toast";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import WeeklyCalendar from "../components/WeeklyCalendar";
import DailyCalendar from "../components/DailyCalendar";
import MonthlyCalendar from "../components/MonthlyCalendar";
import Modal from "../components/Modal";
import Glide from "../components/motion/Glide";
import { isWorkoutDay } from "../lib/dayWorkout";
import { readLibraryTrip } from "../lib/libraryTrip";

const REPEAT_WEEKS = 4;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const mondayOf = (offset, from = new Date()) => {
  const d = new Date(from);
  const day = d.getDay();
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1) + offset * 7);
  d.setHours(12, 0, 0, 0);
  return d;
};
/** Weeks from this week to the one `date` is in. */
const weekOffsetOf = (date) => Math.round((mondayOf(0, date) - mondayOf(0)) / WEEK_MS);

// Any day back; plan up to a year ahead
const lastPlannableDay = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setFullYear(d.getFullYear() + 1);
  return d;
};
const MIN_OFFSET = -Infinity;
const VIEWS = [
  ["monthly", "Month"],
  ["weekly", "Week"],
  ["daily", "Day"],
];

const todayIndex = () => {
  const js = new Date().getDay();
  return js === 0 ? 6 : js - 1;
};

const SchedulePage = () => {
  const { schedule, setScheduleWorkout, profileData } = useWorkout();
  const [params, setParams] = useSearchParams();
  // Back from the Exercise Library to a day: open on that day
  const [tripDay] = useState(() => {
    const t = readLibraryTrip();
    const d = t?.kind === "day" && t.date ? new Date(t.date) : null;
    return d && !isNaN(d) ? d : null;
  });
  const [weekOffset, setWeekOffset] = useState(() => (tripDay ? weekOffsetOf(tripDay) : 0));
  const [monthOffset, setMonthOffset] = useState(0);
  const lastDay = lastPlannableDay();
  const MAX_OFFSET = weekOffsetOf(lastDay);
  const maxMonth = (lastDay.getFullYear() - new Date().getFullYear()) * 12 + lastDay.getMonth() - new Date().getMonth();
  const [dayIndex, setDayIndex] = useState(() => (tripDay ? (tripDay.getDay() + 6) % 7 : todayIndex()));
  const [confirmRepeat, setConfirmRepeat] = useState(false);
  const [openOneTime, setOpenOneTime] = useState(false);
  const view = VIEWS.some(([v]) => v === params.get("view")) ? params.get("view") : "weekly";
  const setView = (v) => setParams({ view: v });


  /** Open one day in the day view (from the month, or a one-time workout from the picker). */
  const goToDate = (date, { oneTime = false } = {}) => {
    setWeekOffset(weekOffsetOf(date));
    setDayIndex((date.getDay() + 6) % 7);
    if (oneTime) setOpenOneTime(true);
    setView("daily");
  };

  const monday = mondayOf(weekOffset);
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
  const keyOf = (d) => getDateKey(d, profileData?.timezone);
  const label = `${weekDays[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${weekDays[6].toLocaleDateString("en-US", {
    month: weekDays[0].getMonth() === weekDays[6].getMonth() ? undefined : "short",
    day: "numeric",
  })}`;
  const weekHasWorkouts = weekDays.some((d) => isWorkoutDay(schedule[keyOf(d)]));
  // Never copy past the last plannable week
  const repeatWeeks = Math.max(0, Math.min(REPEAT_WEEKS, MAX_OFFSET - weekOffset));

  // Copy this week's pattern onto the next N weeks (never touches completed days)
  const repeatWeek = async () => {
    setConfirmRepeat(false);
    let count = 0;
    for (let w = 1; w <= repeatWeeks; w++) {
      for (const d of weekDays) {
        const target = new Date(d);
        target.setDate(d.getDate() + w * 7);
        const src = schedule[keyOf(d)];
        const dst = schedule[keyOf(target)];
        if (dst?.completed) continue;
        const want = src?.workout_id || null;
        if ((dst?.workout_id || null) === want) continue;
        await setScheduleWorkout(keyOf(target), want, { silent: true });
        count++;
      }
    }
    toast.success(count ? `Copied to the next ${repeatWeeks} week${repeatWeeks === 1 ? "" : "s"}` : "Next weeks already match");
  };

  const changeWeek = (delta) => {
    setWeekOffset((o) => Math.min(MAX_OFFSET, Math.max(MIN_OFFSET, o + delta)));
  };

  const changeDay = (i) => {
    if (i < 0) {
      if (weekOffset <= MIN_OFFSET) return; // first day in range
      changeWeek(-1);
      setDayIndex(6);
    } else if (i > 6) {
      if (weekOffset >= MAX_OFFSET) return; // last day in range
      changeWeek(1);
      setDayIndex(0);
    } else setDayIndex(i);
  };

  return (
    <div className="max-w-5xl mx-auto p-4 pt-6">
      <Modal
        isOpen={confirmRepeat}
        onClose={() => setConfirmRepeat(false)}
        onConfirm={repeatWeek}
        title="Repeat this week?"
        message={`Copies this week's workouts onto the next ${repeatWeeks} week${repeatWeeks === 1 ? "" : "s"}. Completed days are never changed.`}
        confirmText="Repeat week"
      />
      <div className="flex justify-between items-center mb-4 gap-3">
        <h2>Schedule</h2>
        <Glide ink className="flex rounded-md border border-gray bg-white p-1" role="tablist" aria-label="Schedule view">
          {VIEWS.map(([v, text]) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => {
                if (v === "daily") {
                  setWeekOffset(0);
                  setDayIndex(todayIndex());
                }
                setView(v);
              }}
              className={`px-4 py-1.5 rounded-btn text-sm capitalize ${view === v ? "chip-active" : "text-gray-dark hover:text-black hover:bg-gray-light"}`}
            >
              {text}
            </button>
          ))}
        </Glide>
      </div>

      <div className="card" data-tour={view === "daily" ? "day-view" : undefined}>
        <div key={view} className="fade-swap">
        {view === "weekly" ? (
          <>
            <div className="flex justify-between items-center mb-4">
              <button onClick={() => changeWeek(-1)} disabled={weekOffset <= MIN_OFFSET} aria-label="Previous week" className="btn btn-sm btn-secondary !px-3 disabled:opacity-30">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="text-center">
                <h3>{label}</h3>
                {weekOffset !== 0 && (
                  <button onClick={() => setWeekOffset(0)} className="text-xs text-primary hover:underline">
                    Back to this week
                  </button>
                )}
              </div>
              <button onClick={() => changeWeek(1)} disabled={weekOffset >= MAX_OFFSET} aria-label="Next week" className="btn btn-sm btn-secondary !px-3 disabled:opacity-30">
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
            <WeeklyCalendar
              weekDays={weekDays}
              onStartWorkout={(i) => {
                setDayIndex(i);
                setView("daily");
              }}
              onOneTime={(date) => goToDate(date, { oneTime: true })}
            />
            {weekHasWorkouts && weekOffset >= 0 && repeatWeeks > 0 && (
              <button onClick={() => setConfirmRepeat(true)} className="mt-4 text-sm text-primary inline-flex items-center gap-2 hover:underline">
                <Repeat className="w-4 h-4" /> Repeat this week for the next {repeatWeeks} week{repeatWeeks === 1 ? "" : "s"}
              </button>
            )}
          </>
        ) : view === "monthly" ? (
          <MonthlyCalendar
            offset={monthOffset}
            onChangeOffset={(o) => setMonthOffset(Math.min(maxMonth, o))}
            maxOffset={maxMonth}
            lastDay={lastDay}
            onOpenDay={(date) => goToDate(date)}
            onOneTime={(date) => goToDate(date, { oneTime: true })}
          />
        ) : (
          <DailyCalendar weekDays={weekDays} currentDayIndex={dayIndex} onDayChange={changeDay} openOneTime={openOneTime} onOneTimeOpened={() => setOpenOneTime(false)} />
        )}
        </div>
      </div>
    </div>
  );
};

export default SchedulePage;
