import React, { useEffect, useRef, useState } from "react";

/**
 * Single-series line chart over time with crosshair + tooltip.
 * points: [{ value, at }] oldest -> newest. Single series, so no legend: the
 * card title names it.
 */
const HistoryChart = ({ points, format = (v) => v, color = "rgb(var(--c-primary))", height = 200, label = "History" }) => {
  const [hovered, setHover] = useState(null);
  // Switching to a shorter line can leave the readout past its end
  const hover = hovered !== null && hovered < (points?.length || 0) ? hovered : null;
  // Drawn at its real width, so labels keep their size on a phone
  const box = useRef(null);
  const [width, setWidth] = useState(600);
  const drawn = points?.length > 1;
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => el.clientWidth && setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [drawn]);
  if (!points?.length) return <p className="text-sm text-gray-dark">No history yet.</p>;
  if (points.length === 1) return <p className="text-sm text-gray-dark">One entry so far ({format(points[0].value)}).</p>;

  const W = width;
  const H = height;
  const pad = { l: 44, r: 12, t: 12, b: 26 };
  const times = points.map((p) => new Date(p.at).getTime());
  const values = points.map((p) => p.value);
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const vMinRaw = Math.min(...values);
  const vMaxRaw = Math.max(...values);
  const span = vMaxRaw - vMinRaw || Math.max(vMaxRaw * 0.1, 10);
  const vMin = Math.max(0, Math.floor((vMinRaw - span * 0.15) / 5) * 5);
  const vMax = Math.ceil((vMaxRaw + span * 0.15) / 5) * 5;
  // Points with no real time span (e.g. all imported at once) are spaced evenly
  // instead of stacking on one x position.
  const sameTime = tMax === tMin;
  const xAt = (i) =>
    pad.l + (sameTime ? i / (times.length - 1) : (times[i] - tMin) / (tMax - tMin)) * (W - pad.l - pad.r);
  const y = (v) => pad.t + (1 - (v - vMin) / (vMax - vMin || 1)) * (H - pad.t - pad.b);
  const ticks = [0, 0.5, 1].map((f) => Math.round(vMin + f * (vMax - vMin)));
  const d = points.map((p, i) => `${i ? "L" : "M"}${xAt(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  // A dot wherever the value changed (and at the start): each one is a new max
  const jumps = values.map((v, i) => i === 0 || v !== values[i - 1]);
  const fmtDate = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" });

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    times.forEach((_, i) => {
      if (Math.abs(xAt(i) - px) < Math.abs(xAt(best) - px)) best = i;
    });
    setHover(best);
  };

  return (
    <div className="relative" ref={box}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto touch-pan-y"
        role="img"
        aria-label={`${label}: from ${format(values[0])} on ${fmtDate(times[0])} to ${format(values[values.length - 1])} on ${fmtDate(times[times.length - 1])}`}
        onMouseMove={onMove}
        onPointerDown={onMove}
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--grid-soft)" strokeWidth="1" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)" style={{ fontVariantNumeric: "tabular-nums" }}>
              {t}
            </text>
          </g>
        ))}
        <text x={pad.l} y={H - 6} fontSize="11" fill="var(--text-muted)">
          {fmtDate(tMin)}
        </text>
        <text x={W - pad.r} y={H - 6} fontSize="11" fill="var(--text-muted)" textAnchor="end">
          {fmtDate(tMax)}
        </text>
        <path key={d} className="draw-line" pathLength="1" d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null && <line x1={xAt(hover)} x2={xAt(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--grid)" strokeWidth="1" />}
        {/* value jumps: 8px dots with a 2px surface ring so they stand off the line */}
        {values.map((v, i) =>
          jumps[i] ? <circle key={i} data-jump={i} cx={xAt(i)} cy={y(v)} r="4" fill={color} stroke="rgb(var(--c-white))" strokeWidth="2" /> : null
        )}
        {/* endpoint + hovered point */}
        <circle cx={xAt(hover ?? times.length - 1)} cy={y(values[hover ?? values.length - 1])} r="6" fill={color} stroke="rgb(var(--c-white))" strokeWidth="2" />
      </svg>
      {hover !== null && (
        <div
          className="absolute top-0 px-2 py-1 rounded-md text-xs bg-black text-white pointer-events-none whitespace-nowrap"
          style={{ left: `clamp(0px, calc(${(xAt(hover) / W) * 100}% - 70px), calc(100% - 170px))` }}
        >
          <strong>{format(values[hover])}</strong>
          {hover > 0 && values[hover] !== values[hover - 1] && (
            <span className="ml-1">
              {values[hover] > values[hover - 1] ? "+" : "−"}
              {format(Math.abs(values[hover] - values[hover - 1]))}
            </span>
          )}{" "}
          <span className="opacity-70">{fmtDate(times[hover])}</span>
        </div>
      )}
    </div>
  );
};

export default HistoryChart;
