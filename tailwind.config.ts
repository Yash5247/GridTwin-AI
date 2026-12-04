import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#141a17",
        panel: "#1c2520",
        panel2: "#253029",
        line: "#39473e",
        muted: "#adbbb1",
        cyan: "#a8cbbc",
        blue: "#4c8dff",
        emerald: "#3ddc97",
        amber: "#ffc14d",
        crimson: "#ff5d73",
        violet: "#c3b6ff",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Segoe UI", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        panel: "0 24px 60px rgba(0,0,0,0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
