import { useEffect, useState } from "react";

// A trip to the Exercise Library from a list you were building (a workout in the
// editor, or a day's added / custom exercises). Workouts and days only take your own
// exercises, so to use a new one you add it to My Exercises first. The trip remembers
// where you were and what you'd picked so far; once you add an exercise, it takes you
// back there and asks whether to put the new exercise in.
//
// Kept for this tab only (sessionStorage), and for an hour at most.

const KEY = "p1k-library-trip";
const MAX_AGE = 60 * 60 * 1000;
export const LIBRARY_PATH = "/exercises?tab=library";

const store = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/** The trip in progress, or null. */
export const readLibraryTrip = () => {
  try {
    const trip = JSON.parse(store()?.getItem(KEY) || "null");
    if (!trip || Date.now() - (trip.at || 0) > MAX_AGE) return null;
    return trip;
  } catch {
    return null;
  }
};

/**
 * Start a trip. `kind` is "workout" (with `workoutId` when editing one) or "day"
 * (with `dateKey`); `label` names it ("Push", "today's workout"); `path` is where to
 * come back to; `draft` is whatever the page needs to pick up where you left off.
 */
export const startLibraryTrip = ({ kind, label, path, ...rest }) => {
  try {
    store()?.setItem(KEY, JSON.stringify({ kind, label, path, ...rest, added: null, at: Date.now() }));
  } catch {
    /* no storage: the library still opens, you just come back by hand */
  }
};

/** An exercise was added to My Exercises during the trip. Returns the trip (to go back). */
export const noteTripAdded = (exercise) => {
  const trip = readLibraryTrip();
  if (!trip || !exercise) return null;
  const next = { ...trip, added: { id: String(exercise.id), name: exercise.name } };
  try {
    store()?.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
};

/** Done with it (picked up again, or abandoned). */
export const endLibraryTrip = () => {
  try {
    store()?.removeItem(KEY);
  } catch {
    /* ignore */
  }
};

/**
 * The trip for this page, picked up once: [trip, clear]. It's read on the first
 * render and ended right after (so leaving and coming back doesn't reopen it).
 */
export const useLibraryTrip = (match) => {
  const [trip, setTrip] = useState(() => {
    const t = readLibraryTrip();
    return t && match(t) ? t : null;
  });
  useEffect(() => {
    if (trip) endLibraryTrip();
  }, [trip]);
  return [trip, () => setTrip(null)];
};
