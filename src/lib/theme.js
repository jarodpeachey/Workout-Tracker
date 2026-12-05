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

// Design: "glow" (default: deep navy, blue -> cyan -> emerald glow) or "retro"
// (near-black, off-white, mono figures, square corners; values in src/theme/peach.json).
// Set as data-design="retro" on <html>; Retro styles use the `retro:` Tailwind variant
// and the "RETRO DESIGN RULES" at the end of src/index.css.
export const DESIGN_KEY = "p1k-design";
export const DEFAULT_DESIGN = "glow";
export const DESIGNS = [
  ["glow", "Glow", "Deep navy with a blue glow. The default."],
  ["retro", "Retro", "Near-black and off-white, mono numbers, square corners."],
];
const DESIGN_IDS = DESIGNS.map(([id]) => id);
const RETRO_FONTS = "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap";

/** Retro's fonts load only when Retro is picked. */
const loadRetroFonts = () => {
  if (typeof document === "undefined" || document.getElementById("retro-fonts")) return;
  const link = document.createElement("link");
  link.id = "retro-fonts";
  link.rel = "stylesheet";
  link.href = RETRO_FONTS;
  document.head.appendChild(link);
};

export const getDesignPref = () => {
  const v = read(DESIGN_KEY);
  return DESIGN_IDS.includes(v) ? v : DEFAULT_DESIGN;
};

export const applyDesign = (design, { save = true } = {}) => {
  const value = DESIGN_IDS.includes(design) ? design : DEFAULT_DESIGN;
  if (value === DEFAULT_DESIGN) document.documentElement.removeAttribute("data-design");
  else {
    document.documentElement.setAttribute("data-design", value);
    loadRetroFonts();
  }
  if (save) write(DESIGN_KEY, value);
};
