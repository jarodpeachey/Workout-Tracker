// Retro design (the "Peach" style): turns src/theme/peach.json into the CSS
// variables the app reads (src/index.css + tailwind.config.js), for dark and
// light mode, only under <html data-design="retro"> (Settings -> Display -> Design).
// Component rules live at the end of src/index.css ("RETRO DESIGN RULES").
// The default Glow design is untouched.
// Edit the values in peach.json by hand, or locally at /dev/theme (npm run dev).

/** "#1d1d1c" -> "29 29 28" (Tailwind opacity modifiers need channels). */
export const channels = (hex) => {
  const h = String(hex || "").replace("#", "");
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h.padEnd(6, "0").slice(0, 6);
  const n = parseInt(full, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

const px = (n) => `${Number(n)}px`;

const modeVars = (c, { outline, shadow }) => ({
  "--page-bg": c.page,
  "--page-glow": "none",
  "--c-white": channels(c.surface),
  "--c-black": channels(c.text),
  "--c-title": channels(c.title),
  "--c-gray": channels(c.divider),
  "--c-gray-dark": channels(c.muted),
  "--c-gray-light": channels(c.hover),
  "--c-inset": channels(c.inset),
  "--c-control": channels(c.control),
  "--c-dim": channels(c.dim),
  "--c-primary": channels(c.accent),
  "--c-primary-dim": channels(c.accentHover),
  "--c-on-accent": channels(c.onAccent),
  "--c-secondary": channels(c.good),
  "--c-secondary-dim": channels(c.good),
  "--c-success": channels(c.good),
  "--c-warn": channels(c.warn),
  "--c-partial": channels(c.warn),
  "--c-danger": channels(c.bad),
  "--c-glow": channels(c.accent),
  "--c-figure": channels(c.figure),
  "--c-brand": channels(c.brand),
  "--accent-1": c.accent,
  "--accent-2": c.accent,
  "--accent-3": c.accent,
  "--brand-gradient": `linear-gradient(${c.accent}, ${c.accent})`,
  "--danger-gradient": `linear-gradient(${c.danger}, ${c.danger})`,
  "--glow": "none",
  "--glow-strong": "none",
  "--btn-secondary-bg": c.divider,
  "--btn-secondary-bg-hover": c.control,
  "--card-shadow": shadow,
  "--card-outline": outline,
  "--focus-ring": `0 0 0 2px rgb(${channels(c.accent)} / 0.45)`,
  "--text-muted": c.muted,
  "--grid": c.divider,
  "--grid-soft": c.inset,
  "--tooltip-bg": c.text,
  "--tooltip-ink": c.page,
  "--logo-filter": c.logoFilter,
});

const sharedVars = (t) => ({
  "--font-sans": t.fonts.sans,
  "--font-display": t.fonts.display,
  "--font-hero": t.fonts.display,
  "--font-mono": t.fonts.mono,
  "--fs-body": px(t.type.body),
  "--fs-label": px(t.type.label),
  "--fs-btn": px(t.type.button),
  "--fs-h1": px(t.type.pageTitle),
  "--fs-h2": px(t.type.pageTitle),
  "--fs-h3": px(t.type.sectionTitle),
  "--fs-h4": px(t.type.cardTitle),
  "--fs-stat": px(t.type.bigStat),
  "--radius-sm": px(t.radius.sm),
  "--radius-md": px(t.radius.md),
  "--radius-lg": px(t.radius.lg),
  "--radius-xl": px(t.radius.xl),
  "--radius-2xl": px(t.radius["2xl"]),
  "--radius-card": px(t.radius.card),
  "--radius-btn": px(t.radius.button),
  "--radius-input": px(t.radius.input),
  "--border-w": px(t.borders.width),
  "--card-pad": px(t.spacing.cardPad),
  "--control-h": px(t.spacing.controlHeight),
  "--control-h-desktop": px(t.spacing.controlHeightDesktop),
  "--btn-px": px(t.spacing.buttonPadX),
  "--input-px": px(t.spacing.inputPadX),
  "--sidebar-w": px(t.spacing.sidebarWidth),
});

const block = (selector, vars) => `${selector} {\n${Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`;

/** The CSS for a theme config. Selectors outrank the default theme and the color themes. */
export const buildThemeCss = (t) => {
  const dark = modeVars(t.colors.dark, { outline: t.borders.cardOutline, shadow: t.shadows.card });
  const light = modeVars(t.colors.light, { outline: t.borders.cardOutlineLight, shadow: t.shadows.cardLight });
  // Only for the Retro design; these selectors outrank Glow and its color themes
  const R = ':root[data-design="retro"]';
  return [
    block(`${R}, ${R}[data-theme]`, sharedVars(t)),
    block(`${R}, ${R}[data-theme="dark"], ${R}[data-accent], ${R}[data-theme="dark"][data-accent]`, { "color-scheme": "dark", ...dark }),
    block(`${R}[data-theme="light"], ${R}[data-theme="light"][data-accent]`, { "color-scheme": "light", ...light }),
    `@media (prefers-color-scheme: light) {\n${block(`${R}[data-theme="system"], ${R}[data-theme="system"][data-accent]`, { "color-scheme": "light", ...light })}\n}`,
  ].join("\n\n");
};

/** Put the theme on the page (replaces the previous one). */
export const applyTheme = (t) => {
  let el = document.getElementById("peach-theme");
  if (!el) {
    el = document.createElement("style");
    el.id = "peach-theme";
    document.head.appendChild(el);
  }
  el.textContent = buildThemeCss(t);
};
