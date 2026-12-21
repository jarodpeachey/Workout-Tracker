import React from "react";
import Glide from "./motion/Glide";
import { useWorkout } from "../context/WorkoutContext";
import { REST_TIMERS, TIMER_ORDER, getRestTimer, restSecondsFromSettings } from "../lib/rest";

const fmt = (s) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

/**
 * Light / Heavy rest for an exercise: two options, no explanation. With no choice saved
 * it shows the suggested one (heavy for big barbell lifts, light otherwise).
 * `compact`: no "Rest timer" title above it.
 */
const RestTimerPicker = ({ exercise, value, onChange, compact = false }) => {
  const { settings } = useWorkout();
  const secs = restSecondsFromSettings(settings);
  const current = value || getRestTimer(exercise);
  return (
    <div>
      {!compact && <p className="label-title mb-1">Rest timer</p>}
      <Glide ink className="grid grid-cols-2 gap-1 p-1 rounded-lg border border-gray" role="radiogroup" aria-label="Rest timer">
        {TIMER_ORDER.map((key) => {
          const on = current === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(key)}
              className={`rounded-btn py-1.5 text-sm leading-tight ${on ? "chip-active" : "text-gray-dark hover:text-black hover:bg-gray-light"}`}
            >
              {REST_TIMERS[key].label}
              <span className={`block text-[11px] tabular-nums ${on ? "opacity-90" : ""}`}>{fmt(secs[key])}</span>
            </button>
          );
        })}
      </Glide>
    </div>
  );
};

export default RestTimerPicker;
