import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minimize2, Maximize2, X, SkipForward, Weight } from "lucide-react";
import { REST_TIER_LABELS } from "../lib/rest";
import { playTick, playDone } from "../lib/sound";
import { getRest, setRest } from "../lib/restState";

// Ring geometry
const R = 108;
const C = 2 * Math.PI * R;

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Full-screen rest timer shown between sets.
 * request: { id, seconds, timer: 'warmup'|'light'|'medium'|'heavy', next?: { exercise, set, detail, note, weight, barbell } }
 * The running rest is mirrored to lib/restState, so it survives leaving the day view
 * (the bottom workout bar counts it down) and is picked back up when the view returns.
 * Pass a new request (new id) to start; `hidden` closes it (e.g. workout complete).
 * `compact` starts it as the small pill at the bottom of the screen (outside live view);
 * the pill can be expanded to full screen.
 * `buzz` vibrates for the last 3 seconds and at the end (no sound: it would interrupt music).
 */
const RestScreen = ({ request, hidden = false, compact = false, buzz = true, onOpenChange, onShowPlates }) => {
  const [remaining, setRemaining] = useState(0);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const endRef = useRef(0);
  const lastTick = useRef(null);
  const totalRef = useRef(0);
  const ringRef = useRef(null);
  const buzzRef = useRef(buzz);
  const [info, setInfo] = useState(null); // { timer, next } for the rest on screen
  const wasOpen = useRef(false);
  const compactRef = useRef(compact);
  compactRef.current = compact;
  buzzRef.current = buzz;

  useEffect(() => {
    if (!request?.id || !request.seconds) return;
    endRef.current = Date.now() + request.seconds * 1000;
    lastTick.current = null;
    totalRef.current = request.seconds;
    setTotal(request.seconds);
    setRemaining(request.seconds);
    setMinimized(!!compactRef.current);
    setInfo({ timer: request.timer, next: request.next || null });
    setOpen(true);
    setRest({ id: request.id, endsAt: endRef.current, total: request.seconds, timer: request.timer, next: request.next || null });
  }, [request?.id]);

  // Back on the day view mid-rest (or after a reload): pick the running rest up as the pill
  useEffect(() => {
    const r = getRest();
    if (!r || request?.id === r.id) return;
    endRef.current = r.endsAt;
    totalRef.current = r.total;
    lastTick.current = null;
    setTotal(r.total);
    setRemaining(Math.max(0, Math.ceil((r.endsAt - Date.now()) / 1000)));
    setInfo({ timer: r.timer, next: r.next || null });
    setMinimized(true);
    setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Closing it here (Skip, Go, workout finished) ends the shared rest too.
  // Leaving the page doesn't: unmounting never changes `open`.
  useEffect(() => {
    if (open) wasOpen.current = true;
    else if (wasOpen.current) {
      wasOpen.current = false;
      setRest(null);
    }
  }, [open]);

  useEffect(() => {
    if (hidden) setOpen(false);
  }, [hidden]);

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left !== lastTick.current) {
        lastTick.current = left;
        if (buzzRef.current && left > 0 && left <= 3) playTick();
        if (buzzRef.current && left === 0) playDone();
      }
    }, 200);
    return () => clearInterval(t);
  }, [open]);

  // Smooth ring: drain it every frame from the exact time left, written straight
  // to the SVG (the number above only needs to change once a second)
  useEffect(() => {
    if (!open || hidden || minimized) return undefined;
    let raf;
    const frame = () => {
      const el = ringRef.current;
      const totalMs = totalRef.current * 1000;
      if (el && totalMs) {
        const frac = Math.min(1, Math.max(0, (endRef.current - Date.now()) / totalMs));
        el.setAttribute("stroke-dashoffset", String(C * (1 - frac)));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [open, hidden, minimized]);


  // Close a moment after "Go"
  useEffect(() => {
    if (!open || remaining > 0) return;
    const t = setTimeout(() => setOpen(false), 2500);
    return () => clearTimeout(t);
  }, [open, remaining]);

  // Escape minimizes
  useEffect(() => {
    if (!open || minimized) return;
    const onKey = (e) => e.key === "Escape" && setMinimized(true);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, minimized]);

  // Tell the parent when the full-screen rest is showing (the live view waits
  // for it to end, or be minimized, before scrolling on to the next set)
  const showing = open && !hidden && !minimized;
  useEffect(() => {
    onOpenChange?.(showing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showing]);

  if (!open || hidden) return null;

  const adjust = (delta) => {
    endRef.current = Math.max(Date.now(), endRef.current + delta * 1000);
    const left = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1000));
    setRemaining(left);
    totalRef.current = Math.max(totalRef.current + delta, left, 1);
    setTotal(totalRef.current);
    const r = getRest();
    if (r) setRest({ ...r, endsAt: endRef.current, total: totalRef.current });
  };
  const skip = () => setOpen(false);
  const done = remaining === 0;
  const tierLabel = REST_TIER_LABELS[info?.timer] || "Rest";
  const next = info?.next;

  if (minimized) {
    // Portaled to <body> so a transformed/filtered ancestor can't pull it off the bottom of the screen
    return createPortal(
      <div
        role="timer"
        aria-live="polite"
        aria-label={`${tierLabel}: ${done ? "done" : fmt(remaining)} left`}
        className="fixed left-1/2 -translate-x-1/2 bottom-24 z-[85] flex items-center gap-2 pl-4 pr-1 py-1 rounded-full bg-white border border-gray shadow-lg whitespace-nowrap"
        style={{ boxShadow: "var(--glow), 0 12px 30px -12px rgb(0 0 0 / 0.6)" }}
      >
        <span className="text-[10px] uppercase tracking-[0.14em] text-gray-dark whitespace-nowrap">{tierLabel}</span>
        <span className={`font-mono text-lg tabular-nums ${done ? "text-success" : ""}`}>{done ? "Go" : fmt(remaining)}</span>
        <button aria-label="Expand rest timer" onClick={() => setMinimized(false)} className="p-2 rounded-full hover:bg-gray-light">
          <Maximize2 className="w-4 h-4" />
        </button>
        <button aria-label="Dismiss rest timer" onClick={skip} className="p-2 rounded-full hover:bg-gray-light">
          <X className="w-4 h-4" />
        </button>
      </div>,
      document.body
    );
  }

  const progress = total ? Math.min(1, Math.max(0, (endRef.current - Date.now()) / (total * 1000))) : 0;

  return createPortal(
    <div className="fixed inset-0 z-[85] flex items-center justify-center p-5 backdrop-blur-sm" style={{ background: "rgb(var(--c-black) / 0.35)" }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tierLabel}
        className="w-full max-w-sm short:max-w-2xl rounded-2xl bg-white border border-gray p-6 short:p-4 text-center short:grid short:grid-cols-[auto_minmax(0,1fr)] short:gap-x-6 short:items-center"
        style={{ boxShadow: "0 24px 60px -20px rgb(0 0 0 / 0.45), 0 2px 6px rgb(0 0 0 / 0.08)" }}
      >
        <div className="flex items-center justify-between -mt-1 mb-2 short:col-span-2">
          <span className="text-[11px] uppercase tracking-[0.18em] text-gray-dark">{tierLabel}</span>
          <div className="flex">
            <button aria-label="Minimize rest timer" onClick={() => setMinimized(true)} className="p-2 rounded-full hover:bg-gray-light text-gray-dark">
              <Minimize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Countdown ring */}
        <div className="relative mx-auto my-2 w-[240px] h-[240px] short:w-[170px] short:h-[170px] short:row-span-2 short:my-0">
          <svg viewBox="0 0 240 240" className="w-full h-full -rotate-90 overflow-visible" aria-hidden>
            <defs>
              <linearGradient id="rest-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" style={{ stopColor: "var(--accent-1)" }} />
                <stop offset="55%" style={{ stopColor: "var(--accent-2)" }} />
                <stop offset="100%" style={{ stopColor: "var(--accent-3)" }} />
              </linearGradient>
            </defs>
            <circle cx="120" cy="120" r={R} fill="none" stroke="rgb(var(--c-gray-light))" strokeWidth="6" />
            <circle
              ref={ringRef}
              cx="120"
              cy="120"
              r={R}
              fill="none"
              stroke={done ? "rgb(var(--c-success))" : "url(#rest-ring)"}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - progress)}
              style={{ filter: "drop-shadow(0 0 8px rgb(var(--c-glow) / 0.55))" }}
            />
          </svg>
          <div role="timer" aria-live="polite" className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`font-light tabular-nums leading-none text-[64px] short:text-[46px] ${done ? "text-success" : ""}`}>
              {done ? "Go" : fmt(remaining)}
            </span>
            {!done && <span className="text-xs text-gray-dark mt-2">of {fmt(total)}</span>}
          </div>
        </div>

        {next && (
          <div className="mt-4 short:mt-0 rounded-xl border border-gray-light bg-gray-light/40 px-4 py-3 text-left">
            <p className="text-[10px] uppercase tracking-[0.18em] text-gray-dark">Up next</p>
            <p className="font-semibold leading-tight mt-1 truncate">{next.exercise}</p>
            <p className="text-sm">
              <span className="text-gray-dark">{next.set}</span> · <strong>{next.detail}</strong>
            </p>
            {next.note && <p className="text-xs text-gray-dark mt-0.5">{next.note}</p>}
            {onShowPlates && next.barbell && next.weight ? (
              <button
                type="button"
                onClick={() => onShowPlates(next.weight)}
                className="mt-2 text-xs rounded-full border border-gray px-3 py-1.5 hover:bg-gray-light inline-flex items-center gap-1.5"
              >
                <Weight className="w-3.5 h-3.5" /> View plates
              </button>
            ) : null}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 mt-5 short:mt-3 short:col-start-2">
          <button onClick={() => adjust(15)} className="rounded-xl border border-gray py-3 text-sm hover:bg-gray-light" aria-label="15 seconds more">
            +15s
          </button>
          <button onClick={() => adjust(-15)} className="rounded-xl border border-gray py-3 text-sm hover:bg-gray-light" aria-label="15 seconds less">
            −15s
          </button>
          <button onClick={skip} className="btn rounded-xl py-3 text-sm flex items-center justify-center gap-1">
            <SkipForward className="w-4 h-4" /> {done ? "Close" : "Skip"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default RestScreen;
