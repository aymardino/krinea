"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type Extraction } from "@/lib/api";
import { readKept, sortKept, writeKept, type Kept } from "./kept";
import { valuesOf, type Values } from "./rules";

/** `waiting`: typed, not sent yet; `failed`: the server did not take it, it will be sent again. */
export type SaveState = "idle" | "waiting" | "saving" | "saved" | "failed";
export type Change = { name: string; before: string; after: string };
/** What changed under the form while it was open, and by whom ("" for a new draft of the AI). */
export type Changes = { by: string; ai: boolean; fields: Change[] };

const PAUSE_MS = 900;            // after the last key
const RETRY_MS = 10_000;

export const extractionKey = (rid: string, id: number) => ["extraction", rid, id] as const;

/** Every extraction of the review, without the texts of the papers. */
export const extractionsQuery = (rid: string) => ({
  queryKey: ["extractions", rid], queryFn: () => api.get<Extraction[]>(`/reviews/${rid}/extraction`), staleTime: 10_000,
});

/** Reads the extraction of a study; null when nobody has started it, which the list knows. An
 *  answer older than what a save has brought since is not taken: the form would show the former value. */
export function useReadExtraction(rid: string) {
  const qc = useQueryClient();
  return useCallback(async (id: number): Promise<Extraction | null> => {
    let next: Extraction | null = null;
    if ((await qc.fetchQuery(extractionsQuery(rid))).some((e) => e.record_id === id)) {
      try {
        next = await api.get<Extraction>(`/reviews/${rid}/extraction/${id}`);
      } catch (e) {
        if (!(e instanceof ApiError && e.code === "extraction_missing")) throw e;
      }
    }
    const have = qc.getQueryData<Extraction | null>(extractionKey(rid, id));
    return have && have.version > (next?.version ?? 0) ? have : next;
  }, [qc, rid]);
}

/** Puts the answer of a save in place of what the pages had, without asking the server again. The
 *  text of the paper only comes with a reading, and is kept from it. */
export function useAccept(rid: string) {
  const qc = useQueryClient();
  return useCallback((next: Extraction) => {
    const key = extractionKey(rid, next.record_id);
    const before = qc.getQueryData<Extraction | null>(key);
    const whole = { ...next, text_extracted: next.text_extracted || before?.text_extracted || "" };
    qc.setQueryData<Extraction | null>(key, whole);
    qc.setQueryData<Extraction[]>(["extractions", rid], (list) => list && [...list.filter((e) => e.record_id !== next.record_id), { ...next, text_extracted: "" }]);
    if (before?.status !== next.status) void qc.invalidateQueries({ queryKey: ["review", rid] });
    return whole;
  }, [qc, rid]);
}

const changesBetween = (before: Extraction | null, after: Extraction | null, mine: (name: string) => boolean): Change[] => {
  const a = valuesOf(before), b = valuesOf(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((n) => (a[n] ?? "") !== (b[n] ?? "") && !mine(n))
    .map((n) => ({ name: n, before: a[n] ?? "", after: b[n] ?? "" }));
};

/** The values of a form, saved as they are typed. What is on screen is what the server has, with
 *  what is being typed over it: a draft of the AI that ends or a colleague's correction shows up
 *  without taking away a field under way. What has not reached the server is kept in the browser
 *  (kept.ts) and sent again; it is also sent when the form goes away, whichever way it is left. */
export function useDraft({ rid, id, userId, extraction, editable, onLeftUnsaved }: {
  rid: string; id: number; userId: string; extraction: Extraction | null; editable: boolean; onLeftUnsaved: (names: string[]) => void;
}) {
  const accept = useAccept(rid);
  const [start] = useState(() => (editable ? sortKept(readKept(userId, rid, id), valuesOf(extraction)) : { back: {}, clash: {} }));
  const edits = useRef<Kept>(start.back);
  const [typed, setTyped] = useState<Kept>(start.back);
  const waiting = useRef<Kept>(start.clash);            // kept as well, until the person chooses
  const [clash, setClash] = useState<Kept>(start.clash);
  const [state, setState] = useState<SaveState>(Object.keys(start.back).length ? "waiting" : "idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [keeps, setKeeps] = useState(true);             // whether this browser can keep what is typed
  const [changes, setChanges] = useState<Changes | null>(null);
  const latest = useRef(extraction);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flight = useRef<Promise<unknown> | null>(null);
  const quiet = useRef(false);

  const url = `/reviews/${rid}/extraction/${id}`;
  const shown = valuesOf(extraction);
  const values: Values = { ...shown, ...Object.fromEntries(Object.entries(typed).map(([k, x]) => [k, x.value])) };

  /** Keeps the edits in step: on screen, and in the browser. */
  const put = useCallback((next: Kept) => {
    edits.current = next;
    setTyped(next);
    setKeeps(writeKept(userId, rid, id, { ...waiting.current, ...next }));
  }, [userId, rid, id]);

  /** Takes what the server has, and says what it changes on screen that was not typed here. */
  const take = useCallback((next: Extraction | null, mine: (name: string) => boolean): Change[] => {
    const before = latest.current;
    if (next === before) return [];
    latest.current = next;
    const fields = changesBetween(before, next, (n) => mine(n) || n in edits.current);
    const hush = quiet.current;
    quiet.current = false;
    const ai = !!next && JSON.stringify(next.ai_values) !== JSON.stringify(before?.ai_values ?? {});
    // The first draft of the AI fills an empty form: there is nothing to compare it with.
    if (hush || !fields.length || (!before && ai)) return [];
    setChanges((old) => ({
      by: ai ? "" : next?.edited_by || next?.verified_by || "", ai,
      fields: [...(old?.fields ?? []).filter((x) => !fields.some((y) => y.name === x.name)), ...fields],
    }));
    return fields;
  }, []);

  /** Sends what is typed. Returns the study as the server has it, and whether somebody else had
   *  changed other fields of it. */
  const flush = useCallback(async (): Promise<{ extraction: Extraction | null; foreign: boolean }> => {
    clearTimeout(timer.current);
    while (flight.current) await flight.current.catch(() => {});
    const sent = edits.current;
    const names = Object.keys(sent);
    if (!names.length) return { extraction: latest.current, foreign: false };
    setState("saving");
    const call = api.patch<Extraction>(url, { values: Object.fromEntries(names.map((n) => [n, sent[n].value])) });
    flight.current = call;
    try {
      const next = accept(await call);
      const fields = take(next, (n) => names.includes(n));
      const left = Object.fromEntries(Object.entries(edits.current).filter(([n, x]) => x.value !== sent[n]?.value));
      put(left);
      setError(null);
      setSavedAt(new Date());
      setState(Object.keys(left).length ? "waiting" : "saved");
      return { extraction: next, foreign: fields.length > 0 };
    } catch (e) {
      setError(e);
      setState("failed");
      throw e;
    } finally {
      flight.current = null;
    }
  }, [accept, put, take, url]);

  const edit = useCallback((name: string, value: string) => {
    const base = edits.current[name]?.base ?? valuesOf(latest.current)[name] ?? "";
    const next = { ...edits.current, [name]: { value, base } };
    // Typed back to what the server has: nothing to send, unless a save is under way.
    if (value === (valuesOf(latest.current)[name] ?? "") && !flight.current) delete next[name];
    put(next);
    setState(Object.keys(next).length ? "waiting" : "idle");
    if (!Object.keys(next).length) setError(null);
  }, [put]);

  /** Forgets what is typed: it has been verified, or given up. */
  const settle = useCallback(() => {
    clearTimeout(timer.current);
    waiting.current = {};
    put({});
    setClash({});
    setChanges(null);
    setError(null);
    setState("idle");
  }, [put]);

  // A change on the server: a draft of the AI that ended, a colleague's save.
  useEffect(() => { take(extraction, () => false); }, [extraction, take]);

  // Sent once the person stops typing, and again after a failure that another try can solve.
  useEffect(() => {
    if (!editable || !Object.keys(typed).length || state === "saving") return;
    // A refusal is not asked again by itself: another try would get the same answer.
    if (state === "failed" && error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 429) return;
    const wait = setTimeout(() => { flush().catch(() => {}); }, state === "failed" ? RETRY_MS : PAUSE_MS);
    timer.current = wait;
    return () => clearTimeout(wait);
  }, [editable, typed, state, error, flush]);

  // Sent at once when the network comes back, when the tab goes out of sight or comes back (from
  // a new sign-in, perhaps) and when the page is closed, by a request that outlives it.
  useEffect(() => {
    const now = () => { if (Object.keys(edits.current).length) flush().catch(() => {}); };
    const close = () => {
      const left = Object.entries(edits.current);
      if (!left.length) return;
      void fetch(api.url(url), {
        method: "PATCH", keepalive: true, credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: Object.fromEntries(left.map(([n, x]) => [n, x.value])) }),
      }).catch(() => {});
    };
    window.addEventListener("online", now);
    window.addEventListener("pagehide", close);
    document.addEventListener("visibilitychange", now);
    return () => { window.removeEventListener("online", now); window.removeEventListener("pagehide", close); document.removeEventListener("visibilitychange", now); };
  }, [flush, url]);

  // The form goes away (list, Back, another study): what is left is sent, and if it cannot be, the
  // person is told where it is.
  const left = useRef(onLeftUnsaved);
  useEffect(() => { left.current = onLeftUnsaved; }, [onLeftUnsaved]);
  useEffect(() => () => {
    if (Object.keys(edits.current).length) flush().catch(() => left.current(Object.keys(edits.current)));
  }, [flush]);

  return {
    values, edit, flush, settle, state, savedAt, error, changes,
    /** The fields typed here that the server does not have yet. */
    unsaved: Object.keys(typed),
    /** Nothing is lost by leaving: all is saved, or this browser keeps the rest. */
    safe: keeps && !error,
    keeps,
    dismissChanges: useCallback(() => setChanges(null), []),
    /** For an action whose result was asked for: what it changes is not announced. */
    hush: useCallback(() => { quiet.current = true; }, []),
    /** Found in this browser when the form opened, and put back in it. */
    back: Object.keys(start.back),
    clash,
    answerClash: useCallback((mine: boolean) => {
      const now = valuesOf(latest.current);
      const back = Object.fromEntries(Object.entries(waiting.current).map(([n, x]) => [n, { value: x.value, base: now[n] ?? "" }]));
      waiting.current = {};
      setClash({});
      put(mine ? { ...back, ...edits.current } : edits.current);
      if (mine) setState("waiting");
    }, [put]),
  };
}
