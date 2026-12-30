"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY, type Theme } from "@/lib/theme-script";

/* Light, dark, or as the system is (D-82). The choice stays in this browser, in localStorage:
   nothing is sent. The script of the layout (theme-script.ts) applies it before the page is
   painted; from then on this file does, when the choice or the system changes. */

export const THEMES: readonly Theme[] = ["light", "dark", "system"];
const DARK = "(prefers-color-scheme: dark)";

const listeners = new Set<() => void>();
let unsaved: Theme | null = null;      // the choice when the browser refuses to keep it

function chosen(): Theme {
  if (unsaved) return unsaved;
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "dark" || v === "system" ? v : "light";
  } catch {
    return "light";
  }
}

const isDark = () => {
  const theme = chosen();
  return theme === "dark" || (theme === "system" && window.matchMedia(DARK).matches);
};

/** Puts the class of the theme on the root, which globals.css reads. */
export function applyTheme(): void {
  document.documentElement.classList.toggle("dark", isDark());
}

const changed = () => { applyTheme(); listeners.forEach((f) => f()); };

function subscribe(f: () => void) {
  // One set of listeners for the page: another tab that chooses, and the system that turns.
  if (!listeners.size) {
    window.addEventListener("storage", changed);
    window.matchMedia(DARK).addEventListener("change", changed);
  }
  listeners.add(f);
  return () => {
    listeners.delete(f);
    if (!listeners.size) {
      window.removeEventListener("storage", changed);
      window.matchMedia(DARK).removeEventListener("change", changed);
    }
  };
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
    unsaved = null;
  } catch {
    unsaved = theme;
  }
  changed();
}

/** The choice of the person: light, dark or system. */
export const useTheme = (): Theme => useSyncExternalStore(subscribe, chosen, () => "light");

/** Whether the page is dark now. */
export const useDark = (): boolean => useSyncExternalStore(subscribe, isDark, () => false);
