"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BookOpen, ChevronLeft, FileText, Languages, LogOut, Mail, Settings, ShieldCheck, Smartphone } from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { KrineaWordmark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/marketing/site-header";
import { Avatar, Skeleton } from "@/components/ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InstallDialog } from "@/components/app/install-dialog";
import { useReviewQuery } from "@/components/app/review-context";
import { SessionExpired } from "@/components/app/session-expired";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { useMe, useSignOut } from "@/lib/auth";
import { installPlace, openInstallDialog, useInstallable, type InstallPlace } from "@/lib/install";
import { useNarrow } from "@/lib/use-narrow";
import { cn } from "@/lib/utils";

/** The title of the review in the bar of a phone, where the page has no room for its own (D-74). */
function ReviewTitle({ id }: { id: string }) {
  const { data } = useReviewQuery(id);
  return <h1 className="font-display min-w-0 truncate text-base font-semibold">{data?.title ?? ""}</h1>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const meQuery = useMe();
  const { data: me, isLoading, isFetching } = meQuery;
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
  const navLink = "rounded-md px-2.5 py-1.5 font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white";

  useEffect(() => {
    // Not on a "nobody" that is being asked again: the answer may be the user who just signed in.
    if (!isFetching && me === null) router.replace({ pathname: "/sign-in", query: { next: pathname + window.location.search } });
  }, [isFetching, me, router, pathname]);

  if (!me && loadFailed(meQuery)) {
    return <main className="app-ui p-6 lg:px-8"><LoadError query={meQuery} /></main>;
  }
  if (isLoading || !me) {
    return (
      <div className="app-ui p-6 lg:px-8"><Skeleton className="h-8 w-48" /><Skeleton className="mt-6 h-40 w-full" /></div>
    );
  }
  return (
    // .app-ui switches the page to the application's tokens (globals.css): canvas and corners.
    <div className="app-ui flex min-h-screen flex-col">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-foreground focus:shadow-pop">{t("skip")}</a>
      {/* The bar of the product, in the brand's blue. Like the header of the public site, it
          spans the window with the same side padding: the wordmark stays where it was when one
          leads to the other, and sits above the left edge of the pages, which span it too. */}
      <header className="sticky top-0 z-40 border-b border-brand-700 bg-brand-600 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-white">
        <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-5">
            {/* On a phone the bar is that of an app (D-74): the way back to the reviews, then the
                title of the review. The installed app has no button of the browser to go back. */}
            {narrow && pathname !== "/app" ? (
              <div className="flex min-w-0 items-center gap-1">
                <Link href="/app" aria-label={t("reviews")} className="-ml-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10"><ChevronLeft className="size-6" aria-hidden /></Link>
                {reviewId ? <ReviewTitle id={reviewId} /> : <KrineaWordmark size={22} onDark />}
              </div>
            ) : (
              <Link href={narrow ? "/app" : "/"} title={narrow ? undefined : "krinea.org"}><KrineaWordmark size={22} onDark /></Link>
            )}
            <nav className="hidden items-center gap-1 text-sm md:flex">
              <Link href="/app" aria-current={inReviews ? "page" : undefined} className={cn(navLink, inReviews && "bg-white/15 text-white")}>{t("reviews")}</Link>
              <Link href="/guide" className={navLink}>{n("docs")}</Link>
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <LanguageSwitch bare onDark className="hidden sm:block" />
            <DropdownMenu>
              <DropdownMenuTrigger ref={menuRef} className="rounded-full outline-none ring-offset-2 ring-offset-brand-600 focus-visible:ring-2 focus-visible:ring-white"><span aria-hidden><Avatar name={me.name || me.email} /></span><span className="sr-only">{t("accountMenu", { name: me.name || me.email })}</span></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate font-normal">{me.name ? <span className="block text-sm font-medium text-foreground">{me.name}</span> : null}<span className="block truncate text-xs">{me.email}</span></DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* Links, and not actions: they open in another tab, and a page with changes that are
                    not saved asks before it is left (useUnsaved). */}
                <DropdownMenuItem className="md:hidden" asChild><Link href="/app"><FileText aria-hidden />{t("reviews")}</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/app/settings"><Settings aria-hidden />{t("accountSettings")}</Link></DropdownMenuItem>
                {me.is_admin ? <DropdownMenuItem asChild><Link href="/app/admin"><ShieldCheck aria-hidden />{t("admin")}</Link></DropdownMenuItem> : null}
                {installable ? <DropdownMenuItem onSelect={() => void install()}><Smartphone aria-hidden />{n("install.action")}</DropdownMenuItem> : null}
                <DropdownMenuItem className="sm:hidden" lang={other.locale} onSelect={() => router.replace(`${pathname}${window.location.search}${window.location.hash}`, { locale: other.locale })}><Languages aria-hidden />{other.name}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link href="/guide"><BookOpen aria-hidden />{t("guide")}</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/contact"><Mail aria-hidden />{t("contact")}</Link></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={async () => { await signOut(); router.push("/"); }}><LogOut aria-hidden />{t("signOut")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="flex-1 outline-none pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">{children}</main>
      <SessionExpired />
      <InstallDialog place={installHelp} onClose={() => setInstallHelp(null)} back={menuRef} />
    </div>
  );
}
