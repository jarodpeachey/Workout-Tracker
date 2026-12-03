/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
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
        "on-accent": "#ffffff",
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
        DEFAULT: "1px",
        0: "0",
        2: "2px",
        4: "4px",
        8: "8px",
      },
      borderRadius: {
        none: "0",
        sm: "4px",
        md: "6px",
        lg: "10px",
        xl: "12px",
        "2xl": "16px",
        gym: "0",
        DEFAULT: "4px",
      },
      fontFamily: {
        display: ["Bebas Neue", "sans-serif"], // For PROJECT 1,000 and main titles
        heading: ["Poppins", "sans-serif"], // For headings
        body: ["Inter", "sans-serif"], // For body text
        gym: ["Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"], // Legacy
      },
      fontSize: {
        base: "16px",
        p: "16px",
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
  plugins: [],
};
