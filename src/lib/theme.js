// Appearance: "dark" (default), "light", or "system" (follow the OS).
// Color theme (accent): "glow" (default) or one of ACCENTS, set as data-accent.
// Both are stored per device; index.html applies them before first paint to avoid a flash.
export const THEME_KEY = "p1k-theme";
export const ACCENT_KEY = "p1k-accent";
export const DEFAULT_THEME = "dark";
export const DEFAULT_ACCENT = "glow";
export const THEMES = [
  ["dark", "Dark"],
  ["light", "Light"],
  ["system", "Match my device"],
];

// [id, label, gradient stops for the swatch]
export const ACCENTS = [
  ["glow", "Glow", ["#3b82f6", "#06b6d4", "#10b981"]],
  ["ember", "Ember", ["#ea580c", "#f97316", "#f59e0b"]],
  ["violet", "Violet", ["#8b5cf6", "#d946ef", "#ec4899"]],
  ["ocean", "Ocean", ["#4f46e5", "#6366f1", "#38bdf8"]],
  ["steel", "Steel", ["#475569", "#64748b", "#94a3b8"]],
];
const ACCENT_IDS = ACCENTS.map(([id]) => id);

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
};

export const getThemePref = () => {
  const v = read(THEME_KEY);
  return v === "light" || v === "dark" || v === "system" ? v : DEFAULT_THEME;
};

export const applyTheme = (pref) => {
  const value = pref === "light" || pref === "system" ? pref : "dark";
  document.documentElement.setAttribute("data-theme", value);
  write(THEME_KEY, value);
};

export const getAccentPref = () => {
  const v = read(ACCENT_KEY);
  return ACCENT_IDS.includes(v) ? v : DEFAULT_ACCENT;
};

export const applyAccent = (accent) => {
  const value = ACCENT_IDS.includes(accent) ? accent : DEFAULT_ACCENT;
  if (value === DEFAULT_ACCENT) document.documentElement.removeAttribute("data-accent");
  else document.documentElement.setAttribute("data-accent", value);
  write(ACCENT_KEY, value);
};
