import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays, Pencil } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { getDateKey } from "../utils/timezoneUtils";
import { dayWorkout } from "../lib/dayWorkout";
import { sessionSets } from "../lib/session";
import { trainedMinutes, formatDuration } from "../lib/stats";
import useDayPicker from "./useDayPicker";

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const FILL = { complete: "fill-success", partial: "fill-partial", missed: "fill-error" }; // global status fills

/** The first of the month `offset` months from this one (noon, so DST never moves the day). */
export const monthStart = (offset) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + offset, 1, 12);
};

const STATUS_TEXT = { complete: "Done", partial: "Partly done", missed: "Missed", planned: "Planned" };

/**
 * What a tapped day holds, in a card under its week (the same card as InfoPopover):
 * the workout, how far it got and how long it took, and buttons to change it or open it.
 */
const DayCard = ({ info, onClose, onChange, onOpen }) => {
  const ref = useRef(null);
  useEffect(() => {
    const away = (e) => {
      // a tap on another day moves the card there (the day's own click does that)
      if (!ref.current?.contains(e.target) && !e.target.closest?.('[role="gridcell"]')) onClose();
    };
    const esc = (e) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  const { name, workout, status, sets, minutes, editable } = info;
  return (
    <div ref={ref} role="dialog" aria-label={name} className="rise-in absolute left-0 right-0 top-full mt-1 z-30 card p-3 text-sm font-normal shadow-lg">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{name}</p>
        {status && (
          // the same marks as the key under the calendar
          <span className="inline-flex items-center gap-1.5 text-xs text-gray-dark shrink-0">
            <span aria-hidden className={`w-2.5 h-2.5 rounded-sm ${FILL[status] || "border border-primary/40 bg-primary/10"}`} />
            {STATUS_TEXT[status]}
          </span>
        )}
      </div>
      <p className="mt-1 text-gray-dark">{workout ? workout.name : "Rest day"}</p>
      {(sets.total > 0 || minutes) && (
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          {sets.total > 0 && (
            <div>
              <dt className="text-xs text-gray-dark">Sets done</dt>
              <dd className="font-semibold tabular-nums">
                {sets.done} of {sets.total}
              </dd>
            </div>
          )}
          {minutes && (
            <div>
              <dt className="text-xs text-gray-dark">Took</dt>
              <dd className="font-semibold tabular-nums">{formatDuration(minutes)}</dd>
            </div>
          )}
        </dl>
      )}
      {(editable || workout) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {workout && (
            <button type="button" onClick={onOpen} className="btn btn-sm">
              <CalendarDays className="w-4 h-4" /> Open day
            </button>
          )}
          {editable && (
            <button type="button" onClick={onChange} className="btn btn-sm btn-secondary">
              <Pencil className="w-4 h-4" /> {workout ? "Change workout" : "Add workout"}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * A month of days, Monday first. Tap a day to see what it holds (DayCard), and from
 * there change its workout or open it in the day view. Any month back, up to `lastDay` ahead.
 */
const MonthlyCalendar = ({ offset, onChangeOffset, maxOffset, lastDay, onOpenDay, onOneTime }) => {
  const { workouts, schedule, profileData, sessions, startedAtFor } = useWorkout();
  const picker = useDayPicker({ onOneTime });
  const [shown, setShown] = useState(null); // the date key whose card is open
  useEffect(() => setShown(null), [offset]);
  const today = startOfDay(new Date());
  const first = monthStart(offset);
  const lead = (first.getDay() + 6) % 7; // days shown from the month before
  const inMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + inMonth) / 7) * 7 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), 1 - lead + i, 12));
  const label = first.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <>
      {picker.element}
      <div className="flex justify-between items-center mb-4">
        <button onClick={() => onChangeOffset(offset - 1)} aria-label="Previous month" className="btn btn-sm btn-secondary !px-3">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="text-center">
          <h3>{label}</h3>
          {offset !== 0 && (
            <button onClick={() => onChangeOffset(0)} className="text-xs text-primary hover:underline">
              Back to this month
            </button>
          )}
        </div>
        <button onClick={() => onChangeOffset(offset + 1)} disabled={offset >= maxOffset} aria-label="Next month" className="btn btn-sm btn-secondary !px-3 disabled:opacity-30">
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <div role="grid" aria-label={label} data-month={first.getMonth() + 1}>
        <div role="row" className="grid grid-cols-7 gap-1 mb-1">
          {WEEKDAYS.map((d) => (
            <span key={d} role="columnheader" aria-label={d} className="text-center text-[11px] font-semibold text-gray-dark">
              <span className="sm:hidden">{d[0]}</span>
              <span className="hidden sm:inline">{d.slice(0, 3)}</span>
            </span>
          ))}
        </div>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <div role="row" key={w} className="relative grid grid-cols-7 gap-1 mb-1">
            {cells.slice(w * 7, w * 7 + 7).map((date) => {
              const key = getDateKey(date, profileData?.timezone);
              const entry = schedule[key];
              const workout = dayWorkout(entry, workouts);
              const day = startOfDay(date);
              const isToday = day.getTime() === today.getTime();
              const isPast = day < today;
              const outside = date.getMonth() !== first.getMonth();
              const beyond = day > lastDay;
              const done = !!entry?.completed && !!workout;
              const sets = sessionSets(sessions[key]);
              const partial = !!workout && (done ? sets.done < sets.total : isPast && sets.done > 0);
              const missed = isPast && !done && !!workout && !partial;
              const status = partial ? "partial" : done ? "complete" : missed ? "missed" : workout ? "planned" : null;
              const filled = status && status !== "planned";
              const editable = !isPast && !done && !beyond;
              const viewable = !!workout && (isPast || done);
              const name = date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
              const open = editable || viewable ? () => setShown((k) => (k === key ? null : key)) : null;
              const isShown = shown === key;
              const card = isShown && (
                <DayCard
                  key="card"
                  info={{ name, workout, status, sets, editable, minutes: workout ? trainedMinutes(entry, entry?.started_at || startedAtFor?.(key), sessions[key]) : null }}
                  onClose={() => setShown(null)}
                  onChange={() => {
                    setShown(null);
                    picker.open(date);
                  }}
                  onOpen={() => {
                    setShown(null);
                    onOpenDay(date);
                  }}
                />
              );
              return [
                <button
                  key={key}
                  role="gridcell"
                  type="button"
                  onClick={open || undefined}
                  disabled={!open}
                  data-status={status || undefined}
                  aria-current={isToday ? "date" : undefined}
                  aria-haspopup={open ? "dialog" : undefined}
                  aria-expanded={open ? isShown : undefined}
                  aria-label={`${name}: ${workout ? workout.name : "rest day"}${partial ? `, ${sets.done} of ${sets.total} sets done` : done ? ", done" : missed ? ", missed" : ""}`}
                  className={`relative min-w-0 min-h-[3.25rem] sm:min-h-[4.75rem] rounded-md border p-1 sm:p-1.5 flex flex-col items-center sm:items-stretch text-left transition-colors ${
                    filled
                      ? `border-transparent ${FILL[status]}`
                      : status === "planned"
                      ? "border-primary/40 bg-primary/5 hover:bg-primary/10"
                      : isPast
                      ? "border-transparent bg-gray-light/50"
                      : "border-gray-light hover:bg-gray-light"
                  } ${isToday || isShown ? "ring-2 ring-primary ring-offset-1 ring-offset-white" : ""} ${outside || beyond ? "opacity-40" : ""} ${open ? "cursor-pointer" : "cursor-default"}`}
                >
                  <span className={`text-xs tabular-nums ${isToday ? "font-bold" : "font-semibold"} ${filled ? "" : isToday ? "text-primary" : isPast ? "text-gray-dark" : ""}`}>{date.getDate()}</span>
                  {workout && (
                    <>
                      {/* Phones: a dot; wider screens: the workout's name */}
                      <span aria-hidden className={`sm:hidden mt-1.5 w-1.5 h-1.5 rounded-full ${filled ? "bg-current" : "bg-primary"}`} />
                      <span className={`hidden sm:block mt-0.5 text-[11px] leading-tight line-clamp-2 break-words ${filled ? "opacity-90" : "text-gray-dark"}`}>{workout.name}</span>
                    </>
                  )}
                </button>,
                card,
              ];
            })}
          </div>
        ))}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-dark" aria-label="Key">
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-2.5 h-2.5 rounded-sm border border-primary/40 bg-primary/10" /> Planned
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-2.5 h-2.5 rounded-sm fill-success" /> Done
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-2.5 h-2.5 rounded-sm fill-partial" /> Partly done
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-2.5 h-2.5 rounded-sm fill-error" /> Missed
        </li>
      </ul>
    </>
  );
};

export default MonthlyCalendar;
