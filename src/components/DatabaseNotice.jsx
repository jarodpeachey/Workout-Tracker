import React from "react";
import { Link } from "react-router-dom";
import { DatabaseZap } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { IS_SANDBOX } from "../utils/supabaseClient";

const LABELS = {
  formats: "custom formats",
  settings: "synced settings",
  history: "progress history",
  subscriptions: "subscriptions",
  exerciseColumns: "exercise formats, rest timers & custom %",
  workoutColumns: "per-workout format overrides",
  schedulesPerUser: "per-user schedules",
  migration004: "medium rest timer & custom warm-up counts (migration 004)",
};

/**
 * Explains what's missing when the database is behind the app (a migration
 * hasn't run). `compact` = one-line banner shown app-wide only while there are
 * changes waiting on this device.
 */
const DatabaseNotice = ({ compact = false }) => {
  const { schemaStatus, pendingCount } = useWorkout();
  // The local/phone sandbox never talks to Supabase, so there's nothing to update.
  if (IS_SANDBOX && import.meta.env.MODE !== "test") return null;
  const missing = Object.entries(LABELS).filter(([k]) => schemaStatus[k] === false);
  if (compact) {
    if (!pendingCount) return null;
    return (
      <Link to="/settings#database" className="block bg-secondary/15 border-b border-secondary/40 text-xs px-4 py-1.5 text-center">
        <DatabaseZap className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
        {pendingCount} change{pendingCount === 1 ? " is" : "s are"} saved on this device only and will sync after the database update.
      </Link>
    );
  }
  if (!missing.length && !pendingCount) return null;
  return (
    <section id="database" className="card border-2 border-secondary scroll-mt-24" aria-labelledby="db-title">
      <h3 id="db-title" className="mb-1 flex items-center gap-2">
        <DatabaseZap className="w-5 h-5 text-secondary-dim" /> Database update pending
      </h3>
      <p className="text-sm text-gray-dark mb-3">
        The database needs an update. Until then, these run in fallback mode:
      </p>
      <ul className="text-sm list-disc pl-5 space-y-0.5">
        {missing.map(([k, label]) => (
          <li key={k}>{label}</li>
        ))}
      </ul>
      {pendingCount > 0 && (
        <p className="text-sm mt-3">
          <strong>{pendingCount}</strong> exercise/workout change{pendingCount === 1 ? "" : "s"} saved on this device. They upload after the update; don't clear this browser's data.
        </p>
      )}
    </section>
  );
};

export default DatabaseNotice;
