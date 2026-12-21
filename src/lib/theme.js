// Appearance: "light" (default), "dark", or "system" (follow the OS).
// Color theme (accent): "glow" (default) or one of ACCENTS, set as data-accent.
// Both are stored per device; index.html applies them before first paint to avoid a flash.
export const THEME_KEY = "p1k-theme";
export const ACCENT_KEY = "p1k-accent";
export const DEFAULT_THEME = "light";
export const DEFAULT_ACCENT = "glow";
export const THEMES = [
  ["light", "Light"],
  ["dark", "Dark"],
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

export const applyTheme = (pref, { save = true } = {}) => {
  const value = pref === "dark" || pref === "light" || pref === "system" ? pref : DEFAULT_THEME;
  document.documentElement.setAttribute("data-theme", value);
  if (save) write(THEME_KEY, value);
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
// Fully rounded buttons, pills and tabs: on by default (Modern only; Retro stays square).
// Its switch is on the Sandbox tab in Settings (the local sandbox server, and app admins
// on the live site). Set as data-rounded on <html>; see the end of src/index.css.
export const ROUNDED_KEY = "p1k-rounded";
export const getRoundedPref = () => read(ROUNDED_KEY) !== "0";
export const applyRounded = (on, { save = true } = {}) => {
  if (on) document.documentElement.setAttribute("data-rounded", "");
  else document.documentElement.removeAttribute("data-rounded");
  if (save) write(ROUNDED_KEY, on ? "1" : "0");
};

export const DESIGN_KEY = "p1k-design";
export const DEFAULT_DESIGN = "glow";
export const DESIGNS = [
  ["glow", "Modern", "Deep navy with a blue-to-teal glow. The default."],
  ["retro", "Retro", "Flat near-black or off-white, mono numbers, square corners."],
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
  if (value === "glow") document.documentElement.removeAttribute("data-design");
  else {
    document.documentElement.setAttribute("data-design", value);
    loadRetroFonts();
  }
  if (save) write(DESIGN_KEY, value);
  applyHomeIcon(value);
};

// ---- Accent color: one color per design, for the logo, buttons, tabs and indicators ----
// null = the design's own default (Modern: blue -> cyan -> emerald; Retro: off-white /
// near-black). Modern builds its gradient and glow from the color.
export const ACCENT_KEYS = { glow: "p1k-modern-accent", retro: "p1k-retro-accent" };
// The color choices: [id, name, Modern color, Retro color]. null is the design's built-in
// look: Modern's blue -> cyan -> emerald (Blue), Retro's off-white / near-black (Black & white).
// Until one is picked, Modern is Orange and Retro is Black & white (getAccentColor).
// Each one has its own home-screen icon (public/icons/<design>-<id>.png).
export const ACCENT_CHOICES = [
  ["orange", "Orange", "#f97316", "#f97316"],
  ["yellow", "Yellow", "#eab308", "#eab308"],
  ["blue", "Blue", null, "#3b82f6"],
  ["teal", "Teal", "#14b8a6", "#004d65"],
  ["green", "Green", "#22c55e", "#22c55e"],
  ["pink", "Pink", "#ec4899", "#ec4899"],
  ["purple", "Purple", "#8b5cf6", "#8b5cf6"],
  ["red", "Red", "#ef4444", "#ef4444"],
  ["mono", "Black & white", "#a3a3a3", null],
];
/** [hex or null, name, id] for a design ("glow" = Modern, "retro") */
export const accentPresets = (design) => ACCENT_CHOICES.map(([id, name, modern, retro]) => [design === "retro" ? retro : modern, name, id]);
export const ACCENT_PRESETS = accentPresets("glow");
export const RETRO_ACCENTS = accentPresets("retro");
// The old Modern color themes, as colors (so a saved choice carries over)
const LEGACY_ACCENTS = { ember: "#f97316", violet: "#8b5cf6", ocean: "#6366f1", steel: "#64748b" };

const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const chan = (rgb) => rgb.map((v) => Math.round(clamp(v, 0, 255))).join(" ");
const toHex = (rgb) => "#" + rgb.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const toHsl = ([r, g, b]) => {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
};
const fromHsl = (h, s, l) => {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 100) / 100;
  l = clamp(l, 0, 100) / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
};

// Until a color is picked: Modern is Orange, Retro is its plain off-white / near-black.
// Picking the built-in look is stored as "default" (Modern's Blue) or "mono" (Retro).
export const MODERN_DEFAULT_ACCENT = "#f97316";
export const RETRO_DEFAULT_ACCENT = null;
export const getAccentColor = (design) => {
  const v = read(ACCENT_KEYS[design] || "");
  if (HEX.test(v || "")) return v.toLowerCase();
  if (design === "glow") return v === "default" ? null : LEGACY_ACCENTS[read(ACCENT_KEY)] || MODERN_DEFAULT_ACCENT;
  return RETRO_DEFAULT_ACCENT;
};
export const getRetroAccent = () => getAccentColor("retro");

const block = (sel, vars) => `${sel} {\n${Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`;
// Outranks each design's defaults and the old color themes, in any light/dark mode
const scope = (design, mode = "") => `:root:root${design === "retro" ? '[data-design="retro"]' : ':not([data-design="retro"])'}${mode}:is(*, [data-theme], [data-accent], [data-theme][data-accent])`;

// Retro's pages: the accent is lightened (dark mode) or darkened (light mode) just
// enough to read as text on them (3:1), keeping its hue
const RETRO_PAGE_LUM = { dark: luminance(rgbOf("#121211")), light: luminance(rgbOf("#f4f2ed")) };
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const readableOn = (hex, mode) => {
  let [h, s, l] = toHsl(rgbOf(hex));
  let rgb = rgbOf(hex);
  for (let i = 0; i < 60 && contrast(luminance(rgb), RETRO_PAGE_LUM[mode]) < 3; i++) {
    l += mode === "dark" ? 1.5 : -1.5;
    rgb = fromHsl(h, s, l);
  }
  return toHex(rgb);
};
const retroVars = (hex) => {
  const rgb = rgbOf(hex);
  const light = luminance(rgb) > 0.35;
  const c = chan(rgb);
  return {
    "--c-primary": c,
    "--c-primary-dim": chan(rgb.map((v) => (light ? v * 0.88 : v + (255 - v) * 0.15))),
    "--c-on-accent": light ? "18 18 17" : "255 255 255",
    "--c-brand": c,
    "--c-glow": c,
    "--accent-1": hex,
    "--accent-2": hex,
    "--accent-3": hex,
    "--brand-gradient": `linear-gradient(${hex}, ${hex})`,
    "--focus-ring": `0 0 0 2px rgb(${c} / 0.45)`,
  };
};
/** Retro: one flat color (per mode, see readableOn); text on it is black or white, whichever reads better. */
export const retroAccentCss = (hex) => {
  if (!HEX.test(hex || "")) return "";
  const light = retroVars(readableOn(hex, "light"));
  return [
    block(scope("retro"), retroVars(readableOn(hex, "dark"))),
    block(scope("retro", '[data-theme="light"]'), light),
    `@media (prefers-color-scheme: light) {\n${block(scope("retro", '[data-theme="system"]'), light)}\n}`,
  ].join("\n");
};

/** Modern: a three-stop gradient centred on the color, a short walk of hue either side (so Orange reads orange), its glow, and the logo. */
export const modernStops = (hex, mode = "dark") => {
  const [h, s, l] = toHsl(rgbOf(hex));
  const grey = s < 18;
  const dl = mode === "light" ? -8 : 0; // a touch deeper on white so text stays readable
  const L = clamp(l, 38, 68) + dl;
  if (grey) return [fromHsl(h, s, L - 6), fromHsl(h, s, L + 4), fromHsl(h, s, L + 14)];
  return [fromHsl(h + 20, s, L + 2), fromHsl(h, clamp(s + 5, 0, 95), L - 2), fromHsl(h - 20, clamp(s, 0, 85), L - 6)];
};
const modernVars = (hex, mode) => {
  const [a1, a2, a3] = modernStops(hex, mode);
  const [h, s] = toHsl(rgbOf(hex));
  const darker = (rgb) => rgb.map((v) => v * 0.82);
  return {
    // Primary (links, outlines, selected text) is the gradient's middle color, so it sits
    // inside the gradient rather than at one end of it
    "--c-primary": chan(a2),
    "--c-primary-dim": chan(darker(a2)),
    "--c-secondary": chan(a3),
    "--c-secondary-dim": chan(darker(a3)),
    "--c-glow": chan(a2),
    "--accent-1": toHex(a1),
    "--accent-2": toHex(a2),
    "--accent-3": toHex(a3),
    // The logo PNG is orange (about 30deg): turn it to the color
    "--logo-filter": s < 18 ? "grayscale(1) brightness(1.7)" : `hue-rotate(${Math.round(h - 30)}deg) saturate(1.1)`,
  };
};
export const modernAccentCss = (hex) => {
  if (!HEX.test(hex || "")) return "";
  return [
    block(scope("glow"), modernVars(hex, "dark")),
    block(`${scope("glow", '[data-theme="light"]')}`, modernVars(hex, "light")),
    `@media (prefers-color-scheme: light) {\n${block(scope("glow", '[data-theme="system"]'), modernVars(hex, "light"))}\n}`,
  ].join("\n");
};

/** Put both designs' accent colors on the page (each only applies under its design). */
export const applyAccentColor = (design, hex, { save = true } = {}) => {
  const value = HEX.test(hex || "") ? hex.toLowerCase() : null;
  if (typeof document !== "undefined") {
    const id = `accent-css-${design}`;
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("style");
      el.id = id;
      document.head.appendChild(el);
    }
    el.textContent = design === "retro" ? retroAccentCss(value) : modernAccentCss(value);
  }
  if (save) {
    try {
      if (value) localStorage.setItem(ACCENT_KEYS[design], value);
      else localStorage.setItem(ACCENT_KEYS[design], design === "retro" ? "mono" : "default");
      if (design === "glow") localStorage.removeItem(ACCENT_KEY); // the old color theme is replaced
    } catch {
      /* storage blocked */
    }
    if (design === "glow" && typeof document !== "undefined") document.documentElement.removeAttribute("data-accent");
  }
  applyHomeIcon();
};
/**
 * The home-screen icon for a design and its accent color: public/icons/<modern|retro>-<color>.png
 * (one per ACCENT_CHOICES entry). A color from before these choices gets the design's default.
 */
export const homeIconFor = (design, hex) => {
  const retro = design === "retro";
  const choice = ACCENT_CHOICES.find((c) => c[retro ? 3 : 2] === (hex || null));
  return `/icons/${retro ? "retro" : "modern"}-${choice ? choice[0] : retro ? "mono" : "orange"}.png`;
};
/** Point the page's apple-touch-icon at the current look, so Add to Home Screen saves that one. */
export const applyHomeIcon = (design = getDesignPref()) => {
  if (typeof document === "undefined") return;
  const link = document.querySelector('link[rel="apple-touch-icon"]');
  if (link) link.setAttribute("href", homeIconFor(design, getAccentColor(design)));
};
export const applyRetroAccent = (hex, opts) => applyAccentColor("retro", hex, opts);
