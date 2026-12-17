import { useMemo } from "react";
import { useTheme } from "../context/ThemeContext";

const read = (name) => {
  const [r, g, b] = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim().split(/\s+/);
  return `rgb(${r}, ${g}, ${b})`;
};

/** Chart libraries need real colour strings, so resolve the CSS variables for the active theme. */
export function useThemeColors() {
  const { dark } = useTheme();
  return useMemo(
    () => ({ primary: read("primary"), deep: read("deep"), line: read("line"), muted: read("muted"), ink: read("ink"), soft: read("soft"), card: read("card"), heat: [0, 1, 2, 3, 4].map((i) => read(`heat-${i}`)) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dark],
  );
}
