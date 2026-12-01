import React from "react";
import { Link } from "react-router-dom";
import { Check, Lock } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import SubscribeActions from "../components/SubscribeActions";
import { IS_IOS_APP } from "../lib/platform";

const FEATURES = [
  "Every set's weight calculated for you",
  "Reverse Pyramid, UFpwrLifter, 3x sets & custom formats",
  "Weekly schedule, deloads and 1RM test days",
  "Progress tracking toward the 1,000 lb club",
  "Rest timer & plate calculator",
];

/** Shown in place of the app when a trial has ended (billing enabled only). */
const PaywallPage = () => {
  const { big3, exercises, logout } = useWorkout();
  return (
    <div className="max-w-lg mx-auto p-4 pt-10">
      <div className="card glow text-center">
        <Lock className="w-8 h-8 mx-auto text-primary mb-2" />
        <h2 className="mb-2">Your free trial has ended</h2>
        <p className="text-gray-dark">
          Your {exercises.length} exercises{big3.total ? ` and your ${big3.total.toLocaleString()} lb total` : ""} are saved. Subscribe to keep training.
        </p>
        <ul className="text-left my-6 space-y-2">
          {FEATURES.map((f) => (
            <li key={f} className="flex gap-2 text-sm">
              <Check className="w-4 h-4 text-success shrink-0 mt-0.5" /> {f}
            </li>
          ))}
        </ul>
        <SubscribeActions variant="paywall" />
        {!IS_IOS_APP && <p className="text-xs text-gray-dark mt-3">Cancel anytime from Settings.</p>}
        <div className="flex justify-center gap-4 mt-6 text-sm">
          <Link to="/settings" className="text-gray-dark hover:text-black">
            Settings & data export
          </Link>
          <button onClick={logout} className="text-gray-dark hover:text-black">
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaywallPage;
