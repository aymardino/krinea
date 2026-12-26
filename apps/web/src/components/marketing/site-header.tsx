"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Menu } from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { KrineaWordmark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useMe } from "@/lib/auth";
import { REPO_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

/** `bare`: no box around the menu; `onDark` with it: white text, for a coloured bar. */
export function LanguageSwitch({ className, bare = false, onDark = false }: { className?: string; bare?: boolean; onDark?: boolean }) {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("common");
  return (
    <label className={className}>
      <span className="sr-only">{t("language")}</span>
      <select
        aria-label={t("language")}
        value={locale}
        // What follows the address (the page to come back to after signing in, for one) is kept.
        onChange={(e) => router.replace(`${pathname}${window.location.search}${window.location.hash}`, { locale: e.target.value as "en" | "fr" })}
        className={cn("h-8 rounded-md text-sm pointer-coarse:h-11", !bare ? "border border-border bg-card px-2" : "border-0 bg-transparent px-1",
                      bare && (onDark ? "text-white/85 hover:text-white [&>option]:text-ink-950" : "text-ink-500 hover:text-ink-950"))}
      >
        <option value="en">English</option>
        <option value="fr">Français</option>
      </select>
    </label>
  );
}

const NAV: { key: "howItWorks" | "pricing" | "docs" | "about"; href: string }[] = [
  { key: "howItWorks", href: "/#how-it-works" },
  { key: "pricing", href: "/pricing" },
  { key: "docs", href: "/guide" },
  { key: "about", href: "/about" },
];

/** Full-width header: wordmark at the far left of the window, primary button at the far right. The
 *  links take a line of their own only where they fit in both languages (1024 px); below, they are
 *  in a sheet that comes up from the bottom, with « Se connecter » first. */
export function SiteHeader() {
  const t = useTranslations("nav");
  const c = useTranslations("common");
  const m = useTranslations("marketing.hero");
  const pathname = usePathname();
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const row = "flex min-h-11 items-center rounded-md px-3 text-base text-ink-800 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500";
  return (
    <header className="print-static sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur">
      <div className="flex h-16 items-center px-4 sm:px-6 lg:px-8 xl:h-[72px]">
        <Link href="/" className="flex shrink-0 items-center" aria-label="Krinea"><KrineaWordmark /></Link>
        <nav className="no-print ml-6 hidden items-center gap-5 text-base font-medium text-ink-700 lg:flex xl:ml-10 xl:gap-8" aria-label={t("mainMenu")}>
          {NAV.map((n) => {
            const active = pathname === n.href;
            return (
              <Link key={n.key} href={n.href} aria-current={active ? "page" : undefined} className={cn("link-grow whitespace-nowrap py-1 hover:text-ink-950", active && "text-ink-950")}>
                {t(n.key)}
              </Link>
            );
          })}
        </nav>
        <div className="no-print ml-auto flex items-center gap-1 pl-2 sm:gap-2 xl:gap-4">
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="link-grow hidden text-sm text-ink-500 hover:text-ink-950 xl:inline">{t("source")}</a>
          <LanguageSwitch bare className="hidden sm:block" />
          {me ? (
            <Button asChild><Link href="/app">{t("app")}</Link></Button>
          ) : (
            <>
              <Button variant="ghost" className="hidden lg:inline-flex" asChild><Link href="/sign-in">{c("signIn")}</Link></Button>
              <Button className="max-sm:px-3" asChild><Link href="/sign-up"><span className="xl:hidden">{c("signUp")}</span><span className="hidden xl:inline">{m("primary")}</span></Link></Button>
            </>
          )}
          <Button variant="ghost" size="icon" className="-mr-2 lg:hidden" aria-label={t("menu")} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Menu className="size-5" /></Button>
        </div>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent title={t("menu")} closeLabel={c("close")}>
          <nav className="flex flex-col" aria-label={t("mainMenu")}>
            {!me && <Link href="/sign-in" onClick={close} className={cn(row, "font-medium text-brand-700")}>{c("signIn")}</Link>}
            {NAV.map((n) => <Link key={n.key} href={n.href} onClick={close} aria-current={pathname === n.href ? "page" : undefined} className={row}>{t(n.key)}</Link>)}
            <a href={REPO_URL} target="_blank" rel="noreferrer" className={row}>{t("github")}</a>
          </nav>
          <LanguageSwitch className="mt-3 block px-3" />
        </SheetContent>
      </Sheet>
    </header>
  );
}
