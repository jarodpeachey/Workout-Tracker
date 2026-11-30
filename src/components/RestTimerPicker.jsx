import React from "react";
import { Timer } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { REST_TIMERS, getRestTimer, restSecondsFromSettings } from "../lib/rest";

const fmt = (s) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

/** Light / Heavy rest choice for an exercise's working sets. */
const RestTimerPicker = ({ exercise, value, onChange }) => {
  const { settings } = useWorkout();
  const secs = restSecondsFromSettings(settings);
  const current = value || getRestTimer(exercise);
  return (
    <div>
      <p className="block mb-1 font-medium text-sm flex items-center gap-1.5">
        <Timer className="w-4 h-4" /> Rest timer
      </p>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Rest timer">
        {Object.values(REST_TIMERS).map((t) => (
          <button
            key={t.key}
            type="button"
            role="radio"
            aria-checked={current === t.key}
            onClick={() => onChange(t.key)}
            className={`rounded-md border px-3 py-2 text-left ${current === t.key ? "border-primary bg-primary/10" : "border-gray hover:bg-gray-light"}`}
          >
            <span className="font-semibold text-sm">
              {t.label} · {fmt(secs[t.key])}
            </span>
            <span className="block text-xs text-gray-dark">{t.help}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-dark mt-1">Warm-up sets always use the light timer. Change the times in Settings.</p>
    </div>
  );
};

export default RestTimerPicker;
