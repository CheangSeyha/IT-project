import type { Config } from "tailwindcss";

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
        sans: ["var(--font-inter)", "'Kantumruy Pro'", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      },
      // Small text was hard to read (especially Khmer). One scale, all in rem so it follows the 17px base.
      // Line heights are generous so paragraphs breathe.
      fontSize: {
        xs: ["0.8rem", { lineHeight: "1.3rem" }],
        sm: ["0.9rem", { lineHeight: "1.5rem" }],
        base: ["1rem", { lineHeight: "1.7rem" }],
        lg: ["1.125rem", { lineHeight: "1.8rem" }],
      },
      // Calmer weights: the UI used bold/black almost everywhere, which read as crowded.
      // Hierarchy now comes from size first, weight second.
      fontWeight: {
        bold: "600",
        extrabold: "650",
        black: "700",
      },
      // Open tracking: headings stay only slightly tight, small caps labels get room.
      letterSpacing: {
        tight: "-0.015em",
        wider: "0.08em",
        widest: "0.12em",
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
      },
    },
  },
  plugins: [],
};
export default config;
