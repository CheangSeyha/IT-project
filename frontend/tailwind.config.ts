import type { Config } from "tailwindcss";

/*
 * Design system: "Mekong & saffron"
 * ---------------------------------
 * Every color is a CSS variable (RGB channels) defined on :root in src/app/globals.css,
 * so a dark theme later only has to redefine the variables.
 *
 * Semantic names (use these in new code):
 *   ink / paper / surface / line / muted   text, page, cards, borders, secondary text
 *   primary   Mekong green: main actions, student role
 *   accent    saffron: deadlines and highlights only (always with ink text)
 *   teacher   teacher role marks
 *   staff     career staff role / verified marks
 *   success / warning / danger
 *
 * Old stock names (slate, blue, purple, emerald, amber, rose, ...) are mapped onto the same
 * scales, so screens that were not rewritten (e.g. admin) still follow the identity.
 */
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

function scale(name: string, defaultShade = 600) {
  const out: Record<string, string> = {};
  for (const s of SHADES) out[s] = `rgb(var(--${name}-${s}) / <alpha-value>)`;
  out.DEFAULT = `rgb(var(--${name}-${defaultShade}) / <alpha-value>)`;
  return out;
}

const neutral = scale("neutral", 500);
const primary = scale("primary");
const accent = scale("accent", 500);
const teacher = scale("teacher");
const staff = scale("staff");
const success = scale("success");
const danger = scale("danger");

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        // Latin glyphs come from the first family; Khmer glyphs fall through to Kantumruy Pro.
        sans: ["var(--font-body)", "var(--font-khmer)", "system-ui", "-apple-system", "'Segoe UI'", "sans-serif"],
        display: ["var(--font-display)", "var(--font-khmer)", "system-ui", "sans-serif"],
        khmer: ["var(--font-khmer)", "var(--font-body)", "sans-serif"],
      },
      // 16px base. Small sizes keep generous line-height for Khmer subscripts.
      fontSize: {
        xs: ["0.8125rem", { lineHeight: "1.15rem" }], // 13
        sm: ["0.875rem", { lineHeight: "1.3rem" }], // 14
        base: ["1rem", { lineHeight: "1.55rem" }], // 16
        lg: ["1.125rem", { lineHeight: "1.65rem" }], // 18
        xl: ["1.375rem", { lineHeight: "1.8rem" }], // 22
        "2xl": ["1.75rem", { lineHeight: "2.15rem" }], // 28
        "3xl": ["2.25rem", { lineHeight: "2.6rem" }], // 36
        "4xl": ["3rem", { lineHeight: "3.25rem" }], // 48
      },
      fontWeight: {
        extrabold: "700",
        black: "700",
      },
      // Corner radius follows hierarchy: controls 6px, cards 10px, sheets and modals 16px.
      borderRadius: {
        md: "0.375rem",
        lg: "0.375rem",
        xl: "0.5rem",
        "2xl": "0.625rem",
        "3xl": "1rem",
      },
      // Cards use a border; only overlays (menus, modals) lift off the page.
      boxShadow: {
        "2xs": "none",
        xs: "none",
        sm: "0 1px 2px rgb(var(--neutral-900) / 0.06)",
        md: "0 4px 12px -2px rgb(var(--neutral-900) / 0.10)",
        lg: "0 12px 32px -8px rgb(var(--neutral-900) / 0.18)",
        xl: "0 12px 32px -8px rgb(var(--neutral-900) / 0.18)",
        "2xl": "0 24px 48px -12px rgb(var(--neutral-900) / 0.25)",
        overlay: "0 24px 48px -12px rgb(var(--neutral-900) / 0.25)",
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",

        // Semantic tokens
        ink: "rgb(var(--neutral-900) / <alpha-value>)",
        paper: "rgb(var(--neutral-50) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        line: "rgb(var(--neutral-200) / <alpha-value>)",
        muted: "rgb(var(--neutral-500) / <alpha-value>)",
        neutral,
        primary,
        accent,
        teacher,
        staff,
        success,
        warning: accent,
        danger,

        // Legacy stock names mapped onto the identity
        slate: neutral,
        gray: neutral,
        zinc: neutral,
        stone: neutral,
        blue: primary,
        indigo: primary,
        sky: primary,
        cyan: primary,
        teal: primary,
        violet: teacher,
        purple: teacher,
        fuchsia: teacher,
        pink: teacher,
        emerald: success,
        green: success,
        lime: success,
        amber: accent,
        yellow: accent,
        orange: accent,
        rose: danger,
        red: danger,
      },
    },
  },
  plugins: [],
};
export default config;
