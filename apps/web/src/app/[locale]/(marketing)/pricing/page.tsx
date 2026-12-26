import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import { Check, Coffee } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Faq } from "@/components/marketing/faq";
import { pageMetadata } from "@/lib/page-metadata";
import { REPO_URL, SUPPORT_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return pageMetadata((await params).locale, "pricing");
}

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Pricing />;
}

/* The two plans to come send to the block of the contact page made for them. */
const PLANS = [
  { key: "free", href: "/sign-up" },
  { key: "pro", href: "/contact#pro" },
  { key: "institution", href: "/contact#institutions" },
] as const;
const FAQ = ["free", "key", "data", "selfhost"] as const;

const textLink = "font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";

/** Three plans in one bordered block. Only the Free plan exists today: its limit to come is said
 *  under its price, as a limit and not among what it offers; the two others are marked as planned.
 *  Nothing on this page invents a limit or a customer. */
function Pricing() {
  const t = useTranslations("pricing");
  const m = useTranslations("marketing");
  return (
    <>
      <section className="bg-white">
        <div className="container-site py-14 md:py-20">
          <div className="max-w-[38rem]">
            <h1 className="title-page text-ink-950">{t("title")}</h1>
            <p className="lede mt-5 text-ink-700">{t("subtitle")}</p>
          </div>

          <div className="mt-12 grid divide-y divide-border overflow-hidden rounded-2xl border border-border lg:grid-cols-[6fr_5fr_5fr] lg:divide-x lg:divide-y-0">
            {PLANS.map(({ key: p, href }) => {
              const available = p === "free";
              return (
                <section key={p} aria-labelledby={`plan-${p}`} className={cn("flex flex-col p-6 sm:p-8", available ? "bg-white" : "bg-ink-50")}>
                  <div className="flex items-start justify-between gap-4">
                    <h2 id={`plan-${p}`} className="text-lg font-semibold leading-snug text-ink-950">{t(`plans.${p}.name`)}</h2>
                    <span className={cn("shrink-0 rounded-md px-2 py-0.5 text-sm font-medium", available ? "bg-brand-100 text-brand-800" : "bg-ink-200 text-ink-700")}>
                      {available ? t("available") : t("planned")}
                    </span>
                  </div>
                  <p className="font-display mt-5 text-4xl font-semibold leading-none text-ink-950 tabular-nums">{t(`plans.${p}.price`)}</p>
                  {p === "pro" && <p className="mt-2 text-sm text-ink-700">{t("monthly")}</p>}
                  <p className={cn("mt-4 text-base leading-relaxed", available ? "font-medium text-ink-950" : "text-ink-700")}>{t(`plans.${p}.tagline`)}</p>
                  {available && <p className="mt-1 text-base leading-relaxed text-ink-700">{t("plans.free.limit")}</p>}
                  <ul className="mt-6 space-y-2.5 text-base leading-relaxed text-ink-700">
                    {t.raw(`plans.${p}.features`).map((f: string) => (
                      <li key={f} className="flex items-start gap-2.5">
                        <Check className={cn("mt-[0.35em] size-4 shrink-0", available ? "text-brand-600" : "text-ink-400")} aria-hidden="true" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-8 lg:mt-auto lg:pt-8">
                    <Button size="lg" className="w-full" variant={available ? "default" : "outline"} asChild>
                      <Link href={href}>{t(`plans.${p}.cta`)}</Link>
                    </Button>
                  </div>
                </section>
              );
            })}
          </div>

          <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:gap-16">
            <ul className="self-start divide-y divide-border border-y border-border text-base leading-relaxed text-ink-700 [&>li]:py-4">
              <li>{t("paidSoon")}</li>
              <li>{t("selfhost")} <a href={`${REPO_URL}#readme`} target="_blank" rel="noreferrer" className={textLink}>{t("selfhostCta")}</a></li>
              <li>{t("lowIncome")} <Link href="/contact#free-access" className={textLink}>{t("lowIncomeCta")}</Link></li>
            </ul>
            {/* Voluntary support of the hosted edition: a donation buys nothing and unlocks nothing. */}
            <aside id="support" className="scroll-mt-16 rounded-2xl bg-brand-50 p-6">
              <h2 className="text-lg font-semibold text-ink-950">{t("support.title")}</h2>
              <p className="mt-2 text-base leading-relaxed text-ink-700">{t("support.text")}</p>
              <Button variant="outline" className="mt-5 bg-white" asChild>
                <a href={SUPPORT_URL} target="_blank" rel="noreferrer noopener"><Coffee aria-hidden="true" />{t("support.cta")}</a>
              </Button>
              <p className="mt-3 text-sm leading-6 text-ink-700">{t("support.note")}</p>
            </aside>
          </div>
        </div>
      </section>

      <section id="faq" className="bg-white pb-16 md:pb-24">
        <div className="container-site grid gap-8 border-t border-ink-300 pt-12 md:pt-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
          <h2 className="title-minor text-ink-950">{t("faqTitle")}</h2>
          <Faq items={FAQ.map((k) => ({ key: k, q: m(`faq.items.${k}.q`), a: m(`faq.items.${k}.a`) }))} />
        </div>
      </section>
    </>
  );
}
