import { formatWeight } from "./settings.js";

/** "12:05" or "1:02:05": time since the workout started. */
export const clockSince = (startedAt, now = Date.now()) => {
  const s = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

/** "220 lbs × 3", "Bodyweight × 3 sets to failure", … */
export const setText = (set, { weight, basis, settings }) => {
  const w = weight ?? set.weight;
  const load = w !== null && w !== undefined ? formatWeight(w, settings) : basis?.key === "none" ? "Bodyweight" : "—";
  const reps = set.reps !== null && set.reps !== undefined && set.reps !== "" ? `× ${set.reps}` : set.notes ? `· ${set.notes}` : "";
  return `${load} ${reps}`.trim();
};
