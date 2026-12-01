import React from "react";
import { calculatePlates, formatWeight } from "../lib/settings";
import { plateStyle } from "../lib/barbell";
import { useWorkout } from "../context/WorkoutContext";

// Light plates (white kg 5s) get dark labels; everything else white
const labelInk = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#111827" : "#ffffff";
};

/**
 * Side-on barbell: plates stack out from the collars, biggest first, the same
 * on both sides. Plate height follows its weight; each is labeled.
 */
const BarbellGraphic = ({ perSide, units, label }) => {
  const plates = perSide.flatMap(({ plate, count }) => Array.from({ length: count }, () => plate));
  const W = 420;
  const H = 150;
  const cy = H / 2;
  const collarIn = 150; // inner collar x on the left (mirrored on the right)
  const sleeveLen = 128;
  const maxH = 130;
  // Shrink plate thickness if a heavy load would run off the sleeve
  const thick = Math.min(18, (sleeveLen - 8) / Math.max(plates.length, 1));
  const gap = 1.5;

  const side = (dir) => {
    let x = dir < 0 ? collarIn - 8 : W - collarIn + 8;
    return plates.map((p, i) => {
      const { color, size } = plateStyle(p, units);
      const h = maxH * size;
      const w = thick;
      const left = dir < 0 ? x - w : x;
      x += dir * (w + gap);
      return (
        <g key={`${dir}-${i}`}>
          <rect x={left} y={cy - h / 2} width={w} height={h} rx={3} fill={color} stroke="rgb(0 0 0 / 0.35)" strokeWidth="1" />
          {w >= 11 && (
            <text
              x={left + w / 2}
              y={cy}
              fill={labelInk(color)}
              fontSize="9"
              fontWeight="700"
              textAnchor="middle"
              dominantBaseline="central"
              transform={`rotate(-90 ${left + w / 2} ${cy})`}
              style={{ fontFamily: "Inter, system-ui, sans-serif" }}
            >
              {p}
            </text>
          )}
        </g>
      );
    });
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-md mx-auto block" role="img" aria-label={label} data-testid="barbell-graphic">
      {/* sleeves */}
      <rect x={collarIn - sleeveLen - 8} y={cy - 7} width={sleeveLen + 8} height={14} rx={3} fill="#9aa4b5" />
      <rect x={W - collarIn} y={cy - 7} width={sleeveLen + 8} height={14} rx={3} fill="#9aa4b5" />
      {/* shaft with knurling */}
      <rect x={collarIn} y={cy - 4} width={W - collarIn * 2} height={8} fill="#7b8596" />
      <rect x={collarIn + 22} y={cy - 4} width={W - collarIn * 2 - 44} height={8} fill="url(#knurl)" opacity="0.6" />
      <defs>
        <pattern id="knurl" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="2" height="4" fill="#5b6475" />
        </pattern>
      </defs>
      {/* collars */}
      <rect x={collarIn - 8} y={cy - 12} width={8} height={24} rx={2} fill="#c3cad6" />
      <rect x={W - collarIn} y={cy - 12} width={8} height={24} rx={2} fill="#c3cad6" />
      {side(-1)}
      {side(1)}
    </svg>
  );
};

/** Plates-per-side breakdown for a barbell weight, with a picture of the loaded bar. */
const PlateCalculator = ({ weight }) => {
  const { settings } = useWorkout();
  const result = calculatePlates(weight, settings);
  if (!result) {
    return <p className="text-sm text-gray-dark">Below the bar ({formatWeight(settings.barWeight, settings)}) — use dumbbells or a lighter bar.</p>;
  }
  const units = settings?.units === "kg" ? "kg" : "lb";
  const summary = result.perSide.length ? result.perSide.map(({ plate, count }) => `${count} × ${plate}`).join(", ") : "no plates";
  return (
    <div className="text-left">
      <div className="rounded-xl bg-gray-light/60 border border-gray-light px-2 py-3 mb-4">
        <BarbellGraphic perSide={result.perSide} units={units} label={`${formatWeight(result.bar, settings)} bar with ${summary} on each side`} />
      </div>
      <p className="text-sm text-gray-dark mb-2">
        {formatWeight(result.bar, settings)} bar + per side:
      </p>
      {result.perSide.length === 0 ? (
        <p className="font-semibold">Just the bar</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {result.perSide.map(({ plate, count }) => (
            <span key={plate} className="px-3 py-1 rounded-md bg-gray-light font-mono text-sm flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ background: plateStyle(plate, units).color }} aria-hidden />
              {count} × {plate}
            </span>
          ))}
        </div>
      )}
      {result.remainder > 0 && (
        <p className="text-xs text-gray-dark mt-2">
          Closest with standard plates: {formatWeight(result.achieved, settings)} ({result.remainder} short)
        </p>
      )}
    </div>
  );
};

export default PlateCalculator;
