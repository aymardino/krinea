"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { KrineaWordmark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/marketing/site-header";
import { APP_VERSION, REPO_URL, SUPPORT_URL } from "@/lib/site";

type FooterLink = { label: string; href: string; external?: boolean };

export function SiteFooter() {
  const t = useTranslations("nav");
  const m = useTranslations("marketing");
  const c = useTranslations("common");
  const year = new Date().getFullYear();
  const groups: { key: string; title: string; links: FooterLink[] }[] = [
    { key: "product", title: t("footer.product"), links: [
      { label: t("howItWorks"), href: "/#how-it-works" },
      { label: t("pricing"), href: "/pricing" },
      { label: t("footer.selfHost"), href: `${REPO_URL}#readme`, external: true },
      { label: t("footer.releases"), href: `${REPO_URL}/releases`, external: true },
    ] },
    { key: "resources", title: t("footer.resources"), links: [
      { label: t("docs"), href: "/guide" },
      { label: t("footer.prisma"), href: "https://www.prisma-statement.org/", external: true },
      { label: t("footer.security"), href: "/security" },
    ] },
    { key: "project", title: t("footer.project"), links: [
      { label: t("about"), href: "/about" },
      { label: t("footer.contact"), href: "/contact" },
      { label: t("github"), href: REPO_URL, external: true },
      { label: t("footer.cite"), href: "/about#how-to-cite" },
      { label: t("footer.support"), href: SUPPORT_URL, external: true },
    ] },
    { key: "legal", title: t("footer.legal"), links: [
      { label: t("footer.privacy"), href: "/privacy" },
      { label: t("footer.terms"), href: "/terms" },
      { label: t("footer.legalNotice"), href: "/legal" },
    ] },
  ];
  return (
    <footer className="border-t border-border bg-ink-50">
      <div className="container-site pb-10 pt-14 lg:pt-16">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr] lg:gap-10">
          <div className="col-span-2 space-y-4 lg:col-span-1">
            <KrineaWordmark size={24} />
            <p className="text-sm text-ink-700">{c("tagline")}</p>
            <p className="max-w-xs text-sm leading-6 text-ink-500">{t("footer.independence")}</p>
            <LanguageSwitch className="no-print block" />
          </div>
          {groups.map((g) => (
            <div key={g.key} className="no-print">
              <p className="text-sm font-medium text-ink-950">{g.title}</p>
              <ul className="mt-2 text-sm text-ink-700">
                {g.links.map((l) => (
                  <li key={l.label}>
                    {l.external ? (
                      <a href={l.href} target="_blank" rel="noreferrer" className="inline-block py-1.5 transition-colors duration-150 hover:text-ink-950">{l.label}</a>
                    ) : (
                      <Link href={l.href} className="inline-block py-1.5 transition-colors duration-150 hover:text-ink-950">{l.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-sm text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <p>{m("footer", { year })}</p>
          <p>{t("footer.licences")} · Krinea {APP_VERSION}</p>
        </div>
      </div>
    </footer>
  );
}
