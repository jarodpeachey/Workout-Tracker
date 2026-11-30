import React from "react";
import { Link } from "react-router-dom";
import { Sparkles, AlertTriangle } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import { PRICE_LABEL } from "../lib/billing";

/** Shown while trialing (last 7 days) or when a payment is failing. */
const TrialBanner = () => {
  const { access } = useWorkout();
  if (access.status === "past_due") {
    return (
      <Link to="/settings" className="flex items-center gap-3 rounded-lg border border-danger bg-danger/10 px-4 py-3 text-sm">
        <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
        <span>Your last payment didn't go through. Update your card to keep access.</span>
      </Link>
    );
  }
  if (access.status !== "trialing" || access.daysLeft > 7) return null;
  return (
    <Link to="/settings#billing" className="flex items-center gap-3 rounded-lg border border-secondary bg-secondary/10 px-4 py-3 text-sm">
      <Sparkles className="w-4 h-4 text-secondary-dim shrink-0" />
      <span>
        <strong>{access.daysLeft} day{access.daysLeft === 1 ? "" : "s"} left</strong> in your free trial. Keep your progress for {PRICE_LABEL}.
      </span>
    </Link>
  );
};

export default TrialBanner;
