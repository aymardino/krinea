"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpDown, Bot, FileText, Search, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { Extraction, ExtractionFailure, StudyRecord } from "@/lib/api";
import { useNarrow } from "@/lib/use-narrow";
import { cn, formatNumber } from "@/lib/utils";
import { guideHref } from "@/lib/guide";
import { BulkPdfDialog } from "@/components/app/bulk-pdf-dialog";
import { Highlight } from "@/components/app/highlight";
import { canEdit, useReview } from "@/components/app/review-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { MultiSelect, type MultiOption } from "@/components/ui/multi-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FailureDetail, FailureLink, kindOf, onPaper, useFailureText } from "./failure";
import { formatMoment, statusOf, type Status } from "./rules";
import { StatusBadge } from "./study-form";

// Orders of the list of studies (GET /records?sort=...), those of the screening lists less the
// suggestions; "import" is the order of the imported files.
export const SORTS = ["import", "title", "title_desc", "year_desc", "year", "author", "journal"];

export type Show = Status | "nopdf";
export type Filters = { search: string; files: string[]; labels: string[]; show: Show[]; sort: string };
export const NO_FILTER: Filters = { search: "", files: [], labels: [], show: [], sort: "import" };
/** Whether the filters that the server applies are on (`show` is applied here). */
export const isFiltered = (f: Filters) => f.search.trim() !== "" || f.files.length > 0 || f.labels.length > 0;

const SHOWS: Show[] = ["none", "draft", "failed", "verified", "nopdf"];
const LINK = "rounded font-medium text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const DOT: { [k in Show]: string } = { none: "bg-ink-300", draft: "bg-amber-500", failed: "bg-exclude", verified: "bg-include", nopdf: "border border-ink-400" };

export type Counts = { total: number } & { [k in Show]: number };

/** How far the extraction is, and what comes next: the drafts to verify first, as they are the work
 *  of a person, then the studies the AI can draft, then the PDFs that are missing. */
export function ProgressCard({ counts, toDraft, among, aiReady, provider, running, progress, editable, onVerifyNext, onRun, onPdfs, onShow, show }: {
  counts: Counts; toDraft: number; among: boolean; aiReady: boolean; provider: string; running: boolean; progress: React.ReactNode; editable: boolean;
  onVerifyNext: () => void; onRun: () => void; onPdfs: () => void; show: Show[]; onShow: (s: Show[]) => void;
}) {
  const t = useTranslations("review.extraction");
  const locale = useLocale();
  const { review } = useReview();
  const left = counts.total - counts.verified;
  const share = (n: number) => `${(n / Math.max(1, counts.total)) * 100}%`;
  const missing = counts.nopdf;
  const step = counts.draft ? "draft" : toDraft ? (aiReady ? "ai" : "key") : left ? (missing ? "pdf" : "hand") : "done";
  return (
    <section aria-label={t("progress")} className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="font-display text-lg font-semibold tabular-nums">{t("verifiedOf", { n: counts.verified, total: counts.total })}</p>
          <p className="mt-0.5 max-w-prose text-sm text-muted-foreground">
            {step === "draft" ? t("stepDraft", { n: counts.draft }) : step === "ai" ? t("stepAi", { n: toDraft }) : step === "key" ? t("stepKey", { n: toDraft, provider })
              : step === "pdf" ? t("stepPdf", { n: missing }) : step === "hand" ? t("stepHand", { n: left }) : t("stepDone")}
          </p>
          {editable && step === "draft" && toDraft > 0 && !aiReady && <p className="mt-0.5 max-w-prose text-sm text-muted-foreground">{t("alsoKey", { n: toDraft, provider })} <Link href="/app/settings" className={LINK}>{t("addKey")}</Link></p>}
        </div>
        {editable && (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {step === "draft" && <Button className="max-sm:flex-1" onClick={onVerifyNext}>{t("verifyNextDraft")}</Button>}
            {step === "key" && <Button className="max-sm:flex-1" asChild><Link href="/app/settings">{t("addKey")}</Link></Button>}
            {toDraft > 0 && aiReady && (
              <Button className="h-auto min-h-9 whitespace-normal py-1.5 max-sm:flex-1" variant={step === "ai" ? "default" : "outline"} onClick={onRun} disabled={running}><Bot aria-hidden />{t(among ? "runShown" : "run", { n: toDraft })}</Button>
            )}
            {step === "done" && <Button className="max-sm:flex-1" asChild><Link href={`/app/reviews/${review.id}/exports`}>{t("goExports")}</Link></Button>}
          </div>
        )}
      </div>
      <div role="img" aria-label={t("progressLabel", { verified: counts.verified, draft: counts.draft, failed: counts.failed, none: counts.none })} className="mt-4 flex h-2 gap-px overflow-hidden rounded-full bg-muted">
        {(["verified", "draft", "failed"] as const).map((s) => counts[s] > 0 && <span key={s} className={DOT[s]} style={{ width: share(counts[s]) }} />)}
      </div>
      <div role="group" aria-label={t("statusFilter")} className="mt-3 flex flex-wrap gap-2">
        {SHOWS.map((s) => {
          const on = show.includes(s);
          return (
            <button key={s} type="button" aria-pressed={on} disabled={!counts[s] && !on} onClick={() => onShow(on ? show.filter((x) => x !== s) : [...show, s])}
                    className={cn("inline-flex min-h-8 items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default pointer-coarse:min-h-11", on ? "border-brand-600 bg-brand-50 text-foreground dark:bg-brand-950" : "border-border enabled:hover:bg-muted", !counts[s] && !on && "text-muted-foreground")}>
              <span aria-hidden className={cn("size-2 rounded-full", DOT[s])} />{t(`show.${s}`)}<span className="font-medium tabular-nums">{formatNumber(counts[s], locale)}</span>
            </button>
          );
        })}
      </div>
      {running && <div className="mt-4 max-w-xl">{progress}</div>}
      {editable && step === "pdf" && <p className="mt-3 text-sm"><button type="button" className={LINK} onClick={onPdfs}>{t("seeNoPdf")}</button></p>}
    </section>
  );
}

/** Why the AI could not draft some studies, one sentence per cause, with what to do about it. */
export function FailurePanel({ failed, running, aiReady, editable, onRun, onSee }: {
  failed: { record: StudyRecord; failure: ExtractionFailure }[]; running: boolean; aiReady: boolean; editable: boolean; onRun: (ids: number[]) => void; onSee: () => void;
}) {
  const t = useTranslations("review.extraction");
  const text = useFailureText();
  const groups = new Map<string, { failure: ExtractionFailure; records: StudyRecord[] }>();
  for (const { record, failure } of failed) {
    const key = `${kindOf(failure)} ${failure.provider} ${failure.model}`;
    const g = groups.get(key);
    if (g) g.records.push(record); else groups.set(key, { failure, records: [record] });
  }
  return (
    <section className="rounded-lg border border-exclude/30 bg-card p-4 text-sm sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="flex items-center gap-2.5 font-semibold"><TriangleAlert className="size-4 shrink-0 text-exclude" aria-hidden />{t("failedStudies", { n: failed.length })}</h2>
        <Button size="sm" variant="ghost" className="text-primary" onClick={onSee}>{t("seeFailed", { n: failed.length })}</Button>
      </div>
      <ul className={cn("mt-2.5 grid gap-x-10 gap-y-4", groups.size > 1 && "lg:grid-cols-2")}>
        {[...groups].map(([key, { failure, records }]) => {
          const kind = kindOf(failure);
          const again = records.filter((r) => r.has_pdf).map((r) => r.id);
          return (
            <li key={key} className="flex flex-wrap items-start justify-between gap-x-8 gap-y-2.5">
              <div className="min-w-0 max-w-prose flex-1 basis-72 space-y-1">
                <p className="leading-relaxed">{groups.size > 1 && <span className="font-medium">{t("studies", { n: records.length })}{" "}</span>}{text(failure)}</p>
                <FailureDetail detail={failure.detail} />
              </div>
              {editable && (
                <div className="flex flex-wrap gap-2">
                  <FailureLink kind={kind} />
                  {aiReady && !onPaper(kind) && again.length > 0 && <Button size="sm" variant="outline" onClick={() => onRun(again)} disabled={running}><Bot aria-hidden />{t("runFailedAgain", { n: again.length })}</Button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function FilterBar({ value, onChange, files, labels, shown, total }: {
  value: Filters; onChange: (f: Filters) => void; files: MultiOption[]; labels: MultiOption[]; shown: number; total: number;
}) {
  const t = useTranslations("review.extraction");
  const ts = useTranslations("review.screening");      // the names of the orders, shared with the screening lists
  const narrow = useNarrow();
  const [open, setOpen] = useState(false);
  // The list is asked for once the person stops typing.
  const [search, setSearch] = useState(value.search);
  const live = useRef({ value, onChange });
  useEffect(() => { live.current = { value, onChange }; });
  useEffect(() => {
    if (search === live.current.value.search) return;
    const wait = setTimeout(() => live.current.onChange({ ...live.current.value, search }), 250);
    return () => clearTimeout(wait);
  }, [search]);
  const clear = () => { setSearch(""); onChange({ ...NO_FILTER, sort: value.sort }); };
  const on = isFiltered(value) || value.show.length > 0;
  const count = (value.files.length ? 1 : 0) + (value.labels.length ? 1 : 0);
  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
      <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
        <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" className="pl-8" placeholder={t("search")} aria-label={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {narrow && <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal aria-hidden />{count ? t("filtersOn", { n: count }) : t("filters")}</Button>}
      {(!narrow || open) && <>
        {files.length > 1 && <MultiSelect className="w-full sm:w-64" ariaLabel={t("fileFilter")} allLabel={t("allFiles")} value={value.files} onChange={(v) => onChange({ ...value, files: v })} options={files} />}
        {labels.length > 0 && <MultiSelect className="w-full sm:w-48" ariaLabel={t("labelFilter")} allLabel={t("allLabels")} value={value.labels} onChange={(v) => onChange({ ...value, labels: v })} options={labels} />}
        <Select value={value.sort} onValueChange={(sort) => onChange({ ...value, sort })}>
          <SelectTrigger aria-label={ts("sortLabel")} title={ts("sortLabel")} className="w-full justify-start gap-2 sm:w-56 [&>span]:flex-1 [&>span]:text-left">
            <ArrowUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /><SelectValue />
          </SelectTrigger>
          <SelectContent>{SORTS.map((s) => <SelectItem key={s} value={s}>{ts(`sort.${s}`)}</SelectItem>)}</SelectContent>
        </Select>
      </>}
      {on && <p role="status" className="text-sm text-muted-foreground">{t("shown", { n: shown, total })} <button type="button" className={cn(LINK, "py-1")} onClick={clear}>{t("clearFilters")}</button></p>}
    </div>
  );
}

/** What a row says under its status: who verified it, how much is left to look at, why it failed. */
function useDetail() {
  const t = useTranslations("review.extraction");
  const locale = useLocale();
  return (ex: Extraction | undefined, unsent: boolean): string => {
    if (unsent) return t("rowUnsent");
    if (!ex) return "";
    if (ex.status === "failed") return ex.failure ? t(`failureShort.${kindOf(ex.failure)}`) : "";
    if (ex.status === "verified") return Object.keys(ex.pending).length ? t("rowCorrection", { n: Object.keys(ex.pending).length }) : t("rowVerified", { who: ex.verified_by || t("somebody"), when: formatMoment(ex.verified_at, locale) });
    const n = Object.keys(ex.checks).length;
    return n ? t("rowPoints", { n }) : t("rowNoPoints");
  };
}

/** The studies, one row each: a table on a screen, a list on a phone, with the same markup. */
export function StudyRows({ items, extractions, unsent, search, editable, onOpen }: {
  items: StudyRecord[]; extractions: Map<number, Extraction>; unsent: number[]; search: string; editable: boolean; onOpen: (id: number) => void;
}) {
  const t = useTranslations("review.extraction");
  const detail = useDetail();
  const verb = (r: StudyRecord, s: Status) => (!editable ? "open" : s === "draft" ? "verify" : s === "verified" ? "see" : s === "failed" || r.has_pdf ? "open" : "fill");
  return (
    <ol className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      {items.map((r, i) => {
        const ex = extractions.get(r.id);
        const s = statusOf(ex);
        const kept = unsent.includes(r.id);
        const say = detail(ex, kept);
        return (
          <li key={r.id} id={`study-${r.id}`} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 px-3 py-3.5 sm:px-4 lg:grid-cols-[2rem_minmax(0,1fr)_16rem_5.5rem_auto] lg:gap-x-4 lg:py-3">
            <span className="self-start text-sm tabular-nums text-muted-foreground lg:self-center">{i + 1}</span>
            <div className="col-span-2 min-w-0 lg:col-span-1">
              {/* A link, so that a study can be opened in a tab of its own; a plain click stays in the page. */}
              <a href={`?study=${r.id}`} className="line-clamp-3 rounded text-sm font-medium leading-snug underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:line-clamp-2"
                 onClick={(e) => { if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); onOpen(r.id); }}>
                <Highlight text={r.title} search={search} />
              </a>
              <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground"><Highlight text={[r.authors, r.year].filter(Boolean).join(" · ")} search={search} /></p>
            </div>
            <div className="col-start-2 min-w-0 space-y-1 lg:col-start-auto">
              <StatusBadge status={s} />
              {say && <p className={cn("text-xs text-muted-foreground", kept && "font-medium text-maybe-ink")}>{say}</p>}
              {!r.has_pdf && <p className="text-xs font-medium text-maybe-ink lg:hidden">{t("noPdfShort")}</p>}
            </div>
            <p className={cn("hidden items-center gap-1.5 text-xs lg:flex", r.has_pdf ? "text-muted-foreground" : "font-medium text-maybe-ink")}>{r.has_pdf && <FileText className="size-3.5 shrink-0" aria-hidden />}{t(r.has_pdf ? "pdf" : "noPdfShort")}</p>
            <Button size="sm" variant="outline" className="min-w-20 self-end lg:self-center" onClick={() => onOpen(r.id)} aria-label={t("rowAction", { action: t(`verb.${verb(r, s)}`), title: r.title })}>{t(`verb.${verb(r, s)}`)}</Button>
          </li>
        );
      })}
    </ol>
  );
}

export function RowsLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3">
      <Skeleton className="h-36" /><Skeleton className="h-9 w-72 max-w-full" /><Skeleton className="h-64" />
    </div>
  );
}

/** No study to extract yet: where they come from, and the way to the step that is behind. */
export function NoStudies() {
  const t = useTranslations("review.extraction");
  const { review } = useReview();
  const base = `/app/reviews/${review.id}`;
  const s = review.counts;
  const step = !s.records ? "data" : !s.stages.ft.pool ? "screening" : "fulltext";
  return (
    <EmptyState icon={<FileText aria-hidden />} title={t("empty")} description={t(`emptyStep.${step}`)}
                action={<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                  <Button asChild><Link href={`${base}/${step === "fulltext" ? "full-text" : step}`}>{t(`emptyGo.${step}`)}</Link></Button>
                  <Link href={guideHref("extraction")} className={cn(LINK, "text-sm")}>{t("emptyGuide")}</Link>
                </div>} />
  );
}

/** What the page offers besides the studies: the form, for who administers the review, and the PDFs. */
export function ListActions({ onPdfs }: { onPdfs: () => void }) {
  const t = useTranslations("review.extraction");
  const { review } = useReview();
  return (
    <>
      {canEdit(review.my_role) && <Button variant="outline" asChild><Link href={`/app/reviews/${review.id}/settings#form`} title={t("editFormHint")}>{t("editForm")}</Link></Button>}
      <BulkPdfDialog reviewId={review.id} size="default" onDone={onPdfs} />
    </>
  );
}
