import type { Config } from "tailwindcss";

/*
 * Design palette
 * --------------
 * The UI used Tailwind's stock blue/indigo/violet + blue-tinted slate, which reads as
 * generic "AI template". These scales replace them centrally so every existing class
 * (bg-blue-600, text-slate-500, ...) picks up the new look without touching components.
 *
 *  - neutral: warm, near-achromatic gray (replaces slate)
 *  - brand:   one deep cerulean ink (replaces blue, indigo, violet, sky, cyan)
 *  - plum:    muted secondary for teacher/university accents (replaces purple, pink)
 *
 * To change the brand hue, edit `brand` only.
 */
const neutral = {
  50: "#fafaf9",
  100: "#f4f4f2",
  200: "#e7e6e3",
  300: "#d5d3cf",
  400: "#a3a09a",
  500: "#77746e",
  600: "#57544f",
  700: "#42403c",
  800: "#2a2926",
  900: "#1c1b19",
  950: "#100f0e",
};

const brand = {
  50: "#f1f6fa",
  100: "#e0ebf4",
  200: "#c0d5e7",
  300: "#94b6d4",
  400: "#5f8dba",
  500: "#3b6e9f",
  600: "#1f5586",
  700: "#1a456d",
  800: "#173958",
  900: "#132e46",
  950: "#0c1e2f",
};

const plum = {
  50: "#f9f5f8",
  100: "#f1e7ef",
  200: "#e1cddc",
  300: "#caa8c3",
  400: "#ad7ea6",
  500: "#925d8a",
  600: "#784670",
  700: "#62395b",
  800: "#4f2f4a",
  900: "#40273d",
  950: "#2a1828",
};

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        khmer: ["'Kantumruy Pro'", "sans-serif"],
        // Latin glyphs use Instrument Sans; Khmer glyphs fall through to Kantumruy Pro.
        sans: ["'Instrument Sans'", "'Kantumruy Pro'", "-apple-system", "BlinkMacSystemFont", "'Segoe UI'", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
      },
      // Small text was hard to read (especially Khmer). One scale, all in rem so it follows the 17px base.
      fontSize: {
        xs: ["0.8rem", { lineHeight: "1.2rem" }],
        sm: ["0.9rem", { lineHeight: "1.35rem" }],
      },
      // Ultra-heavy weights look loud; cap the scale at a confident 700.
      fontWeight: {
        extrabold: "700",
        black: "700",
      },
      // Slightly tighter corners than stock Tailwind: crisper, less bubbly.
      borderRadius: {
        xl: "0.625rem",
        "2xl": "0.875rem",
        "3xl": "1.125rem",
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        slate: neutral,
        blue: brand,
        indigo: brand,
        violet: brand,
        sky: brand,
        cyan: brand,
        purple: plum,
        pink: plum,
      },
    },
  },
  plugins: [],
};
export default config;
