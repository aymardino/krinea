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
  const navLink = "rounded-md px-2.5 py-1.5 font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white";

  useEffect(() => {
    if (!isLoading && me === null) router.replace({ pathname: "/sign-in", query: { next: pathname } });
  }, [isLoading, me, router, pathname]);

  if (isLoading || !me) {
    return (
      <div className="app-ui p-6 lg:px-8"><Skeleton className="h-8 w-48" /><Skeleton className="mt-6 h-40 w-full" /></div>
    );
  }
  return (
    // .app-ui switches the page to the application's tokens (globals.css): canvas and corners.
    <div className="app-ui flex min-h-screen flex-col">
      {/* The bar of the product, in the brand's blue. Like the header of the public site, it
          spans the window with the same side padding: the wordmark stays where it was when one
          leads to the other, and sits above the left edge of the pages, which span it too. */}
      <header className="sticky top-0 z-40 border-b border-brand-solid-line bg-brand-solid pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-white">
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
              <DropdownMenuTrigger ref={menuRef} className="rounded-full outline-none ring-offset-2 ring-offset-brand-solid focus-visible:ring-2 focus-visible:ring-white"><Avatar name={me.name || me.email} /></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate font-normal">{me.name ? <span className="block text-sm font-medium text-foreground">{me.name}</span> : null}<span className="block truncate text-xs">{me.email}</span></DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* The links of the bar, which has no room for them on a narrow screen. */}
                <DropdownMenuItem className="md:hidden" onSelect={() => router.push("/app")}><FileText />{t("reviews")}</DropdownMenuItem>
                <DropdownMenuItem className="md:hidden" onSelect={() => router.push("/guide")}><BookOpen />{n("docs")}</DropdownMenuItem>
                <DropdownMenuItem className="sm:hidden" lang={other.locale} onSelect={() => router.replace(pathname, { locale: other.locale })}><Languages />{other.name}</DropdownMenuItem>
                <DropdownMenuSeparator className="md:hidden" />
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
