"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Plus, X } from "lucide-react";
import { api, type KeywordCounts, type Review } from "@/lib/api";
import { useErrorToast } from "@/lib/errors";
import { cn, formatNumber } from "@/lib/utils";

type Kind = "include" | "exclude";
type Lists = { [k in Kind]: string[] };
const EMPTY: Lists = { include: [], exclude: [] };

/** Keywords typed or pasted at once: commas, semicolons, tabs and line breaks all separate
 *  them, so a column copied from a spreadsheet or a list from a document goes in as is. */
export function splitKeywords(text: string): string[] {
  return text.split(/[,;\t\r\n]+/).map((s) => s.trim()).filter(Boolean);
}

/** One pair of keyword lists (green to include, red to exclude), editable in place. A click
 *  on a keyword adds it to the queue's filter, or takes it out. */
function KeywordLists({ title, lists, counts, editable, pending, picked, onSave, onPick }: {
  title?: string; lists: Lists; counts?: KeywordCounts | KeywordCounts["search"]; editable: boolean; pending: boolean;
  picked: string[]; onSave: (next: Lists) => void; onPick: (keyword: string) => void;
}) {
  const t = useTranslations("review.screening");
  const c = useTranslations("common");
  const locale = useLocale();
  const id = useId();
  const [draft, setDraft] = useState<{ [k in Kind]: string }>({ include: "", exclude: "" });
  const n = (kind: Kind, kw: string) => counts?.[kind].find((k) => k.keyword === kw)?.n;
  const isPicked = (kw: string) => picked.some((p) => p.toLowerCase() === kw.toLowerCase());
  const addText = (kind: Kind, text: string) => {
    const known = new Set(lists[kind].map((k) => k.toLowerCase()));
    const items: string[] = [];
    for (const k of splitKeywords(text)) {
      if (!known.has(k.toLowerCase())) { known.add(k.toLowerCase()); items.push(k); }
    }
    setDraft((d) => ({ ...d, [kind]: "" }));
    if (items.length) onSave({ ...lists, [kind]: [...lists[kind], ...items] });
  };
  const add = (kind: Kind) => addText(kind, draft[kind]);
  const remove = (kind: Kind, kw: string) => onSave({ ...lists, [kind]: lists[kind].filter((k) => k !== kw) });

  return (
    <div className="mt-3 first:mt-2">
      {title && <h3 className="text-xs font-medium text-foreground">{title}</h3>}
      {/* Side by side when the card is wide enough (under the record), else one above the other.
          The single column is set too, so that a long keyword is cut to the card instead of
          widening it. */}
      <div className="grid grid-cols-1 gap-x-6 @xl:grid-cols-2">
      {(["include", "exclude"] as Kind[]).map((kind) => (
        <div key={kind} className="mt-2">
          <p id={`${id}-${kind}`} className={cn("flex items-center gap-1 text-xs font-medium", kind === "include" ? "text-include" : "text-exclude")}>
            {kind === "include" ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}{t(kind === "include" ? "includeKw" : "excludeKw")}
          </p>
          <ul aria-labelledby={`${id}-${kind}`} className="mt-1.5 flex flex-wrap gap-1.5">
            {lists[kind].map((kw) => (
              <li key={kw} className={cn("inline-flex max-w-full items-center rounded-md text-xs", kind === "include" ? "bg-include-bg text-include" : "bg-exclude-bg text-exclude",
                                         isPicked(kw) && "ring-2 ring-current")}>
                <button type="button" className={cn("flex min-h-6 min-w-0 items-center gap-1 rounded-md px-1.5 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-9", editable && "pr-0.5")} aria-pressed={isPicked(kw)}
                        title={t(isPicked(kw) ? "kwRemove" : "filterBy", { keyword: kw })} onClick={() => onPick(kw)}>
                  <span className="min-w-0 truncate">{kw}</span>
                  {n(kind, kw) !== undefined && <span className="tabular-nums">{formatNumber(n(kind, kw)!, locale)}</span>}
                </button>
                {editable && (
                  <button type="button" aria-label={t("kwDelete", { keyword: kw })} className="flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-9" onClick={() => remove(kind, kw)} disabled={pending}><X className="size-3" aria-hidden /></button>
                )}
              </li>
            ))}
            {!lists[kind].length && !editable && <li className="text-xs text-muted-foreground">{c("none")}</li>}
          </ul>
          {editable && (
            <form className="mt-1.5 flex gap-1" onSubmit={(e) => { e.preventDefault(); add(kind); }}>
              <input
                className="h-8 min-w-0 flex-1 rounded-md border border-input bg-card px-2 text-xs outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11 pointer-coarse:text-base"
                aria-label={t(kind === "include" ? "addInclude" : "addExclude")}
                placeholder={t(kind === "include" ? "addInclude" : "addExclude")}
                value={draft[kind]}
                onChange={(e) => setDraft((d) => ({ ...d, [kind]: e.target.value }))}
                onPaste={(e) => {
                  // A one-line field drops line breaks: a pasted list is split here instead.
                  const text = e.clipboardData.getData("text");
                  if (!/[\t\r\n]/.test(text)) return;
                  e.preventDefault();
                  addText(kind, `${draft[kind]}\n${text}`);
                }}
                disabled={pending}
              />
              <button type="submit" aria-label={t(kind === "include" ? "addInclude" : "addExclude")} className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-input text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11" disabled={!draft[kind].trim() || pending}><Plus className="size-3.5" aria-hidden /></button>
            </form>
          )}
        </div>
      ))}
      </div>
    </div>
  );
}

/** Highlight keywords, editable right where they are used (under the record on the screening
 *  pages; the card lays its two lists side by side when it has the width). The review's
 *  own keywords apply to every record; when one search (imported file) is selected, its own
 *  keywords are shown too, and they are highlighted on the records that search found.
 *  Green ones mark text to include, red ones text to exclude; `*` is a wildcard. */
export function KeywordsCard({ review, counts, editable, picked = [], onPick, onChanged, search }: {
  review: Review; counts?: KeywordCounts; editable: boolean; picked?: string[]; onPick: (keyword: string) => void; onChanged: () => void;
  search?: { importId: string; label: string };
}) {
  const t = useTranslations("review.screening");
  const c = useTranslations("common");
  const qc = useQueryClient();
  const onError = useErrorToast();
  const general: Lists = { include: review.criteria.highlight_include, exclude: review.criteria.highlight_exclude };
  const bySearch = review.criteria.search_keywords ?? {};
  const own: Lists = search ? (bySearch[search.importId] ?? EMPTY) : EMPTY;
  const hasSearchKeywords = Object.values(bySearch).some((l) => l.include.length || l.exclude.length);
  const done = { onSuccess: () => { qc.invalidateQueries({ queryKey: ["keywords", review.id] }); onChanged(); toast.success(c("saved")); },
                 onError };

  const saveGeneral = useMutation({
    mutationFn: (next: Lists) => api.patch<Review>(`/reviews/${review.id}`, { criteria: { highlight_include: next.include, highlight_exclude: next.exclude } }),
    ...done,
  });
  const saveSearch = useMutation({
    mutationFn: (next: Lists) => api.put<Lists>(`/reviews/${review.id}/imports/${search!.importId}/keywords`, next),
    ...done,
  });

  const empty = !general.include.length && !general.exclude.length && !own.include.length && !own.exclude.length;
  if (!editable && empty && !hasSearchKeywords) return null;
  return (
    <div className="@container rounded-lg border border-border bg-card p-4">
      <h2 className="text-[0.8125rem] font-semibold">{t("keywordsTitle")}</h2>
      <KeywordLists title={search ? t("kwReview") : undefined} lists={general} counts={counts} editable={editable} picked={picked}
                    pending={saveGeneral.isPending} onSave={(next) => saveGeneral.mutate(next)} onPick={onPick} />
      {search && (
        <div className="mt-4 border-t border-border pt-3">
          <KeywordLists key={search.importId} title={t("kwSearch", { file: search.label })} lists={own} counts={counts?.search} editable={editable} picked={picked}
                        pending={saveSearch.isPending} onSave={(next) => saveSearch.mutate(next)} onPick={onPick} />
          <p className="mt-2 text-xs text-muted-foreground">{t("kwSearchHint")}</p>
        </div>
      )}
      {!search && hasSearchKeywords && <p className="mt-3 text-xs text-muted-foreground">{t("kwSearchFilterHint")}</p>}
      {editable && <p className="mt-2 text-xs text-muted-foreground">{t("keywordHint")}</p>}
    </div>
  );
}
