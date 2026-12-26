"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, type Job, type Review } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useErrorToast } from "@/lib/errors";
import { isLive, useJob } from "@/lib/use-job";
import { AiCard, AiRunSummary, aiErrorKind, DEFAULT_PROVIDER, useAiAccess, type AiRunResult } from "@/components/app/ai-card";
import { JobProgress } from "@/components/app/job-progress";
import type { ListState } from "@/components/app/screening/use-list";
import type { Stage } from "@/components/app/screening/shared";
import { Input, Textarea } from "@/components/ui/input";
import { useConfirm } from "@/components/ui/confirm-dialog";

// How many records an AI run takes (D-40, D-43): any number from the record on screen, at most
// AI_ALL (AI_MAX_RUN in the API). A full text is a long prompt, so a full-text run starts at
// one record. A run bigger than AI_CONFIRM asks first, as each record is a call billed to the
// key used.
const AI_DEFAULT_COUNT: { [k in Stage]: number } = { ta: 50, ft: 1 };
const AI_ALL = 20000;
const AI_CONFIRM = 500;
// Longest instructions typed for an AI run (AI_INSTRUCTIONS_MAX in krinea_core).
const AI_NOTE_MAX = 4000;

/** The AI suggestions of a screening page: runs in the background, whose suggestions show as soon
 *  as each is saved. The end of a run is announced here, and how it went stays in the panel. */
export function useAiScreening({ review, stage, list, currentId, enabled }: { review: Review; stage: Stage; list: ListState; currentId: number | undefined; enabled: boolean }) {
  const t = useTranslations("review.screening");
  const qc = useQueryClient();
  const { data: me } = useMe();
  const onError = useErrorToast();
  const ask = useConfirm();
  const { ready } = useAiAccess(review);
  const rid = review.id;
  const [count, setCount] = useState(String(AI_DEFAULT_COUNT[stage]));
  const [redo, setRedo] = useState(false);
  // What the reviewer tells the AI for the next run only (D-66), on top of the question and
  // the criteria of the review: sent with the run, emptied once it has started, kept nowhere.
  const [note, setNote] = useState("");
  const job = useJob(rid, ["ai_screen"], (j) => {
    const r = j.result as AiRunResult;
    const ok = Number(r.ok ?? 0);
    const kind = aiErrorKind(j);
    if (j.status === "failed") toast.error(t("aiFailed"));
    else if (!kind && r.total === 0) toast.info(t("aiNothing"));
    else if (!kind) toast.success(t("aiDone", { ok }));
    else if (ok > 0) toast.warning(t("aiPartial", { ok, failed: Number(r.failed ?? 0) }), { description: t("aiSeePanel") });
    else toast.error(t("aiNone"), { description: t("aiSeePanel") });
    qc.invalidateQueries({ queryKey: ["records", rid] });
  });
  // The AI follows the list as shown (views, files, labels, keywords, search and order), from the
  // record on screen round to the top, and takes the records without your decision and (unless
  // redone) without a suggestion, as many as typed (1 = the record on screen, if it has neither).
  // The server reads them from the whole list, not only from the page loaded here (D-40).
  const limit = Math.min(AI_ALL, Math.max(1, Math.floor(Number(count)) || 1));
  const asked = {
    stage, redo,
    queue: { view: list.views.length ? list.views : ["all"], search: list.search, sort: list.sort, label: list.labels, import_id: list.files, kw: list.kw, kw_mode: list.kwMode },
  };
  const start = useMutation({
    mutationFn: () => api.post<Job>(`/reviews/${rid}/ai/screen`, { ...asked, limit, start_id: currentId ?? null, instructions: note.trim() }),
    onSuccess: (j) => { setNote(""); job.follow(j); },
    onError,
  });
  const running = start.isPending || job.running;
  // How many records of the list a run can take; asked again whenever the list or the
  // decisions change (its key starts like the list's), but not while a run goes on, nor at
  // each digit typed in the number (the next run takes the smaller of the two), nor before there
  // is a key to run it with.
  const preview = useQuery<{ available: number; next: number; no_pdf?: number }>({
    queryKey: ["records", rid, "ai-preview", JSON.stringify(asked)],
    queryFn: () => api.post(`/reviews/${rid}/ai/screen/preview`, { ...asked, limit: AI_ALL }),
    enabled: enabled && ready && !running,
  });
  const available = preview.data?.available ?? 0;
  const next = Math.min(available, limit);
  // In full-text screening the records without a PDF are left out (D-44), and the panel says so.
  const noPdf = preview.data?.no_pdf ? t("aiNoPdf", { n: preview.data.no_pdf }) : "";
  const nothing = noPdf || t(redo ? "aiNothingRedo" : "aiNothing");
  const run = () => {
    if (!next) toast.info(nothing);
    else if (next <= AI_CONFIRM) start.mutate();
    else ask.open({ title: t("aiConfirmTitle", { n: next }), description: t("aiConfirm"), action: t("aiConfirmGo", { n: next }), onConfirm: () => start.mutate() });
  };
  const hint = !preview.data ? undefined
    : available ? [t(redo ? "aiScopeRedo" : "aiScope", { n: available, k: next }), noPdf].filter(Boolean).join(" ")
    : nothing;
  // While a run goes on, the queue is fetched again each time it saves one more suggestion
  // (a fetch already under way is let finish rather than restarted).
  const progress = (job.job?.result ?? {}) as AiRunResult;
  const saved = Number(progress.ok ?? 0);
  useEffect(() => {
    if (saved > 0) qc.invalidateQueries({ queryKey: ["records", rid] }, { cancelRefetch: false });
  }, [saved, qc, rid]);
  // How your last run on this stage went (runs from before the stage was recorded count for both).
  const last = job.jobs.find((j) => j.kind === "ai_screen" && !isLive(j) && !!me && j.user_id === me.id
    && ((j.result as { stage?: string }).stage ?? stage) === stage);
  const title = running ? (progress.total ? t("aiRunningCount", { ok: saved, total: progress.total }) : t("aiRunning")) : "";

  const card = (
    <>
      {ask.dialog}
      <AiCard review={review} onRun={run} running={running} label={t("runAi")} hint={running ? undefined : hint}
              options={(
                <div className="mt-2 space-y-3 text-xs text-muted-foreground">
                  <div className="space-y-1">
                    <label htmlFor="ai-note" className="block font-medium">{t("aiNote")}</label>
                    <Textarea id="ai-note" aria-describedby="ai-note-hint" className="min-h-[72px] px-2 py-1.5 text-xs" maxLength={AI_NOTE_MAX} placeholder={t("aiNotePlaceholder")}
                              value={note} disabled={running} onChange={(e) => setNote(e.target.value)} />
                    <p id="ai-note-hint" className="leading-snug">{t("aiNoteHint")}</p>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="ai-count" className="block font-medium">{t("aiBatch")}</label>
                    <div className="flex items-center gap-2">
                      <Input id="ai-count" type="number" inputMode="numeric" min={1} max={AI_ALL} className="h-8 w-20 px-2 text-xs tabular-nums"
                             value={count} disabled={running} onChange={(e) => setCount(e.target.value)} onBlur={() => setCount(String(limit))} />
                      {available > 1 && (
                        <button type="button" className="min-h-6 rounded font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50" disabled={running}
                                onClick={() => setCount(String(available))}>{t("aiBatchAll")}</button>
                      )}
                    </div>
                  </div>
                  <label className="flex min-h-6 items-start gap-2 leading-snug">
                    <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={redo} disabled={running} onChange={(e) => setRedo(e.target.checked)} />
                    {t("aiRedo")}
                  </label>
                </div>
              )}
              status={running ? (
                <>
                  <JobProgress job={job.job} label={title} />
                  {progress.instructions && (
                    <div className="mt-2 text-xs leading-snug text-muted-foreground">
                      <p>{t("aiNoteNow")}</p>
                      <p className="mt-0.5 line-clamp-4 whitespace-pre-wrap break-words italic" title={progress.instructions}>{progress.instructions}</p>
                    </div>
                  )}
                </>
              ) : last && <AiRunSummary job={last} provider={review.settings.ai_provider || DEFAULT_PROVIDER} onReuse={setNote} />} />
    </>
  );
  return { card, title };
}
