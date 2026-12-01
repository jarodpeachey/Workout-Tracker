import React, { useEffect, useMemo, useState } from "react";
import { Target } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { buildOneRMTestFormat, buildPlan, oneRMTestConfig, DEFAULT_ONE_RM_TEST, MAX_WARMUPS } from "../lib/formats";
import { unitLabel } from "../lib/settings";
import PlanPreview from "./PlanPreview";

const ATTEMPTS = [100, 102.5, 105, 107.5, 110, 112.5, 115];

/** Settings -> 1RM test format: warm-ups, attempt %, and the quick +jump choices. */
const OneRMTestSettings = () => {
  const { settings, updateSettings, exercises, big3 } = useWorkout();
  const saved = oneRMTestConfig(settings.oneRMTest);
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(oneRMTestConfig(settings.oneRMTest)), [settings.oneRMTest]);

  // Preview with a real 1RM (bench first), else a sample
  const sample = useMemo(() => big3.lifts.find((l) => l.exercise?.oneRM)?.exercise || exercises.find((e) => Number(e.oneRM)) || { name: "Sample", oneRM: settings.units === "kg" ? 100 : 225 }, [big3, exercises, settings.units]);
  const preview = buildPlan(buildOneRMTestFormat(draft), sample, { rounding: settings.rounding });
  const format = buildOneRMTestFormat(draft);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);

  return (
    <section id="onerm" className="card scroll-mt-24" aria-labelledby="onerm-title">
      <h3 id="onerm-title" className="mb-1 flex items-center gap-2">
        <Target className="w-5 h-5" /> 1RM test format
      </h3>
      <p className="text-sm text-gray-dark mb-4">
        Used for any exercise marked “1RM” in a workout. Fine-tune a single exercise's test in its Advanced tab.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="onerm-warmups" className="block mb-1">
            Warm-up sets
          </label>
          <select id="onerm-warmups" value={draft.warmups} onChange={(e) => setDraft({ ...draft, warmups: Number(e.target.value) })} className="w-full">
            {Array.from({ length: MAX_WARMUPS + 1 }, (_, n) => (
              <option key={n} value={n}>
                {n}
                {n === DEFAULT_ONE_RM_TEST.warmups ? " (default)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="onerm-attempt" className="block mb-1">
            Attempt (% of current 1RM)
          </label>
          <select id="onerm-attempt" value={draft.attemptPct} onChange={(e) => setDraft({ ...draft, attemptPct: Number(e.target.value) })} className="w-full">
            {ATTEMPTS.map((p) => (
              <option key={p} value={p}>
                {p}%{p === DEFAULT_ONE_RM_TEST.attemptPct ? " (default)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className="block mb-1 font-medium text-sm">Quick jumps over your PR ({unitLabel(settings)})</p>
          <div className="flex gap-2">
            {[0, 1].map((i) => (
              <input
                key={i}
                type="number"
                inputMode="decimal"
                min="0.5"
                step="0.5"
                aria-label={`Jump ${i + 1}`}
                value={draft.jumps[i] ?? ""}
                onChange={(e) => {
                  const jumps = [...draft.jumps];
                  jumps[i] = e.target.value === "" ? "" : Number(e.target.value);
                  setDraft({ ...draft, jumps });
                }}
                className="w-full"
              />
            ))}
          </div>
        </div>
      </div>

      <div className="bg-gray-light/60 rounded-md p-3 mt-4">
        <p className="text-xs uppercase tracking-wider text-gray-dark mb-2">
          Preview · {sample.name} (1RM {sample.oneRM})
        </p>
        <PlanPreview plan={preview} compact topSetIndex={format.attemptIndex} />
      </div>

      <div className="flex gap-2 mt-4">
        <button
          className="btn btn-sm"
          disabled={!changed}
          onClick={() => updateSettings({ oneRMTest: oneRMTestConfig({ ...draft, jumps: draft.jumps.filter((j) => Number(j) > 0) }) })}
        >
          Save 1RM test
        </button>
        <button className="btn btn-sm btn-secondary" onClick={() => setDraft(DEFAULT_ONE_RM_TEST)}>
          Reset to default
        </button>
      </div>
    </section>
  );
};

export default OneRMTestSettings;
