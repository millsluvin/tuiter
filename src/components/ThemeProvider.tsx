"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  isValidAppTheme,
  type AppTheme,
} from "@/lib/theme";

interface ThemeContextValue {
  theme: AppTheme;
  setTheme: (nextTheme: AppTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: DEFAULT_THEME,
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(DEFAULT_THEME);

  useEffect(() => {
    let resolved: AppTheme = DEFAULT_THEME;
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (isValidAppTheme(stored)) {
        resolved = stored;
      } else {
        const attr = document.documentElement.getAttribute("data-theme");
        if (isValidAppTheme(attr)) {
          resolved = attr;
        }
      }
    } catch {
      // Ignorar si localStorage no está accesible
    }

    setThemeState(resolved);
    applyThemeToDocument(resolved);

    function handleStorage(event: StorageEvent) {
      if (event.key === THEME_STORAGE_KEY && isValidAppTheme(event.newValue)) {
        setThemeState(event.newValue);
        applyThemeToDocument(event.newValue);
      }
    }

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const setTheme = useCallback((nextTheme: AppTheme) => {
    setThemeState(nextTheme);
    applyThemeToDocument(nextTheme);
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
