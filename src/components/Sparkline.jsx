import React, { useState } from "react";

/**
 * Small single-series trend line with a hover/focus tooltip.
 * points: [{ value, at }] sorted oldest -> newest.
 */
const Sparkline = ({ points, color = "var(--text-muted)", width = 120, height = 32, format = (v) => v, label = "Trend" }) => {
  const [hover, setHover] = useState(null);
  if (!points || points.length < 2) return null;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = 4;
  const x = (i) => pad + (i * (width - pad * 2)) / (points.length - 1);
  const y = (v) => (max === min ? height / 2 : pad + (height - pad * 2) * (1 - (v - min) / (max - min)));
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const last = points.length - 1;
  // Small dots wherever the value changed (each one a new max)
  const jumps = values.map((v, i) => i === 0 || v !== values[i - 1]);
  const active = hover ?? null;

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = ((e.clientX - rect.left) / rect.width) * width;
    const i = Math.round(((rel - pad) / (width - pad * 2)) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };

  return (
    <div className="relative inline-block" style={{ width, height }}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`${label}: ${format(points[0].value)} to ${format(points[last].value)}`}
        tabIndex={0}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        onFocus={() => setHover(last)}
        onBlur={() => setHover(null)}
        className="overflow-visible outline-none"
      >
        <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {values.map((v, i) => (jumps[i] && i !== last ? <circle key={i} data-jump={i} cx={x(i)} cy={y(v)} r="2.5" fill={color} stroke="rgb(var(--c-white))" strokeWidth="1.25" /> : null))}
        {active !== null && <line x1={x(active)} x2={x(active)} y1={0} y2={height} stroke="var(--grid)" strokeWidth="1" />}
        <circle cx={x(active ?? last)} cy={y(points[active ?? last].value)} r="4" fill={color} stroke="rgb(var(--c-white))" strokeWidth="2" />
      </svg>
      {active !== null && (
        <div
          className="absolute z-20 -top-9 px-2 py-1 rounded-md text-xs whitespace-nowrap pointer-events-none"
          style={{ left: Math.min(Math.max(x(active) - 40, -20), width - 60), background: "var(--tooltip-bg)", color: "var(--tooltip-ink)" }}
        >
          <strong>{format(points[active].value)}</strong>{" "}
          <span className="opacity-70">{new Date(points[active].at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })}</span>
        </div>
      )}
    </div>
  );
};

export default Sparkline;
