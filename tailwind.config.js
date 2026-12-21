import defaultTheme from "tailwindcss/defaultTheme";
import plugin from "tailwindcss/plugin";

// Theme studio tokens (src/theme/tokens.js): padding, margins and gaps follow
// --space-scale; text sizes follow --font-scale. Widths/heights stay fixed.
const scaled = (map, v) =>
  Object.fromEntries(Object.entries(map).map(([k, val]) => [k, typeof val === "string" && val.endsWith("rem") ? `calc(${val} * var(--${v}, 1))` : val]));
const spacing = scaled(defaultTheme.spacing, "space-scale");
const fontSize = Object.fromEntries(
  Object.entries(defaultTheme.fontSize).map(([k, [size, opts]]) => [k, [`calc(${size} * var(--font-scale, 1))`, opts]])
);

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    padding: spacing,
    margin: { auto: "auto", ...spacing },
    gap: spacing,
    space: spacing,
    extend: {
      screens: {
        // Phone on its side: wide but short. Used to lay full-screen views out side by side.
        short: { raw: "(orientation: landscape) and (max-height: 500px)" },
      },
      colors: {
        // Theme-aware neutrals (defined in src/index.css, flipped in dark mode).
        // "white" = surface, "black" = ink, so existing classes follow the theme.
        white: "rgb(var(--c-white) / <alpha-value>)",
        black: "rgb(var(--c-black) / <alpha-value>)",
        gray: "rgb(var(--c-gray) / <alpha-value>)",
        "gray-dark": "rgb(var(--c-gray-dark) / <alpha-value>)",
        "gray-light": "rgb(var(--c-gray-light) / <alpha-value>)",
        // Constant white for text on brand-colored fills, in both themes
        "on-accent": "rgb(var(--c-on-accent, 255 255 255) / <alpha-value>)",
        // Peach theme roles (src/theme/peach.json)
        inset: "rgb(var(--c-inset, 20 25 36) / <alpha-value>)",
        control: "rgb(var(--c-control, 38 46 62) / <alpha-value>)",
        title: "rgb(var(--c-title, 243 246 251) / <alpha-value>)",
        dim: "rgb(var(--c-dim, 112 112 112) / <alpha-value>)",
        figure: "rgb(var(--c-figure, 243 246 251) / <alpha-value>)",
        brand: "rgb(var(--c-brand, 242 160 123) / <alpha-value>)",
        warn: "rgb(var(--c-warn, 252 211 77) / <alpha-value>)",
        // Brand colors — also tokens (src/index.css), so the scheme can change in one place
        primary: {
          DEFAULT: "rgb(var(--c-primary) / <alpha-value>)",
          dim: "rgb(var(--c-primary-dim) / <alpha-value>)",
        },
        secondary: {
          DEFAULT: "rgb(var(--c-secondary) / <alpha-value>)",
          dim: "rgb(var(--c-secondary-dim) / <alpha-value>)",
        },
        success: {
          DEFAULT: "rgb(var(--c-success) / <alpha-value>)",
          dim: "rgb(var(--c-success) / <alpha-value>)",
        },
        partial: "rgb(var(--c-partial) / <alpha-value>)",
        error: "rgb(var(--c-danger) / <alpha-value>)",
        danger: {
          DEFAULT: "rgb(var(--c-danger) / <alpha-value>)",
          dim: "rgb(var(--c-danger) / <alpha-value>)",
        },
        // Text colors
        text: {
          dim: "#707070",
        },
      },
      borderWidth: {
        DEFAULT: "var(--border-w, 1px)",
        0: "0",
        2: "2px",
        4: "4px",
        8: "8px",
      },
      borderRadius: {
        none: "0",
        btn: "var(--radius-btn, 6px)", // every button
        sm: "var(--radius-sm, 4px)",
        md: "var(--radius-md, 6px)",
        lg: "var(--radius-lg, 10px)",
        xl: "var(--radius-xl, 12px)",
        "2xl": "var(--radius-2xl, 16px)",
        gym: "0",
        DEFAULT: "var(--radius-sm, 4px)",
      },
      fontFamily: {
        // Fonts come from the theme (src/theme/peach.json -> --font-*)
        display: ["var(--font-hero, 'Bebas Neue')", "sans-serif"], // PROJECT 1,000 and big titles
        heading: ["var(--font-display, Poppins)", "sans-serif"],
        body: ["var(--font-sans, Inter)", "sans-serif"],
        sans: ["var(--font-sans, Inter)", "sans-serif"],
        mono: ["var(--font-mono, ui-monospace)", "monospace"],
        gym: ["var(--font-sans, Inter)", "-apple-system", "BlinkMacSystemFont", "sans-serif"], // Legacy
      },
      fontSize: {
        ...fontSize,
        base: "calc(16px * var(--font-scale, 1))",
        p: "calc(16px * var(--font-scale, 1))",
        h6: "16px",
        h5: "16px",
        h4: "20px",
        h3: "24px",
        h2: "36px",
        h1: "48px",
      },
      boxShadow: {
        gym: "0 2px 8px 0 rgba(0, 0, 0, 0.8)",
        "gym-hover": "0 4px 16px 0 rgba(100, 148, 170, 0.25)",
        "gym-focus": "inset 0 0 0 2px rgba(100, 148, 170, 0.5)",
      },
    },
  },
  plugins: [
    // retro:  styles that only apply with the Retro design (data-design="retro" on <html>)
    plugin(({ addVariant }) => addVariant("retro", ':root[data-design="retro"] &')),
  ],
};
