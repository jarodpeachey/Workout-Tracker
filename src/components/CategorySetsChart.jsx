import React, { useMemo, useState } from "react";
import { CATEGORIES } from "../lib/exerciseLibrary";
import { SET_RANGES } from "../lib/stats";

/**
 * Completed sets per exercise category, as a donut + ranked list.
 * Colors follow the category (fixed slot order, never rank) so a range change
 * never repaints a category. The list carries names, counts and shares, so
 * color is never the only cue (some light-mode slots are under 3:1).
 */
const ORDER = [...CATEGORIES, "Other"];
const colorOf = (cat) => {
  const i = CATEGORIES.indexOf(cat);
  return i >= 0 ? `var(--cat-${i + 1})` : "var(--cat-other)";
};

// Annular sector from angle a0 to a1 (radians, 0 = 12 o'clock, clockwise)
const sector = (cx, cy, r0, r1, a0, a1) => {
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(r1, a0);
  const [x1, y1] = p(r1, a1);
  const [x2, y2] = p(r0, a1);
  const [x3, y3] = p(r0, a0);
  return `M${x0} ${y0} A${r1} ${r1} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 ${large} 0 ${x3} ${y3} Z`;
};

const pct = (n, total) => (total ? Math.round((n / total) * 1000) / 10 : 0);

const CategorySetsChart = ({ data, range, onRange, includeWarmups, onIncludeWarmups }) => {
  const [hover, setHover] = useState(null);
  const { counts, total, workouts, estimated } = data;

  // Donut slices in fixed category order; list ranked largest first
  const slices = useMemo(() => ORDER.filter((c) => counts[c]).map((c) => ({ cat: c, n: counts[c] })), [counts]);
  const ranked = useMemo(() => [...slices].sort((a, b) => b.n - a.n || ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat)), [slices]);
  const max = ranked[0]?.n || 1;
  const rangeLabel = SET_RANGES.find(([k]) => k === range)?.[3];

  const S = 180;
  const C = S / 2;
  const R1 = 84;
  const R0 = 58;
  let angle = 0;
  const arcs = slices.map((s) => {
    const a0 = angle;
    angle += (s.n / total) * Math.PI * 2;
    return { ...s, a0, a1: angle };
  });
  const focus = hover ? slices.find((s) => s.cat === hover) : null;

  return (
    <section className="card" aria-labelledby="sets-by-cat">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
        <div>
          <h3 id="sets-by-cat">Sets by muscle group</h3>
          <p className="text-sm text-gray-dark">Completed sets in finished workouts · {rangeLabel}</p>
        </div>
        <div className="flex rounded-md border border-gray bg-white p-1" role="radiogroup" aria-label="Time range">
          {SET_RANGES.map(([key, label]) => (
            <button
              key={key}
              role="radio"
              aria-checked={range === key}
              onClick={() => onRange(key)}
              className={`px-3 py-1 text-sm rounded ${range === key ? "text-on-accent font-semibold" : "text-gray-dark hover:text-black"}`}
              style={range === key ? { background: "var(--brand-gradient)" } : undefined}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm text-gray-dark cursor-pointer w-fit mb-4">
        <input type="checkbox" checked={includeWarmups} onChange={(e) => onIncludeWarmups(e.target.checked)} className="w-4 h-4" />
        Include warm-up sets
      </label>

      {total === 0 ? (
        <p className="text-sm text-gray-dark py-6 text-center">No completed sets {range === "all" ? "yet" : "in this range"}. Finish a workout and it shows up here.</p>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative shrink-0" style={{ width: S, height: S }} onMouseLeave={() => setHover(null)}>
            <svg viewBox={`0 0 ${S} ${S}`} className="w-full h-full" role="img" aria-label={`${total} sets: ${ranked.map((s) => `${s.cat} ${s.n}`).join(", ")}`}>
              {arcs.length === 1 ? (
                <circle cx={C} cy={C} r={(R0 + R1) / 2} fill="none" stroke={colorOf(arcs[0].cat)} strokeWidth={R1 - R0} />
              ) : (
                arcs.map((a) => (
                  <path
                    key={a.cat}
                    d={sector(C, C, R0, R1, a.a0, a.a1)}
                    fill={colorOf(a.cat)}
                    // 2px surface gap between slices
                    stroke="rgb(var(--c-white))"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    opacity={hover && hover !== a.cat ? 0.35 : 1}
                    style={{ transition: "opacity 120ms" }}
                    onMouseEnter={() => setHover(a.cat)}
                    data-category={a.cat}
                  />
                ))
              )}
            </svg>
            {/* Center readout doubles as the hover tooltip */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center" aria-live="polite">
              <span className="text-2xl font-semibold tabular-nums leading-none">{focus ? focus.n : total}</span>
              <span className="text-[11px] text-gray-dark mt-1">{focus ? `${focus.cat} · ${pct(focus.n, total)}%` : "sets"}</span>
            </div>
          </div>

          <ol className="flex-1 w-full space-y-1.5" aria-label="Sets by muscle group">
            {ranked.map((s) => (
              <li
                key={s.cat}
                onMouseEnter={() => setHover(s.cat)}
                onMouseLeave={() => setHover(null)}
                className={`grid grid-cols-[auto_6.5rem_1fr_auto] items-center gap-2 text-sm rounded px-1 py-0.5 ${hover === s.cat ? "bg-gray-light" : ""}`}
                aria-label={`${s.cat}: ${s.n} sets, ${pct(s.n, total)}%`}
              >
                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: colorOf(s.cat) }} aria-hidden />
                <span className="truncate">{s.cat}</span>
                <span className="h-1.5 rounded-full bg-gray-light overflow-hidden" aria-hidden>
                  <span className="block h-full rounded-full" style={{ width: `${(s.n / max) * 100}%`, background: colorOf(s.cat) }} />
                </span>
                <span className="tabular-nums text-right whitespace-nowrap">
                  <strong>{s.n}</strong> <span className="text-gray-dark text-xs w-11 inline-block">{pct(s.n, total)}%</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {total > 0 && (
        <p className="text-xs text-gray-dark mt-4">
          {workouts} workout{workouts === 1 ? "" : "s"}
          {estimated > 0 ? ` · ${estimated === workouts ? "all" : estimated} counted from the workout plan (finished before set-by-set saving)` : ""}
        </p>
      )}
    </section>
  );
};

export default CategorySetsChart;
