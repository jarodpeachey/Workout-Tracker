import React from "react";
import { Link, NavLink } from "react-router-dom";
import { Home, Calendar, Dumbbell, ListChecks, TrendingUp, Settings } from "lucide-react";
import ActiveWorkoutBar from "./ActiveWorkoutBar";
import { useWorkout } from "../context/WorkoutContext";
import logo from "../logo-2.png";

const ITEMS = [
  { path: "/", label: "Home", icon: Home, end: true },
  { path: "/schedule", label: "Schedule", icon: Calendar },
  { path: "/workouts", label: "Workouts", icon: ListChecks },
  { path: "/exercises", label: "Exercises", icon: Dumbbell },
  { path: "/stats", label: "Progress", icon: TrendingUp },
];

const itemClass = ({ isActive }) =>
  [
    // Phones: bottom tab, icon above label, 56px tall
    "flex-1 flex flex-col items-center justify-center gap-0.5 h-14 text-[11px] transition-colors",
    // Desktop: 40px sidebar row, 16px icon + label
    "lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:h-10 lg:px-3 lg:text-sm lg:rounded-md",
    isActive ? "text-title font-semibold nav-active lg:bg-gray-light" : "text-gray-dark hover:text-black lg:hover:bg-gray-light",
  ].join(" ");

/**
 * Main navigation: a bottom tab bar on phones, a fixed sidebar from 1024px up
 * (logo, pages, Settings pinned to the bottom). A workout in progress docks
 * its bar on top of the tabs, or in the sidebar.
 */
const Navigation = ({ active = null }) => {
  const { big3 } = useWorkout();
  return (
    <nav
      aria-label="Main"
      className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray lg:top-0 lg:right-auto lg:w-[var(--sidebar-w,240px)] lg:border-t-0 lg:border-r lg:flex lg:flex-col"
      style={{ paddingBottom: "max(0px, calc(env(safe-area-inset-bottom) - 14px))", paddingLeft: "env(safe-area-inset-left)", paddingRight: "env(safe-area-inset-right)" }}
    >
      <Link to="/" className="hidden lg:flex items-center gap-2 h-16 px-5 border-b border-gray" aria-label="Project 1,000 home">
        <img src={logo} alt="" className="h-7 logo-tint" />
        <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-hidden />
      </Link>
      <ActiveWorkoutBar active={active} />
      <div className="max-w-5xl mx-auto flex lg:mx-0 lg:max-w-none lg:flex-col lg:gap-0.5 lg:p-3">
        {ITEMS.map(({ path, label, icon: Icon, end }) => (
          <NavLink key={path} to={path} end={end} className={itemClass}>
            <Icon className="w-5 h-5 lg:w-4 lg:h-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
      {/* Desktop only: Big 3 total and Settings at the bottom of the sidebar */}
      <div className="hidden lg:flex lg:flex-col lg:mt-auto lg:p-3 lg:gap-0.5 border-t border-gray">
        {big3.total > 0 && (
          <p className="px-3 py-2 text-xs text-gray-dark">
            Big 3{" "}
            <span className="font-mono text-figure">
              {big3.total.toLocaleString()} / {big3.goal.toLocaleString()}
            </span>
          </p>
        )}
        <NavLink to="/settings" className={itemClass} aria-label="Settings (sidebar)">
          <Settings className="w-4 h-4" />
          <span>Settings</span>
        </NavLink>
      </div>
    </nav>
  );
};

export default Navigation;
