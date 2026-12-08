import React, { useEffect, useMemo, useRef, useState } from "react";
import { X, Check, Undo2, Scale, Clock, Pencil, Weight, ChevronDown, ChevronUp, LocateFixed } from "lucide-react";
import { SET_KINDS, oneRMTestConfig } from "../lib/formats";
import { formatWeight } from "../lib/settings";
import { keepScreenOn } from "../lib/native";
import { estimateSecondsForItems, formatDuration } from "../lib/stats";
import { setLabel } from "../lib/cycles";

const prefersReducedMotion = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/** "220 lbs × 3", "Bodyweight × 3 sets to failure", … */
export const setText = (set, { weight, basis, settings }) => {
  const w = weight ?? set.weight;
  const load = w !== null && w !== undefined ? formatWeight(w, settings) : basis?.key === "none" ? "Bodyweight" : "—";
  const reps = set.reps !== null && set.reps !== undefined && set.reps !== "" ? `× ${set.reps}` : set.notes ? `· ${set.notes}` : "";
  return `${load} ${reps}`.trim();
};

/**
 * Full-screen "now playing" workout view, styled like synced lyrics:
 * the current exercise is the song, its sets are the lines. Done lines fade and
 * scroll up, the active line is large and centered, upcoming lines wait below.
 */
const LiveWorkout = ({
  workoutName,
  items,
  completedSets,
  locked,
  settings,
  onToggle,
  onClose,
  onUpdateWeight,
  onEditExercise,
  onShowPlates,
  isBarbell = () => false,
  attemptWeight,
  prIncrements,
  onChoosePr,
  tested,
  onSaveTest,
  awaitingNextAttempt = () => false,
  onAddAttempt,
  resting = false,
  onFinish,
}) => {
  // Keep the screen on for the whole live workout (app + supporting browsers)
  useEffect(() => keepScreenOn(), []);
  const lineRefs = useRef({});
  const scrollRef = useRef(null);
  // The line the view is "on". It only advances once rest is over, so the
  // scroll to the next set plays in view instead of behind the rest timer.
  const [shownKey, setShownKey] = useState(null);
  // Finished exercises fold to one line; tapping one opens it (until "Jump to current set")
  const [opened, setOpened] = useState(() => new Set());
  const [away, setAway] = useState(false); // scrolled away from the current set
  const [scrollTo, setScrollTo] = useState(null); // exercise id to bring into view after opening
  const exRefs = useRef({});

  // Flatten every set in workout order; skip leftover test sets once a new 1RM is saved
  const lines = useMemo(
    () =>
      items.flatMap((it) =>
        it.plan.map((set, i) => ({
          it,
          set,
          i,
          key: `${it.exercise.id}-${i}`,
          skip: it.source === "test" && tested[it.exercise.id] !== undefined && !completedSets[`${it.exercise.id}-${i}`],
        })),
      ),
    [items, tested, completedSets],
  );
  const active = lines.find((l) => !completedSets[l.key] && !l.skip) || null;
  const lastDone = [...lines].reverse().find((l) => completedSets[l.key]);

  // Advance the view to the next set only when not resting
  useEffect(() => {
    if (!resting || shownKey === null) setShownKey(active?.key ?? lastDone?.key ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.key, resting]);

  const focus = lines.find((l) => l.key === shownKey) || active || lastDone || null;
  const current = focus?.it || items[items.length - 1];
  const doneCount = lines.filter((l) => completedSets[l.key]).length;
  const secondsLeft = estimateSecondsForItems(items, settings, (exId, i) => !!completedSets[`${exId}-${i}`]);
  const exIndex = current ? items.indexOf(current) : 0;

  // Keep the focused line centered, like lyrics: when rest ends the list
  // glides up from the set just finished to the next one
  useEffect(() => {
    const el = focus ? lineRefs.current[focus.key] : null;
    if (el?.scrollIntoView)
      el.scrollIntoView({
        block: "center",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
  }, [focus?.key]);

  // Opening a finished exercise brings it into view
  useEffect(() => {
    if (!scrollTo) return;
    const el = exRefs.current[scrollTo];
    if (el?.scrollIntoView)
      el.scrollIntoView({
        block: "start",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    setScrollTo(null);
  }, [scrollTo]);

  // Is the current set out of view? (shows "Jump to current set")
  const checkAway = () => {
    const el = focus ? lineRefs.current[focus.key] : null;
    const box = scrollRef.current;
    if (!el?.getBoundingClientRect || !box) return;
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (!b.height) return;
    setAway(a.bottom < b.top + b.height * 0.12 || a.top > b.bottom - b.height * 0.2);
  };
  const openExercise = (id) => {
    setOpened((o) => new Set(o).add(id));
    setScrollTo(id);
  };
  const closeExercise = (id) =>
    setOpened((o) => {
      const n = new Set(o);
      n.delete(id);
      return n;
    });
  const jumpToCurrent = () => {
    setOpened(new Set());
    setAway(false);
    const el = focus ? lineRefs.current[focus.key] : null;
    // after the finished exercises fold back up
    requestAnimationFrame(() =>
      el?.scrollIntoView?.({
        block: "center",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      }),
    );
  };
  const showJump = away || opened.size > 0;

  // Escape closes
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isAttempt = (l) => l.it.source === "test" && l.i === l.it.format.attemptIndex;
  const weightFor = (l) => (isAttempt(l) ? (attemptWeight(l.it.exercise) ?? l.set.weight) : l.set.weight);
  const needsPr = active && isAttempt(active) && !prIncrements[active.it.exercise.id] && !locked;
  // 1RM test: the latest attempt is done. Go again, or stop and save the new 1RM.
  const nextAttemptFor = !locked && !needsPr ? items.find((it) => awaitingNextAttempt(it)) : null;
  const lastAttemptWeight = (it) => {
    const i = it.plan.length - 1;
    return i === it.format.attemptIndex ? (attemptWeight(it.exercise) ?? it.plan[i].weight) : it.plan[i].weight;
  };
  const unit = settings.units === "kg" ? "kg" : "lbs";

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col short:grid short:grid-cols-2 short:grid-rows-[auto_auto_minmax(0,1fr)_auto] short:gap-x-4"
      style={{
        backgroundColor: "var(--page-bg)",
        backgroundImage: "var(--page-glow)",
        paddingLeft: "var(--safe-x)",
        paddingRight: "var(--safe-x)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${workoutName} — live workout`}
    >
      {/* Header */}
      <header
        className="flex items-center justify-between gap-3 px-4 pt-4 pb-2 short:pb-1 max-w-2xl short:max-w-none w-full mx-auto short:col-span-2"
        style={{
          paddingTop: "calc(0.5rem + max(0.5rem, env(safe-area-inset-top)))",
        }}
      >
        <button onClick={onClose} aria-label="Close live workout" className="p-2 -ml-2 rounded-full hover:bg-gray-light">
          <X className="w-5 h-5" />
        </button>
        <div className="text-center min-w-0">
          <p className="text-[11px] uppercase tracking-[0.18em] text-gray-dark truncate">{workoutName}</p>
          <p className="text-xs text-gray-dark flex items-center justify-center gap-1">
            {doneCount}/{lines.length} sets
            {secondsLeft > 0 && (
              <>
                {" "}
                · <Clock className="w-3 h-3" /> ~{formatDuration(Math.max(1, Math.round(secondsLeft / 60)))} left
              </>
            )}
          </p>
        </div>
        <span className="w-9" />
      </header>
      {/* Progress */}
      <div className="h-[3px] bg-gray-light max-w-2xl short:max-w-none w-full mx-auto rounded-full overflow-hidden short:col-span-2" aria-hidden>
        <div
          className="h-full transition-all duration-500"
          style={{
            background: "var(--brand-gradient)",
            boxShadow: "0 0 12px rgb(var(--c-glow) / 0.6)",
            width: `${lines.length ? (doneCount / lines.length) * 100 : 0}%`,
          }}
        />
      </div>

      {/* "Now playing" */}
      {current && (
        <div className="px-6 pt-5 pb-2 max-w-2xl w-full mx-auto short:col-start-1 short:row-start-3 short:self-center short:pt-2">
          <p className="text-[11px] uppercase tracking-[0.18em] text-gray-dark">
            Exercise {exIndex + 1} of {items.length}
          </p>
          <div className="flex items-end justify-between gap-3 short:flex-col short:items-start short:gap-2">
            <h2 className="leading-tight line-clamp-2 break-words" style={{ fontSize: 30 }}>
              {current.exercise.name}
            </h2>
            <div className="shrink-0 mb-1 flex flex-col sm:flex-row items-end short:items-start gap-1.5">
              {!locked && current.basis?.field && (
                <button
                  onClick={() => onUpdateWeight(current)}
                  className="text-xs rounded-full border border-gray px-3 py-1.5 hover:bg-gray-light inline-flex items-center gap-1"
                >
                  <Scale className="w-3.5 h-3.5" /> Update weight
                </button>
              )}
              {onEditExercise && !current.exercise.isCycle && (
                <button
                  onClick={() => onEditExercise(current.exercise, String(current.format?.id ?? ""))}
                  aria-label={`Edit ${current.exercise.name}`}
                  className="text-xs rounded-full border border-gray px-3 py-1.5 hover:bg-gray-light inline-flex items-center gap-1"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit exercise
                </button>
              )}
            </div>
          </div>
          <p className="text-sm text-gray-dark truncate">
            {current.source === "test" ? "1RM test" : current.format.name}
            {current.basisValue !== null && current.basis?.field ? ` · ${current.basis.key === "oneRM" ? "1RM " : ""}${formatWeight(current.basisValue, settings)}` : ""}
          </p>
        </div>
      )}

      {/* Lyrics */}
      <div
        ref={scrollRef}
        onScroll={checkAway}
        className="flex-1 overflow-y-auto px-6 max-w-2xl w-full mx-auto short:col-start-2 short:row-start-3 short:row-span-2 short:min-h-0 short:h-full"
        style={{
          maskImage: "linear-gradient(transparent, #000 12%, #000 80%, transparent)",
          WebkitMaskImage: "linear-gradient(transparent, #000 12%, #000 80%, transparent)",
        }}
      >
        <div className="h-[30vh]" aria-hidden />
        <ol aria-label="Sets" data-tour="live-sets">
          {items.map((it) => {
            const exLines = lines.filter((l) => l.it === it);
            const doneSets = exLines.filter((l) => completedSets[l.key]).length;
            const finished = it !== current && doneSets > 0 && exLines.every((l) => completedSets[l.key] || l.skip);
            if (finished && !opened.has(it.exercise.id)) {
              return (
                <li
                  key={it.exercise.id}
                  ref={(el) => (exRefs.current[it.exercise.id] = el)}
                  className="mb-3"
                  data-live-exercise={it.exercise.id}
                  data-condensed
                >
                  <button
                    type="button"
                    onClick={() => openExercise(it.exercise.id)}
                    aria-expanded="false"
                    aria-label={`${it.exercise.name}: done, ${doneSets} sets. Show sets`}
                    className="w-full flex items-center gap-2.5 rounded-xl border border-gray-light bg-gray-light/40 px-3 py-2.5 text-left hover:bg-gray-light"
                  >
                    <span className="w-6 h-6 rounded-full bg-success/15 text-success flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <span className="flex-1 min-w-0 font-semibold truncate text-gray-dark">{it.exercise.name}</span>
                    <span className="text-xs text-gray-dark whitespace-nowrap">{doneSets} sets</span>
                    <ChevronDown className="w-4 h-4 text-gray-dark shrink-0" />
                  </button>
                </li>
              );
            }
            return (
              <li key={it.exercise.id} ref={(el) => (exRefs.current[it.exercise.id] = el)} className="mb-10">
                {/* Exercise name: big and easy to spot while scrolling */}
                <p
                  className={`flex items-center gap-2.5 text-xl font-bold tracking-tight leading-tight mb-3 ${it === current ? "" : "text-gray-dark"}`}
                  data-live-exercise={it.exercise.id}
                >
                  <span
                    className="w-1.5 self-stretch min-h-[1.25rem] rounded-full shrink-0"
                    style={{
                      background: it === current ? "var(--brand-gradient)" : "rgb(var(--c-gray))",
                    }}
                    aria-hidden
                  />
                  <span className="flex-1 min-w-0">{it.exercise.name}</span>
                  {finished && (
                    <button
                      type="button"
                      onClick={() => closeExercise(it.exercise.id)}
                      aria-expanded="true"
                      aria-label={`Hide ${it.exercise.name} sets`}
                      className="p-1.5 rounded-full hover:bg-gray-light"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                  )}
                </p>
                <ol className="space-y-1">
                  {it.plan.map((set, i) => {
                    const l = lines.find((x) => x.key === `${it.exercise.id}-${i}`);
                    const done = !!completedSets[l.key];
                    // The focused line stays big while resting (with its check) until the view moves on
                    const isActive = focus?.key === l.key;
                    const state = isActive ? "active" : done ? "done" : l.skip ? "skipped" : "upcoming";
                    // Only the next set to do (the one you're resting before, while a rest runs)
                    const showPlates = !!onShowPlates && !locked && active?.key === l.key && isBarbell(set.memberExercise || it.exercise) && weightFor(l) > 0;
                    return (
                      <li key={l.key} ref={(el) => (lineRefs.current[l.key] = el)} aria-current={isActive ? "step" : undefined} data-tour={isActive ? "live-active" : undefined} className="relative">
                        <button
                          type="button"
                          disabled={locked || l.skip}
                          onClick={() => onToggle(it.exercise.id, i)}
                          className="w-full text-left py-1.5 transition-all duration-300 origin-left"
                          style={{
                            opacity: state === "active" ? 1 : state === "upcoming" ? 0.45 : 0.22,
                            transform: state === "active" ? "scale(1)" : "scale(0.94)",
                          }}
                          aria-label={`${setLabel(set, i)}: ${setText(set, { weight: weightFor(l), basis: it.basis, settings })}${done ? ", done" : ""}`}
                        >
                          <span
                            className={`block font-semibold tracking-tight leading-tight ${state === "active" ? "text-gradient" : ""}`}
                            style={{
                              fontSize: state === "active" ? 34 : 26,
                              filter: state === "active" ? "drop-shadow(0 0 18px rgb(var(--c-glow) / 0.35))" : undefined,
                            }}
                          >
                            {setText(set, {
                              weight: weightFor(l),
                              basis: it.basis,
                              settings,
                            })}
                            {done && <Check className="inline w-6 h-6 ml-2 -mt-1 text-success check-pop" aria-hidden />}
                          </span>
                          <span className={`block text-xs text-gray-dark mt-0.5 ${showPlates ? "pr-28" : ""}`}>
                            {setLabel(set, i)}
                            {set.kind !== "work" ? ` · ${SET_KINDS[set.kind]?.label}` : ""}
                            {it.basis?.field && set.pct ? ` · ${set.pct}%` : ""}
                            {isAttempt(l) ? " · PR attempt" : ""}
                            {set.extraAttempt ? ` · PR attempt ${i - it.format.attemptIndex + 1}` : ""}
                          </span>
                        </button>
                        {/* Plates for the set you're about to do (barbell lifts) */}
                        {showPlates && (
                          <button
                            type="button"
                            onClick={() => onShowPlates(weightFor(l))}
                            className="absolute right-0 bottom-2 text-xs rounded-full border border-gray px-3 py-1.5 bg-white/60 hover:bg-gray-light inline-flex items-center gap-1.5"
                            aria-label={`View plates for ${setText(set, { weight: weightFor(l), basis: it.basis, settings })}`}
                          >
                            <Weight className="w-3.5 h-3.5" /> View plates
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ol>
        <div className="h-[40vh]" aria-hidden />
      </div>

      {/* Controls */}
      <footer
        className="relative px-4 pb-6 pt-3 short:pb-3 max-w-2xl w-full mx-auto short:col-start-1 short:row-start-4"
        style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
      >
        {showJump && (
          <button
            type="button"
            onClick={jumpToCurrent}
            className="absolute left-1/2 -translate-x-1/2 -top-11 z-10 whitespace-nowrap rounded-full bg-white border border-gray px-4 py-2 text-sm font-medium inline-flex items-center gap-1.5 hover:bg-gray-light"
            style={{
              boxShadow: "var(--glow), 0 10px 24px -12px rgb(0 0 0 / 0.6)",
            }}
          >
            <LocateFixed className="w-4 h-4" /> Jump to current set
          </button>
        )}
        {needsPr ? (
          <div className="text-center">
            <p className="text-sm mb-2">PR attempt — how much over {formatWeight(active.it.exercise.oneRM, settings)}?</p>
            <div className="grid grid-cols-2 gap-2">
              {oneRMTestConfig(settings.oneRMTest).jumps.map((n) => (
                <button key={n} onClick={() => onChoosePr(active.it.exercise.id, n)} className="btn">
                  +{n} {unit}
                </button>
              ))}
            </div>
          </div>
        ) : nextAttemptFor ? (
          <div className="text-center" data-next-attempt>
            <p className="text-sm mb-2">
              <strong>{formatWeight(lastAttemptWeight(nextAttemptFor), settings)}</strong> done. Go again?
            </p>
            <div className="grid grid-cols-2 gap-2">
              {oneRMTestConfig(settings.oneRMTest).jumps.map((n) => (
                <button key={n} onClick={() => onAddAttempt(nextAttemptFor.exercise.id, n)} className="btn">
                  +{n} {unit}
                </button>
              ))}
            </div>
            <button onClick={() => onSaveTest(nextAttemptFor)} className="btn btn-secondary w-full mt-2">
              No, save my new 1RM
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={() => lastDone && onToggle(lastDone.it.exercise.id, lastDone.i)}
              disabled={locked || !lastDone}
              aria-label="Undo last set"
              className="control-lg rounded-xl border border-gray px-4 disabled:opacity-30 hover:bg-gray-light"
            >
              <Undo2 className="w-5 h-5" />
            </button>
            <button
              onClick={() => (active ? onToggle(active.it.exercise.id, active.i) : onFinish?.())}
              disabled={locked || (!active && !onFinish)}
              data-tour="live-complete"
              className="btn control-lg flex-1 flex items-center justify-center gap-2 text-base"
            >
              <Check className="w-5 h-5" /> {active ? "Set complete" : "Finish workout"}
            </button>
          </div>
        )}
        {locked && <p className="text-xs text-gray-dark text-center mt-2">View only — this day isn't active.</p>}
      </footer>
    </div>
  );
};

export default LiveWorkout;
