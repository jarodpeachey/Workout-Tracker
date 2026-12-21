import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SET_RANGES } from "../../lib/stats";
import Glide from "../motion/Glide";

/** A group on the Progress page: title, "More" at the top right, a short preview below. */
export const ProgressSection = ({ id, title, icon: Icon, to, children }) => (
  <section className="card" aria-labelledby={`${id}-title`}>
    <div className="flex items-center justify-between gap-3 mb-3">
      <h3 id={`${id}-title`} className="flex items-center gap-2">
        <Icon className="w-5 h-5 text-primary shrink-0" aria-hidden />
        {title}
      </h3>
      <Link to={to} aria-label={`More: ${title}`} className="text-sm font-semibold text-primary inline-flex items-center gap-0.5 py-1 pl-2 shrink-0 hover:underline">
        More <ChevronRight className="w-4 h-4" aria-hidden />
      </Link>
    </div>
    {children}
  </section>
);

/** A page behind "More", with the way back to Progress at the top left. */
export const ProgressSubpage = ({ title, back = "/stats", children }) => (
  <div className="max-w-4xl mx-auto p-4 pt-6 space-y-5">
    <div>
      <Link to={back} aria-label="Back to Progress" className="text-sm text-gray-dark inline-flex items-center gap-1 py-1 pr-2 hover:text-black">
        <ChevronLeft className="w-5 h-5" aria-hidden /> Progress
      </Link>
      <h2 className="mt-1">{title}</h2>
    </div>
    {children}
  </div>
);

export const Stat = ({ label, value, className = "" }) => (
  <div className="min-w-0">
    <p className="text-xs text-gray-dark">{label}</p>
    <p className={`text-lg font-semibold tabular-nums leading-tight ${className}`}>{value}</p>
  </div>
);

export const changeColor = (n) => (n > 0 ? "text-success" : n < 0 ? "text-danger" : "text-gray-dark");
export const signed = (n, text) => (n > 0 ? `+${text}` : n < 0 ? `−${text}` : text);

const RANGE_KEY = "p1k-sets-range";
/** The time range for sets and time training, remembered on this device. */
export const useStatsRange = () => {
  const [range, setRange] = useState(() => {
    try {
      const saved = localStorage.getItem(RANGE_KEY);
      return SET_RANGES.some(([k]) => k === saved) ? saved : "month";
    } catch {
      return "month";
    }
  });
  const pick = (r) => {
    setRange(r);
    try {
      localStorage.setItem(RANGE_KEY, r);
    } catch {
      /* storage unavailable */
    }
  };
  return [range, pick, SET_RANGES.find(([k]) => k === range)?.[3] || ""];
};

export const RangePicker = ({ range, onRange }) => (
  <Glide ink className="flex rounded-md border border-gray bg-white p-1 w-fit max-w-full" role="radiogroup" aria-label="Time range">
    {SET_RANGES.map(([key, label]) => (
      <button
        key={key}
        type="button"
        role="radio"
        aria-checked={range === key}
        onClick={() => onRange(key)}
        className={`px-3 py-1 text-sm rounded-btn ${range === key ? "chip-active" : "text-gray-dark hover:text-black"}`}
      >
        {label}
      </button>
    ))}
  </Glide>
);

/** Columns per week; tap one for its number. */
export const WeekBars = ({ weeks, format, height = 96 }) => {
  const [picked, setPicked] = useState(null);
  useEffect(() => setPicked(null), [weeks.length]);
  const max = useMemo(() => Math.max(...weeks.map((w) => w.minutes), 1), [weeks]);
  const shown = weeks[picked ?? weeks.length - 1];
  const day = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const isLast = shown === weeks[weeks.length - 1];
  return (
    <div>
      <p className="text-sm mb-2" aria-live="polite">
        <span className="text-gray-dark">{isLast ? "This week" : `Week of ${day(shown.start)}`}:</span>{" "}
        <strong className="tabular-nums">{shown.minutes ? format(shown.minutes) : "none"}</strong>
        {shown.count > 0 && (
          <span className="text-gray-dark">
            {" "}
            · {shown.count} workout{shown.count === 1 ? "" : "s"}
          </span>
        )}
      </p>
      <div className="flex items-end gap-[2px] border-b border-gray" style={{ height }} role="group" aria-label="Time per week">
        {weeks.map((w, i) => (
          <button
            key={w.start.getTime()}
            type="button"
            onClick={() => setPicked(i)}
            onMouseEnter={() => setPicked(i)}
            aria-label={`Week of ${day(w.start)}: ${w.minutes ? format(w.minutes) : "none"}`}
            className="flex-1 h-full flex items-end justify-center"
          >
            <span
              className="grow-y block w-full rounded-t-[4px] transition-opacity"
              style={{ maxWidth: 28, height: w.minutes ? `${Math.max((w.minutes / max) * 100, 3)}%` : 2, background: w.minutes ? "rgb(var(--c-primary))" : "var(--grid-soft)", opacity: w === shown ? 1 : 0.55, animationDelay: `${i * 25}ms` }}
            />
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-gray-dark mt-1">
        <span>{day(weeks[0].start)}</span>
        <span>This week</span>
      </div>
    </div>
  );
};
