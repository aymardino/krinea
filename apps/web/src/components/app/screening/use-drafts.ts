"use client";

import { useCallback, useState } from "react";
import type { Stage } from "@/components/app/screening/shared";

/** What has been typed for a record and has not left the page. */
export type Draft = { reason?: string; note?: string; labels?: string };
type Drafts = { [record: string]: Draft };

/** The reasons, the notes and the labels typed before a decision, by record: going on to another
 *  one, to another page or reloading does not lose them. They last as long as the window. */
export function useDrafts(rid: string, stage: Stage) {
  const kept = `krinea:drafts:${rid}:${stage}`;
  const [drafts, setDrafts] = useState<Drafts>(() => {
    try { return JSON.parse(window.sessionStorage.getItem(kept) ?? "{}") as Drafts; } catch { return {}; }
  });
  const save = useCallback((next: (d: Drafts) => Drafts) => setDrafts((d) => {
    const all = next(d);
    try { window.sessionStorage.setItem(kept, JSON.stringify(all)); } catch { /* kept in the page only */ }
    return all;
  }), [kept]);
  const write = useCallback((key: string, patch: Draft) => save((d) => ({ ...d, [key]: { ...d[key], ...patch } })), [save]);
  const drop = useCallback((key: string, ...fields: (keyof Draft)[]) => save((d) => {
    const { [key]: mine, ...rest } = d;
    if (!mine) return d;
    const left = { ...mine };
    if (fields.length) for (const f of fields) delete left[f];
    return fields.length && Object.keys(left).length ? { ...rest, [key]: left } : rest;
  }), [save]);
  return { drafts, write, drop };
}
