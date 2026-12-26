"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, Lightbulb } from "lucide-react";
import { api, type Job, type LearnedStatus } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useErrorToast } from "@/lib/errors";
import { useJob } from "@/lib/use-job";
import { formatDate } from "@/lib/utils";
import { JobProgress } from "@/components/app/job-progress";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";

/** How far the suggestions can be trusted, from their cross-validated AUC: the chance that a
 *  record you included scores above one you excluded. */
export function aucLevel(auc: number): "low" | "fair" | "good" | "high" {
  return auc < 0.75 ? "low" : auc < 0.85 ? "fair" : auc < 0.93 ? "good" : "high";
}

/** The rail panel of the suggestions learned from your own title/abstract decisions (D-54):
 *  how far you are from the decisions they need, the button that computes them (in the
 *  worker), and what the last run learned from, how reliable it is, and how many decisions
 *  you made since. `onReady` is called when a run ends well. */
export function LearnedCard({ reviewId, onReady }: { reviewId: string; onReady: () => void }) {
  const t = useTranslations("review.screening");
  const onError = useErrorToast();
  const locale = useLocale();
  const qc = useQueryClient();
  const { data: me } = useMe();
  // Under the records key: each decision fetches it again, as it does the list.
  const status = useQuery<LearnedStatus>({ queryKey: ["records", reviewId, "learned"], queryFn: () => api.get(`/reviews/${reviewId}/learned`) });
  const job = useJob(reviewId, ["learn"], (j) => {
    if (j.status === "failed") toast.error(t("learnedFailed"));
    else { toast.success(t("learnedDone")); onReady(); }
    qc.invalidateQueries({ queryKey: ["records", reviewId] });
  }, me?.id ?? "");
  const run = useMutation({
    mutationFn: () => api.post<Job>(`/reviews/${reviewId}/learned`),
    onSuccess: job.follow,
    onError,
  });
  const running = run.isPending || job.running;
  const s = status.data;
  if (!s) return null;
  const n = s.n_include + s.n_exclude;
  const two = (x: number) => x.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="learned-title">
      <h2 id="learned-title" className="flex items-center gap-2 text-[0.8125rem] font-semibold"><Lightbulb className="size-3.5 text-muted-foreground" aria-hidden />{t("learnedTitle")}</h2>
      {!s.ready ? (
        <div className="mt-2 space-y-1.5 text-xs text-muted-foreground">
          <p className="leading-snug">{t("learnedIntro")}</p>
          <Progress value={Math.min(100, Math.round((n / s.min_decisions) * 100))} aria-label={t("learnedTitle")} />
          <p>{t("learnedProgress", { n, min: s.min_decisions, inc: s.n_include, exc: s.n_exclude })}</p>
          {n >= s.min_decisions && <p>{t("learnedNeed", { each: s.min_each })}</p>}
        </div>
      ) : (
        <>
          {s.run ? (
            <div className="mt-2 space-y-1 text-xs leading-snug text-muted-foreground">
              {s.run.auc != null && <p>{t("learnedQuality", { level: t(`learnedLevel.${aucLevel(s.run.auc)}`) })}</p>}
              {s.new_since > 0 && <p className="text-foreground">{t("learnedNew", { n: s.new_since })}</p>}
            </div>
          ) : <p className="mt-2 text-xs leading-snug text-muted-foreground">{t("learnedIntro")}</p>}
          <Button className="mt-3 h-auto min-h-8 w-full whitespace-normal py-1.5" size="sm" variant="outline" disabled={running} onClick={() => run.mutate()}>{t(s.run ? "learnedRerun" : "learnedRun")}</Button>
        </>
      )}
      {running && <div className="mt-3 border-t border-border pt-3"><JobProgress job={job.job} label={t("learnedRunning")} /></div>}
      {s.run && !running && (
        <details className="group mt-2 text-xs leading-snug text-muted-foreground">
          <summary className="flex min-h-8 cursor-pointer select-none list-none items-center gap-1 font-medium hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden />{t("learnedDetails")}
          </summary>
          <div className="mt-1 space-y-1.5">
            <p>{t("learnedLast", { inc: s.run.n_include, exc: s.run.n_exclude, date: formatDate(s.run.created_at, locale) })}</p>
            {s.run.include_terms.length > 0 && <p><span className="font-medium text-include">{t("learnedTermsInclude")}</span> {s.run.include_terms.join(", ")}</p>}
            {s.run.exclude_terms.length > 0 && <p><span className="font-medium text-exclude">{t("learnedTermsExclude")}</span> {s.run.exclude_terms.join(", ")}</p>}
            {s.run.auc != null && <p>{t("learnedHow", { auc: two(s.run.auc) })}</p>}
          </div>
        </details>
      )}
    </section>
  );
}
