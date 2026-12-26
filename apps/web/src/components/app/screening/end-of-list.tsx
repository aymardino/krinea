"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, CheckCheck, FileUp, SearchX } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { Review } from "@/lib/api";
import { canEdit } from "@/components/app/review-context";
import type { Stage } from "@/components/app/screening/shared";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";

/** When a list has no record to show: whether there is nothing to screen yet, whether the work is
 *  done, with what remains for the team and what comes next, or whether nothing matches. */
export function EndOfList({ review, stage, done, blind, onViews, onReset }: {
  review: Review; stage: Stage;
  /** The list is that of what is left to screen, without a filter. */
  done: boolean; blind: boolean; onViews: (views: string[]) => void; onReset: () => void;
}) {
  const t = useTranslations("review.screening.end");
  const base = `/app/reviews/${review.id}`;
  const { counts } = review;
  const s = counts.stages[stage];
  const admin = canEdit(review.my_role);
  const link = (href: string, label: ReactNode, main = true) => <Button asChild variant={main ? "default" : "outline"}><Link href={href}>{label}</Link></Button>;

  if (!done) {
    return <EmptyState icon={<SearchX />} title={t("noMatch")} description={t("noMatchText")} action={<Button variant="outline" onClick={onReset}>{t("reset")}</Button>} />;
  }
  if (!counts.records) {
    return <EmptyState icon={<FileUp />} title={t("nothing")} description={t("nothingText")} action={link(`${base}/data`, t("import"))} />;
  }
  if (!s.pool) {
    return <EmptyState icon={<FileUp />} title={t(stage === "ft" ? "noFullText" : "nothing")} description={t(stage === "ft" ? "noFullTextText" : "nothingText")}
                       action={stage === "ft" ? link(`${base}/screening`, t("toScreening")) : link(`${base}/data`, t("import"))} />;
  }
  // What remains once everything is read: for those who settle, the disagreements and the "maybe";
  // for everybody, the votes still to come.
  const team = counts.required_reviewers > 1;
  const left: { key: string; text: string; go?: () => void; action?: string }[] = [];
  if (admin && s.conflict) left.push({ key: "conflict", text: t("conflicts", { n: s.conflict }), go: () => onViews(["conflict"]), action: t("settle") });
  if (admin && s.maybe) left.push({ key: "maybe", text: t(team ? "maybesTeam" : "maybes", { n: s.maybe }), go: () => onViews([team ? "maybe" : "mine_maybe"]), action: t(team ? "settle" : "again") });
  if (team && s.pending && !blind) left.push({ key: "pending", text: t("pending", { n: s.pending }) });
  const next = stage === "ta"
    ? { n: counts.stages.ft.my_left, href: `${base}/full-text`, label: t("toFullText", { n: counts.stages.ft.my_left }) }
    : { n: counts.extraction.pool, href: `${base}/extraction`, label: t("toExtraction", { n: counts.extraction.pool }) };
  return (
    <div className="flex flex-col items-center rounded-lg border border-border bg-card px-6 py-12 text-center">
      <CheckCheck className="mb-3 size-8 text-include" aria-hidden />
      <h2 className="text-lg font-semibold">{t("done", { n: s.my_done })}</h2>
      {!!left.length && (
        <ul className="mt-4 w-full max-w-md divide-y divide-border rounded-lg border border-border text-left text-sm">
          {left.map((l) => (
            <li key={l.key} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
              <span>{l.text}</span>{l.go && <Button size="sm" variant="outline" className="shrink-0" onClick={l.go}>{l.action}</Button>}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {next.n > 0 && <Button asChild variant={left.length ? "outline" : "default"}><Link href={next.href}>{next.label}<ArrowRight aria-hidden /></Link></Button>}
        <Button variant="ghost" onClick={() => onViews([])}>{t("seeAll")}</Button>
      </div>
    </div>
  );
}
