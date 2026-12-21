// The app's motion, in one place. Timings and easing live in src/styles/motion.css
// (--dur-*, --ease-*); keep the two numbers below in step with it.
// Pieces to build with: src/components/motion (Glide, Collapse) and the
// .fade-swap class for content that changes with a tab (give it a key).
import { useEffect, useRef, useState } from "react";

export const EXIT_MS = 260; // --dur
export const GOO_MS = 300; // the gliding pill's gooey trip (Glide)
export const RETRO_GLIDE_MS = 200; // Retro: the pill's plain slide

/** True when nothing should move: reduced motion is on, or there's no layout (test runs). */
export const motionOff = () => {
  if (typeof window === "undefined" || typeof ResizeObserver === "undefined") return true;
  return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
};

/**
 * Keeps something on screen while it animates out.
 * @returns "opening" | "open" | "closing" | "closed"
 */
export const usePresence = (open) => {
  const [was, setWas] = useState(open);
  const [status, setStatus] = useState(open ? "open" : "closed");
  let now = status;
  if (open !== was) {
    now = motionOff() ? (open ? "open" : "closed") : open ? "opening" : "closing";
    setWas(open);
    setStatus(now);
  }
  useEffect(() => {
    if (status !== "opening" && status !== "closing") return undefined;
    const t = setTimeout(() => setStatus(status === "opening" ? "open" : "closed"), EXIT_MS);
    return () => clearTimeout(t);
  }, [status]);
  return now;
};

/** The last value from while `open` was true, so a closing dialog keeps what it was showing. */
export const useHeld = (open, value) => {
  const held = useRef(value);
  if (open) held.current = value;
  return open ? value : held.current;
};

