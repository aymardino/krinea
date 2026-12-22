"use client";

import { useSyncExternalStore } from "react";

/* Installing Krinea from the browser (D-74). Chrome and Edge announce that they can install the
   site with an event that also opens their dialog: it is kept from the first page on (the
   providers import this file) for the "Install" entry of the account menu. Safari and Firefox
   have no such event, and the entry then says where their own menu does it. */

type InstallEvent = Event & { prompt: () => Promise<unknown> };

let offer: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { offer = e as InstallEvent; changed(); });
  window.addEventListener("appinstalled", () => { offer = null; installed = true; changed(); });
}

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Whether this page runs as the installed app, in a window of its own. */
const standalone = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Whether there is something to install: not from the installed app, nor right after installing it. */
export function useInstallable(): boolean {
  return useSyncExternalStore(subscribe, () => !installed && !standalone(), () => false);
}

/** Opens the browser's own dialog. False when the browser has none to open, or refuses. */
export async function openInstallDialog(): Promise<boolean> {
  if (!offer) return false;
  const e = offer;
  offer = null;                // it opens the dialog once
  try {
    await e.prompt();
    return true;
  } catch {
    return false;
  }
}

export type InstallPlace = "ios" | "android" | "desktop";

/** Where the browser hides its own way of installing a site. An iPad says it is a Mac. */
export function installPlace(): InstallPlace {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/.test(ua) ? "android" : "desktop";
}
