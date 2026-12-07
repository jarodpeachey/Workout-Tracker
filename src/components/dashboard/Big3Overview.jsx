import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Trophy, Plus } from "lucide-react";
import Sparkline from "../Sparkline";
import { formatWeight } from "../../lib/settings";

// Validated categorical trio per theme (dataviz validator, all-pairs). Values live in
// src/index.css as --lift-* tokens. Light: worst CVD ΔE 14.4, normal ΔE 24.0. Dark
// (#1c1c1e surface): worst CVD ΔE 11.1, normal ΔE 20.9, all >= 3:1. Light-mode
// aqua is < 3:1 on white, so every
// lift always carries a visible text label (relief rule).
export const LIFT_COLORS = {
  bench: { fill: "var(--lift-bench)", ink: "#ffffff" },
  squat: { fill: "var(--lift-squat)", ink: "#ffffff" },
  deadlift: { fill: "var(--lift-deadlift)", ink: "var(--lift-deadlift-ink)" },
};

const SegmentedTotal = ({ summary, settings }) => {
  const [hover, setHover] = useState(null);
  const scale = Math.max(summary.goal, summary.total) || 1;
  const parts = summary.lifts
    .filter((l) => l.current)
    .map((l) => ({ key: l.key, label: l.label, value: l.current, share: l.current / Math.max(summary.total, 1) }));
  const remainingPct = summary.reached ? 0 : (summary.remaining / scale) * 100;

  return (
    <div>
      <div
        className="relative flex w-full gap-[2px]"
        style={{ height: 28 }}
        role="img"
        aria-label={`Big 3 total ${formatWeight(summary.total, settings)} of ${formatWeight(summary.goal, settings)}: ${parts
          .map((p) => `${p.label} ${formatWeight(p.value, settings)}`)
          .join(", ")}`}
      >
        {parts.map((p) => {
          const widthPct = (p.value / scale) * 100;
          const wide = widthPct > 12;
          return (
            <div
              key={p.key}
              tabIndex={0}
              onMouseEnter={() => setHover(p.key)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(p.key)}
              onBlur={() => setHover(null)}
              className="relative h-full rounded-[4px] flex items-center px-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-black/40 transition-[width] duration-500"
              style={{ width: `${widthPct}%`, background: LIFT_COLORS[p.key].fill, color: LIFT_COLORS[p.key].ink }}
            >
              {wide && <span className="truncate">{formatWeight(p.value, settings, { withUnit: false })}</span>}
              {hover === p.key && (
                <div className="absolute z-20 bottom-full mb-2 left-0 px-2 py-1 rounded-md text-xs whitespace-nowrap pointer-events-none bg-black text-white font-normal">
                  <strong>{p.label}</strong> {formatWeight(p.value, settings)} · {Math.round(p.share * 100)}% of total
                </div>
              )}
            </div>
          );
        })}
        {remainingPct > 0 && (
          <div
            className="h-full rounded-[4px] flex items-center justify-end px-2 text-xs text-gray-dark"
            style={{ width: `${remainingPct}%`, background: "var(--grid-soft)" }}
            title={`${formatWeight(summary.remaining, settings)} to go`}
          >
            {remainingPct > 14 && <span className="truncate">{formatWeight(summary.remaining, settings, { withUnit: false })} to go</span>}
          </div>
        )}
      </div>
      {/* Legend: names in block order */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-gray-dark">
        {summary.lifts.map((l) => (
          <span key={l.key} className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: LIFT_COLORS[l.key].fill }} />
            {l.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: "var(--grid-soft)", outline: "1px solid var(--grid)" }} />
          Remaining
        </span>
      </div>
    </div>
  );
};

const LiftTile = ({ lift, settings }) => {
  const color = LIFT_COLORS[lift.key].fill;
  if (!lift.exercise) {
    return (
      <Link
        to={`/exercises?add=${encodeURIComponent(lift.fullName)}`}
        className="rounded-lg border-2 border-dashed border-gray p-4 flex flex-col justify-between hover:border-primary transition-colors min-h-[120px]"
      >
        <span className="text-sm font-semibold">{lift.label}</span>
        <span className="text-primary text-sm inline-flex items-center gap-1">
          <Plus className="w-4 h-4" /> Add {lift.fullName}
        </span>
      </Link>
    );
  }
  return (
    <Link to="/stats" className="rounded-lg border border-gray p-4 hover:border-gray-dark transition-colors bg-white block">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold inline-flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
          {lift.label}
        </span>
        {lift.estimated && (
          <span className="text-[10px] uppercase tracking-wider text-gray-dark border border-gray rounded px-1" title="Estimated from your plan weight — test your 1RM to make it official">
            est.
          </span>
        )}
      </div>
      <p className="text-2xl font-semibold mt-1">
        {lift.current ? formatWeight(lift.current, settings) : <span className="text-gray-dark text-base">Set your 1RM</span>}
      </p>
      <div className="flex items-end justify-between gap-2 mt-1 min-h-[32px]">
        <span className="text-xs text-gray-dark">
          {lift.gain > 0 ? (
            <span className="text-success font-semibold">▲ {formatWeight(lift.gain, settings)}</span>
          ) : lift.gain < 0 ? (
            <span className="text-danger font-semibold">▼ {formatWeight(Math.abs(lift.gain), settings)}</span>
          ) : lift.starting ? (
            "No change yet"
          ) : null}
          {lift.gain ? " since start" : ""}
        </span>
        <Sparkline points={lift.history} color={color} width={80} height={28} label={`${lift.label} 1RM`} format={(v) => formatWeight(v, settings)} />
      </div>
    </Link>
  );
};

const Big3Overview = ({ summary, settings }) => {
  const goalLabel = formatWeight(summary.goal, settings);
  return (
    <section className="card" aria-labelledby="big3-title">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h3 id="big3-title" className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-secondary" /> {summary.goal === 1000 && settings.units !== "kg" ? "1,000 lb Club" : `${goalLabel} Club`}
          </h3>
          <p className="text-sm text-gray-dark">Bench + Squat + Deadlift (1 rep max)</p>
        </div>
        <div className="sm:text-right">
          <p className="font-semibold leading-none text-gradient" style={{ fontSize: 48, filter: "drop-shadow(0 0 22px rgb(var(--c-glow) / 0.25))" }}>
            {summary.total ? summary.total.toLocaleString() : "—"}
            <span className="text-lg text-gray-dark font-normal"> / {summary.goal.toLocaleString()}</span>
          </p>
          <p className="text-sm text-gray-dark mt-1">
            {summary.reached
              ? "You're in the club 🎉"
              : summary.total
                ? `${formatWeight(summary.remaining, settings)} to go · ${summary.pct.toFixed(1)}%`
                : "Add your big 3 to start tracking"}
          </p>
        </div>
      </div>

      <div className="mt-5">
        <SegmentedTotal summary={summary} settings={settings} />
      </div>

      {summary.gained !== null && summary.gained !== 0 && (
        <p className="text-sm mt-3">
          <span className={summary.gained > 0 ? "text-success font-semibold" : "text-danger font-semibold"}>
            {summary.gained > 0 ? "+" : "−"}
            {formatWeight(Math.abs(summary.gained), settings)}
          </span>{" "}
          <span className="text-gray-dark">since you started ({formatWeight(summary.startingTotal, settings)})</span>
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
        {summary.lifts.map((lift) => (
          <LiftTile key={lift.key} lift={lift} settings={settings} />
        ))}
      </div>
      {summary.anyEstimated && (
        <p className="text-xs text-gray-dark mt-3">“est.” lifts are estimated from your plan weight. Run a 1RM test day to lock in the real number.</p>
      )}
    </section>
  );
};

export default Big3Overview;
