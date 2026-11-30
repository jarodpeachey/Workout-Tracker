import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Flame, Percent, Trophy } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { supabase } from "../utils/supabaseClient";
import { getConsistencyStats, getTrackedValue, scheduleDateOf } from "../lib/stats";
import { formatWeight } from "../lib/settings";
import { getExerciseCategory } from "../lib/exerciseLibrary";
import { toNumber } from "../lib/formats";
import Sparkline from "../components/Sparkline";
import HistoryChart from "../components/HistoryChart";

const Tile = ({ icon: Icon, label, value, sub }) => (
  <div className="card p-4">
    <p className="text-sm text-gray-dark flex items-center gap-1.5">
      <Icon className="w-4 h-4" /> {label}
    </p>
    <p className="text-2xl font-semibold mt-1">{value}</p>
    {sub && <p className="text-xs text-gray-dark">{sub}</p>}
  </div>
);

const ProfilePage = () => {
  const { exercises, workouts, schedule, liftHistory, customFormats, settings, big3, authUser } = useWorkout();
  const stats = useMemo(() => getConsistencyStats(schedule), [schedule]);
  const [selectedId, setSelectedId] = useState(null);
  const [sessions, setSessions] = useState({});
  const [showAll, setShowAll] = useState(false);

  // Progress rows: whatever weight each exercise's own format is based on
  const rows = useMemo(
    () =>
      exercises
        .map((ex) => {
          const { basis, current, starting } = getTrackedValue(ex, { customFormats, rounding: settings.rounding });
          if (!basis?.field) return null;
          const history = liftHistory
            .filter((h) => String(h.exercise_id) === String(ex.id) && h.field === basis.key)
            .map((h) => ({ value: toNumber(h.value), at: h.recorded_at }))
            .sort((a, b) => new Date(a.at) - new Date(b.at));
          const pct = current && starting ? ((current - starting) / starting) * 100 : null;
          return { ex, basis, current, starting, pct, history };
        })
        .filter(Boolean)
        .sort((a, b) => (b.pct ?? -Infinity) - (a.pct ?? -Infinity) || a.ex.name.localeCompare(b.ex.name)),
    [exercises, liftHistory, customFormats, settings.rounding]
  );

  const selected = rows.find((r) => r.ex.id === selectedId) || rows.find((r) => r.ex.id === big3.lifts[0]?.exercise?.id) || rows[0];

  const completed = useMemo(
    () =>
      Object.values(schedule)
        .filter((r) => r?.completed && r.workout_id)
        .sort((a, b) => (scheduleDateOf(a) < scheduleDateOf(b) ? 1 : -1)),
    [schedule]
  );

  // Session snapshots (what was lifted) for the workout log
  useEffect(() => {
    if (!authUser) return;
    supabase
      .from("workout_sessions")
      .select("*")
      .eq("user_id", authUser.id)
      .then(({ data }) => {
        const map = {};
        (data || []).forEach((s) => {
          const key = String(s.id).split("_").pop();
          map[key] = s;
        });
        setSessions(map);
      });
  }, [authUser, completed.length]);

  return (
    <div className="max-w-4xl mx-auto p-4 pt-6 space-y-5">
      <h2>Progress</h2>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Tile icon={Trophy} label="Big 3 total" value={big3.total ? formatWeight(big3.total, settings) : "—"} sub={big3.gained ? `${big3.gained > 0 ? "+" : ""}${big3.gained} since start` : null} />
        <Tile icon={CheckCircle2} label="Completed" value={stats.totalCompleted} sub="workouts" />
        <Tile icon={Flame} label="Streak" value={stats.streak} sub="workouts in a row" />
        <Tile icon={Percent} label="Completion" value={stats.completionRate === null ? "—" : `${stats.completionRate}%`} sub="of scheduled workouts" />
      </div>

      {selected && (
        <section className="card" aria-labelledby="chart-title">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <h3 id="chart-title">
              {selected.ex.name} <span className="text-gray-dark font-normal text-base">· {selected.basis.label}</span>
            </h3>
            <select aria-label="Choose exercise" value={selected.ex.id} onChange={(e) => setSelectedId(e.target.value)} className="input-sm max-w-full">
              {[...rows]
                .sort((a, b) => a.ex.name.localeCompare(b.ex.name))
                .map((r) => (
                  <option key={r.ex.id} value={r.ex.id}>
                    {r.ex.name}
                  </option>
                ))}
            </select>
          </div>
          <HistoryChart points={selected.history} format={(v) => formatWeight(v, settings)} label={`${selected.ex.name} ${selected.basis.short}`} />
        </section>
      )}

      <section className="card" aria-labelledby="ex-progress">
        <h3 id="ex-progress" className="mb-1">
          Exercise progress
        </h3>
        <p className="text-sm text-gray-dark mb-4">Tracks the weight each exercise's format is based on. Tap one to chart it.</p>
        {rows.length === 0 ? (
          <p className="text-gray-dark">No weighted exercises yet.</p>
        ) : (
          <div className="overflow-x-auto -mx-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-dark border-b border-gray-light">
                  <th className="font-normal py-2 px-2">Exercise</th>
                  <th className="font-normal py-2 px-2 text-right">Start</th>
                  <th className="font-normal py-2 px-2 text-right">Now</th>
                  <th className="font-normal py-2 px-2 text-right">Change</th>
                  <th className="font-normal py-2 px-2 hidden sm:table-cell">Trend</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.ex.id}
                    onClick={() => {
                      setSelectedId(r.ex.id);
                      document.getElementById("chart-title")?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    className={`border-b border-gray-light cursor-pointer hover:bg-gray-light ${selected?.ex.id === r.ex.id ? "bg-gray-light/60" : ""}`}
                  >
                    <td className="py-2 px-2">
                      <span className="font-medium">{r.ex.name}</span>
                      <span className="block text-xs text-gray-dark">
                        {r.basis.short} · {getExerciseCategory(r.ex)}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums">{formatWeight(r.starting, settings, { withUnit: false })}</td>
                    <td className="py-2 px-2 text-right tabular-nums font-semibold">{formatWeight(r.current, settings, { withUnit: false })}</td>
                    <td className={`py-2 px-2 text-right tabular-nums ${r.pct > 0 ? "text-success" : r.pct < 0 ? "text-danger" : "text-gray-dark"}`}>
                      {r.pct === null ? "—" : `${r.pct > 0 ? "+" : ""}${r.pct.toFixed(1)}%`}
                    </td>
                    <td className="py-2 px-2 hidden sm:table-cell">
                      <Sparkline points={r.history} width={90} height={24} color="#888888" label={r.ex.name} format={(v) => formatWeight(v, settings)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="log-title">
        <h3 id="log-title" className="mb-3">
          Workout log
        </h3>
        {completed.length === 0 ? (
          <p className="text-gray-dark">Completed workouts show up here.</p>
        ) : (
          <ul className="divide-y divide-gray-light">
            {(showAll ? completed : completed.slice(0, 15)).map((r) => {
              const date = scheduleDateOf(r);
              const w = workouts.find((x) => x.id === r.workout_id);
              const s = sessions[date];
              return (
                <li key={date} className="py-3">
                  <details>
                    <summary className="flex items-center justify-between cursor-pointer list-none">
                      <span>
                        <span className="font-medium">{w?.name || "Deleted workout"}</span>
                        {r.deload && <span className="text-xs text-gray-dark"> · deload</span>}
                      </span>
                      <span className="text-sm text-gray-dark">
                        {new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                      </span>
                    </summary>
                    {s?.performed ? (
                      <ul className="mt-2 space-y-1 text-sm">
                        {s.performed.map((p) => (
                          <li key={p.exercise_id} className="flex justify-between gap-3">
                            <span>{p.name}</span>
                            <span className="text-gray-dark text-right">
                              {p.sets
                                .filter((x) => x.kind !== "warmup")
                                .map((x) => `${x.weight ?? "BW"}${x.reps ? `×${x.reps}` : ""}`)
                                .join(", ")}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-gray-dark mt-2">Set details are saved for workouts completed from now on.</p>
                    )}
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        {completed.length > 15 && !showAll && (
          <button onClick={() => setShowAll(true)} className="text-sm text-primary mt-3 hover:underline">
            Show all {completed.length}
          </button>
        )}
      </section>
    </div>
  );
};

export default ProfilePage;
