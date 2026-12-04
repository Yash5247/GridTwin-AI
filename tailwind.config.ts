import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#060910",
        panel: "#0c121c",
        panel2: "#121b2b",
        line: "rgba(156,184,220,0.16)",
        muted: "#9aafc6",
        cyan: "#39d6ff",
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
