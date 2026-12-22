"use client";

import { useSyncExternalStore } from "react";

// Below Tailwind's lg width (1024 px) the pages of a review have no room for columns side by side.
const NARROW = "(max-width: 1023.98px)";

const subscribe = (changed: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

/** Whether the window is a phone's or as narrow as one: the application then shows one thing at
 *  a time, with its tabs at the bottom of the window (D-74). False on the server. */
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(NARROW).matches, () => false);
}
