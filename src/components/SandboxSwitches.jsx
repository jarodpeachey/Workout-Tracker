import React, { useState } from "react";
import { Moon, Sun, Sparkles } from "lucide-react";
import { IS_SANDBOX } from "../utils/supabaseClient";
import { useWorkout } from "../context/WorkoutContext";
import { useIsAppAdmin } from "../theme/appTheme";
import { applyDesign, applyTheme, getDesignPref, getThemePref } from "../lib/theme";

/** Fired after a switch here changes the look, so Settings can show the new choice. */
export const LOOK_EVENT = "p1k-look-change";
const changed = () => window.dispatchEvent(new Event(LOOK_EVENT));

// Is the page showing dark right now ("system" follows the device)
const showsDark = (pref) => pref === "dark" || (pref === "system" && !!window.matchMedia?.("(prefers-color-scheme: dark)").matches);

/**
 * The local sandbox server, and app admins on the live site: one-tap switches in the header for the design
 * (Modern / Retro) and light / dark, to compare looks quickly. Saved on this
 * device like the same choices in Settings.
 */
const SandboxSwitches = ({ className = "" }) => {
  const [design, setDesign] = useState(getDesignPref());
  const [dark, setDark] = useState(showsDark(getThemePref()));
  const { authUser } = useWorkout();
  const admin = useIsAppAdmin(IS_SANDBOX ? null : authUser?.id); // the sandbox needs no check
  if (!IS_SANDBOX && !admin) return null;
  const retro = design === "retro";
  return (
    <div data-sandbox-switches className={`flex items-center ${className}`}>
      <button
        type="button"
        onClick={() => {
          const next = retro ? "glow" : "retro";
          applyDesign(next);
          setDesign(next);
          changed();
        }}
        aria-label={retro ? "Switch to Modern" : "Switch to Retro"}
        title={retro ? "Retro: switch to Modern" : "Modern: switch to Retro"}
        className="p-2 rounded-md hover:bg-gray-light"
      >
        {/* the same icon in both designs */}
        <Sparkles className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={() => {
          applyTheme(dark ? "light" : "dark");
          setDark(!dark);
          changed();
        }}
        aria-label={dark ? "Switch to light" : "Switch to dark"}
        title={dark ? "Dark: switch to light" : "Light: switch to dark"}
        className="p-2 rounded-md hover:bg-gray-light"
      >
        {dark ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
      </button>
    </div>
  );
};

export default SandboxSwitches;
