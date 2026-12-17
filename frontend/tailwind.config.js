/** Colours resolve to CSS variables (see src/styles/index.css) so light/dark themes swap in one place. */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        page: v("page"),
        card: v("card"),
        line: v("line"),
        ink: v("ink"),
        muted: v("muted"),
        "muted-strong": v("muted-strong"),
        primary: v("primary"),
        deep: v("deep"),
        btn: v("btn"),
        "btn-hover": v("btn-hover"),
        lavender: v("lavender"),
        soft: v("soft"),
        danger: v("danger"),
        success: v("success"),
        warn: v("warn"),
      },
      fontFamily: {
      sans: ['"Times New Roman"', "Times", "serif"],
      display: ['"Times New Roman"', "Times", "serif"],
    },
      boxShadow: {
        card: "0 1px 2px rgb(var(--shadow) / 0.05), 0 4px 16px rgb(var(--shadow) / 0.06)",
        pop: "0 12px 40px rgb(var(--shadow) / 0.22)",
      },
      borderRadius: { xl2: "1.25rem" },
    },
  },
  plugins: [],
};
