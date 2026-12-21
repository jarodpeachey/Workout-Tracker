import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { X, ArrowDown } from "lucide-react";
import { useWorkout } from "../../context/WorkoutContext";
import { TOURS } from "./tours";
import { getTodayLocalDate } from "../../utils/timezoneUtils";
import logo from "../../logo-2.png";

/*
 * Guided tours: a dimmed screen with a hole over the thing to tap, and a card
 * that says what to do. A step moves on when you tap the highlighted thing
 * (advance: "click"), when something has happened (until), or with Next.
 * Where you are is kept in localStorage, so changing tabs or reloading resumes it.
 *
 * Step: { id, title, body, route?, target?: selector | [selectors] (first found wins),
 *         advance?: "next" | "click" | "until", until?(h), canNext?(h), skipIf?(h),
 *         interactive? (default true: the highlighted thing can be used), brand? (logo on top),
 *         actions?: [{ label, to?: step id | "end", primary? }], nextLabel? }
 */

const STORE = "p1k-tour";
const PAD = 6;

const TourContext = createContext({ active: null, start: () => {}, stop: () => {} });
export const useTour = () => useContext(TourContext);

const readStore = () => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || "null");
    return v && TOURS[v.id] ? v : null;
  } catch {
    return null;
  }
};
const writeStore = (v) => {
  try {
    if (v) localStorage.setItem(STORE, JSON.stringify(v));
    else localStorage.removeItem(STORE);
  } catch {
    /* storage unavailable */
  }
};

// Test runs (jsdom) have no layout: any matching element counts there
const NO_LAYOUT = typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || "");

const findTarget = (target) => {
  if (NO_LAYOUT) {
    for (const sel of [].concat(target || [])) {
      try {
        const el = document.querySelector(sel);
        if (el) return el;
      } catch {
        /* bad selector */
      }
    }
    return null;
  }
  for (const sel of [].concat(target || [])) {
    let el = null;
    try {
      el = document.querySelector(sel);
    } catch {
      el = null;
    }
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
};

export const TourProvider = ({ children }) => {
  const { exercises, workouts, schedule, settings, updateSettings } = useWorkout();
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState(readStore); // { id, step: step id }
  const steps = state ? TOURS[state.id].steps : [];
  const index = state ? Math.max(0, steps.findIndex((s) => s.id === state.step)) : -1;
  const step = state ? steps[index] : null;

  // Helpers the steps' conditions read
  const data = useRef({});
  data.current = { exercises, workouts, schedule, settings, location };
  // How many exercises and workouts there were when the step began (h.atStart), so
  // "until you've added one" steps don't count what was already there
  const atStart = useRef({ exercises: exercises.length, workouts: workouts.length });
  const helpers = useCallback(() => {
    const d = data.current;
    return {
      ...d,
      atStart: atStart.current,
      exists: (sel) => !!findTarget(sel),
      hasExercise: (name) => (d.exercises || []).some((e) => e.name.trim().toLowerCase() === name.toLowerCase()),
    };
  }, []);

  const set = (next) => {
    atStart.current = { exercises: (data.current.exercises || []).length, workouts: (data.current.workouts || []).length };
    writeStore(next);
    setState(next);
  };

  const finish = useCallback(
    (id) => {
      set(null);
      const done = new Date().toISOString();
      const patch = { tours: { ...(data.current.settings?.tours || {}), [id]: done } };
      if (id === "setup" && !data.current.settings?.onboardedAt) patch.onboardedAt = done;
      updateSettings(patch, { silent: true });
    },
    [updateSettings]
  );

  const goTo = useCallback(
    (to) => {
      if (!state) return;
      const list = TOURS[state.id].steps;
      if (to === "end") return finish(state.id);
      let i = typeof to === "number" ? to : list.findIndex((s) => s.id === to);
      // Steps that don't apply (Bench Press already there...) are passed over
      const h = helpers();
      while (i >= 0 && i < list.length && list[i].skipIf?.(h)) i++;
      if (i < 0 || i >= list.length) return finish(state.id);
      set({ id: state.id, step: list[i].id });
    },
    [state, finish, helpers]
  );
  const next = useCallback(() => goTo(index + 1), [goTo, index]);

  const start = useCallback(
    (id, at = null) => {
      const list = TOURS[id]?.steps;
      if (!list) return;
      const h = helpers();
      let i = at ? Math.max(0, list.findIndex((s) => s.id === at)) : 0;
      while (i < list.length && list[i].skipIf?.(h)) i++;
      if (i >= list.length) return;
      set({ id, step: list[i].id });
    },
    [helpers]
  );
  const stop = useCallback(() => state && finish(state.id), [state, finish]);

  // A step that doesn't apply any more is passed over; its page opens on entry
  useEffect(() => {
    if (!step) return;
    if (step.skipIf?.(helpers())) {
      next();
      return;
    }
    if (step.route) {
      const [path, query = ""] = step.route.split("?");
      const here = location.pathname === path && (!query || location.search.includes(query));
      if (!here) navigate(step.route);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.id, state?.step]);

  // Follow the target (it moves when the page scrolls or a sheet opens) and watch "until"
  const [rect, setRect] = useState(null);
  const [spotRect, setSpotRect] = useState(null);
  const targetRef = useRef(null);
  const scrolledFor = useRef(null);
  const spotScrolledFor = useRef(null);
  useEffect(() => {
    if (!step) return undefined;
    let raf;
    let lastCheck = 0;
    const tick = (t) => {
      // target / spot / arrow can be functions of the app's state (the glow moves along as you go)
      const h = helpers();
      const resolve = (v) => (typeof v === "function" ? v(h) : v);
      const sel = resolve(step.target);
      const el = sel ? findTarget(sel) : null;
      targetRef.current = el;
      if (el) {
        if (scrolledFor.current !== `${step.id}|${sel}`) {
          scrolledFor.current = `${step.id}|${sel}`;
          el.scrollIntoView?.({ block: "center", behavior: "smooth" });
        }
        const r = el.getBoundingClientRect();
        setRect((old) => (old && old.top === r.top && old.left === r.left && old.width === r.width && old.height === r.height ? old : { top: r.top, left: r.left, width: r.width, height: r.height, bottom: r.bottom, right: r.right }));
      } else setRect((old) => (old ? null : old));
      // The thing to tap: step.spot gets a border and an arrow, step.arrow just the arrow
      const spotSel = resolve(step.spot) || resolve(step.arrow);
      const border = !!step.spot;
      const spot = spotSel ? findTarget(spotSel) : null;
      if (spot) {
        const s = spot.getBoundingClientRect();
        if (spotScrolledFor.current !== `${step.id}|${spotSel}`) {
          spotScrolledFor.current = `${step.id}|${spotSel}`;
          if (!spot.closest(".tour-dock")) spot.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
        }
        setSpotRect((old) => (old && old.border === border && old.top === s.top && old.left === s.left && old.width === s.width && old.height === s.height ? old : { border, top: s.top, left: s.left, width: s.width, height: s.height }));
      } else setSpotRect((old) => (old ? null : old));
      if (step.until && t - lastCheck > 250) {
        lastCheck = t;
        if (step.until(h)) {
          next();
          return;
        }
      }
      raf = schedule(tick);
    };
    // Every frame in the browser; a timer where there's no layout (tests)
    const schedule = NO_LAYOUT ? (fn) => setTimeout(() => fn(performance.now()), 50) : requestAnimationFrame;
    const cancel = NO_LAYOUT ? clearTimeout : cancelAnimationFrame;
    raf = schedule(tick);
    return () => cancel(raf);
  }, [step, next, helpers]);

  // "click" steps move on once you tap the highlighted thing (after the app handles the tap)
  useEffect(() => {
    if (!step || step.advance !== "click") return undefined;
    const onClick = (e) => {
      const sel = typeof step.target === "function" ? step.target(helpers()) : step.target;
      const el = sel ? findTarget(sel) : null; // fresh: the last frame may still hold the previous step's target
      if (el && el.contains(e.target)) setTimeout(next, 0);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [step, next, helpers]);

  const value = useMemo(() => ({ active: state, start, stop }), [state, start, stop]);

  return (
    <TourContext.Provider value={value}>
      {children}
      {step && createPortal(<TourLayer step={step} index={index} total={steps.length} rect={rect} spotRect={spotRect} helpers={helpers} onNext={next} onGo={goTo} onSkip={stop} />, document.body)}
    </TourContext.Provider>
  );
};

// The guide docks to the bottom of the screen, full width. It reserves its own
// height (--tour-dock, see index.css), so the page, the bottom nav and any open
// sheet sit above it and scroll as usual instead of hiding behind it.
const TourLayer = ({ step, index, total, rect, spotRect, helpers, onNext, onGo, onSkip }) => {
  const dockRef = useRef(null);
  const [, force] = useState(0);
  useLayoutEffect(() => {
    const el = dockRef.current;
    const root = document.documentElement;
    const apply = () => root.style.setProperty("--tour-dock", `${el.offsetHeight}px`);
    apply();
    root.setAttribute("data-tour-dock", "");
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(apply) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.removeAttribute("data-tour-dock");
      root.style.removeProperty("--tour-dock");
    };
  }, []);
  // Re-check "canNext" while the step is on screen
  useEffect(() => {
    if (!step.canNext) return undefined;
    const t = setInterval(() => force((n) => n + 1), 400);
    return () => clearInterval(t);
  }, [step]);

  const hole = rect ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 } : null;
  const advance = step.advance || (step.until ? "until" : "next");
  const canNext = step.canNext ? step.canNext(helpers()) : true;
  const showNext = !step.actions && advance === "next";
  const hint = !canNext && step.waitHint ? step.waitHint : advance !== "next" && !step.actions ? step.hint || (advance === "click" ? "Tap the highlighted button." : "Do it in the highlighted area to continue.") : null;
  const dim = "rgb(0 0 0 / 0.55)";
  const block = { position: "fixed", background: dim, pointerEvents: "auto" };

  return (
    <div className="tour-layer" style={{ position: "fixed", inset: 0, zIndex: 300, pointerEvents: "none" }} data-tour-step={step.id}>
      {hole && (
        <>
          {/* Dim everything but the hole; the dimmed parts can't be tapped */}
          <div style={{ ...block, top: 0, left: 0, right: 0, height: Math.max(0, hole.top) }} />
          <div style={{ ...block, top: hole.top + hole.height, left: 0, right: 0, bottom: 0 }} />
          <div style={{ ...block, top: hole.top, left: 0, width: Math.max(0, hole.left), height: hole.height }} />
          <div style={{ ...block, top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height }} />
          <div
            aria-hidden
            style={{
              position: "fixed",
              ...hole,
              borderRadius: "var(--radius-card)",
              boxShadow: "0 0 0 2px rgb(var(--c-primary)), 0 0 0 6px rgb(var(--c-primary) / 0.35)",
              pointerEvents: step.interactive === false ? "auto" : "none",
              transition: "all 160ms ease",
            }}
          />
        </>
      )}
      {!hole && step.center && <div style={{ ...block, inset: 0 }} />}
      {/* The one thing to tap inside the highlighted area: a border and an arrow */}
      {spotRect && (
        <>
          {spotRect.border && <div aria-hidden className="tour-spot" style={{ position: "fixed", top: spotRect.top - 2, left: spotRect.left - 4, width: spotRect.width + 8, height: spotRect.height + 4 }} />}
          <ArrowDown aria-hidden className="tour-arrow w-6 h-6 text-primary" style={{ position: "fixed", zIndex: 1, top: spotRect.top - 30, left: spotRect.left + spotRect.width / 2 - 12 }} />
        </>
      )}
      <div ref={dockRef} role="dialog" aria-label="Setup guide" aria-live="polite" className="tour-dock fixed inset-x-0 bottom-0 bg-white border-t border-gray" style={{ pointerEvents: "auto", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="max-w-2xl mx-auto px-4 pt-3 pb-3" style={{ paddingLeft: "max(1rem, var(--safe-x))", paddingRight: "max(1rem, var(--safe-x))" }}>
          <div className="flex items-center gap-3">
            {step.brand ? <img src={logo} alt="Project 1,000" className="h-5 logo-tint" /> : <p className="subheading whitespace-nowrap">{step.section ? `${step.section} · ` : ""}{index + 1}/{total}</p>}
            {/* Progress: one segment per step, filled in the brand gradient */}
            <div className="flex gap-1 flex-1" aria-hidden>
              {Array.from({ length: total }, (_, i) => (
                <span key={i} className="h-1 flex-1 rounded-full bg-gray-light" style={i <= index ? { background: "var(--brand-gradient)" } : undefined} />
              ))}
            </div>
            <button type="button" onClick={onSkip} aria-label="Close guide" className="p-1 -mr-1 rounded-btn hover:bg-gray-light text-gray-dark">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div key={step.id} className="rise-in">
            <h3 className="text-base leading-snug mt-2">{step.title}</h3>
            {step.body && <p className="text-sm text-gray-dark mt-0.5">{step.body}</p>}
          </div>
          <div className="flex items-center justify-between gap-3 mt-2.5">
            {hint ? <p className="text-xs text-primary font-semibold">{hint}</p> : (
              <button type="button" onClick={onSkip} className="text-sm text-gray-dark hover:text-black hover:underline">
                {step.skipLabel || "Skip tour"}
              </button>
            )}
            <div className="flex gap-2 shrink-0">
              {step.actions?.map((a) => (
                <button key={a.label} type="button" onClick={() => (a.to ? onGo(a.to) : onNext())} className={`btn btn-sm ${a.primary ? "" : "btn-secondary"}`}>
                  {a.label}
                </button>
              ))}
              {showNext && (
                <button type="button" onClick={onNext} disabled={!canNext} data-tour="tour-next" className="btn btn-sm disabled:opacity-40 disabled:cursor-not-allowed">
                  {step.nextLabel || "Next"}
                </button>
              )}
              {!showNext && !step.actions && advance !== "next" && step.optional && (
                <button type="button" onClick={onNext} className="btn btn-sm btn-secondary">
                  Skip step
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/** Which setup steps the account has actually done. */
export const useSetupProgress = () => {
  const { exercises, workouts, schedule, profileData } = useWorkout();
  const today = getTodayLocalDate(profileData?.timezone);
  return {
    exercises: exercises.length > 0,
    workout: workouts.length > 0,
    schedule: Object.values(schedule).some((r) => r?.workout_id && (r.date || r.id) >= today),
  };
};
