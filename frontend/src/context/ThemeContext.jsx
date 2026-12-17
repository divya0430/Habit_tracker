import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";

const KEY = "habitflow.theme";
const ThemeContext = createContext(null);

const systemPrefersDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

export function ThemeProvider({ children }) {
  const { user, updateProfile } = useAuth();
  const [theme, setThemeState] = useState(() => localStorage.getItem(KEY) || "light");
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const dark = theme === "dark" || (theme === "system" && systemDark);

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e) => setSystemDark(e.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#151222" : "#FAF8FF");
  }, [dark]);

  // Adopt the theme saved on the account when someone signs in on a new device.
  useEffect(() => {
    if (user?.theme && user.theme !== theme) {
      setThemeState(user.theme);
      localStorage.setItem(KEY, user.theme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const setTheme = useCallback(
    (next) => {
      setThemeState(next);
      localStorage.setItem(KEY, next);
      if (user) updateProfile({ theme: next }).catch(() => {}); // local choice still applies if saving fails
    },
    [user, updateProfile],
  );

  const value = useMemo(() => ({ theme, dark, setTheme }), [theme, dark, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
