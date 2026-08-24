import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { ThemeName, ThemePalettes } from '@/constants/theme';

// Hand-rolled localStorage persistence (same pattern and reasoning as
// store/index.ts — zustand/middleware's `persist` emits `import.meta` and
// kills the Metro web bundle). The theme is user-agnostic on purpose: a
// device's display preference isn't account data.
const THEME_STORAGE_KEY = 'nightcap.theme.v1';

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function storedChoice(): ThemeName | null {
  const raw = storage()?.getItem(THEME_STORAGE_KEY);
  return raw === 'light' || raw === 'dark' ? raw : null;
}

/**
 * The boot script in app/+html.tsx already resolved saved-choice → OS
 * preference → dark and stamped it on <html> before first paint; reading it
 * back keeps React and CSS agreeing from the first render.
 */
function currentDocumentTheme(): ThemeName {
  if (typeof document !== 'undefined') {
    const t = document.documentElement.getAttribute('data-rr-theme');
    if (t === 'light' || t === 'dark') return t;
  }
  return 'dark';
}

function applyToDocument(theme: ThemeName) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-rr-theme', theme);
  // Keep the browser chrome (address bar) colour in step.
  const meta = document.querySelector('meta[name="theme-color"]:not([media])');
  if (meta) meta.setAttribute('content', ThemePalettes[theme].bg);
}

interface ThemeContextValue {
  theme: ThemeName;
  /** Flip the theme and remember the choice on this device. */
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  toggleTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeName>(currentDocumentTheme);

  // Follow live OS-preference changes, but only until the user has made an
  // explicit choice — after that their choice wins.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => {
      if (storedChoice()) return;
      const next: ThemeName = e.matches ? 'light' : 'dark';
      applyToDocument(next);
      setTheme(next);
    };
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeName = prev === 'dark' ? 'light' : 'dark';
      try {
        storage()?.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Storage unavailable: the switch still applies for this session.
      }
      applyToDocument(next);
      return next;
    });
  }, []);

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}
