"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChartNoAxesColumn, CircleHelp, Database, Download, Ellipsis, FileText, Layers, Settings, TableProperties, Workflow, type LucideIcon } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { cn, formatNumber } from "@/lib/utils";

export type ReviewTab = { key: string; href: string; label: string; n?: number; active: boolean };

const ICONS: { [key: string]: LucideIcon } = {
  overview: ChartNoAxesColumn, data: Database, screening: Layers, fulltext: FileText,
  extraction: TableProperties, prisma: Workflow, exports: Download, settings: Settings,
};
// The tabs that keep a place of their own in the bar; the others are behind "More".
const IN_BAR = ["overview", "screening", "fulltext", "extraction"];
// A label that does not fit goes on to a second line, with a hyphen if need be: it is never cut.
const ITEM = "relative flex min-h-14 min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 pb-1 pt-1.5 text-center text-xs font-medium leading-[1.1] hyphens-auto [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
// The current one: a line at its top besides the colour, which alone some would not see.
const ACTIVE = "font-semibold text-brand-700 before:absolute before:inset-x-3 before:top-0 before:h-0.5 before:rounded-full before:bg-brand-600 dark:text-brand-300 dark:before:bg-brand-400";

/** The tabs of a review at the bottom of a phone (D-74), in place of the row under its title:
 *  the stages of the work in the bar, the rest behind "More". */
export function BottomNav({ tabs, help }: { tabs: ReviewTab[]; help: string }) {
  const t = useTranslations("review.tabs");
  const c = useTranslations("common");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const bar = tabs.filter((tab) => IN_BAR.includes(tab.key));
  const more = tabs.filter((tab) => !IN_BAR.includes(tab.key));
  const inMore = more.some((tab) => tab.active);
  return (
    <nav aria-label={t("nav")} data-bottom-nav="" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:hidden">
      {bar.map((tab) => {
        const Icon = ICONS[tab.key];
        return (
          <Link key={tab.key} href={tab.href} aria-current={tab.active ? "page" : undefined}
                className={cn(ITEM, tab.active ? ACTIVE : "text-muted-foreground")}>
            <span className="relative">
              <Icon className="size-5" aria-hidden />
              {/* What is left to do at this stage. */}
              {(tab.key === "screening" || tab.key === "fulltext") && !!tab.n && (
                <span className="absolute -top-1.5 left-3 whitespace-nowrap rounded-full bg-brand-600 px-1 py-px text-xs font-semibold leading-none tabular-nums text-white ring-2 ring-card">{formatNumber(tab.n, locale)}</span>
              )}
            </span>
            <span className="max-w-full">{tab.label}</span>
          </Link>
        );
      })}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger aria-current={inMore ? "true" : undefined} className={cn(ITEM, inMore ? ACTIVE : "text-muted-foreground")}>
          <Ellipsis className="size-5" aria-hidden />
          <span className="max-w-full">{t("more")}</span>
        </SheetTrigger>
        <SheetContent title={t("more")} closeLabel={c("close")}>
          <ul className="grid grid-cols-2 gap-2">
            {more.map((tab) => {
              const Icon = ICONS[tab.key];
              return (
                <li key={tab.key}>
                  <SheetClose asChild>
                    <Link href={tab.href} aria-current={tab.active ? "page" : undefined}
                          className={cn("flex min-h-14 items-center gap-3 rounded-lg border px-4 text-sm font-medium", tab.active ? "border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-950 dark:text-brand-200" : "border-border")}>
                      <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />{tab.label}
                    </Link>
                  </SheetClose>
                </li>
              );
            })}
            <li className="col-span-2">
              <SheetClose asChild>
                <Link href={help} target="_blank" className="flex min-h-14 items-center gap-3 rounded-lg border border-border px-4 text-sm font-medium">
                  <CircleHelp className="size-5 shrink-0 text-muted-foreground" aria-hidden />{t("helpMore")}
                </Link>
              </SheetClose>
            </li>
          </ul>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
