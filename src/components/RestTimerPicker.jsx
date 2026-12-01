import React from "react";
import { Timer } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { REST_TIMERS, TIMER_ORDER, getRestTimer, defaultRestTimerFor, restSecondsFromSettings } from "../lib/rest";

const fmt = (s) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

/** Light / Medium / Heavy rest for an exercise's working sets. */
const RestTimerPicker = ({ exercise, value, onChange }) => {
  const { settings } = useWorkout();
  const secs = restSecondsFromSettings(settings);
  const current = value || getRestTimer(exercise);
  const suggested = defaultRestTimerFor(exercise);
  return (
    <div>
      <p className="mb-1 font-medium text-sm flex items-center gap-1.5">
        <Timer className="w-4 h-4" /> Rest timer
      </p>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Rest timer">
        {TIMER_ORDER.map((key) => {
          const t = REST_TIMERS[key];
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={current === key}
              onClick={() => onChange(key)}
              className={`rounded-md border px-2 py-2 text-left ${current === key ? "border-primary bg-primary/10" : "border-gray hover:bg-gray-light"}`}
            >
              <span className="font-semibold text-sm block">
                {t.label} · {fmt(secs[key])}
              </span>
              <span className="block text-[11px] leading-snug text-gray-dark">{t.help}</span>
              {key === suggested && <span className="block text-[10px] uppercase tracking-wider text-primary mt-0.5">Suggested</span>}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-gray-dark mt-1">
        Warm-up sets always use the warm-up rest ({fmt(secs.warmup)}). Heavy 1–3 rep sets at 85%+ automatically get heavy rest. Change the times in Settings.
      </p>
    </div>
  );
};

export default RestTimerPicker;
