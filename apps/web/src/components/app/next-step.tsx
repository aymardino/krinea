"use client";

import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type Invitation, type Review } from "@/lib/api";
import { cn } from "@/lib/utils";
import { canEdit, canReview } from "@/components/app/review-context";
import { Button } from "@/components/ui/button";

type StepKey = "import" | "dedup" | "pairs" | "criteria" | "invite" | "screen" | "conflictTa" | "maybeTa" | "pdfs" | "read"
  | "conflictFt" | "maybeFt" | "extract" | "verify" | "wait" | "waitImport" | "watch" | "done" | "export";
/** A step, with how many references, studies or files it is about, and where it is done.
 *  `going`: it has begun, so the button says "Continue". */
type Step = { key: StepKey; n: number; path: string; going?: boolean };

// The steps done on the page of the data itself.
const ON_DATA: StepKey[] = ["import", "dedup", "pairs", "waitImport"];
// What the list of what is left in the review does not hold, offered beside the main action.
const BESIDE: StepKey[] = ["criteria", "invite", "export"];

/** The members whose decisions count. */
const reviewersOf = (review: Review) => review.members.filter((m) => canReview(m.role)).length;

/** What is left to do in the review for the person who looks, the most urgent first, computed from
 *  its counts alone: the references and their duplicates, the criteria and the team, then each
 *  stage. When nothing is left for them, one step says what is awaited, or that all is done. */
function stepsOf(review: Review, invited: number): Step[] {
  const s = review.counts;
  const { ta, ft } = s.stages;
  const admin = canEdit(review.my_role);
  const steps: Step[] = [];
  const add = (key: StepKey, n: number, path: string, when = n > 0, going = false) => { if (when) steps.push({ key, n, path, going }); };
  const waiting = ta.pending + ta.conflict + ta.maybe + ft.pending + ft.conflict + ft.maybe + s.extraction.todo + s.extraction.to_verify;
  if (!canReview(review.my_role)) return [{ key: "watch", n: 0, path: s.records ? "/prisma" : "" }];

  const begun = ta.pool > ta.pending || ta.my_done > 0;
  const missing = Math.max(0, s.required_reviewers - reviewersOf(review) - invited);
  if (admin) {
    add("import", 1, "/data", !s.records);
    add("dedup", s.dedup.not_compared, "/data?tab=duplicates");
    add("pairs", s.dedup.pairs, "/data?tab=duplicates");
    add("criteria", 1, "/settings#criteria", !begun && !review.criteria.inclusion.trim() && !review.criteria.exclusion.trim());
    add("invite", missing, "/settings#team", missing > 0 && !begun);
  } else if (!s.records) return [{ key: "waitImport", n: 0, path: "" }];
  add("screen", ta.my_needed, "/screening", ta.my_needed > 0, ta.my_done > 0);
  if (admin) {
    add("conflictTa", ta.conflict, "/screening?view=conflict");
    add("maybeTa", ta.maybe, "/screening?view=maybe");
    add("invite", missing, "/settings#team", missing > 0 && begun);
  }
  // Reading starts with what can be read; without any PDF, with finding them.
  const readable = ft.my_needed - s.pdfs.missing;
  add("read", ft.my_needed, "/full-text", ft.my_needed > 0 && readable > 0, ft.my_done > 0);
  add("pdfs", s.pdfs.missing, "/full-text?view=no_pdf");
  if (admin) {
    add("conflictFt", ft.conflict, "/full-text?view=conflict");
    add("maybeFt", ft.maybe, "/full-text?view=maybe");
  }
  add("extract", s.extraction.todo, "/extraction");
  add("verify", s.extraction.to_verify, "/extraction");
  if (!admin) add("pairs", s.dedup.pairs, "/data?tab=duplicates");
  if (steps.length) return steps;
  return waiting ? [{ key: "wait", n: waiting, path: "" }] : [{ key: "done", n: ft.include, path: "/prisma" }, { key: "export", n: 0, path: "/exports" }];
}

function useSteps(review: Review): Step[] {
  // The invitations only matter while the review has fewer reviewers than it asks decisions.
  const invitations = useQuery<Invitation[]>({ queryKey: ["invitations", review.id], queryFn: () => api.get(`/reviews/${review.id}/invitations`),
    enabled: canEdit(review.my_role) && review.counts.required_reviewers > reviewersOf(review) });
  return stepsOf(review, (invitations.data ?? []).filter((i) => canReview(i.role) && !i.accepted_at).length);
}

/** What is left in the whole review, stage by stage, each figure leading to its list. */
function Left({ review }: { review: Review }) {
  const t = useTranslations("review.overview.left");
  const s = review.counts;
  const { ta, ft } = s.stages;
  const all = ([
    ["pairs", s.dedup.pairs, "/data?tab=duplicates"],
    ["ta", ta.pending, "/screening?view=pending"], ["conflictTa", ta.conflict, "/screening?view=conflict"], ["maybeTa", ta.maybe, "/screening?view=maybe"],
    ["pdfs", s.pdfs.missing, "/full-text?view=no_pdf"],
    ["ft", ft.pending, "/full-text?view=pending"], ["conflictFt", ft.conflict, "/full-text?view=conflict"], ["maybeFt", ft.maybe, "/full-text?view=maybe"],
    ["extract", s.extraction.todo, "/extraction"], ["verify", s.extraction.to_verify, "/extraction"],
  ] as const).filter(([, n]) => n > 0);
  if (!all.length) return null;
  return (
    <div className="border-t border-brand-200 px-5 py-3 text-sm dark:border-brand-800">
      <p className="font-medium">{t(reviewersOf(review) > 1 ? "team" : "solo")}</p>
      <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1 pointer-coarse:gap-y-0">
        {all.map(([key, n, path]) => (
          <li key={key}>
            <Link href={`/app/reviews/${review.id}${path}`}
                  className={cn("inline-flex min-h-6 items-center underline underline-offset-4 pointer-coarse:min-h-11", key.startsWith("maybe") || key.startsWith("conflict") ? "font-medium text-maybe-ink" : "text-primary")}>{t(key, { n })}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What comes next in the review, first for the person who looks, with one main action, then what
 *  is left for everyone. */
export function NextStep({ review }: { review: Review }) {
  const t = useTranslations("review.overview");
  const steps = useSteps(review);
  const main = steps[0];
  const base = `/app/reviews/${review.id}`;
  const params = { n: main.n, required: review.counts.required_reviewers, reviewers: reviewersOf(review) };
  // The duplicates come first, but do not stop a screening already begun.
  const going = ON_DATA.includes(main.key) ? steps.find((x) => x.going) : undefined;
  const beside = steps.slice(1).filter((x) => BESIDE.includes(x.key) || x === going);
  return (
    <section aria-labelledby="next-step" className="overflow-hidden rounded-lg border border-brand-300 bg-brand-50 dark:border-brand-800 dark:bg-brand-950">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 p-5">
        <div className="min-w-0 flex-1 basis-80">
          <p className="text-xs font-medium text-muted-foreground">{t("next.label")}</p>
          <h2 id="next-step" className="mt-1 font-display text-xl font-semibold tracking-tight">{t(`next.${main.key}.title`, params)}</h2>
          <p className="mt-1 max-w-[70ch] text-sm text-ink-700">{t(`next.${main.key}.text`, params)}</p>
        </div>
        {main.path && (
          <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:flex-col">
            <Button asChild><Link href={`${base}${main.path}`}>{t(main.going ? `next.${main.key as "screen"}.going` : `next.${main.key as "screen"}.action`)}<ArrowRight aria-hidden /></Link></Button>
            {beside.map((x) => <Button key={x.key} variant="outline" asChild><Link href={`${base}${x.path}`}>{t(x.going ? `next.${x.key as "screen"}.going` : `next.${x.key as "criteria"}.action`)}</Link></Button>)}
          </div>
        )}
      </div>
      <Left review={review} />
    </section>
  );
}

/** The same in a line, for the page of the data once its own steps are done. */
export function NextStepLine({ review }: { review: Review }) {
  const t = useTranslations("review.overview");
  const main = useSteps(review)[0];
  if (ON_DATA.includes(main.key) || !main.path) return null;
  const params = { n: main.n, required: review.counts.required_reviewers, reviewers: reviewersOf(review) };
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-brand-300 bg-brand-50 px-4 py-2.5 text-sm dark:border-brand-800 dark:bg-brand-950">
      <p className="min-w-0 flex-1 basis-60">{t("next.label")}{" "}<span className="font-medium">{t(`next.${main.key}.title`, params)}</span></p>
      <Button size="sm" asChild><Link href={`/app/reviews/${review.id}${main.path}`}>{t(main.going ? `next.${main.key as "screen"}.going` : `next.${main.key as "screen"}.action`)}<ArrowRight aria-hidden /></Link></Button>
    </div>
  );
}
