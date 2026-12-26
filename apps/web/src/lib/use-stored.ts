"use client";

import { useCallback, useSyncExternalStore } from "react";

// A choice of this browser (a panel left open, a hint already read), kept in its storage. Where the
// storage is closed (private window, full disk), the choice lasts as long as the page.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

const read = (key: string): string | null => {
  if (memory.has(key)) return memory.get(key) ?? null;
  try { return window.localStorage.getItem(key); } catch { return null; }
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => { listeners.delete(l); window.removeEventListener("storage", l); };
};

/** A choice remembered in this browser under `krinea:<name>`, `fallback` until one is made. */
export function useStored<T extends string>(name: string, fallback: T): [T, (value: T) => void] {
  const key = `krinea:${name}`;
  const value = useSyncExternalStore(subscribe, () => (read(key) as T | null) ?? fallback, () => fallback);
  const set = useCallback((v: T) => {
    try { window.localStorage.setItem(key, v); memory.delete(key); } catch { memory.set(key, v); }
    listeners.forEach((l) => l());
  }, [key]);
  return [value, set];
}
