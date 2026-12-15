// How today's workout runs: "live" (one big set at a time) or "standard"
// (the list of sets). Picked with the switch on the day view; kept on this device.
const KEY = "p1k-workout-mode";

export const getWorkoutMode = () => {
  try {
    return localStorage.getItem(KEY) === "standard" ? "standard" : "live";
  } catch {
    return "live";
  }
};

export const setWorkoutMode = (mode) => {
  try {
    localStorage.setItem(KEY, mode === "standard" ? "standard" : "live");
  } catch {
    /* storage unavailable */
  }
};

/** "12:05" or "1:02:05" */
export const clockSince = (startedAt, now = Date.now()) => {
  const s = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};
