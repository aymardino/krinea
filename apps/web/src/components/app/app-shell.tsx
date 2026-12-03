"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { BookOpen, FileText, LogOut, Settings, ShieldCheck } from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { KrineaWordmark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/marketing/site-header";
import { Avatar, Skeleton } from "@/components/ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useMe, useSignOut } from "@/lib/auth";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: me, isLoading } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("common");
  const n = useTranslations("nav");
  const signOut = useSignOut();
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
      <header className="sticky top-0 z-40 border-b border-brand-700 bg-brand-600 text-white">
        <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-5">
            <Link href="/" title="krinea.org"><KrineaWordmark size={22} onDark /></Link>
            <nav className="hidden items-center gap-1 text-sm md:flex">
              <Link href="/app" aria-current={inReviews ? "page" : undefined} className={cn(navLink, inReviews && "bg-white/15 text-white")}>{t("reviews")}</Link>
              <Link href="/guide" className={navLink}>{n("docs")}</Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitch bare onDark className="hidden sm:block" />
            <DropdownMenu>
              <DropdownMenuTrigger className="rounded-full outline-none ring-offset-2 ring-offset-brand-600 focus-visible:ring-2 focus-visible:ring-white"><Avatar name={me.name || me.email} /></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate font-normal">{me.name ? <span className="block text-sm font-medium text-foreground">{me.name}</span> : null}<span className="block truncate text-xs">{me.email}</span></DropdownMenuLabel>
                <DropdownMenuSeparator />
                {/* The links of the bar, which has no room for them on a narrow screen. */}
                <DropdownMenuItem className="md:hidden" onSelect={() => router.push("/app")}><FileText />{t("reviews")}</DropdownMenuItem>
                <DropdownMenuItem className="md:hidden" onSelect={() => router.push("/guide")}><BookOpen />{n("docs")}</DropdownMenuItem>
                <DropdownMenuSeparator className="md:hidden" />
                <DropdownMenuItem onSelect={() => router.push("/app/settings")}><Settings />{t("settings")}</DropdownMenuItem>
                {me.is_admin ? <DropdownMenuItem onSelect={() => router.push("/app/admin")}><ShieldCheck />{t("admin")}</DropdownMenuItem> : null}
                <DropdownMenuItem onSelect={async () => { await signOut(); router.push("/"); }}><LogOut />{t("signOut")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
