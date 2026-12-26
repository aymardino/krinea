"use client";

import { useLocale, useTranslations } from "next-intl";
import { FileText, Users } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { canEdit, canReview } from "@/components/app/review-context";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/misc";
import type { ReviewSummary } from "@/lib/api";
import { formatDate, formatNumber } from "@/lib/utils";

/** How much of a review waits for the reader. */
export const waiting = (r: ReviewSummary) => r.left_ta + r.left_ft + r.conflicts;

/** A review in the list: the whole card opens it, and what waits for the reader opens the stage
 *  where it waits. */
export function ReviewCard({ review: r }: { review: ReviewSummary }) {
  const t = useTranslations("reviews");
  const c = useTranslations("common");
  const locale = useLocale();
  const base = `/app/reviews/${r.id}`;
  const done = Math.round(r.progress * 100);
  const link = "relative z-10 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:inline-block pointer-coarse:py-2";
  return (
    <article className="group relative flex flex-col rounded-lg border border-border bg-card p-5 transition-[border-color,box-shadow] focus-within:border-brand-400 hover:border-brand-400 hover:shadow-card">
      <h2 className="font-display text-base font-semibold leading-snug [overflow-wrap:anywhere] group-hover:text-brand-800 dark:group-hover:text-brand-200">
        <Link href={base} className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring">{r.title}</Link>
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
        <Badge variant="secondary">{c(`role.${r.my_role}` as "role.owner")}</Badge>
        {r.is_archived && <Badge variant="outline">{t("archived")}</Badge>}
        <span className="inline-flex items-center gap-1"><FileText className="size-3.5" aria-hidden />{t("records", { n: r.n_records })}</span>
        <span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden />{t("members", { n: r.n_members })}</span>
      </div>
      {!r.is_archived && canReview(r.my_role) && (
        <div className="mt-4 text-sm">
          <h3 className="sr-only">{t("waits")}</h3>
          {waiting(r) > 0 ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {r.left_ta > 0 && <li><Link href={`${base}/screening`} className={link}>{t("waitsTa", { n: r.left_ta })}</Link></li>}
              {r.left_ft > 0 && <li><Link href={`${base}/full-text`} className={link}>{t("waitsFt", { n: r.left_ft })}</Link></li>}
              {r.conflicts > 0 && <li className="font-medium text-conflict pointer-coarse:py-2">{t("waitsConflicts", { n: r.conflicts })}</li>}
            </ul>
          ) : r.n_records ? <p className="text-muted-foreground">{t("waitsNothing")}</p>
            : canEdit(r.my_role) ? <Link href={`${base}/data`} className={link}>{t("waitsImport")}</Link>
              : <p className="text-muted-foreground">{t("waitsEmpty")}</p>}
        </div>
      )}
      <div className="mt-auto pt-4">
        {canReview(r.my_role) && r.n_records > 0 && <Progress value={done} aria-label={t("progressLabel")} />}
        <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
          {canReview(r.my_role) && r.n_records > 0 && <span>{t("progress", { p: formatNumber(done, locale) })}</span>}
          <span>{t("updated", { date: formatDate(r.updated_at, locale) })}</span>
        </p>
      </div>
    </article>
  );
}
