"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Values } from "./rules";

/** What was typed in a form and has not reached the server yet, kept in this browser until it has:
 *  a page closed, reloaded or left while the network is down loses nothing. `base` is what the
 *  field held on the server when it was typed over, to tell whether somebody changed it since. */
type Kept = { [field: string]: { value: string; base: string } };

const PREFIX = "krinea.extraction";
const CHANGED = "krinea:extraction-kept";
const keyOf = (userId: string, rid: string, id: number) => `${PREFIX}.${userId}.${rid}.${id}`;

export function readKept(userId: string, rid: string, id: number): Kept {
  try {
    const raw = JSON.parse(window.localStorage.getItem(keyOf(userId, rid, id)) ?? "{}") as Kept;
    return Object.fromEntries(Object.entries(raw).filter(([, x]) => typeof x?.value === "string" && typeof x?.base === "string"));
  } catch {
    return {};
  }
}

/** False when this browser keeps nothing (storage full or refused). */
export function writeKept(userId: string, rid: string, id: number, kept: Kept): boolean {
  let ok = true;
  try {
    if (Object.keys(kept).length) window.localStorage.setItem(keyOf(userId, rid, id), JSON.stringify(kept));
    else window.localStorage.removeItem(keyOf(userId, rid, id));
  } catch {
    ok = !Object.keys(kept).length;
  }
  window.dispatchEvent(new Event(CHANGED));
  return ok;
}

/** What is kept, against what the server has now: the values to put back in the form, and those of
 *  fields that somebody changed since, for the person to choose. */
export function sortKept(kept: Kept, server: Values): { back: Kept; clash: Kept } {
  const back: Kept = {}, clash: Kept = {};
  for (const [name, x] of Object.entries(kept)) {
    const now = server[name] ?? "";
    if (now === x.value) continue;
    (now === x.base ? back : clash)[name] = x;
  }
  return { back, clash };
}

/** The studies of a review that have something kept in this browser, for the list to say so. */
export function useKeptStudies(userId: string, rid: string): number[] {
  const subscribe = useCallback((changed: () => void) => {
    window.addEventListener(CHANGED, changed);
    window.addEventListener("storage", changed);
    return () => { window.removeEventListener(CHANGED, changed); window.removeEventListener("storage", changed); };
  }, []);
  const found = useSyncExternalStore(subscribe, () => {
    const start = keyOf(userId, rid, 0).slice(0, -1);
    try {
      return Object.keys(window.localStorage).filter((k) => k.startsWith(start)).map((k) => k.slice(start.length)).sort().join(" ");
    } catch {
      return "";
    }
  }, () => "");
  return found ? found.split(" ").map(Number) : [];
}

export type { Kept };
