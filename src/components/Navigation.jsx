import React from "react";
import { Link, NavLink } from "react-router-dom";
import { Home, Calendar, Dumbbell, ListChecks, TrendingUp, Settings } from "lucide-react";
import ActiveWorkoutBar from "./ActiveWorkoutBar";
import Glide from "./motion/Glide";
import { useWorkout } from "../context/WorkoutContext";
import logo from "../logo-2.png";
import SandboxSwitches from "./SandboxSwitches";

const ITEMS = [
  { path: "/", label: "Home", icon: Home, end: true },
  { path: "/schedule", label: "Schedule", icon: Calendar },
  { path: "/workouts", label: "Workouts", icon: ListChecks },
  { path: "/exercises", label: "Exercises", icon: Dumbbell },
  { path: "/stats", label: "Progress", icon: TrendingUp },
];

const itemClass = ({ isActive }) =>
  [
    // Glow: bottom tabs, side by side from sm up
    "flex-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 py-2 sm:py-3 rounded-btn retro:rounded-none text-[11px] sm:text-sm transition-colors",
    // Retro, phones: icon above label, 56px tall
    "retro:sm:flex-col retro:sm:gap-0.5 retro:py-0 retro:sm:py-0 retro:h-14 retro:sm:text-[11px]",
    // Retro, desktop: 40px sidebar rows, 16px icon + label
    "retro:lg:flex-none retro:lg:flex-row retro:lg:justify-start retro:lg:gap-3 retro:lg:h-10 retro:lg:px-3 retro:lg:text-sm retro:lg:rounded-md",
    // Modern: the active page sits on the gliding accent pill (Glide), in white.
    // Retro: no pill; an accent bar on its edge and brighter text (index.css .nav-active)
    isActive ? "text-[#fff] font-semibold nav-active retro:text-title retro:lg:bg-gray-light" : "text-gray-dark hover:text-black retro:lg:hover:bg-gray-light",
  ].join(" ");

/**
 * Main navigation: bottom tabs (a workout in progress docks its bar on top).
 * Retro design: a fixed sidebar from 1024px up, with the logo, the pages,
 * the Big 3 total and Settings pinned to the bottom.
 */
const Navigation = ({ active = null }) => {
  const { big3 } = useWorkout();
  return (
    <nav
      aria-label="Main"
      className={[
        "fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-md border-t border-gray/70 z-50 shadow-[0_-4px_12px_0_rgba(0,0,0,0.06)]",
        "retro:bg-white retro:backdrop-blur-none retro:border-gray retro:shadow-none",
        "retro:lg:top-0 retro:lg:right-auto retro:lg:w-[var(--sidebar-w,240px)] retro:lg:border-t-0 retro:lg:border-r retro:lg:flex retro:lg:flex-col",
      ].join(" ")}
      style={{ paddingBottom: "max(0px, calc(env(safe-area-inset-bottom) - 14px))", paddingLeft: "var(--safe-x)", paddingRight: "var(--safe-x)" }}
    >
      <Link to="/" className="hidden retro:lg:flex items-center gap-2 h-16 px-5 border-b border-gray" aria-label="Project 1,000 home">
        <img src={logo} alt="" className="h-7 logo-tint" />
        <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-hidden />
      </Link>
      <ActiveWorkoutBar active={active} />
      {/* Labels go white wherever the pill passes (ink) */}
      <Glide thumb="chip" ink className="glide-flat max-w-5xl mx-auto flex gap-1 p-1.5 retro:gap-0 retro:p-0 retro:lg:mx-0 retro:lg:max-w-none retro:lg:flex-col retro:lg:gap-0.5 retro:lg:p-3">
        {ITEMS.map(({ path, label, icon: Icon, end }) => (
          <NavLink key={path} to={path} end={end} className={itemClass}>
            <Icon className="w-5 h-5 retro:lg:w-4 retro:lg:h-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </Glide>
      {/* Retro desktop only: Big 3 total and Settings at the bottom of the sidebar */}
      <div className="hidden retro:lg:flex retro:lg:flex-col retro:lg:mt-auto retro:lg:p-3 retro:lg:gap-0.5 border-t border-gray">
        {big3.total > 0 && (
          <p className="px-3 py-2 text-xs text-gray-dark">
            Big 3{" "}
            <span className="font-mono text-figure">
              {big3.total.toLocaleString()} / {big3.goal.toLocaleString()}
            </span>
          </p>
        )}
        {/* Retro desktop hides the header, so the sandbox switches live here too */}
        <SandboxSwitches className="px-1" />
        <NavLink to="/settings" className={itemClass} aria-label="Settings (sidebar)">
          <Settings className="w-4 h-4" />
          <span>Settings</span>
        </NavLink>
      </div>
    </nav>
  );
};

export default Navigation;
