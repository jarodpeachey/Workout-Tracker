// The app's motion, in one place. Timings and easing live in src/styles/motion.css
// (--dur-*, --ease-*); keep the two numbers below in step with it.
// Pieces to build with: src/components/motion (Glide, Collapse) and the
// .rise-in class for content that changes with a tab (give it a key).
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export const EXIT_MS = 260; // --dur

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

/**
 * Slides a container's content in when `value` (a day or week number) changes:
 * from the right going forward, from the left going back. Children marked
 * data-still (the arrows) stay put. Returns the container's ref.
 */
export const useSlideOn = (value) => {
  const ref = useRef(null);
  const prev = useRef(value);
  useLayoutEffect(() => {
    const dir = Math.sign(value - prev.current);
    prev.current = value;
    if (!dir || motionOff()) return;
    for (const el of ref.current?.children || []) {
      if (el.hasAttribute("data-still")) continue;
      el.animate?.([{ transform: `translateX(${dir * 32}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: EXIT_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    }
  }, [value]);
  return ref;
};
