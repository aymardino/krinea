"use client";

import { useSyncExternalStore } from "react";

// Below Tailwind's lg width (64rem, 1024 px) the pages of a review have no room for columns side
// by side. In rem as Tailwind has it, so that both agree when the browser's text is larger.
const NARROW = "not all and (min-width: 64rem)";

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
