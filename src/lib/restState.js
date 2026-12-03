// Shared state for things that must outlive the day view:
//  - the running rest timer, so leaving the workout (or reloading) doesn't lose
//    it: the bottom workout bar counts it down, and the day view picks it back up
//  - whether today's workout is on screen, so the bottom bar knows to hide
import { useSyncExternalStore } from "react";

const KEY = "p1k-rest";
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const subscribe = (f) => {
  subs.add(f);
  return () => subs.delete(f);
};

// ---------------------------------------------------------------- rest timer
// { endsAt: ms, total: s, timer: "warmup"|"light"|"medium"|"heavy", next?: {...}, id }
let rest = null;
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved?.endsAt && saved.endsAt > Date.now() - 3000) rest = saved;
} catch {
  /* storage unavailable */
}

/** The current rest, or null once it's been over for a few seconds. */
export const getRest = () => (rest && rest.endsAt > Date.now() - 3000 ? rest : null);

export const setRest = (value) => {
  rest = value || null;
  try {
    if (rest) localStorage.setItem(KEY, JSON.stringify(rest));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
  emit();
};

/** Call fn(rest | null) whenever the rest starts, changes or ends. Returns an unsubscribe. */
export const onRestChange = (fn) => {
  let last;
  return subscribe(() => {
    if (rest === last) return;
    last = rest;
    fn(getRest());
  });
};

/** Re-renders when a rest starts, changes or ends (not every second). */
export const useRest = () => useSyncExternalStore(subscribe, () => rest, () => null);

// ------------------------------------------------- workout on screen (day view)
let onScreen = 0;
export const setWorkoutOnScreen = (shown) => {
  onScreen = Math.max(0, onScreen + (shown ? 1 : -1));
  emit();
};
export const useWorkoutOnScreen = () => useSyncExternalStore(subscribe, () => onScreen > 0, () => false);
