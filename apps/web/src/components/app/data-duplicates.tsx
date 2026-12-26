"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, RotateCcw } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type Candidate, type Duplicate, type Job, type StudyRecord } from "@/lib/api";
import { useErrorToast } from "@/lib/errors";
import { guideHref } from "@/lib/guide";
import { useJob } from "@/lib/use-job";
import { useNarrow } from "@/lib/use-narrow";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { wordDiff } from "@/lib/word-diff";
import { canEdit, canReview, useReview } from "@/components/app/review-context";
import { JobProgress } from "@/components/app/job-progress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { Skeleton } from "@/components/ui/misc";
import { Pager } from "@/components/app/pager";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

const PAIRS = 20;         // pairs shown at first, and added each time
const REMOVED = 50;       // references set aside on a page

/** Why two references look alike, in the reader's language: the engine says it in English, as a
 *  list of a few fixed phrases (find_duplicates in krinea_core/dedup.py). */
function useReason() {
  const t = useTranslations("review.data.reason");
  const locale = useLocale();
  return (reason: string) => reason.split(", ").map((part) => {
    const alike = part.match(/^title similarity (\d+)%$/);
    if (alike) return t("alike", { p: new Intl.NumberFormat(locale, { style: "percent" }).format(Number(alike[1]) / 100) });
    const key = part.replace(/^but /, "").replace(/ (\w)/g, (_, l: string) => l.toUpperCase()) as "sameDOI";
    return t.has(key) ? t(key) : part;
  }).join(", ");
}

const FIELDS = ["authors", "year", "journal", "doi", "source_db"] as const;

/** One of the two references of a pair: what differs from the other one stands out. */
function Copy({ record, other, name, checked, byRule, onChoose, disabled }: {
  record: StudyRecord; other: StudyRecord; name: string; checked: boolean; byRule: boolean; onChoose?: () => void; disabled: boolean;
}) {
  const t = useTranslations("review.data");
  const id = `${name}-${record.id}`;
  return (
    <div className={cn("flex items-start gap-3 rounded-md border p-3 text-sm", checked ? "border-brand-300 bg-brand-50 dark:border-brand-800 dark:bg-brand-950" : "border-border")}>
      {onChoose && <input id={id} type="radio" name={name} checked={checked} onChange={onChoose} disabled={disabled} aria-describedby={`${id}-more`} className="mt-0.5 size-4 shrink-0 accent-brand-600" />}
      <div className="min-w-0 flex-1">
        <label htmlFor={onChoose ? id : undefined} className="block break-words">
          {record.title ? wordDiff(record.title, other.title).map((w, i) => <Fragment key={i}>{i > 0 && " "}{w.differs ? <span className="font-semibold underline decoration-maybe decoration-2 underline-offset-4">{w.word}</span> : w.word}</Fragment>) : t("untitled")}
        </label>
        <p id={`${id}-more`} className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
          {FIELDS.filter((f) => record[f] || other[f]).map((f, i) => {
            const same = record[f].trim().toLowerCase() === other[f].trim().toLowerCase();
            return <span key={f}>{i > 0 && " · "}<span className={cn(!same && "font-semibold text-foreground")}>{record[f] || t(`missing.${f}`)}</span></span>;
          })}
        </p>
        {byRule && <p className="mt-1 text-xs text-brand-700 dark:text-brand-300">{t("byRule")}</p>}
      </div>
    </div>
  );
}

function Pair({ pair, canResolve, busy, onAnswer }: { pair: Candidate; canResolve: boolean; busy: boolean; onAnswer: (action: "merge" | "ignore", keep?: number) => void }) {
  const t = useTranslations("review.data");
  const reason = useReason();
  const [keep, setKeep] = useState(pair.suggested_keep ?? pair.a.id);
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <article aria-labelledby={`pair-${pair.id}`}>
        <h3 id={`pair-${pair.id}`} data-pair={pair.id} tabIndex={-1} className="text-xs font-medium text-muted-foreground focus-visible:outline-none">{reason(pair.reason)}</h3>
        <fieldset className="mt-2 grid gap-2 lg:grid-cols-2">
          <legend className="sr-only">{t("keepWhich")}</legend>
          {[pair.a, pair.b].map((r, i) => (
            <Copy key={r.id} record={r} other={i ? pair.a : pair.b} name={`keep-${pair.id}`} checked={canResolve && keep === r.id} byRule={canResolve && pair.suggested_keep === r.id} onChoose={canResolve ? () => setKeep(r.id) : undefined} disabled={busy} />
          ))}
        </fieldset>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          {canResolve && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => onAnswer("merge", keep)} disabled={busy}>{t("same")}</Button>
              <Button variant="outline" onClick={() => onAnswer("ignore")} disabled={busy}>{t("different")}</Button>
            </div>
          )}
          {(pair.a.abstract || pair.b.abstract) && (
            <details className="group min-w-0 text-sm open:w-full">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs text-primary pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden"><ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden />{t("abstracts")}</summary>
              <div className="mt-2 grid gap-4 lg:grid-cols-2">
                {[pair.a, pair.b].map((r) => <p key={r.id} className="max-w-[75ch] text-sm leading-relaxed">{r.abstract || <span className="text-muted-foreground">{t("noAbstract")}</span>}</p>)}
              </div>
            </details>
          )}
        </div>
      </article>
    </li>
  );
}

/** The pairs answered "different", to come back on an answer. */
function Different({ rid, n, canResolve, onChanged }: { rid: string; n: number; canResolve: boolean; onChanged: () => void }) {
  const t = useTranslations("review.data");
  const onError = useErrorToast();
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAIRS);
  const list = useQuery<Candidate[]>({ queryKey: ["candidates", rid, "ignored", limit], queryFn: () => api.get(`/reviews/${rid}/dedup/candidates?status=ignored&limit=${limit}`), enabled: open, placeholderData: keepPreviousData });
  const reopen = useMutation({ mutationFn: (id: number) => api.post(`/reviews/${rid}/dedup/candidates/${id}/reopen`), onSuccess: () => { toast.success(t("reopened")); onChanged(); }, onError });
  return (
    <details className="group border-t border-border pt-4" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 text-sm font-semibold pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />{t("differentList", { n })}
      </summary>
      {loadFailed(list) ? <LoadError query={list} className="mt-3" /> : !list.data ? <Skeleton className="mt-3 h-16" /> : (
        <>
          <ul className="mt-2 divide-y divide-border text-sm">
            {list.data.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-2.5">
                <div className="min-w-0 flex-1 basis-72 space-y-1">{[p.a, p.b].map((r) => <p key={r.id} className="break-words">{r.title || t("untitled")} <span className="text-xs text-muted-foreground">{[r.year, r.source_db].filter(Boolean).join(" · ")}</span></p>)}</div>
                {canResolve && <Button size="sm" variant="outline" onClick={() => reopen.mutate(p.id)} disabled={reopen.isPending}>{t("reopen")}</Button>}
              </li>
            ))}
          </ul>
          {n > list.data.length && list.data.length >= limit && <Button size="sm" variant="outline" className="mt-2" onClick={() => setLimit(limit + PAIRS)} disabled={list.isFetching}>{t("morePairs", { n: Math.min(PAIRS, n - list.data.length) })}</Button>}
        </>
      )}
    </details>
  );
}

/** The references set aside, a page at a time, each with the one it went into. */
function Removed({ rid, n, canRestore, editable, busy, onChanged }: { rid: string; n: number; canRestore: boolean; editable: boolean; busy: boolean; onChanged: () => void }) {
  const t = useTranslations("review.data");
  const locale = useLocale();
  const narrow = useNarrow();
  const reason = useReason();
  const onError = useErrorToast();
  const ask = useConfirm();
  const [asked, setPage] = useState(0);
  const page = Math.min(asked, Math.max(0, Math.ceil(n / REMOVED) - 1));
  const list = useQuery<Duplicate[]>({ queryKey: ["duplicates", rid, page], queryFn: () => api.get(`/reviews/${rid}/dedup/duplicates?limit=${REMOVED}&offset=${page * REMOVED}`), placeholderData: keepPreviousData });
  const restore = useMutation({ mutationFn: (id: number) => api.post(`/reviews/${rid}/records/${id}/restore`), onSuccess: () => { toast.success(t("restoredOne")); onChanged(); }, onError });
  const restoreAll = useMutation({ mutationFn: () => api.post<{ restored: number }>(`/reviews/${rid}/dedup/restore-all`), onSuccess: (r) => { toast.success(t("restoredAll", { n: r.restored })); onChanged(); }, onError });
  const locked = restore.isPending || restoreAll.isPending || busy;
  const why = (d: Duplicate) => reason(d.reason);
  const button = (d: Duplicate) => canRestore && <Button size="sm" variant="ghost" className="shrink-0" aria-label={t("restoreOf", { title: d.title })} onClick={() => restore.mutate(d.id)} disabled={locked}><RotateCcw />{t("restore")}</Button>;
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><CardTitle>{t("removed", { n })}</CardTitle><CardDescription className="mt-1 max-w-[75ch]">{t("removedText")}</CardDescription></div>
        {editable && <Button size="sm" variant="outline" disabled={locked} onClick={() => ask.open({ title: t("restoreAllTitle", { n }), description: t("restoreAllText"), action: t("restoreAll", { n }), destructive: true, onConfirm: () => restoreAll.mutateAsync().catch(() => undefined) })}><RotateCcw />{t("restoreAllButton")}</Button>}
      </CardHeader>
      <CardContent className="space-y-3">
        {loadFailed(list) ? <LoadError query={list} /> : !list.data ? <Skeleton className="h-40" /> : narrow ? (
          <ul className="divide-y divide-border border-y border-border text-sm">
            {list.data.map((d) => (
              <li key={d.id} className="py-3">
                <p className="break-words font-medium">{d.title || t("untitled")}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{[d.year, d.source_db, why(d)].filter(Boolean).join(" · ")}</p>
                {d.kept_title !== d.title && <p className="mt-0.5 break-words text-xs text-muted-foreground">{t("keptAs", { title: d.kept_title })}</p>}
                {button(d)}
              </li>
            ))}
          </ul>
        ) : (
          <Table>
            <THead><TR><TH>{t("columns.title")}</TH><TH>{t("columns.year")}</TH><TH>{t("columns.database")}</TH><TH>{t("columns.match")}</TH>{canRestore && <TH><span className="sr-only">{t("columns.actions")}</span></TH>}</TR></THead>
            <TBody>
              {list.data.map((d) => (
                <TR key={d.id}>
                  <TD className="break-words">{d.title || t("untitled")}{d.kept_title !== d.title && <span className="mt-0.5 block text-xs text-muted-foreground">{t("keptAs", { title: d.kept_title })}</span>}</TD>
                  <TD className="tabular-nums">{d.year}</TD><TD>{d.source_db}</TD><TD className="text-xs text-muted-foreground">{why(d)}</TD>
                  {canRestore && <TD className="text-right">{button(d)}</TD>}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        {n > REMOVED && <Pager page={page} size={REMOVED} total={n} onPage={setPage} label={t("removedPages")} text={(from, to) => t("range", { from: formatNumber(from, locale), to: formatNumber(to, locale), total: formatNumber(n, locale) })} />}
      </CardContent>
      {ask.dialog}
    </Card>
  );
}

/** The duplicates of a review: comparing the references, answering on the pairs the comparison is
 *  not sure of, and what was set aside. */
export function Duplicates({ onChanged }: { onChanged: () => void }) {
  const t = useTranslations("review.data");
  const c = useTranslations("common");
  const locale = useLocale();
  const qc = useQueryClient();
  const { review } = useReview();
  const rid = review.id;
  const s = review.counts;
  const editable = canEdit(review.my_role);
  const canResolve = canReview(review.my_role);      // reviewers settle duplicate pairs too
  const onError = useErrorToast();
  const ask = useConfirm();
  // The thresholds of the review's last detection, or the defaults.
  const [auto, setAuto] = useState(review.settings.dedup_auto_threshold ?? 95);
  const [near, setNear] = useState(review.settings.dedup_review_threshold ?? 85);
  const [limit, setLimit] = useState(PAIRS);
  const candidates = useQuery<Candidate[]>({ queryKey: ["candidates", rid, "pending", limit], queryFn: () => api.get(`/reviews/${rid}/dedup/candidates?limit=${limit}`), placeholderData: keepPreviousData });

  // Detection runs in the background: the results are shown when the job ends.
  const job = useJob(rid, ["dedup"], (ended) => {
    if (ended.status === "done") {
      const r = ended.result as { removed?: number; possible?: number; undecided?: number };
      toast.success(t("dedupDone", { removed: r.removed ?? 0, possible: r.possible ?? 0 }));
      if (r.undecided) toast.warning(t("undecided", { n: r.undecided }), { duration: 20_000 });
    } else toast.error(t("dedupFailed"), { duration: 10_000 });
    onChanged();
  });
  const start = useMutation({ mutationFn: () => api.post<Job>(`/reviews/${rid}/dedup/run`, { auto_threshold: auto, review_threshold: near }), onSuccess: job.follow, onError });
  const busy = start.isPending || job.running;
  const rule = review.settings.keeper_rule ?? "complete";
  const decided = s.stages.ta.pool > s.stages.ta.pending || s.stages.ta.my_done > 0;
  const run = () => {
    // Under the rule of the most complete copy, a copy already decided is kept. An order of files
    // or of databases is followed as it is: the copy kept can change, with the decisions on it.
    if (rule === "complete" || !decided) return start.mutate();
    ask.open({ title: t("rerunTitle"), description: t("rerunText"), action: t("runDedup"), onConfirm: () => start.mutateAsync().catch(() => undefined) });
  };

  // After an answer, the focus goes to the pair that took the place of the one answered.
  const next = useRef<number | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const undo = useMutation({ mutationFn: (id: number) => api.post(`/reviews/${rid}/dedup/candidates/${id}/reopen`), onSuccess: onChanged, onError });
  const answer = useMutation({
    mutationFn: ({ pair, action, keep }: { pair: Candidate; action: "merge" | "ignore"; keep?: number }) =>
      api.post<{ undoable: boolean }>(`/reviews/${rid}/dedup/candidates/${pair.id}/${action}${keep ? `?keep=${keep}` : ""}`),
    onSuccess: (r, { pair, action }) => {
      const rows = candidates.data ?? [];
      const at = rows.findIndex((x) => x.id === pair.id);
      next.current = (rows[at + 1] ?? rows[at - 1])?.id ?? null;
      qc.setQueryData<Candidate[]>(["candidates", rid, "pending", limit], rows.filter((x) => x.id !== pair.id));
      toast.success(t(action === "merge" ? "merged" : "keptBoth"), r.undoable ? { action: { label: t("undo"), onClick: () => undo.mutate(pair.id) }, duration: 10_000 } : undefined);
      onChanged();
    },
    onError,
  });
  useEffect(() => {
    if (next.current === null) return;
    list.current?.querySelector<HTMLElement>(`[data-pair="${next.current}"]`)?.focus();
    next.current = null;
  }, [candidates.data]);

  const waiting = candidates.data ?? [];
  const n = Math.max(s.dedup.pairs, waiting.length < limit ? waiting.length : 0);
  if (!s.records) return <p className="rounded-lg border border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground">{t("noRecordYet")}</p>;
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("detect")}</CardTitle>
          <CardDescription className="max-w-[75ch]">{t("dedupText")} <Link href={guideHref("duplicates")} className="text-primary underline underline-offset-4">{t("dedupGuide")}</Link></CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className={cn("text-sm", s.dedup.not_compared && s.dedup.last_run ? "font-medium text-maybe-ink" : "text-foreground")}>
            {!s.dedup.last_run ? t("neverCompared") : s.dedup.not_compared ? t("notCompared", { n: s.dedup.not_compared }) : t("allCompared", { date: formatDate(s.dedup.last_run, locale) })}
          </p>
          {editable && !busy && <Button variant={s.dedup.not_compared ? "default" : "outline"} onClick={run}>{t(s.dedup.last_run ? "runAgain" : "runDedup")}</Button>}
          {busy && <JobProgress job={job.job} label={t("dedupRunning")} className="max-w-xl" />}
          <details className="group text-sm">
            <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 font-medium pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden"><ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />{t(editable ? "rules" : "rulesRead")}</summary>
            <div className="mt-3 space-y-4">
              {editable && (
                <div className="flex flex-wrap gap-x-10 gap-y-4">
                  {/* The "ask" threshold can never pass the automatic one. */}
                  <div className="space-y-1.5"><Label htmlFor="auto-th">{t("autoThreshold", { n: auto })}</Label><input id="auto-th" type="range" min={85} max={100} value={auto} disabled={busy} onChange={(e) => { const v = +e.target.value; setAuto(v); if (near > v) setNear(v); }} className="block h-6 w-64 max-w-full accent-brand-600 pointer-coarse:h-11" /></div>
                  <div className="space-y-1.5"><Label htmlFor="ask-th">{t("askThreshold", { n: near })}</Label><input id="ask-th" type="range" min={70} max={95} value={near} disabled={busy} onChange={(e) => { const v = +e.target.value; setNear(v); if (auto < v) setAuto(v); }} className="block h-6 w-64 max-w-full accent-brand-600 pointer-coarse:h-11" /></div>
                </div>
              )}
              <ul className="max-w-[75ch] list-disc space-y-1 pl-5 text-ink-700">
                <li>{t("explainExact")}</li>
                <li>{t("explainAuto", { auto })}</li>
                <li>{t("explainAsk", { ask: near, auto })}</li>
                <li>{t("explainBelow", { ask: near })}</li>
              </ul>
              <p className="max-w-[75ch] text-ink-700">
                {rule === "database" && review.settings.source_priority?.length ? t("keeperOrdered", { order: review.settings.source_priority.join(", ") }) : t(rule === "file" ? "keeperFiles" : "keeperDefault")}{" "}
                {editable && <Link href={`/app/reviews/${rid}/settings#sources`} className="font-medium text-primary underline underline-offset-4">{t("keeperLink")}</Link>}
              </p>
            </div>
          </details>
        </CardContent>
      </Card>

      <Card id="pairs" className="scroll-mt-28">
        <CardHeader><CardTitle>{n ? t("candidates", { n }) : t("candidatesNone")}</CardTitle>{n > 0 && <CardDescription className="max-w-[75ch]">{t(canResolve ? "keepHint" : "pairsRead")}</CardDescription>}</CardHeader>
        <CardContent className="space-y-4">
          {loadFailed(candidates) ? <LoadError query={candidates} title={t("pairsFailed")} /> : !candidates.data ? <Skeleton className="h-40" /> : !waiting.length ? (
            <p className="text-sm text-muted-foreground">{t(s.dedup.last_run ? "noCandidates" : "noCandidatesYet")}</p>
          ) : (
            <>
              <ul ref={list} className="divide-y divide-border">
                {waiting.map((pair) => <Pair key={pair.id} pair={pair} canResolve={canResolve} busy={answer.isPending || busy} onAnswer={(action, keep) => answer.mutate({ pair, action, keep })} />)}
              </ul>
              {n > waiting.length && <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4"><Button variant="outline" size="sm" onClick={() => setLimit(limit + PAIRS)} disabled={candidates.isFetching}>{t("morePairs", { n: Math.min(PAIRS, n - waiting.length) })}</Button><span className="text-sm text-muted-foreground">{t("pairsShown", { n: formatNumber(waiting.length, locale), total: formatNumber(n, locale) })}</span></div>}
            </>
          )}
          {s.dedup.different > 0 && <Different rid={rid} n={s.dedup.different} canResolve={canResolve} onChanged={onChanged} />}
        </CardContent>
      </Card>

      {s.duplicates > 0 && <Removed rid={rid} n={s.duplicates} canRestore={canResolve} editable={editable} busy={busy} onChanged={onChanged} />}
      {ask.dialog}
      <span className="sr-only" role="status">{answer.isPending ? c("loading") : ""}</span>
    </div>
  );
}
