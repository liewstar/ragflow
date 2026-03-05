/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: {
          app: "var(--bg-app)",
          panel: "var(--bg-panel)",
          card: "var(--bg-card)",
          subtle: "var(--bg-subtle)",
          accent: "var(--accent)",
          "accent-soft": "var(--accent-soft)",
        },
        text: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
          invert: "var(--text-invert)",
        },
        border: {
          soft: "var(--border-soft)",
          strong: "var(--border-strong)",
        },
        state: {
          success: "var(--state-success)",
          warning: "var(--state-warning)",
          error: "var(--state-error)",
        },
      },
      boxShadow: {
        panel: "0 10px 30px rgba(15, 23, 42, 0.08)",
      },
      borderRadius: {
        panel: "14px",
      },
      fontFamily: {
        sans: [
          "SF Pro Display",
          "SF Pro Text",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
      keyframes: {
        "fade-in-up": {
          "0%": { opacity: 0, transform: "translateY(8px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
        pulsecursor: {
          "0%, 100%": { opacity: 0.2 },
          "50%": { opacity: 1 },
        },
      },
      animation: {
        "fade-in-up": "fade-in-up 180ms ease-out",
        pulsecursor: "pulsecursor 1s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
