import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

interface ThemeContextValue {
  themeMode: ThemeMode;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  setDarkScopeActive: (active: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved =
        localStorage.getItem('pagefy_theme') ||
        localStorage.getItem('pagefy_admin_theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [darkScopeActive, setDarkScopeActive] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (darkScopeActive && themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('pagefy_theme', themeMode);
      localStorage.setItem('pagefy_admin_theme', themeMode);
    } catch {
      // Silencioso caso storage esteja bloqueado
    }
  }, [themeMode, darkScopeActive]);

  function toggleTheme() {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  return (
    <ThemeContext.Provider
      value={{ themeMode, toggleTheme, setThemeMode, setDarkScopeActive }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme deve ser usado dentro de ThemeProvider');
  }
  return ctx;
}
