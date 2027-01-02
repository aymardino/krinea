"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { KrineaWordmark } from "@/components/brand/logo";
import { LanguageSwitch } from "@/components/marketing/site-header";
import { ThemeSelect } from "@/components/theme-choice";
import { APP_VERSION, REPO_URL, SUPPORT_URL } from "@/lib/site";

type FooterLink = { label: string; href: string; external?: boolean };

function FooterAnchor({ link }: { link: FooterLink }) {
  const look = "transition-colors duration-150 hover:text-ink-950";
  return link.external
    ? <a href={link.href} target="_blank" rel="noreferrer" className={look}>{link.label}</a>
    : <Link href={link.href} className={look}>{link.label}</Link>;
}

/** The foot of the home page (D-91): the links the law asks for, contact and support, on a line. */
function HomeFooter() {
  const t = useTranslations("nav");
  const links: FooterLink[] = [
    { label: t("footer.contact"), href: "/contact" },
    { label: t("footer.support"), href: SUPPORT_URL, external: true },
    { label: t("footer.privacy"), href: "/privacy" },
    { label: t("footer.terms"), href: "/terms" },
    { label: t("footer.legalNotice"), href: "/legal" },
  ];
  return (
    <footer className="text-[13px] text-ink-500">
      <div className="container-site flex flex-col items-center gap-x-8 gap-y-5 pb-8 lg:flex-row lg:justify-between">
        <div className="text-center lg:text-left">
          <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2 lg:justify-start">
            {links.map((l) => <li key={l.href}><FooterAnchor link={l} /></li>)}
          </ul>
          <p className="mt-3 text-balance">{t("footer.independence")}</p>
        </div>
        <div className="flex shrink-0 gap-2"><LanguageSwitch /><ThemeSelect /></div>
      </div>
    </footer>
  );
}

export function SiteFooter() {
  return usePathname() === "/" ? <HomeFooter /> : <FullFooter />;
}

function FullFooter() {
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
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
          <div className="space-y-4 sm:col-span-2 lg:col-span-1">
            <KrineaWordmark size={24} />
            <p className="text-sm text-ink-700">{c("tagline")}</p>
            <p className="max-w-xs text-[13px] leading-5 text-ink-500">{t("footer.independence")}</p>
            <div className="flex flex-wrap gap-2"><LanguageSwitch /><ThemeSelect /></div>
          </div>
          {groups.map((g) => (
            <div key={g.key}>
              <p className="text-[13px] font-medium text-ink-950">{g.title}</p>
              <ul className="mt-3 space-y-2 text-sm text-ink-500">
                {g.links.map((l) => (
                  <li key={l.label}><FooterAnchor link={l} /></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-[13px] text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <p>{m("footer", { year })}</p>
          <p>{t("footer.licences")} <span>· Krinea {APP_VERSION}</span></p>
        </div>
      </div>
    </footer>
  );
}
