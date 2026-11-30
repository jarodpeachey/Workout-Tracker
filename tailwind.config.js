/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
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
        // Brand colors
        primary: {
          DEFAULT: "#BC3908",
          dim: "#962d06",
        },
        secondary: {
          DEFAULT: "#F6AA1C",
          dim: "#c58816",
        },
        success: {
          DEFAULT: "#619624",
          dim: "#86bd48",
        },
        danger: {
          DEFAULT: "#d94449",
          dim: "#e87176",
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
        sm: "2px",
        md: "4px",
        lg: "6px",
        gym: "0",
        DEFAULT: "0",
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
