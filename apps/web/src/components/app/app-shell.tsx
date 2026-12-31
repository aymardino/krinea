"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BookOpen, ChevronLeft, FileText, Languages, LogOut, Settings, ShieldCheck, Smartphone } from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { KrineaWordmark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/marketing/site-header";
import { Avatar, Skeleton } from "@/components/ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InstallDialog } from "@/components/app/install-dialog";
import { ThemeMenuItems } from "@/components/theme-choice";
import { useReviewQuery } from "@/components/app/review-context";
import { ReviewTabs } from "@/components/app/review-tabs";
import { useMe, useSignOut } from "@/lib/auth";
import { installPlace, openInstallDialog, useInstallable, type InstallPlace } from "@/lib/install";
import { useDark } from "@/lib/theme";
import { useNarrow } from "@/lib/use-narrow";
import { cn } from "@/lib/utils";

/** The title of the review in the bar of a phone, where the page has no room for its own (D-74). */
function ReviewTitle({ id }: { id: string }) {
  const { data } = useReviewQuery(id);
  return <h1 className="font-display min-w-0 truncate text-base font-semibold">{data?.title ?? ""}</h1>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: me, isLoading } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("common");
  const n = useTranslations("nav");
  const signOut = useSignOut();
  const narrow = useNarrow();
  const installable = useInstallable();
  const [installHelp, setInstallHelp] = useState<InstallPlace | null>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const install = async () => { if (!(await openInstallDialog())) setInstallHelp(installPlace()); };
  const other = useLocale() === "fr" ? ({ locale: "en", name: "English" } as const) : ({ locale: "fr", name: "Français" } as const);
  // The review the page belongs to, if any ("new" is the page that creates one).
  const inside = /^\/app\/reviews\/([^/]+)/.exec(pathname)?.[1];
  const reviewId = inside && inside !== "new" ? inside : "";
  const inReviews = pathname === "/app" || pathname.startsWith("/app/reviews");
  const navLink = "inline-flex h-9 items-center rounded-full px-4 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  // The bar of the phone above the header has its colour, in both themes.
  const dark = useDark();
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0b1220" : "#e8edfb");
  }, [dark, pathname]);

  useEffect(() => {
    if (!isLoading && me === null) router.replace({ pathname: "/sign-in", query: { next: pathname } });
  }, [isLoading, me, router, pathname]);

  if (isLoading || !me) {
    return (
      <div className="app-ui p-6"><Skeleton className="h-8 w-48" /><Skeleton className="mt-6 h-40 w-full" /></div>
    );
  }
  return (
    // .app-ui switches the page to the application's tokens (globals.css): canvas and corners.
    <div className="app-ui flex min-h-screen flex-col">
      {/* The bar of the product (D-89) lies on the ground of the page, without a colour of its
          own: the wordmark at the left, the pages in a white pill, the account at the right. */}
      <header className="sticky top-0 z-40 bg-background pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6 lg:grid lg:h-[4.75rem] lg:grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)]">
          <div className="flex min-w-0 items-center lg:col-start-1">
            {/* On a phone the bar is that of an app (D-74): the way back to the reviews, then the
                title of the review. The installed app has no button of the browser to go back. */}
            {narrow && pathname !== "/app" ? (
              <div className="flex min-w-0 items-center gap-1">
                <Link href="/app" aria-label={t("reviews")} className="-ml-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-brand-700 hover:bg-card"><ChevronLeft className="size-6" aria-hidden /></Link>
                {reviewId ? <ReviewTitle id={reviewId} /> : <KrineaWordmark size={22} />}
              </div>
            ) : (
              <Link href={narrow ? "/app" : "/"} title={narrow ? undefined : "krinea.org"}><KrineaWordmark size={24} /></Link>
            )}
          </div>
          {reviewId && <ReviewTabs id={reviewId} />}
          {!reviewId && (
            <nav className="hidden items-center gap-0.5 rounded-full border border-[var(--surface-line)] bg-card p-1 text-sm shadow-card md:flex">
              <Link href="/app" aria-current={inReviews ? "page" : undefined} className={cn(navLink, inReviews ? "bg-brand-solid text-white" : "text-muted-foreground hover:bg-brand-50 hover:text-foreground")}>{t("reviews")}</Link>
              <Link href="/guide" className={cn(navLink, "text-muted-foreground hover:bg-brand-50 hover:text-foreground")}>{n("docs")}</Link>
            </nav>
          )}
          <div className="flex shrink-0 items-center justify-end gap-3 lg:col-start-3">
            <LanguageSwitch bare className={cn("hidden sm:block", reviewId && "lg:hidden xl:block")} />
            <DropdownMenu>
              <DropdownMenuTrigger ref={menuRef} className="rounded-full outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"><Avatar className="size-9 border border-[var(--surface-line)] bg-card text-[13px] text-brand-700 shadow-card lg:size-10" name={me.name || me.email} /></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate font-normal">{me.name ? <span className="block text-sm font-medium text-foreground">{me.name}</span> : null}<span className="block truncate text-xs">{me.email}</span></DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* The links of the bar, which has no room for them on a narrow screen, nor beside
                    the pages of a review. */}
                <DropdownMenuItem className={cn(!reviewId && "md:hidden")} onSelect={() => router.push("/app")}><FileText />{t("reviews")}</DropdownMenuItem>
                <DropdownMenuItem className={cn(!reviewId && "md:hidden")} onSelect={() => router.push("/guide")}><BookOpen />{n("docs")}</DropdownMenuItem>
                <DropdownMenuItem className={cn("sm:hidden", reviewId && "lg:flex xl:hidden")} lang={other.locale} onSelect={() => router.replace(pathname, { locale: other.locale })}><Languages />{other.name}</DropdownMenuItem>
                <DropdownMenuSeparator className={cn(!reviewId && "md:hidden")} />
                <DropdownMenuItem onSelect={() => router.push("/app/settings")}><Settings />{t("settings")}</DropdownMenuItem>
                {installable ? <DropdownMenuItem onSelect={() => void install()}><Smartphone />{n("install.action")}</DropdownMenuItem> : null}
                {me.is_admin ? <DropdownMenuItem onSelect={() => router.push("/app/admin")}><ShieldCheck />{t("admin")}</DropdownMenuItem> : null}
                <DropdownMenuSeparator />
                <ThemeMenuItems />
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={async () => { await signOut(); router.push("/"); }}><LogOut />{t("signOut")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main className="flex-1 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">{children}</main>
      <InstallDialog place={installHelp} onClose={() => setInstallHelp(null)} back={menuRef} />
    </div>
  );
}
