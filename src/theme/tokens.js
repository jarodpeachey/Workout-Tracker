// =============================================================================
// THEME FILE — every look-and-feel value the Theme studio can override.
//
// Each token is a CSS variable (`--<key>`) with its default set in
// src/index.css; Tailwind's radius / border / font-size / spacing scales and
// the .card / .btn / .input classes read these variables. Overrides saved in
// the Theme studio (Settings -> Display -> Theme studio, admins only) live in
// Supabase (app_theme) and apply to everyone. Change a default here AND in
// src/index.css (:root) to change it in code.
// =============================================================================

/** [group id, label, hint] */
export const TOKEN_GROUPS = [
  ["shape", "Corners", "How rounded things are. Cards, buttons and inputs follow the sizes below them unless you set their own."],
  ["borders", "Borders", "Hairlines around cards, inputs and lists."],
  ["type", "Type", "Font sizes. The text scale grows or shrinks every Tailwind text size at once."],
  ["spacing", "Spacing", "Padding, margins and gaps. The spacing scale changes them all at once."],
  ["shadows", "Shadows & glow", "Strength of card shadows and the brand glow on buttons."],
];

/**
 * key: CSS variable name without "--"; unit: appended to the number;
 * fallback: for tokens whose default follows another token, what they follow.
 */
export const THEME_TOKENS = [
  // Corners
  { key: "radius-sm", group: "shape", label: "Small", unit: "px", min: 0, max: 20, step: 1, default: 4 },
  { key: "radius-md", group: "shape", label: "Medium", unit: "px", min: 0, max: 24, step: 1, default: 6 },
  { key: "radius-lg", group: "shape", label: "Large", unit: "px", min: 0, max: 32, step: 1, default: 10 },
  { key: "radius-xl", group: "shape", label: "Extra large", unit: "px", min: 0, max: 36, step: 1, default: 12 },
  { key: "radius-2xl", group: "shape", label: "2× large", unit: "px", min: 0, max: 40, step: 1, default: 16 },
  { key: "radius-card", group: "shape", label: "Cards", unit: "px", min: 0, max: 40, step: 1, default: 10, follows: "radius-lg" },
  { key: "radius-btn", group: "shape", label: "Buttons", unit: "px", min: 0, max: 40, step: 1, default: 6, follows: "radius-md" },
  { key: "radius-input", group: "shape", label: "Inputs", unit: "px", min: 0, max: 24, step: 1, default: 6, follows: "radius-md" },

  // Borders
  { key: "border-w", group: "borders", label: "Border width", unit: "px", min: 0, max: 3, step: 0.5, default: 1 },

  // Type
  { key: "font-scale", group: "type", label: "Text scale", unit: "", min: 0.85, max: 1.25, step: 0.01, default: 1 },
  { key: "fs-body", group: "type", label: "Body text", unit: "px", min: 12, max: 20, step: 1, default: 16 },
  { key: "fs-label", group: "type", label: "Labels", unit: "px", min: 10, max: 18, step: 1, default: 14 },
  { key: "fs-btn", group: "type", label: "Buttons", unit: "px", min: 10, max: 18, step: 1, default: 14 },
  { key: "fs-h1", group: "type", label: "Heading 1", unit: "px", min: 28, max: 64, step: 1, default: 48 },
  { key: "fs-h2", group: "type", label: "Heading 2", unit: "px", min: 20, max: 48, step: 1, default: 32 },
  { key: "fs-h3", group: "type", label: "Heading 3", unit: "px", min: 14, max: 32, step: 1, default: 22 },
  { key: "fs-h4", group: "type", label: "Heading 4 (card titles)", unit: "px", min: 12, max: 24, step: 1, default: 16 },

  // Spacing
  { key: "space-scale", group: "spacing", label: "Spacing scale", unit: "", min: 0.6, max: 1.5, step: 0.05, default: 1 },
  { key: "card-pad", group: "spacing", label: "Card padding", unit: "px", min: 8, max: 40, step: 1, default: 24 },
  { key: "btn-py", group: "spacing", label: "Button height (padding)", unit: "px", min: 4, max: 20, step: 1, default: 12 },
  { key: "btn-px", group: "spacing", label: "Button side padding", unit: "px", min: 8, max: 48, step: 1, default: 32 },
  { key: "input-py", group: "spacing", label: "Input height (padding)", unit: "px", min: 4, max: 20, step: 1, default: 12 },
  { key: "input-px", group: "spacing", label: "Input side padding", unit: "px", min: 6, max: 28, step: 1, default: 16 },

  // Shadows
  { key: "shadow-k", group: "shadows", label: "Card shadow", unit: "×", min: 0, max: 2.5, step: 0.05, default: 1 },
  { key: "glow-k", group: "shadows", label: "Glow", unit: "×", min: 0, max: 2.5, step: 0.05, default: 1 },
];

export const TOKENS_BY_KEY = Object.fromEntries(THEME_TOKENS.map((t) => [t.key, t]));

/** The CSS value for a token's number ("×" is a plain multiplier). */
export const cssValue = (token, n) => (token.unit === "px" ? `${n}px` : String(n));

/** Keep only known tokens with numbers in range. */
export const cleanTokens = (raw) => {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, value] of Object.entries(raw)) {
    const t = TOKENS_BY_KEY[key];
    const n = Number(value);
    if (!t || value === null || value === "" || !Number.isFinite(n)) continue;
    out[key] = Math.min(t.max, Math.max(t.min, n));
  }
  return out;
};
