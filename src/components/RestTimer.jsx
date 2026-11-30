import React, { useEffect, useRef, useState } from "react";
import { Timer, X, Plus, Minus } from "lucide-react";

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Floating rest timer. Start it by changing `startSignal` (e.g. a counter
 * bumped each time a set is checked off).
 */
const RestTimer = ({ startSignal, seconds = 120 }) => {
  const [remaining, setRemaining] = useState(0);
  const [running, setRunning] = useState(false);
  const endRef = useRef(0);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!startSignal) return;
    endRef.current = Date.now() + seconds * 1000;
    setRemaining(seconds);
    setRunning(true);
  }, [startSignal, seconds]);

  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => {
      const left = Math.max(0, Math.round((endRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        setRunning(false);
        try {
          navigator.vibrate?.([200, 100, 200]);
        } catch {
          /* unsupported */
        }
      }
    }, 250);
    return () => clearInterval(tick);
  }, [running]);

  const adjust = (delta) => {
    endRef.current = Math.max(Date.now(), endRef.current + delta * 1000);
    setRemaining((r) => Math.max(0, r + delta));
    if (!running) setRunning(true);
  };

  if (!running && remaining === 0) return null;
  const done = remaining === 0;

  return (
    <div
      role="timer"
      aria-live="polite"
      className={`fixed left-1/2 -translate-x-1/2 bottom-24 z-40 flex items-center gap-3 px-4 py-2 rounded-full shadow-lg text-white ${done ? "bg-success" : "bg-black"}`}
    >
      <Timer className="w-4 h-4" />
      <span className="font-mono text-lg tabular-nums min-w-[3.5rem] text-center">{done ? "Go!" : fmt(remaining)}</span>
      {!done && (
        <>
          <button aria-label="15 seconds less" onClick={() => adjust(-15)} className="p-1 rounded-full hover:bg-white/20">
            <Minus className="w-4 h-4" />
          </button>
          <button aria-label="15 seconds more" onClick={() => adjust(15)} className="p-1 rounded-full hover:bg-white/20">
            <Plus className="w-4 h-4" />
          </button>
        </>
      )}
      <button
        aria-label="Dismiss rest timer"
        onClick={() => {
          setRunning(false);
          setRemaining(0);
        }}
        className="p-1 rounded-full hover:bg-white/20"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

export default RestTimer;
