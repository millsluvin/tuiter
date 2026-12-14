import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        "x-bg": "#000000",
        "x-surface": "#16181c",
        "x-border": "#2f3336",
        "x-accent": "#1d9bf0",
        "x-accent-hover": "#1a8cd8",
        "x-muted": "#71767b",
      },
    },
  },
  plugins: [],
};

export default config;
