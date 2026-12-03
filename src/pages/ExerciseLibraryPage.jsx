import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, X, Trophy, Plus, Sparkles, Weight, Timer, ArrowRight, Play } from "lucide-react";
import logo from "../logo-2.png";
import { CATEGORIES, EXERCISE_LIBRARY, searchLibrary } from "../lib/exerciseLibrary";
import { BUILT_IN_FORMATS } from "../lib/formats";
import { guessBarbell } from "../lib/barbell";
import { usePageMeta } from "../lib/seo";

/*
 * Every exercise built into the app, by muscle group, plus a note on custom
 * exercises. Public (and linked from the landing page) so people can check
 * their lifts are covered; signed-in users reach it from the Exercises page.
 */
const FORMAT_NAME = Object.fromEntries(BUILT_IN_FORMATS.map((f) => [f.id, f.name]));
const REST_LABEL = { light: "Light rest", medium: "Medium rest", heavy: "Heavy rest" };
const EQUIPMENT = [...new Set(EXERCISE_LIBRARY.map((x) => x.equipment))].sort();

const Chip = ({ on, onClick, children, count }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={on}
    className={`shrink-0 rounded-full border px-3 py-1.5 text-sm whitespace-nowrap transition ${on ? "chip-active font-semibold" : "border-gray text-gray-dark hover:text-black hover:bg-gray-light"}`}
  >
    {children}
    {count !== undefined && <span className="ml-1.5 opacity-70 tabular-nums">{count}</span>}
  </button>
);

const ExerciseTile = ({ item }) => {
  const barbell = guessBarbell(item.name);
  return (
    <li className="card p-4 flex flex-col gap-2" data-exercise={item.key}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="leading-tight">{item.name}</h4>
        {item.big3 && (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-[11px] font-semibold px-2 py-0.5">
            <Trophy className="w-3 h-3" aria-hidden /> Big 3
          </span>
        )}
      </div>
      {item.muscles?.length > 0 && <p className="text-xs text-primary -mt-1" data-muscles>{item.muscles.join(" · ")}</p>}
      <div className="flex flex-wrap gap-1.5 text-xs">
        <span className="rounded bg-gray-light px-2 py-0.5">{item.equipment}</span>
        <span className="rounded bg-gray-light px-2 py-0.5 inline-flex items-center gap-1">
          <Timer className="w-3 h-3" aria-hidden /> {REST_LABEL[item.rest] || "Light rest"}
        </span>
        {barbell && (
          <span className="rounded bg-gray-light px-2 py-0.5 inline-flex items-center gap-1">
            <Weight className="w-3 h-3" aria-hidden /> Plate loading
          </span>
        )}
      </div>
      <p className="text-xs text-gray-dark mt-auto">Starts as {FORMAT_NAME[item.format] || "Reverse Pyramid"}</p>
    </li>
  );
};

const ExerciseLibraryPage = ({ inApp = false }) => {
  usePageMeta({
    title: "Exercise library",
    description: `All ${EXERCISE_LIBRARY.length} exercises built into Project 1,000, by muscle group: barbell, dumbbell, cable, machine and bodyweight. Plus add any custom exercise of your own.`,
  });
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(null);
  const [equipment, setEquipment] = useState(null);

  const results = useMemo(() => searchLibrary(query, category).filter((x) => !equipment || x.equipment === equipment), [query, category, equipment]);
  const grouped = useMemo(() => {
    // With a search, keep relevance order in one list; otherwise group by muscle
    if (query.trim()) return [["Results", results]];
    return CATEGORIES.map((c) => [c, results.filter((x) => x.category === c)]).filter(([, list]) => list.length);
  }, [results, query]);
  const countFor = (c) => EXERCISE_LIBRARY.filter((x) => x.category === c && (!equipment || x.equipment === equipment)).length;

  const content = (
    <>
      <div className={inApp ? "mb-6" : "text-center mb-8"}>
        {!inApp && <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-primary font-semibold mb-3">{EXERCISE_LIBRARY.length} built in · plus your own</p>}
        {inApp ? (
          <h2>Exercise library</h2>
        ) : (
          <h1 className="text-4xl md:text-5xl font-bold">
            The <span className="text-gradient">exercise library</span>
          </h1>
        )}
        <p className={`mt-2 text-gray-dark ${inApp ? "" : "text-lg max-w-2xl mx-auto"}`}>
          Every exercise comes with a sensible starting format and rest time, so your sets are calculated from day one. Don't see yours? Add it as a custom exercise.
        </p>
      </div>

      {/* Custom exercises */}
      <section className="rounded-xl p-[1.5px] mb-8" style={{ background: "var(--brand-gradient)" }} aria-labelledby="custom-ex">
        <div className="rounded-[11px] bg-white p-5 sm:p-6 flex flex-col sm:flex-row gap-4 sm:items-center">
          <span className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center bg-primary/10 border border-primary/25">
            <Sparkles className="w-5 h-5 text-primary" aria-hidden />
          </span>
          <div className="flex-1">
            <h3 id="custom-ex">Custom exercises</h3>
            <p className="text-sm text-gray-dark mt-1">
              Anything not on this list (a machine at your gym, a variation you love) can be added by name. Pick its muscle group, format and rest, and mark it as a barbell lift if it is. It then works exactly like a built-in: sets calculated from your maxes, plate loading, charts and progress.
            </p>
          </div>
          {inApp ? (
            <Link to="/exercises" className="btn btn-sm shrink-0 inline-flex items-center gap-2">
              <Plus className="w-4 h-4" /> Add an exercise
            </Link>
          ) : (
            <button onClick={() => navigate("/login?mode=signup")} className="btn btn-sm shrink-0 inline-flex items-center gap-2">
              Start free <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* Filters */}
      <div className="space-y-3 mb-6">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-dark pointer-events-none" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Search exercises — e.g. incline, curl, RDL"
            aria-label="Search exercises"
            className="w-full pl-9 pr-9"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-gray-light text-gray-dark">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap" role="group" aria-label="Muscle group">
          <Chip on={!category} onClick={() => setCategory(null)}>
            All
          </Chip>
          {CATEGORIES.map((c) => (
            <Chip key={c} on={category === c} onClick={() => setCategory(category === c ? null : c)} count={countFor(c)}>
              {c}
            </Chip>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap" role="group" aria-label="Equipment">
          <Chip on={!equipment} onClick={() => setEquipment(null)}>
            Any equipment
          </Chip>
          {EQUIPMENT.map((q) => (
            <Chip key={q} on={equipment === q} onClick={() => setEquipment(equipment === q ? null : q)}>
              {q}
            </Chip>
          ))}
        </div>
        <p className="text-sm text-gray-dark" role="status" aria-live="polite">
          {results.length} exercise{results.length === 1 ? "" : "s"}
        </p>
      </div>

      {results.length === 0 ? (
        <p className="card text-center text-gray-dark py-8">
          Nothing built in matches. You can still add it as a custom exercise.
        </p>
      ) : (
        <div className="space-y-8">
          {grouped.map(([group, list]) => (
            <section key={group} aria-labelledby={`lib-${group}`}>
              <h3 id={`lib-${group}`} className="mb-3 flex items-baseline gap-2">
                {group} <span className="text-sm font-normal text-gray-dark">{list.length}</span>
              </h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {list.map((item) => (
                  <ExerciseTile key={item.key} item={item} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );

  if (inApp) return <div className="max-w-5xl mx-auto p-4 pt-6">{content}</div>;

  return (
    <div className="min-h-screen text-black" style={{ backgroundColor: "var(--page-bg)", backgroundImage: "var(--page-glow)", backgroundAttachment: "fixed" }}>
      <header className="sticky top-0 z-40 h-16 safe-header bg-white/70 backdrop-blur-md border-b border-gray/70">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between px-5">
          <button onClick={() => navigate("/")} aria-label="Project 1,000 home">
            <img src={logo} alt="Project 1,000" className="h-10 logo-tint" />
          </button>
          <div className="flex items-center gap-2">
            <button onClick={() => navigate("/demo")} className="btn btn-sm btn-secondary hidden sm:inline-flex items-center gap-2">
              <Play className="w-4 h-4" /> Try the demo
            </button>
            <button onClick={() => navigate("/login?mode=signup")} className="btn btn-sm">
              Sign up free
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12">{content}</main>
    </div>
  );
};

export default ExerciseLibraryPage;
