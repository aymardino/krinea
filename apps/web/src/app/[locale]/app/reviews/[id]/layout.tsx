"use client";

import { use } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CircleHelp } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { BottomNav } from "@/components/app/bottom-nav";
import { ReviewProvider, useReviewQuery } from "@/components/app/review-context";
import { WelcomeCard } from "@/components/app/welcome-card";
import { Button } from "@/components/ui/button";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { Skeleton } from "@/components/ui/misc";
import { guideHref, type GuideChapter } from "@/lib/guide";
import { useTitle } from "@/lib/use-title";
import { cn, formatNumber } from "@/lib/utils";

// The page of a review named by the end of its address, and the name of its tab.
const PAGES: { [k: string]: "overview" | "data" | "screening" | "fulltext" | "extraction" | "prisma" | "exports" | "settings" } =
  { data: "data", screening: "screening", "full-text": "fulltext", extraction: "extraction", prisma: "prisma", exports: "exports", settings: "settings" };
// The chapter of the guide that explains each of them.
const CHAPTERS: { [k: string]: GuideChapter } = { overview: "start", data: "import", screening: "screening", fulltext: "full-text",
  extraction: "extraction", prisma: "prisma", exports: "exports", settings: "start" };
// The review types that have a name in the messages (reviews.types).
const TYPES = ["systematic", "scoping", "rapid", "umbrella", "other"] as const;

export default function ReviewLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations("review.tabs");
  const c = useTranslations("common");
  const r = useTranslations("reviews");
  const locale = useLocale();
  const pathname = usePathname();
  const query = useReviewQuery(id);
  const { data: review, isLoading } = query;
  const here = pathname.slice(`/app/reviews/${id}`.length).split("/")[1] ?? "";
  const page = PAGES[here] ?? "overview";
  useTitle(t(page), review?.title);
  if (!review && loadFailed(query)) {
    return (
      <div className="p-4 sm:p-6 lg:px-8">
        <LoadError query={query}><Button variant="outline" asChild><Link href="/app">{c("reviews")}</Link></Button></LoadError>
      </div>
    );
  }
  if (isLoading || !review) return <div className="p-6 lg:px-8"><Skeleton className="h-9 w-80" /><Skeleton className="mt-6 h-64" /></div>;
  const s = review.counts;
  const base = `/app/reviews/${id}`;
  const stages = [
    { key: "overview", href: base, label: t("overview") },
    { key: "data", href: `${base}/data`, label: t("data"), n: s.records },
    { key: "screening", href: `${base}/screening`, label: t("screening"), n: s.stages.ta.my_left },
    { key: "fulltext", href: `${base}/full-text`, label: t("fulltext"), n: s.stages.ft.my_left },
    { key: "extraction", href: `${base}/extraction`, label: t("extraction"), n: s.extraction.pool },
    { key: "prisma", href: `${base}/prisma`, label: t("prisma") },
    { key: "exports", href: `${base}/exports`, label: t("exports") },
    { key: "settings", href: `${base}/settings`, label: t("settings") },
  ];
  const tabs = stages.map((tab) => ({ ...tab, active: tab.href === base ? pathname === base : pathname.startsWith(tab.href) }));
  const type = (TYPES as readonly string[]).includes(review.review_type) ? r(`types.${review.review_type}` as "types.systematic") : review.review_type;
  return (
    <ReviewProvider review={review}>
      {/* On a phone the title is in the bar of the application and the tabs are at the bottom of
          the window (D-74): the page starts with what one came for. */}
      <div className="hidden border-b border-border bg-card lg:block">
        <div className="px-4 pt-4 sm:px-6 lg:px-8">
          {/* Where you are: the list of reviews, this review, its type. */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <Link href="/app" className="text-sm text-muted-foreground transition-colors hover:text-foreground">{c("reviews")}</Link>
            <span aria-hidden className="text-ink-300">/</span>
            <h1 className="font-display min-w-0 truncate text-lg font-semibold" title={review.title}>{review.title}</h1>
            {type && <span className="rounded-md border border-border px-1.5 py-0.5 text-xs font-medium leading-none text-muted-foreground">{type}</span>}
            <Link href={guideHref(CHAPTERS[page])} target="_blank" aria-label={t("helpPage", { page: t(page) })}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              <CircleHelp className="size-4" aria-hidden />{t("help")}
            </Link>
          </div>
          {/* The first tab starts under the title: the row is pulled left by its own padding. */}
          <nav aria-label={t("nav")} className="-mb-px -ml-3 mt-3 flex gap-1 overflow-x-auto text-sm">
            {tabs.map((tab) => {
              const active = tab.active;
              return (
                <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined}
                      className={cn("inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 font-medium transition-colors", active ? "border-brand-600 text-foreground" : "border-transparent text-muted-foreground hover:border-ink-300 hover:text-foreground")}>
                  {tab.label}
                  {typeof tab.n === "number" && tab.n > 0 && (
                    <span className={cn("rounded-md px-1.5 py-px text-xs font-medium tabular-nums", active ? "bg-brand-100 text-brand-900 dark:bg-brand-900 dark:text-brand-100" : "bg-muted text-muted-foreground")}>{formatNumber(tab.n, locale)}</span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
      <div className="px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-6">
        {page === "overview" && <WelcomeCard review={review} />}
        {children}
      </div>
      <BottomNav tabs={tabs} help={guideHref(CHAPTERS[page])} />
    </ReviewProvider>
  );
}
