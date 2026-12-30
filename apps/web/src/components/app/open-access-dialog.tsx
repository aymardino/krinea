"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Search } from "lucide-react";
import { api, ApiError, type Job, type OpenAccess } from "@/lib/api";
import { isLive, useJob } from "@/lib/use-job";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { JobProgress } from "@/components/app/job-progress";

type Left = OpenAccess & { id: number; title: string; year: string; authors: string; doi: string };
type State = { to_search: number; no_doi: number; left: Left[] };
type RunResult = { total?: number; done?: number; added?: number; blocked?: number; preprint?: number; none?: number; failed?: number; stopped?: boolean; versions?: { [version: string]: number } };

const GROUPS = ["blocked", "preprint", "none"] as const;
const VERSIONS = ["published", "accepted", "posted", "submitted", "unknown"] as const;

/** Looks for the open-access PDF of every study without one (D-88). The run goes on in the
 *  background, dialog closed or not; what it leaves without a PDF is listed with why, and with
 *  the page where the reviewer can get it. */
export function OpenAccessDialog({ reviewId, onAdded }: { reviewId: string; onAdded: () => void }) {
  const t = useTranslations("review.openAccess");
  const c = useTranslations("common");
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [preprints, setPreprints] = useState(false);
  const run = useJob(reviewId, ["open_access"], (job) => {
    const r = job.result as RunResult;
    const n = Number(r.added ?? 0);
    if (job.status === "failed" || r.stopped) toast.error(t("failed"), { description: t("again") });
    else if (n) toast.success(t("added", { n }));
    else toast.info(t("nothing"));
    onAdded();
  });
  // Its key starts like that of the lists: asked again whenever a PDF is added or removed.
  const state = useQuery<State>({
    queryKey: ["records", reviewId, "open-access"],
    queryFn: () => api.get(`/reviews/${reviewId}/pdfs/open-access`),
    enabled: open && !run.running,
  });
  const start = useMutation({
    mutationFn: () => api.post<Job>(`/reviews/${reviewId}/pdfs/open-access`, { preprints }),
    onSuccess: run.follow,
    onError: (e) => toast.error(e instanceof ApiError ? e.message : c("error")),
  });
  // Each PDF shows in the list behind as soon as it is added.
  const now = (run.job?.result ?? {}) as RunResult;
  const added = Number(now.added ?? 0);
  useEffect(() => {
    if (added > 0) qc.invalidateQueries({ queryKey: ["records", reviewId] }, { cancelRefetch: false });
  }, [added, qc, reviewId]);

  const busy = start.isPending || run.running;
  const progress = <JobProgress job={run.job} label={now.total ? t("running", { done: Number(now.done ?? 0), total: now.total, n: added }) : t("starting")} />;
  const last = run.jobs.find((j) => j.kind === "open_access" && !isLive(j));
  const r = (last?.result ?? {}) as RunResult;
  const s = state.data;

  return (
    <>
      <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => setOpen(true)}><Search />{t("open")}</Button>
      {busy && !open && <div className="mt-3">{progress}</div>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent wide className="max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto]">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("intro")}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 space-y-4 overflow-y-auto text-sm">
            {busy ? (
              <div className="space-y-2">
                {progress}
                <p className="text-xs text-muted-foreground">{t("background")}</p>
              </div>
            ) : (
              <>
                {s && <p>{t("scope", { n: s.to_search })}{s.no_doi > 0 && ` ${t("noDoi", { n: s.no_doi })}`}</p>}
                <label className="flex items-start gap-2 text-xs leading-snug text-muted-foreground">
                  <input type="checkbox" className="mt-0.5 accent-brand-600" checked={preprints} onChange={(e) => setPreprints(e.target.checked)} />
                  <span><span className="font-medium text-foreground">{t("preprints")}</span><br />{t("preprintsHint")}</span>
                </label>
                {last && !!r.total && (
                  <p className="rounded-lg bg-muted/50 p-3 text-xs">
                    {t("last", { n: Number(r.added ?? 0), total: r.total })}
                    {!!r.added && ` ${VERSIONS.filter((v) => r.versions?.[v]).map((v) => t(`count.${v}`, { n: Number(r.versions?.[v]) })).join(", ")}.`}
                    {(last.status === "failed" || r.stopped || !!r.failed) && <span className="block text-exclude">{t("again")}</span>}
                  </p>
                )}
                {GROUPS.map((g) => {
                  const rows = (s?.left ?? []).filter((x) => x.outcome === g);
                  return rows.length > 0 && (
                    <section key={g} aria-label={t(`left.${g}`, { n: rows.length })}>
                      <h3 className="text-[13px] font-semibold">{t(`left.${g}`, { n: rows.length })}</h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">{t(`leftHint.${g}`)}</p>
                      <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                        {rows.map((x) => (
                          <li key={x.id} className="p-2.5">
                            <p className="font-medium">{x.title || "(untitled)"}{x.year && ` (${x.year})`}</p>
                            <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                              {x.url && <a href={x.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{t(`version.${x.version}`)} · {x.host}<ExternalLink className="size-3" /></a>}
                              <a href={`https://doi.org/${x.doi}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-primary hover:underline">doi:{x.doi}<ExternalLink className="size-3 shrink-0" /></a>
                            </p>
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>{c("close")}</Button>
            <Button onClick={() => start.mutate()} disabled={busy || !s?.to_search}><Search />{t("start")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Which version the PDF of a record is, when the open-access lookup added it, or what the last
 *  lookup found when it added none. */
export function OpenAccessNote({ found, doi }: { found: OpenAccess; doi: string }) {
  const t = useTranslations("review.openAccess");
  const link = "text-primary underline-offset-2 hover:underline";
  const preprint = found.version === "submitted";
  return (
    <p data-oa={found.outcome} className="mt-2 text-xs leading-snug text-muted-foreground">
      {found.outcome === "added" && <>
        <span className={preprint ? "mr-1.5 rounded-full bg-maybe-bg px-2 py-0.5 font-semibold text-maybe-ink" : "font-medium text-foreground"}>{t(`version.${found.version}`)}</span>
        {!preprint && " · "}<a href={found.url} target="_blank" rel="noreferrer" className={link}>{found.host}</a>
        {preprint && <>. {t("preprintWarning")} <a href={`https://doi.org/${doi}`} target="_blank" rel="noreferrer" className={link}>doi:{doi}</a></>}
      </>}
      {found.outcome === "blocked" && <>{t("note.blocked")} <a href={found.url} target="_blank" rel="noreferrer" className={link}>{t(`version.${found.version}`)} · {found.host}</a></>}
      {found.outcome === "preprint" && t("note.preprint")}
      {found.outcome === "none" && t("note.none")}
    </p>
  );
}
