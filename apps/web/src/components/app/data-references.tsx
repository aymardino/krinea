"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { api, type ImportRow, type RecordPage, type StudyRecord } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { useNarrow } from "@/lib/use-narrow";
import { Pager } from "@/components/app/pager";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { Skeleton } from "@/components/ui/misc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const SIZE = 50;
const ALL = "all";
const STATUSES = ["pending", "include", "maybe", "exclude", "conflict"] as const;
const SORTS = ["import", "title", "year_desc", "year", "author", "journal"] as const;

/** Every reference of the review, a page at a time, to look one up or to see what a file brought.
 *  Those set aside as duplicates are in the list, unless a decision is asked for. */
export function References({ rid, imports, total }: { rid: string; imports: ImportRow[]; total: number }) {
  const t = useTranslations("review.data");
  const status = useTranslations("review.overview.status");
  const one = useTranslations("review.data.status");
  const sorts = useTranslations("review.screening.sort");
  const locale = useLocale();
  const narrow = useNarrow();
  const [typed, setTyped] = useState("");
  const [filters, setFilters] = useState({ search: "", file: ALL, status: ALL, sort: "import" });
  const [page, setPage] = useState(0);
  const set = (patch: Partial<typeof filters>) => { setFilters((f) => ({ ...f, ...patch })); setPage(0); };
  useEffect(() => {
    if (typed === filters.search) return;
    const later = setTimeout(() => { setFilters((f) => ({ ...f, search: typed })); setPage(0); }, 300);
    return () => clearTimeout(later);
  }, [typed, filters.search]);

  const params = new URLSearchParams({ stage: filters.status === ALL ? "all" : "ta", view: filters.status, sort: filters.sort, limit: String(SIZE), offset: String(page * SIZE) });
  if (filters.search.trim()) params.set("search", filters.search.trim());
  if (filters.file !== ALL) params.set("import_id", filters.file);
  const list = useQuery<RecordPage>({ queryKey: ["records", rid, "references", params.toString()], queryFn: () => api.get(`/reviews/${rid}/records?${params}`), placeholderData: keepPreviousData });
  const filtered = !!filters.search.trim() || filters.file !== ALL || filters.status !== ALL;
  const tag = (r: StudyRecord) => (r.is_duplicate ? <Badge variant="secondary">{t("duplicateTag")}</Badge> : <StatusBadge status={r.ta_status} label={one(r.ta_status as "include")} />);
  const pdf = (r: StudyRecord) => (r.has_pdf ? t("pdf.yes") : r.pdf_status === "not_retrieved" ? t("pdf.never") : "");
  const n = list.data?.total ?? 0;

  if (!total) return <p className="rounded-lg border border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground">{t("noRecordYet")}</p>;
  return (
    <section aria-label={t("tabs.references")} className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <Field label={t("find")} className="col-span-2 lg:col-span-1">{(p) => (
          <div className="relative"><Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><Input {...p} type="search" className="pl-8" placeholder={t("findIn")} value={typed} onChange={(e) => setTyped(e.target.value)} /></div>
        )}</Field>
        <Field label={t("columns.file")}>{(p) => (
          <Select value={filters.file} onValueChange={(file) => set({ file })}><SelectTrigger {...p}><SelectValue /></SelectTrigger><SelectContent><SelectItem value={ALL}>{t("allFiles")}</SelectItem>{imports.map((i) => <SelectItem key={i.id} value={i.id}>{i.filename}</SelectItem>)}</SelectContent></Select>
        )}</Field>
        <Field label={t("columns.status")}>{(p) => (
          <Select value={filters.status} onValueChange={(s) => set({ status: s })}><SelectTrigger {...p}><SelectValue /></SelectTrigger><SelectContent><SelectItem value={ALL}>{t("allStatuses")}</SelectItem>{STATUSES.map((s) => <SelectItem key={s} value={s}>{status(s)}</SelectItem>)}</SelectContent></Select>
        )}</Field>
        <Field label={t("sortBy")} className="max-lg:col-span-2">{(p) => (
          <Select value={filters.sort} onValueChange={(sort) => set({ sort })}><SelectTrigger {...p}><SelectValue /></SelectTrigger><SelectContent>{SORTS.map((s) => <SelectItem key={s} value={s}>{sorts(s)}</SelectItem>)}</SelectContent></Select>
        )}</Field>
      </div>

      {loadFailed(list) ? <LoadError query={list} title={t("recordsFailed")} /> : !list.data ? <Skeleton className="h-96" /> : !n ? (
        <div className="rounded-lg border border-border bg-card px-5 py-8 text-center text-sm">
          <p className="text-muted-foreground">{t("noMatch")}</p>
          {filtered && <Button variant="outline" size="sm" className="mt-3" onClick={() => { setTyped(""); set({ search: "", file: ALL, status: ALL }); }}>{t("clearFilters")}</Button>}
        </div>
      ) : (
        <div className={cn("space-y-3 transition-opacity", list.isPlaceholderData && "opacity-60")}>
          {narrow ? (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {list.data.items.map((r) => (
                <li key={r.id} className="px-4 py-3">
                  <p className={cn("break-words text-sm font-medium", r.is_duplicate && "text-muted-foreground")}>{r.title || t("untitled")}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">{tag(r)}<span className="min-w-0 break-words">{[r.authors.split(/;/)[0], r.year, r.source_db, pdf(r)].filter(Boolean).join(" · ")}</span></div>
                </li>
              ))}
            </ul>
          ) : (
            <Table>
              <THead><TR><TH>{t("columns.title")}</TH><TH>{t("columns.year")}</TH><TH>{t("columns.database")}</TH><TH>{t("columns.status")}</TH><TH>{t("columns.pdf")}</TH></TR></THead>
              <TBody>
                {list.data.items.map((r) => (
                  <TR key={r.id}>
                    <TD className={cn(r.is_duplicate && "text-muted-foreground")}><span className="line-clamp-2 break-words">{r.title || t("untitled")}</span><span className="line-clamp-1 text-xs text-muted-foreground">{r.authors}</span></TD>
                    <TD className="tabular-nums">{r.year}</TD><TD className="text-xs">{r.source_db}</TD><TD className="whitespace-nowrap">{tag(r)}</TD><TD className="whitespace-nowrap text-xs">{pdf(r)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
          <Pager page={page} size={SIZE} total={n} label={t("recordsPages")} onPage={(p) => { setPage(p); window.scrollTo({ top: 0 }); }}
                 text={(from, to) => t("range", { from: formatNumber(from, locale), to: formatNumber(to, locale), total: formatNumber(n, locale) })} />
        </div>
      )}
    </section>
  );
}
