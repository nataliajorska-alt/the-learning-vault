import type { Config } from "tailwindcss";

/** Tailwind daje tu tylko układ (flex, gap, odstępy). Kolory, czcionki i materiały
 *  mają własne zmienne w app/globals.css i components/page.css. */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {},
  plugins: [],
};

export default config;
