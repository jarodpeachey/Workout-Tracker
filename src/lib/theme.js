// Appearance: "dark" (default), "light", or "system" (follow the OS).
// Stored per device; index.html applies it before first paint to avoid a flash.
export const THEME_KEY = "p1k-theme";
export const DEFAULT_THEME = "dark";
export const THEMES = [
  ["dark", "Dark"],
  ["light", "Light"],
  ["system", "Match my device"],
];

export const getThemePref = () => {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" || v === "system" ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
};

export const applyTheme = (pref) => {
  const value = pref === "light" || pref === "system" ? pref : "dark";
  document.documentElement.setAttribute("data-theme", value);
  try {
    localStorage.setItem(THEME_KEY, value);
  } catch {
    /* storage unavailable */
  }
};
