import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Check, ChevronLeft } from "lucide-react";
import logo from "../logo-2.png";
import { useWorkout } from "../context/WorkoutContext";
import WeightInput from "../components/WeightInput";
import { UNIT_PRESETS } from "../lib/settings";
import { BIG3 } from "../lib/stats";
import { EXERCISE_LIBRARY } from "../lib/exerciseLibrary";
import { PROGRAMS, programTemplates, buildProgramSchedule } from "../lib/programs";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STEPS = ["Units", "Your lifts", "Program", "Done"];

const OnboardingPage = () => {
  const navigate = useNavigate();
  const { updateSettings, addExercise, addWorkout, setScheduleWorkout, exercises } = useWorkout();
  const [step, setStep] = useState(0);
  const [units, setUnits] = useState("lb");
  const [maxes, setMaxes] = useState({ bench: "", squat: "", deadlift: "" });
  const [programId, setProgramId] = useState("ppl");
  const [days, setDays] = useState(PROGRAMS.find((p) => p.id === "ppl").days);
  const [building, setBuilding] = useState(false);
  const [progressText, setProgressText] = useState("");
  const program = PROGRAMS.find((p) => p.id === programId) || null;

  const finish = async (skipAll = false) => {
    setBuilding(true);
    try {
      const preset = UNIT_PRESETS[units];
      const big3Ids = {};
      const byName = {};
      for (const ex of exercises) byName[ex.name.toLowerCase()] = ex;

      const ensureExercise = async (name) => {
        if (byName[name.toLowerCase()]) return byName[name.toLowerCase()];
        const lib = EXERCISE_LIBRARY.find((e) => e.name === name);
        const lift = BIG3.find((l) => l.fullName === name);
        const row = {
          name,
          category: lib?.category || "Other",
          format_id: lib?.format || "reverse",
          type: lib?.format === "tensets" ? "tensets" : "reverse",
          set_notes: lib?.format === "standard" ? "8-12 reps" : lib?.format === "bodyweight" ? "3 sets to failure" : null,
        };
        if (lift && maxes[lift.key]) row.oneRM = maxes[lift.key];
        setProgressText(`Adding ${name}…`);
        const created = await addExercise(row);
        if (created) byName[name.toLowerCase()] = created;
        return created;
      };

      if (!skipAll) {
        // Big 3 always, so the dashboard has something to show
        for (const lift of BIG3) {
          const ex = await ensureExercise(lift.fullName);
          if (ex) big3Ids[lift.key] = ex.id;
        }
        if (program) {
          const created = {};
          for (const tpl of programTemplates(program)) {
            const ids = [];
            for (const name of tpl.exercises) {
              const ex = await ensureExercise(name);
              if (ex) ids.push(ex.id);
            }
            setProgressText(`Creating ${tpl.name}…`);
            const w = await addWorkout({ name: tpl.name, exerciseIds: ids, is_1rm: false, format_overrides: {}, bench_variant: "upf" });
            if (w) created[tpl.name] = w;
          }
          setProgressText("Scheduling your next 4 weeks…");
          for (const { date, workout } of buildProgramSchedule(program, days)) {
            if (created[workout]) await setScheduleWorkout(date, created[workout].id, { silent: true });
          }
        }
      }
      await updateSettings(
        { units, rounding: preset.rounding, goalTotal: preset.goalTotal, barWeight: preset.barWeight, big3: big3Ids, onboardedAt: new Date().toISOString() },
        { silent: true }
      );
      toast.success(skipAll ? "Welcome!" : "You're all set — let's lift");
      navigate("/", { replace: true });
    } catch (e) {
      console.error(e);
      toast.error("Something went wrong setting up. You can finish in Exercises & Workouts.");
      setBuilding(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#eaebeb] flex flex-col">
      <header className="flex items-center justify-between px-4 py-3 bg-white border-b border-gray">
        <img src={logo} alt="Project 1,000" className="h-9" />
        <button onClick={() => finish(true)} className="text-sm text-gray-dark hover:text-black" disabled={building}>
          Skip setup
        </button>
      </header>

      <div className="flex-1 w-full max-w-xl mx-auto p-4 pt-6">
        <ol className="flex items-center gap-2 mb-6" aria-label="Setup progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={`h-1.5 rounded-full ${i <= step ? "bg-primary" : "bg-gray"}`} />
              <p className={`text-xs mt-1 ${i === step ? "font-semibold" : "text-gray-dark"}`}>{s}</p>
            </li>
          ))}
        </ol>

        <div className="card">
          {step === 0 && (
            <>
              <h2 className="mb-2">Welcome to Project 1,000</h2>
              <p className="text-gray-dark mb-6">Two minutes of setup and you'll have a full program with every weight calculated for you.</p>
              <p className="font-semibold mb-2">Which units do you lift in?</p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  ["lb", "Pounds", "lbs · 45 lb bar"],
                  ["kg", "Kilograms", "kg · 20 kg bar"],
                ].map(([v, label, sub]) => (
                  <button key={v} onClick={() => setUnits(v)} aria-pressed={units === v} className={`rounded-lg border-2 p-4 text-left ${units === v ? "border-primary bg-primary/5" : "border-gray"}`}>
                    <p className="font-semibold">{label}</p>
                    <p className="text-xs text-gray-dark">{sub}</p>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h3 className="mb-1">Your big 3</h3>
              <p className="text-gray-dark text-sm mb-5">
                Your current 1 rep max for each. Not sure? Use “estimate from a recent set”, or leave it blank and we'll ask before your first session.
              </p>
              <div className="space-y-5">
                {BIG3.map((lift) => (
                  <WeightInput
                    key={lift.key}
                    basisKey="oneRM"
                    label={`${lift.fullName} 1RM`}
                    value={maxes[lift.key]}
                    showHelp={false}
                    onChange={(v) => setMaxes((m) => ({ ...m, [lift.key]: v }))}
                    id={`onb-${lift.key}`}
                  />
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h3 className="mb-1">Pick a starting program</h3>
              <p className="text-gray-dark text-sm mb-4">You can change anything later.</p>
              <div className="space-y-2">
                {PROGRAMS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      setProgramId(p.id);
                      setDays(p.days);
                    }}
                    aria-pressed={programId === p.id}
                    className={`w-full rounded-lg border-2 p-4 text-left ${programId === p.id ? "border-primary bg-primary/5" : "border-gray"}`}
                  >
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-sm text-gray-dark">{p.blurb}</p>
                    <p className="text-xs text-gray-dark mt-1">{programTemplates(p).map((w) => w.name).join(" · ")}</p>
                  </button>
                ))}
                <button
                  onClick={() => setProgramId(null)}
                  aria-pressed={programId === null}
                  className={`w-full rounded-lg border-2 p-4 text-left ${programId === null ? "border-primary bg-primary/5" : "border-gray"}`}
                >
                  <p className="font-semibold">I'll build my own</p>
                  <p className="text-sm text-gray-dark">Start with just bench, squat and deadlift.</p>
                </button>
              </div>
              {program && (
                <div className="mt-5">
                  <p className="font-semibold mb-2">Training days</p>
                  <div className="flex gap-1.5">
                    {WEEKDAYS.map((d, i) => (
                      <button
                        key={d}
                        onClick={() => setDays((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]))}
                        aria-pressed={days.includes(i)}
                        className={`flex-1 py-2 rounded-md text-sm border ${days.includes(i) ? "bg-black text-white border-black" : "border-gray"}`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-dark mt-2">
                    {days.length} days/week · workouts rotate in order across these days for the next 4 weeks.
                  </p>
                </div>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <h3 className="mb-3">Ready to go</h3>
              <ul className="space-y-2 text-sm mb-2">
                <li className="flex gap-2">
                  <Check className="w-4 h-4 text-success shrink-0 mt-0.5" /> Units: {units === "kg" ? "kilograms" : "pounds"}
                </li>
                <li className="flex gap-2">
                  <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                  Big 3: {BIG3.map((l) => `${l.label} ${maxes[l.key] || "—"}`).join(" · ")}
                </li>
                <li className="flex gap-2">
                  <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                  {program ? `${program.name}, ${days.length} days a week, scheduled for 4 weeks` : "Build your own program"}
                </li>
              </ul>
              {building && <p className="text-sm text-gray-dark mt-4">{progressText}</p>}
            </>
          )}

          <div className="flex gap-2 mt-8">
            {step > 0 && (
              <button className="btn btn-secondary flex items-center gap-1" onClick={() => setStep(step - 1)} disabled={building}>
                <ChevronLeft className="w-4 h-4" /> Back
              </button>
            )}
            {step < 3 ? (
              <button
                className="btn flex-1"
                onClick={() => {
                  // Save units right away so weight labels/rounding match on the next step
                  if (step === 0) {
                    const p = UNIT_PRESETS[units];
                    updateSettings({ units, rounding: p.rounding, goalTotal: p.goalTotal, barWeight: p.barWeight }, { silent: true });
                  }
                  setStep(step + 1);
                }}
                disabled={step === 2 && program && days.length === 0}
              >
                Continue
              </button>
            ) : (
              <button className="btn flex-1" onClick={() => finish(false)} disabled={building}>
                {building ? "Setting up…" : "Build my program"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingPage;
