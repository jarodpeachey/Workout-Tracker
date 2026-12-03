import React, { useMemo, useState } from "react";
import { CATEGORIES, SUBCATEGORIES } from "../lib/exerciseLibrary";
import { SET_RANGES } from "../lib/stats";

/**
 * Completed sets per muscle group, as a donut + ranked list.
 * Each group has one color (fixed slot order, never rank, so a range change never
 * repaints a group). Inside a group, its muscles share that color and differ by
 * texture: solid, stripes, dots (and a lighter fill for "general", e.g. calf
 * raises in Legs). The list carries names, counts and shares, so neither color
 * nor texture is ever the only cue.
 */
const ORDER = [...CATEGORIES, "Other"];
const colorOf = (cat) => {
  const i = CATEGORIES.indexOf(cat);
  return i >= 0 ? `var(--cat-${i + 1})` : "var(--cat-other)";
};
const TEXTURES = ["solid", "stripes", "dots"];
const textureOf = (cat, muscle) => (muscle === "" ? "general" : TEXTURES[(SUBCATEGORIES[cat] || []).indexOf(muscle)] || "solid");
const slug = (s) => String(s || "general").toLowerCase().replace(/[^a-z0-9]+/g, "-");
const fillOf = (cat, muscle) => {
  const t = textureOf(cat, muscle);
  return t === "solid" ? colorOf(cat) : `url(#tex-${slug(cat)}-${t})`;
};

/** Pattern defs for each group color: stripes, dots, and the lighter "general" fill. */
const Textures = ({ cats }) => (
  <defs>
    {cats.map((cat) => {
      const c = colorOf(cat);
      const id = slug(cat);
      return (
        <React.Fragment key={cat}>
          <pattern id={`tex-${id}-stripes`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill={c} />
            <rect width="1.6" height="5" fill="rgb(var(--c-white))" opacity="0.55" />
          </pattern>
          <pattern id={`tex-${id}-dots`} width="5" height="5" patternUnits="userSpaceOnUse">
            <rect width="5" height="5" fill={c} />
            <circle cx="2.5" cy="2.5" r="1.2" fill="rgb(var(--c-white))" opacity="0.6" />
          </pattern>
          <pattern id={`tex-${id}-general`} width="5" height="5" patternUnits="userSpaceOnUse">
            <rect width="5" height="5" fill={c} opacity="0.45" />
          </pattern>
        </React.Fragment>
      );
    })}
  </defs>
);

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
const round = (n) => Math.round(n);

/** A group's muscles, in fixed order, with "general" last. */
const musclesIn = (data, cat) => {
  const by = data.muscles?.[cat] || {};
  const order = [...(SUBCATEGORIES[cat] || []), ""];
  return order.filter((m) => by[m] > 0).map((m) => ({ muscle: m, n: by[m] }));
};

const Swatch = ({ cat, muscle }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0 rounded-sm overflow-hidden">
    <rect width="12" height="12" fill={muscle === undefined ? colorOf(cat) : fillOf(cat, muscle)} />
  </svg>
);

const CategorySetsChart = ({ data, range, onRange, includeWarmups, onIncludeWarmups }) => {
  const [hover, setHover] = useState(null); // { cat, muscle? }
  const { counts, total, workouts, estimated } = data;

  // Donut slices in fixed group order; list ranked largest first
  const slices = useMemo(() => ORDER.filter((c) => counts[c]).map((c) => ({ cat: c, n: counts[c], subs: musclesIn(data, c) })), [counts, data]);
  const ranked = useMemo(() => [...slices].sort((a, b) => b.n - a.n || ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat)), [slices]);
  const max = ranked[0]?.n || 1;
  const rangeLabel = SET_RANGES.find(([k]) => k === range)?.[3];

  const S = 180;
  const C = S / 2;
  const R1 = 84;
  const R0 = 58;
  // Arcs: one per muscle inside each group (or one per group without muscles)
  let angle = 0;
  const arcs = [];
  for (const s of slices) {
    const parts = s.subs.length > 1 || (s.subs.length === 1 && s.subs[0].muscle !== "") ? s.subs : [{ muscle: undefined, n: s.n }];
    for (const part of parts) {
      const a0 = angle;
      angle += (part.n / total) * Math.PI * 2;
      arcs.push({ cat: s.cat, muscle: part.muscle, n: part.n, a0, a1: angle });
    }
  }
  const isOn = (cat, muscle) => !hover || (hover.cat === cat && (hover.muscle === undefined || hover.muscle === muscle));
  const focusLabel = (() => {
    if (!hover) return null;
    const s = slices.find((x) => x.cat === hover.cat);
    if (!s) return null;
    if (hover.muscle === undefined) return { n: s.n, label: `${s.cat} · ${pct(s.n, total)}%` };
    const part = s.subs.find((p) => p.muscle === hover.muscle);
    return part ? { n: round(part.n), label: `${hover.muscle || `${s.cat} (general)`} · ${pct(part.n, total)}%` } : null;
  })();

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
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="relative shrink-0" style={{ width: S, height: S }} onMouseLeave={() => setHover(null)}>
            <svg viewBox={`0 0 ${S} ${S}`} className="w-full h-full" role="img" aria-label={`${total} sets: ${ranked.map((s) => `${s.cat} ${s.n}`).join(", ")}`}>
              <Textures cats={slices.map((s) => s.cat)} />
              {arcs.length === 1 ? (
                <circle cx={C} cy={C} r={(R0 + R1) / 2} fill="none" stroke={arcs[0].muscle === undefined ? colorOf(arcs[0].cat) : fillOf(arcs[0].cat, arcs[0].muscle)} strokeWidth={R1 - R0} />
              ) : (
                arcs.map((a) => (
                  <path
                    key={`${a.cat}-${a.muscle ?? "all"}`}
                    d={sector(C, C, R0, R1, a.a0, a.a1)}
                    fill={a.muscle === undefined ? colorOf(a.cat) : fillOf(a.cat, a.muscle)}
                    // 2px surface gap between slices
                    stroke="rgb(var(--c-white))"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    opacity={isOn(a.cat, a.muscle) ? 1 : 0.3}
                    style={{ transition: "opacity 120ms" }}
                    onMouseEnter={() => setHover({ cat: a.cat, muscle: a.muscle })}
                    data-category={a.cat}
                    data-muscle={a.muscle ?? undefined}
                  />
                ))
              )}
            </svg>
            {/* Center readout doubles as the hover tooltip */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-8" aria-live="polite">
              <span className="text-2xl font-semibold tabular-nums leading-none">{focusLabel ? focusLabel.n : total}</span>
              <span className="text-[11px] text-gray-dark mt-1 leading-tight">{focusLabel ? focusLabel.label : "sets"}</span>
            </div>
          </div>

          <ol className="flex-1 w-full space-y-1.5" aria-label="Sets by muscle group">
            {ranked.map((s) => {
              const hasSubs = s.subs.some((p) => p.muscle !== "") ;
              return (
                <li key={s.cat}>
                  <div
                    onMouseEnter={() => setHover({ cat: s.cat })}
                    onMouseLeave={() => setHover(null)}
                    className={`grid grid-cols-[auto_6.5rem_1fr_auto] items-center gap-2 text-sm rounded px-1 py-0.5 ${hover?.cat === s.cat && hover.muscle === undefined ? "bg-gray-light" : ""}`}
                    aria-label={`${s.cat}: ${s.n} sets, ${pct(s.n, total)}%`}
                    data-group-row={s.cat}
                  >
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ background: colorOf(s.cat) }} aria-hidden />
                    <span className="truncate font-medium">{s.cat}</span>
                    <span className="h-1.5 rounded-full bg-gray-light overflow-hidden" aria-hidden>
                      <span className="block h-full rounded-full" style={{ width: `${(s.n / max) * 100}%`, background: colorOf(s.cat) }} />
                    </span>
                    <span className="tabular-nums text-right whitespace-nowrap">
                      <strong>{s.n}</strong> <span className="text-gray-dark text-xs w-11 inline-block">{pct(s.n, total)}%</span>
                    </span>
                  </div>
                  {hasSubs && (
                    <ul className="mt-0.5 mb-1 space-y-0.5" aria-label={`${s.cat} by muscle`}>
                      {s.subs.map((p) => (
                        <li
                          key={p.muscle || "general"}
                          onMouseEnter={() => setHover({ cat: s.cat, muscle: p.muscle })}
                          onMouseLeave={() => setHover(null)}
                          className={`grid grid-cols-[auto_1fr_auto] items-center gap-2 text-xs rounded pl-5 pr-1 py-0.5 text-gray-dark ${hover?.cat === s.cat && hover.muscle === p.muscle ? "bg-gray-light" : ""}`}
                          aria-label={`${p.muscle || `${s.cat} (general)`}: ${round(p.n)} sets, ${pct(p.n, s.n)}% of ${s.cat}`}
                          data-muscle-row={p.muscle || "general"}
                        >
                          <Swatch cat={s.cat} muscle={p.muscle} />
                          <span className="truncate">{p.muscle || "General"}</span>
                          <span className="tabular-nums text-right whitespace-nowrap">
                            {round(p.n)} <span className="w-11 inline-block">{pct(p.n, s.n)}%</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {total > 0 && (
        <p className="text-xs text-gray-dark mt-4">
          {workouts} workout{workouts === 1 ? "" : "s"}
          {estimated > 0 ? ` · ${estimated === workouts ? "all" : estimated} counted from the workout plan (finished before set-by-set saving)` : ""}
          {slices.some((s) => s.subs.some((p) => p.muscle)) ? " · A set that works several muscles is shared between them." : ""}
        </p>
      )}
    </section>
  );
};

export default CategorySetsChart;
