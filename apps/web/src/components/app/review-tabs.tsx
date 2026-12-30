"use client";

import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import type { ReviewTab } from "@/components/app/bottom-nav";
import { useReviewQuery } from "@/components/app/review-context";
import type { Review } from "@/lib/api";
import { cn, formatNumber } from "@/lib/utils";

// The review types that have a name in the messages (reviews.types).
const TYPES = ["systematic", "scoping", "rapid", "umbrella", "other"] as const;

/** The pages of a review, with what is left to do at each, for the bar of the application or for
 *  the foot of a phone (D-74). */
export function useReviewTabs(review: Review | undefined): ReviewTab[] {
  const t = useTranslations("review.tabs");
  const pathname = usePathname();
  if (!review) return [];
  const s = review.counts;
  const base = `/app/reviews/${review.id}`;
  return [
    { key: "overview", href: base, label: t("overview") },
    { key: "data", href: `${base}/data`, label: t("data"), n: s.records },
    { key: "screening", href: `${base}/screening`, label: t("screening"), n: s.stages.ta.my_left },
    { key: "fulltext", href: `${base}/full-text`, label: t("fulltext"), n: s.stages.ft.my_left },
    { key: "extraction", href: `${base}/extraction`, label: t("extraction"), n: s.extraction.pool },
    { key: "prisma", href: `${base}/prisma`, label: t("prisma") },
    { key: "exports", href: `${base}/exports`, label: t("exports") },
    { key: "settings", href: `${base}/settings`, label: t("settings") },
  ].map((tab) => ({ ...tab, active: tab.href === base ? pathname === base : pathname.startsWith(tab.href) }));
}

/** The pages of a review in the bar of the application, in one white pill (D-89). The counts wait
 *  for a window that has the room. */
export function ReviewTabs({ id }: { id: string }) {
  const t = useTranslations("review.tabs");
  const locale = useLocale();
  const { data: review } = useReviewQuery(id);
  const tabs = useReviewTabs(review);
  if (!tabs.length) return null;
  return (
    <nav aria-label={t("nav")} className="hidden min-w-0 items-center gap-0.5 overflow-x-auto rounded-full border border-[var(--surface-line)] bg-card p-1 text-sm shadow-card [scrollbar-width:none] lg:flex xl:text-[14.5px]">
      {tabs.map((tab) => (
        <Link key={tab.key} href={tab.href} aria-current={tab.active ? "page" : undefined}
              className={cn("inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:px-3.5",
                            tab.active ? "bg-brand-solid text-white" : "text-muted-foreground hover:bg-brand-50 hover:text-foreground")}>
          {tab.label}
          {!!tab.n && <span className="hidden text-xs tabular-nums xl:inline">{formatNumber(tab.n, locale)}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Which review this is, and the way back to the others: at the top of its pages, or of the list
 *  of the screening pages. */
export function ReviewHeading({ review, className }: { review: Review; className?: string }) {
  const c = useTranslations("common");
  const r = useTranslations("reviews");
  const type = (TYPES as readonly string[]).includes(review.review_type) ? r(`types.${review.review_type}` as "types.systematic") : review.review_type;
  return (
    <div className={cn("min-w-0", className)}>
      <Link href="/app" className="-ml-1 inline-flex items-center gap-0.5 rounded-full pr-2 text-xs text-muted-foreground transition-colors hover:text-foreground"><ChevronLeft className="size-3.5" aria-hidden />{c("reviews")}</Link>
      <h1 className="font-display truncate text-lg font-bold leading-snug" title={review.title}>{review.title}</h1>
      {type && <p className="truncate text-xs text-muted-foreground">{type}</p>}
    </div>
  );
}
