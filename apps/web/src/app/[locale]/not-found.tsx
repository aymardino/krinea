"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { KrineaWordmark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/marketing/site-header";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/auth";
import { useTitle } from "@/lib/use-title";

/** An address that leads nowhere, in the language of the reader and with ways out. */
export default function NotFound() {
  const t = useTranslations("common.notFound");
  const { data: me } = useMe();
  useTitle(t("title"));
  return (
    <main className="flex min-h-screen flex-col bg-white">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8 xl:h-[72px]">
        <Link href="/" className="flex items-center" aria-label="Krinea"><KrineaWordmark /></Link>
        <LanguageSwitch bare />
      </div>
      <div className="mx-auto w-full max-w-xl flex-1 px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
        <p className="text-sm font-semibold text-brand-700">404</p>
        <h1 className="font-display mt-2 text-3xl font-semibold text-balance">{t("title")}</h1>
        <p className="mt-3 leading-relaxed text-ink-700">{t("text")}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          {me && <Button asChild><Link href="/app">{t("reviews")}</Link></Button>}
          <Button variant={me ? "outline" : "default"} asChild><Link href="/">{t("home")}</Link></Button>
        </div>
        <p className="mt-8 text-sm leading-relaxed text-ink-500">
          {t.rich("contact", { contact: (chunks) => <Link href="/contact" className="underline underline-offset-2 hover:text-ink-950">{chunks}</Link> })}
        </p>
      </div>
    </main>
  );
}
