"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText } from "lucide-react";
import { api, ApiError, type Extraction, type ImportRow, type Job, type LabelCount, type RecordPage, type StudyRecord, type Usage } from "@/lib/api";
import { Link, useRouter } from "@/i18n/navigation";
import { useMe } from "@/lib/auth";
import { useErrorText, useErrorToast } from "@/lib/errors";
import { useJob } from "@/lib/use-job";
import { DEFAULT_PROVIDER, PROVIDER_NAMES } from "@/components/app/ai-card";
import { JobProgress } from "@/components/app/job-progress";
import { canEdit, canReview, useReview } from "@/components/app/review-context";
import { useKeptStudies } from "@/components/app/extraction/kept";
import { nextToVerify, statusOf } from "@/components/app/extraction/rules";
import { StudyForm } from "@/components/app/extraction/study-form";
import { FailurePanel, FilterBar, ListActions, NO_FILTER, NoStudies, ProgressCard, RowsLoading, StudyRows, isFiltered, type Counts, type Filters } from "@/components/app/extraction/study-list";
import { extractionKey, extractionsQuery, useReadExtraction } from "@/components/app/extraction/use-draft";
import { Button } from "@/components/ui/button";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/misc";

const PAGE = 500;            // the most that GET /records gives at a time

/** Every study of the list, page after page. */
async function readStudies(rid: string, f: Filters): Promise<StudyRecord[]> {
  const params = new URLSearchParams({ stage: "extract", view: "all", limit: String(PAGE) });
  if (f.search.trim()) params.set("search", f.search.trim());
  f.files.forEach((x) => params.append("import_id", x));
  f.labels.forEach((x) => params.append("label", x));
  if (f.sort !== "import") params.set("sort", f.sort);
  const items: StudyRecord[] = [];
  for (;;) {
    const page = await api.get<RecordPage>(`/reviews/${rid}/records?${params}&offset=${items.length}`);
    items.push(...page.items);
    if (!page.items.length || items.length >= page.total) return items;
  }
}

export default function ExtractionPage() {
  const t = useTranslations("review.extraction");
  const c = useTranslations("common");
  const qc = useQueryClient();
  const router = useRouter();
  const errorText = useErrorText();
  const errorToast = useErrorToast();
  const { review, refresh } = useReview();
  const me = useMe();
  const userId = me.data?.id ?? "";
  const rid = review.id;
  const editable = canReview(review.my_role);
  const fields = review.extraction_schema;
  const [filters, setFilters] = useState<Filters>(NO_FILTER);

  // ── What there is ───────────────────────────────────────────────────────────────
  const everything = { ...NO_FILTER, sort: filters.sort };
  const pool = useQuery({ queryKey: ["records", rid, "extract", everything], queryFn: () => readStudies(rid, everything), placeholderData: keepPreviousData });
  const asked = { ...filters, show: [] };
  const filtered = isFiltered(filters);
  const matching = useQuery({ queryKey: ["records", rid, "extract", asked], queryFn: () => readStudies(rid, asked), enabled: filtered, placeholderData: keepPreviousData });
  const list = useQuery<Extraction[]>(extractionsQuery(rid));
  const labels = useQuery<LabelCount[]>({ queryKey: ["labels", rid], queryFn: () => api.get(`/reviews/${rid}/labels`) });
  const imports = useQuery<ImportRow[]>({ queryKey: ["imports", rid], queryFn: () => api.get(`/reviews/${rid}/imports`) });
  const byRecord = useMemo(() => new Map((list.data ?? []).map((e) => [e.record_id, e])), [list.data]);
  const all = useMemo(() => pool.data ?? [], [pool.data]);
  const shows = (r: StudyRecord) => !filters.show.length || filters.show.some((s) => (s === "nopdf" ? !r.has_pdf : statusOf(byRecord.get(r.id)) === s));
  const items = (filtered ? matching.data ?? [] : all).filter(shows);
  const counts = useMemo(() => {
    const n: Counts = { total: all.length, none: 0, draft: 0, verified: 0, failed: 0, nopdf: 0 };
    for (const r of all) { n[statusOf(byRecord.get(r.id))] += 1; if (!r.has_pdf) n.nopdf += 1; }
    return n;
  }, [all, byRecord]);
  const unsent = useKeptStudies(userId, rid);

  // ── The AI ──────────────────────────────────────────────────────────────────────
  // Whether it can answer is said before the button is pressed, not by a refusal after.
  const provider = review.settings.ai_provider || DEFAULT_PROVIDER;
  const keys = useQuery<{ provider: string }[]>({ queryKey: ["keys"], queryFn: () => api.get("/auth/keys"), enabled: editable });
  const usage = useQuery<Usage>({ queryKey: ["usage"], queryFn: () => api.get("/auth/usage"), enabled: editable });
  const aiReady = !keys.data || !usage.data || keys.data.some((k) => k.provider === provider) || usage.data.included_budget > usage.data.included_used;

  const again = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["extractions", rid] });
    void qc.invalidateQueries({ queryKey: ["extraction", rid] });
  }, [qc, rid]);
  // Drafts are written in the background: the studies change on the page as they come.
  const job = useJob(rid, ["extract"], (ended) => {
    const r = ended.result as { ok?: number; failed?: number; settled?: number; total?: number; done?: number; stopped?: boolean };
    const ok = r.ok ?? 0, failed = r.failed ?? 0;
    if (ended.status !== "done") toast.error(t("runFailed"), { duration: 10_000 });
    else if (failed) toast.error(t("runDoneFailed", { ok, failed }), { description: r.stopped ? t("runStopped", { n: (r.total ?? 0) - (r.done ?? 0) }) : undefined, duration: 10_000 });
    else toast.success(t("runDone", { ok }));
    again();
    refresh();
  });
  const result = job.job?.result as { done?: number; total?: number } | undefined;
  useEffect(() => { if (result?.done) again(); }, [result?.done, again]);
  const run = useMutation({
    mutationFn: (ask: { ids: number[]; replace?: boolean }) => api.post<Job>(`/reviews/${rid}/extraction/run`, { record_ids: ask.ids, replace: ask.replace ?? false }),
    onSuccess: job.follow,
    onError: (e) => {
      if (e instanceof ApiError && e.code === "ai_key_needed") toast.error(errorText(e), { duration: 10_000, action: { label: t("openMySettings"), onClick: () => router.push("/app/settings") } });
      else errorToast(e);
    },
  });
  const running = run.isPending || job.running;
  const progress = running && <JobProgress job={job.job} label={result?.total ? t("runningOf", { done: result.done ?? 0, total: result.total }) : t("running")} />;

  // ── The study open, in the address: the Back button, a reload and a link know it ─────────
  const params = useSearchParams();
  const open = Number(params.get("study")) || null;
  const [order, setOrder] = useState<number[] | null>(null);     // the list as it was when a study was opened from it
  const fromList = useRef(false);
  const go = useCallback((id: number | null, how: "pushState" | "replaceState") => window.history[how](null, "", id === null ? window.location.pathname : `?study=${id}`), []);
  const openStudy = (id: number) => {
    // The address is asked, not this render: a message can call this long after.
    if (!new URLSearchParams(window.location.search).get("study")) { setOrder(items.map((r) => r.id)); fromList.current = true; go(id, "pushState"); }
    else go(id, "replaceState");       // from one study to another, Back still goes to the list
  };
  const close = () => { if (fromList.current) window.history.back(); else go(null, "pushState"); };
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (open !== null) { last.current = open; return; }
    // Back in the list: at the study one comes from.
    fromList.current = false;
    if (last.current === null) return;
    const row = document.getElementById(`study-${last.current}`);
    last.current = null;
    row?.scrollIntoView({ block: "center" });
    row?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
  }, [open]);
  const readOne = useReadExtraction(rid);
  const one = useQuery<Extraction | null>({ queryKey: extractionKey(rid, open ?? 0), queryFn: () => readOne(open as number), enabled: open !== null });

  const status = (id: number) => statusOf(byRecord.get(id));
  const allIds = all.map((r) => r.id);
  // Verified: on to the next draft of the list one came from, then to those of the whole pool.
  const draftAfter = (id: number) => nextToVerify(order ?? allIds, id, status) ?? nextToVerify(allIds, id, status);
  const verified = (id: number) => {
    const next = draftAfter(id);
    const left = counts.total - counts.verified - (status(id) === "verified" ? 0 : 1);
    toast.success(t("verifiedToast"), { description: next ? undefined : left > 0 ? t("noDraftLeft", { n: left }) : t("allVerified"), action: { label: t("reopen"), onClick: () => openStudy(id) } });
    if (next) openStudy(next); else close();
  };

  if (open !== null) {
    const record = all.find((r) => r.id === open);
    if (!record) {
      if (loadFailed(pool)) return <LoadError query={pool}><Button variant="outline" onClick={close}>{t("backToList")}</Button></LoadError>;
      if (pool.isPending || pool.isPlaceholderData) return <StudyLoading label={c("loading")} />;
      return <EmptyState icon={<FileText aria-hidden />} title={t("notHere")} description={t("notHereText")} action={<Button onClick={close}>{t("backToList")}</Button>} />;
    }
    if (loadFailed(one)) return <LoadError query={one}><Button variant="outline" onClick={close}>{t("backToList")}</Button></LoadError>;
    if (one.data === undefined || !userId) return <StudyLoading label={c("loading")} />;
    const turn = order?.includes(open) ? order : allIds;
    const at = turn.indexOf(open);
    return (
      <StudyForm key={open} record={record} extraction={one.data} fields={fields} userId={userId} editable={editable} aiReady={aiReady}
                 searchName={(record.found_in ?? []).map((id) => imports.data?.find((i) => i.id === id)?.filename).filter(Boolean).join(", ")}
                 place={at + 1} total={turn.length} previous={turn[at - 1] ?? null} next={turn[at + 1] ?? null} nextDraft={draftAfter(open)}
                 running={running} progress={progress} onOpen={openStudy} onClose={close} onVerified={verified} onRun={(id) => run.mutate({ ids: [id], replace: true })} />
    );
  }

  const failure = loadFailed(pool) ? pool : loadFailed(list) ? list : filtered && loadFailed(matching) ? matching : null;
  const loading = !pool.data || !list.data;
  const failed = all.flatMap((r) => { const e = byRecord.get(r.id); return e?.status === "failed" && e.failure ? [{ record: r, failure: e.failure }] : []; });
  // The AI drafts the studies shown that have a PDF and no value yet.
  const toDraft = items.filter((r) => r.has_pdf && ["none", "failed"].includes(status(r.id))).map((r) => r.id);
  const narrowed = filtered || filters.show.length > 0;
  return (
    <div className="space-y-5">
      <PageHeader title={t("title")} description={t("text")} actions={editable && all.length > 0 && <ListActions onPdfs={refresh} />} />
      {failure ? <LoadError query={failure} /> : loading ? <RowsLoading label={c("loading")} /> : !all.length ? <NoStudies /> : !fields.length ? (
        <EmptyState icon={<FileText aria-hidden />} title={t("noForm")} description={t(canEdit(review.my_role) ? "noFormText" : "noFormAsk")}
                    action={canEdit(review.my_role) && <Button asChild><Link href={`/app/reviews/${rid}/settings#form`}>{t("makeForm")}</Link></Button>} />
      ) : (
        <>
          <ProgressCard counts={counts} toDraft={toDraft.length} among={narrowed} aiReady={aiReady} provider={PROVIDER_NAMES[provider] ?? provider} running={running} progress={progress} editable={editable}
                        onVerifyNext={() => { const first = nextToVerify(items.map((r) => r.id), 0, status) ?? nextToVerify(allIds, 0, status); if (first) openStudy(first); }}
                        onRun={() => run.mutate({ ids: toDraft })} show={filters.show} onShow={(show) => setFilters({ ...filters, show })} onPdfs={() => setFilters({ ...filters, show: ["nopdf"] })} />
          {failed.length > 0 && !running && <FailurePanel failed={failed} running={running} aiReady={aiReady} editable={editable} onRun={(ids) => run.mutate({ ids })} onSee={() => setFilters({ ...filters, show: ["failed"] })} />}
          <FilterBar value={filters} onChange={setFilters} shown={items.length} total={all.length}
                     files={(imports.data ?? []).map((i) => ({ value: i.id, label: `${i.filename}${i.source_db ? ` · ${i.source_db}` : ""}` }))}
                     labels={(labels.data ?? []).map((l) => ({ value: l.label, label: `${l.label} (${l.n})` }))} />
          {filtered && !matching.data ? <Skeleton className="h-64" role="status" aria-label={c("loading")} />
            : items.length ? <StudyRows items={items} extractions={byRecord} unsent={unsent} search={filters.search} editable={editable} onOpen={openStudy} />
              : <EmptyState icon={<FileText aria-hidden />} title={t("noMatch")} />}
        </>
      )}
    </div>
  );
}

function StudyLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-4">
      <Skeleton className="h-8 w-64 max-w-full" /><Skeleton className="h-7 w-full max-w-2xl" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"><Skeleton className="h-96" /><Skeleton className="h-96 max-lg:hidden" /></div>
    </div>
  );
}
