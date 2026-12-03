import React from "react";
import { NavLink } from "react-router-dom";
import { Home, Calendar, Dumbbell, ListChecks, TrendingUp } from "lucide-react";
import ActiveWorkoutBar from "./ActiveWorkoutBar";

const ITEMS = [
  { path: "/", label: "Home", icon: Home, end: true },
  { path: "/schedule", label: "Schedule", icon: Calendar },
  { path: "/workouts", label: "Workouts", icon: ListChecks },
  { path: "/exercises", label: "Exercises", icon: Dumbbell },
  { path: "/stats", label: "Progress", icon: TrendingUp },
];

/** Bottom navigation; a workout in progress docks its bar on top of it. */
const Navigation = ({ active = null }) => (
  <nav
    aria-label="Main"
    className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-md border-t border-gray/70 z-50"
    style={{ boxShadow: "0 -4px 12px 0 rgba(0,0,0,0.06)", paddingBottom: "max(0px, calc(env(safe-area-inset-bottom) - 14px))", paddingLeft: "env(safe-area-inset-left)", paddingRight: "env(safe-area-inset-right)" }}
  >
    <ActiveWorkoutBar active={active} />
    <div className="max-w-5xl mx-auto flex">
      {ITEMS.map(({ path, label, icon: Icon, end }) => (
        <NavLink
          key={path}
          to={path}
          end={end}
          className={({ isActive }) =>
            `flex-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 py-2.5 sm:py-4 text-[11px] sm:text-sm transition-colors ${
              isActive ? "text-primary font-semibold nav-active" : "text-gray-dark hover:text-black"
            }`
          }
        >
          <Icon className="w-5 h-5" />
          <span>{label}</span>
        </NavLink>
      ))}
    </div>
  </nav>
);

export default Navigation;
