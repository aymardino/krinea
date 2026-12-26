"use client";

import { useSyncExternalStore } from "react";

// Set when the API answers that nobody is signed in while a page of the application is open: the
// session has expired, or was closed in another tab. The page stays as it is, with what was being
// written in it, under a dialog that says how to come back (SessionExpired).
let expired = false;
const listeners = new Set<() => void>();

export function setSessionExpired(value: boolean) {
  if (expired === value) return;
  expired = value;
  listeners.forEach((l) => l());
}

export const isSessionExpired = () => expired;

// Who signed in last in this window, when somebody has since it was opened.
let user: string | null = null;
export const lastSignedIn = () => user;

/** Somebody has just signed in, in this window: what was waiting for a session can leave. */
export function signedIn(id: string) {
  user = id;
  expired = false;
  listeners.forEach((l) => l());
}

/** Calls `l` when the session expires, and when somebody has signed in again. */
export const onSession = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const useSessionExpired = () => useSyncExternalStore(onSession, () => expired, () => false);
