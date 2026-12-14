import type { Config } from "tailwindcss";

// Colours are CSS variables (see globals.css) so light and dark themes share one set of class names.
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: { "2xl": "1200px" },
    },
    extend: {
      colors: {
        background: v("background"),
        surface: v("surface"),
        muted: v("muted"),
        border: v("border"),
        foreground: v("foreground"),
        subtle: v("subtle"),
        accent: { DEFAULT: v("accent"), foreground: v("accent-foreground") },
        violet: { DEFAULT: v("violet"), foreground: v("violet-foreground") },
        success: v("success"),
        danger: v("danger"),
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        lg: "6px",
        xl: "8px",
        "2xl": "10px",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
