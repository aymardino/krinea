"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Stage } from "@/components/app/screening/shared";

/** What the list of a screening page shows, and the record on screen. */
export type ListState = {
  /** Several at once (none: no filter); a record shows when it matches any of them. */
  views: string[]; files: string[]; labels: string[];
  search: string; sort: string;
  /** Keywords clicked in their card: the records that mention all of them, or any. */
  kw: string[]; kwMode: "all" | "any";
  /** The first record of the page read, and the record on screen. */
  offset: number; current: number | null;
  /** Where that record stood in the page: when it leaves the list, the one that takes its place shows. */
  at: number;
};

const START: ListState = { views: ["todo"], files: [], labels: [], search: "", sort: "import", kw: [], kwMode: "all", offset: 0, current: null, at: 0 };
const number = (text: string | null) => (text && /^\d+$/.test(text) ? Number(text) : null);

// `known`: the views this person has. An address typed or sent by a colleague may name others.
function read(q: URLSearchParams, known: string[]): ListState {
  const views = q.getAll("view").flatMap((v) => v.split(",")).filter((v) => known.includes(v));
  return {
    views: q.get("view") === "all" ? [] : views.length ? views : START.views, files: q.getAll("file"), labels: q.getAll("label"),
    search: q.get("q") ?? "", sort: q.get("sort") ?? START.sort,
    kw: q.getAll("kw"), kwMode: q.get("kwm") === "any" ? "any" : "all",
    offset: number(q.get("from")) ?? 0, current: number(q.get("r")), at: 0,
  };
}

function write(s: ListState): string {
  const q = new URLSearchParams();
  if (s.views.join() !== START.views.join()) q.set("view", s.views.join(",") || "all");
  s.files.forEach((f) => q.append("file", f));
  s.labels.forEach((l) => q.append("label", l));
  if (s.search) q.set("q", s.search);
  if (s.sort !== START.sort) q.set("sort", s.sort);
  s.kw.forEach((k) => q.append("kw", k));
  if (s.kwMode === "any") q.set("kwm", "any");
  if (s.offset) q.set("from", String(s.offset));
  if (s.current !== null) q.set("r", String(s.current));
  return q.toString();
}

/** The list and the place in it, kept in the address of the page: a link leads to a view, and a
 *  reload comes back to the same record. Coming back by the tab, whose address says nothing, finds
 *  the page as it was left in this window. */
export function useList(rid: string, stage: Stage, known: string[]) {
  const params = useSearchParams();
  const kept = `krinea:list:${rid}:${stage}`;
  const [list, setList] = useState<ListState>(() => {
    if (params.size) return read(new URLSearchParams(params), known);
    try { return read(new URLSearchParams(window.sessionStorage.getItem(kept) ?? ""), known); } catch { return START; }
  });
  const address = write(list);
  const shown = params.toString();
  useEffect(() => {
    try { window.sessionStorage.setItem(kept, address); } catch { /* closed storage: the address is enough */ }
    if (new URLSearchParams(address).toString() !== shown) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${address ? `?${address}` : ""}`);
    }
  }, [address, shown, kept]);
  /** Another list: it is read from its start. */
  const change = useCallback((patch: Partial<ListState>) => setList((s) => ({ ...s, offset: 0, current: null, at: 0, ...patch })), []);
  /** Another place in the same list. */
  const move = useCallback((patch: Partial<Pick<ListState, "offset" | "current" | "at">>) => setList((s) => ({ ...s, ...patch })), []);
  const reset = useCallback(() => setList(START), []);
  const filtered = !!(list.files.length || list.labels.length || list.kw.length || list.search.trim());
  return { list, change, move, reset, filtered, key: JSON.stringify([list.views, list.files, list.labels, list.search, list.sort, list.kw, list.kwMode]) };
}
