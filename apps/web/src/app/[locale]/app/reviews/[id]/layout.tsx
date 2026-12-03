"use client";

import { use } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { ReviewProvider, useReviewQuery } from "@/components/app/review-context";
import { Skeleton } from "@/components/ui/misc";
import { cn, formatNumber } from "@/lib/utils";

// The review types that have a name in the messages (reviews.types).
const TYPES = ["systematic", "scoping", "rapid", "umbrella", "other"] as const;

export default function ReviewLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations("review.tabs");
  const c = useTranslations("common");
  const r = useTranslations("reviews");
  const locale = useLocale();
  const pathname = usePathname();
  const { data: review, isLoading, error } = useReviewQuery(id);
  if (isLoading) return <div className="mx-auto max-w-7xl 2xl:max-w-[1600px] p-6"><Skeleton className="h-9 w-80" /><Skeleton className="mt-6 h-64" /></div>;
  if (error || !review) return <div className="p-10 text-center text-exclude">{error ? String(error) : c("error")}</div>;
  const s = review.counts;
  const base = `/app/reviews/${id}`;
  const tabs = [
    { href: base, label: t("overview") },
    { href: `${base}/data`, label: t("data"), n: s.records },
    { href: `${base}/screening`, label: t("screening"), n: s.stages.ta.my_left },
    { href: `${base}/full-text`, label: t("fulltext"), n: s.stages.ft.my_left },
    { href: `${base}/extraction`, label: t("extraction"), n: s.extraction.pool },
    { href: `${base}/prisma`, label: t("prisma") },
    { href: `${base}/exports`, label: t("exports") },
    { href: `${base}/settings`, label: t("settings") },
  ];
  const type = (TYPES as readonly string[]).includes(review.review_type) ? r(`types.${review.review_type}` as "types.systematic") : review.review_type;
  return (
    <ReviewProvider review={review}>
      <div className="border-b border-border bg-card">
        <div className="mx-auto max-w-7xl 2xl:max-w-[1600px] px-4 pt-4 sm:px-6">
          {/* Where you are: the list of reviews, this review, its type. */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <Link href="/app" className="text-sm text-muted-foreground transition-colors hover:text-foreground">{c("reviews")}</Link>
            <span aria-hidden className="text-ink-300">/</span>
            <h1 className="font-display min-w-0 truncate text-lg font-semibold">{review.title}</h1>
            {type && <span className="rounded-md border border-border px-1.5 py-0.5 text-[11px] font-medium leading-none text-muted-foreground">{type}</span>}
          </div>
          {/* The first tab starts under the title: the row is pulled left by its own padding. */}
          <nav className="-mb-px -ml-3 mt-3 flex gap-1 overflow-x-auto text-sm">
            {tabs.map((tab) => {
              const active = tab.href === base ? pathname === base : pathname.startsWith(tab.href);
              return (
                <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined}
                      className={cn("inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 font-medium transition-colors", active ? "border-brand-600 text-foreground" : "border-transparent text-muted-foreground hover:border-ink-300 hover:text-foreground")}>
                  {tab.label}
                  {typeof tab.n === "number" && tab.n > 0 && (
                    <span className={cn("rounded-md px-1.5 py-px text-[11px] font-medium tabular-nums", active ? "bg-brand-100 text-brand-900 dark:bg-brand-900 dark:text-brand-100" : "bg-muted text-muted-foreground")}>{formatNumber(tab.n, locale)}</span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
      <div className="mx-auto max-w-7xl 2xl:max-w-[1600px] px-4 py-6 sm:px-6">{children}</div>
    </ReviewProvider>
  );
}
