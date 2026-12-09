module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "var(--color-primary)",
        "primary-hover": "var(--color-primary-hover)",
        "primary-soft": "var(--color-primary-soft)",
        canvas: "var(--color-bg)",
        surface: "var(--color-card)",
        stroke: "var(--color-border)",
        heading: "var(--color-text)",
        muted: "var(--color-text-muted)",
        "sidebar-active": "var(--color-sidebar-active)",
      },
    },
  },
};
