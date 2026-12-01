import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minimize2, Maximize2, X, SkipForward, Volume2, VolumeX } from "lucide-react";
import { REST_TIER_LABELS } from "../lib/rest";
import { playTick, playDone, unlockAudio } from "../lib/sound";
import { setRestEnd } from "../lib/restAlarm";

// Ring geometry
const R = 108;
const C = 2 * Math.PI * R;

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Full-screen rest timer shown between sets.
 * request: { id, seconds, timer: 'warmup'|'light'|'medium'|'heavy', next?: { exercise, set, detail, note } }
 * Pass a new request (new id) to start; `hidden` closes it (e.g. workout complete).
 * `compact` starts it as the small pill at the bottom of the screen (outside live view);
 * the pill can be expanded to full screen.
 */
const RestScreen = ({ request, hidden = false, compact = false, sound = true, onToggleSound, onOpenChange }) => {
  const [remaining, setRemaining] = useState(0);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const endRef = useRef(0);
  const lastTick = useRef(null);
  const totalRef = useRef(0);
  const ringRef = useRef(null);
  const soundRef = useRef(sound);
  const compactRef = useRef(compact);
  compactRef.current = compact;
  soundRef.current = sound;

  useEffect(() => {
    if (!request?.id || !request.seconds) return;
    endRef.current = Date.now() + request.seconds * 1000;
    lastTick.current = null;
    totalRef.current = request.seconds;
    setTotal(request.seconds);
    setRemaining(request.seconds);
    setMinimized(!!compactRef.current);
    setOpen(true);
  }, [request?.id]);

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
        if (soundRef.current && left > 0 && left <= 3) playTick();
        if (left === 0) {
          if (soundRef.current) playDone();
          else
            try {
              navigator.vibrate?.([180, 80, 180]);
            } catch {
              /* unsupported */
            }
        }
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

  // iOS app: notify when rest ends while the phone is locked / app in background
  useEffect(() => {
    if (open && !hidden && remaining > 0) setRestEnd(endRef.current, { next: request?.next, sound });
    else setRestEnd(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hidden, total, remaining > 0, sound, request?.id]);
  useEffect(() => () => setRestEnd(null), []);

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
    unlockAudio();
    endRef.current = Math.max(Date.now(), endRef.current + delta * 1000);
    const left = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1000));
    setRemaining(left);
    totalRef.current = Math.max(totalRef.current + delta, left, 1);
    setTotal(totalRef.current);
  };
  const skip = () => setOpen(false);
  const done = remaining === 0;
  const tierLabel = REST_TIER_LABELS[request?.timer] || "Rest";
  const next = request?.next;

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
        className="w-full max-w-sm rounded-2xl bg-white border border-gray p-6 text-center"
        style={{ boxShadow: "0 24px 60px -20px rgb(0 0 0 / 0.45), 0 2px 6px rgb(0 0 0 / 0.08)" }}
      >
        <div className="flex items-center justify-between -mt-1 mb-2">
          <span className="text-[11px] uppercase tracking-[0.18em] text-gray-dark">{tierLabel}</span>
          <div className="flex">
            {onToggleSound && (
              <button aria-label={sound ? "Mute timer sounds" : "Unmute timer sounds"} onClick={() => { unlockAudio(); onToggleSound(); }} className="p-2 rounded-full hover:bg-gray-light text-gray-dark">
                {sound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            )}
            <button aria-label="Minimize rest timer" onClick={() => setMinimized(true)} className="p-2 rounded-full hover:bg-gray-light text-gray-dark">
              <Minimize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Countdown ring */}
        <div className="relative mx-auto my-2" style={{ width: 240, height: 240 }}>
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
            <span className={`font-light tabular-nums leading-none ${done ? "text-success" : ""}`} style={{ fontSize: 64 }}>
              {done ? "Go" : fmt(remaining)}
            </span>
            {!done && <span className="text-xs text-gray-dark mt-2">of {fmt(total)}</span>}
          </div>
        </div>

        {next && (
          <div className="mt-4 rounded-xl border border-gray-light bg-gray-light/40 px-4 py-3 text-left">
            <p className="text-[10px] uppercase tracking-[0.18em] text-gray-dark">Up next</p>
            <p className="font-semibold leading-tight mt-1 truncate">{next.exercise}</p>
            <p className="text-sm">
              <span className="text-gray-dark">{next.set}</span> · <strong>{next.detail}</strong>
            </p>
            {next.note && <p className="text-xs text-gray-dark mt-0.5">{next.note}</p>}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 mt-5">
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
