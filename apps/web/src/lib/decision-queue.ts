"use client";

import { useSyncExternalStore } from "react";
import { api, ApiError, type StudyRecord, type User } from "@/lib/api";
import { isSessionExpired, lastSignedIn, onSession } from "@/lib/session";

/* The screening decisions on their way to the server (D-75).

   A decision is taken at once: the page goes on to the next record, and the decision waits here
   for its turn. They are sent one at a time, in the order they were taken, each with the reason,
   the note and the time of its own record. One that cannot leave (no network, a server that
   restarts, a session to open again) stays first in line and is tried again; one that the server
   refuses comes back to the page, which shows its record again and says why.

   The line lives outside the page, so that going to another tab of the review does not lose it. */

export type Decided = {
  key: number;
  /** Whose decision it is. */
  by: string;
  rid: string;
  stage: "ta" | "ft";
  id: number;
  title: string;
  decision: string;
  /** Settles the record for the team, rather than being the vote of its reviewer. */
  consensus: boolean;
  reason: string;
  note: string;
  seconds: number;
  /** The list and the page of it the record stood on, to come back to it. */
  list: string;
  offset: number;
};
export type Saved = Decided & { at: number };
export type Failed = Decided & { error: unknown };
type State = {
  waiting: Decided[];
  /** Those recorded lately, and when: a list read before that still shows their record as it was. */
  saved: Saved[];
  failed: Failed[];
  /** Why the first in line is not leaving. */
  held: "" | "offline" | "session" | "server";
};
type Said = { kind: "saved"; decided: Decided; record: StudyRecord; more: boolean } | { kind: "failed"; decided: Decided; error: unknown };

const EMPTY: State = { waiting: [], saved: [], failed: [], held: "" };
// A server that answers an error may be restarting: this many tries more before giving up.
const SERVER_TRIES = 4;
const SAVED_KEPT = 200;

let state = EMPTY;
let count = 0;
let running = false;
let flying: number | null = null;
let wake: (() => void) | null = null;
const readers = new Set<() => void>();
const ears = new Set<(said: Said) => void>();

const set = (patch: Partial<State>) => { state = { ...state, ...patch }; readers.forEach((l) => l()); };
const subscribe = (l: () => void) => { readers.add(l); return () => { readers.delete(l); }; };

// The browser asks before the page closes with decisions that have not left.
const onUnload = (e: BeforeUnloadEvent) => { if (state.waiting.length) e.preventDefault(); };

const post = (d: Decided) => api.post<StudyRecord>(`/reviews/${d.rid}/records/${d.id}/decision`, {
  stage: d.stage, decision: d.decision, reason: d.reason, note: d.note, seconds: d.seconds, as_consensus: d.consensus,
});

/** Waits before another try: for the network or the session to come back, or a while. */
const pause = (ms: number) => new Promise<void>((resolve) => {
  const end = () => {
    window.clearTimeout(timer);
    window.removeEventListener("online", end);
    unsubscribe();
    wake = null;
    resolve();
  };
  const timer = window.setTimeout(end, ms);
  window.addEventListener("online", end);
  const unsubscribe = onSession(end);
  wake = end;
});

async function run() {
  if (running) return;
  running = true;
  let tries = 0;
  while (state.waiting.length) {
    const d = state.waiting[0];
    let error: unknown;
    if (isSessionExpired()) error = new ApiError(401, "Session expired", { code: "not_signed_in" });
    else {
      flying = d.key;
      try {
        // The session has been opened again, by the same person: a vote is never sent in the name of
        // somebody else who signed in on this computer meanwhile.
        const who = lastSignedIn();
        if ((who && who !== d.by) || (state.held === "session" && (await api.get<User>("/auth/me")).id !== d.by)) throw new ApiError(403, "Another account has signed in");
        const record = await post(d);
        flying = null;
        tries = 0;
        const waiting = state.waiting.slice(1);
        set({ waiting, held: "", saved: [...state.saved, { ...d, at: Date.now() }].slice(-SAVED_KEPT) });
        ears.forEach((l) => l({ kind: "saved", decided: d, record, more: waiting.some((w) => w.rid === d.rid) }));
        continue;
      } catch (e) {
        flying = null;
        error = e;
      }
    }
    const status = error instanceof ApiError ? error.status : -1;
    const code = error instanceof ApiError ? error.code : "";
    tries += 1;
    if (status === 0) { set({ held: "offline" }); await pause(Math.min(15_000, 1000 * 2 ** tries)); continue; }
    if (code === "not_signed_in") { set({ held: "session" }); await pause(60_000); continue; }
    if ((status >= 500 || status === 429) && tries <= SERVER_TRIES) { set({ held: "server" }); await pause(500 * 2 ** tries); continue; }
    tries = 0;
    set({ waiting: state.waiting.slice(1), held: "", failed: [...state.failed.filter((f) => f.id !== d.id), { ...d, error }] });
    ears.forEach((l) => l({ kind: "failed", decided: d, error }));
  }
  running = false;
  window.removeEventListener("beforeunload", onUnload);
}

/** Takes a decision: it is sent when its turn comes. */
export function takeDecision(d: Omit<Decided, "key">) {
  count += 1;
  window.addEventListener("beforeunload", onUnload);
  set({ waiting: [...state.waiting, { ...d, key: count }], failed: state.failed.filter((f) => f.id !== d.id || f.stage !== d.stage) });
  void run();
}

/** Takes back a decision that has not left. False when it is too late: it is on its way or gone. */
export function dropWaiting(key: number): boolean {
  if (flying === key || !state.waiting.some((d) => d.key === key)) return false;
  set({ waiting: state.waiting.filter((d) => d.key !== key) });
  wake?.();
  return true;
}

/** Sends again what the server had refused. */
export function retryFailed(f: Failed) {
  const again: Omit<Decided, "key"> & { error?: unknown; key?: number } = { ...f };
  delete again.error;
  delete again.key;
  takeDecision(again);
}

export const forgetFailed = (key: number) => set({ failed: state.failed.filter((f) => f.key !== key) });

/** The decision on this record has been taken back: the lists show it as they read it. */
export const forgetSaved = (rid: string, stage: string, id: number) =>
  set({ saved: state.saved.filter((d) => !(d.rid === rid && d.stage === stage && d.id === id)) });

/** Calls `ear` each time a decision has been recorded or refused. */
export const onDecided = (ear: (said: Said) => void) => { ears.add(ear); return () => { ears.delete(ear); }; };

export const useDecisions = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);
