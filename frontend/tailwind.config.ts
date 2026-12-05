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
        sans: ["'Kantumruy Pro'", "var(--font-geist-sans)", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      },
      // Small text was hard to read (especially Khmer). One scale, all in rem so it follows the 17px base.
      fontSize: {
        xs: ["0.8rem", { lineHeight: "1.2rem" }],
        sm: ["0.9rem", { lineHeight: "1.35rem" }],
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
