import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Capture } from "@/components/marketing/capture";
import { Changelog } from "@/components/marketing/changelog";
import { ExtractionDemo } from "@/components/marketing/extraction-demo";
import { Faq } from "@/components/marketing/faq";
import { ProductVideo } from "@/components/marketing/product-video";
import { Stages } from "@/components/marketing/stages";
import { guideHref } from "@/lib/guide";
import { pageMetadata } from "@/lib/page-metadata";
import { APP_VERSION, REPO_URL, SITE_URL, localePath } from "@/lib/site";

const STAGES = ["import", "dedup", "screen", "extract", "report"] as const;
const AI = ["quote", "apart", "key", "sent"] as const;
const FAQ = ["import", "solo", "key", "selfhost", "beta"] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return pageMetadata((await params).locale, "home");
}

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Landing />;
}

const textLink = "link-grow inline-block text-base font-medium text-brand-700 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";

/** What a researcher needs to decide, in the order of the questions: what it does (the extraction,
 *  to try at once), the five stages on real screens, two reviewers, what the AI does and does not,
 *  the phone, the price, the data and the person behind it, then the questions. */
function Landing() {
  const t = useTranslations("marketing");
  const seo = useTranslations("seo");
  const locale = useLocale();
  const jsonLd = [
    {
      "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Krinea",
      applicationCategory: "Research software", operatingSystem: "Web", softwareVersion: APP_VERSION,
      url: `${SITE_URL}${localePath(locale, "")}`, description: seo("description"), inLanguage: ["en", "fr"],
      license: "https://www.gnu.org/licenses/agpl-3.0.html", isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" }, sameAs: [REPO_URL],
    },
    { "@context": "https://schema.org", "@type": "Organization", name: "Krinea", url: SITE_URL, logo: `${SITE_URL}/brand/krinea-mark-512.png`, sameAs: [REPO_URL] },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section id="top" className="overflow-x-clip bg-white">
        <div className="container-site grid gap-10 pb-16 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,11fr)_minmax(0,13fr)] lg:items-center lg:gap-12 lg:pb-24 lg:pt-16">
          <div className="max-w-[40rem]">
            <h1 className="title-hero text-ink-950">{t("hero.title")}</h1>
            <p className="lede mt-5 max-w-[36rem] text-ink-700">{t("hero.lede")}</p>
            <div className="no-print mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-7">
              <Button size="lg" asChild><Link href="/sign-up">{t("hero.primary")}</Link></Button>
              <a href="#how-it-works" className={`${textLink} py-1`}>{t("hero.secondary")}</a>
            </div>
            <p className="mt-6 max-w-[34rem] text-pretty text-sm leading-6 text-ink-700">{t("hero.note")}</p>
            <p className="mt-1 max-w-[34rem] text-pretty text-sm leading-6 text-ink-700">{t("hero.aiNote")}</p>
          </div>
          <figure className="min-w-0">
            <div className="hero-bleed-right -mx-2 rounded-3xl bg-brand-50 p-2 sm:mx-0 sm:p-6 lg:rounded-r-none lg:py-10 lg:pl-0 lg:pr-[var(--gutter)] 2xl:pr-16">
              <ExtractionDemo className="lg:-ml-2" />
            </div>
            <figcaption className="mt-3 text-sm leading-6 text-ink-500">{t("demo.caption")}</figcaption>
          </figure>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-16 bg-brand-50 py-16 md:py-24">
        <div className="container-site">
          <h2 className="title-section text-ink-950">{t("how.title")}</h2>
          <p className="lede mt-4 max-w-[36rem] text-ink-700">{t("how.lede")}</p>
          <ProductVideo className="no-print mt-6" />
          <div className="mt-10">
            <Stages
              label={t("how.tabsLabel")}
              stages={STAGES.map((k) => ({
                key: k, label: t(`how.tabs.${k}`), title: t(`how.${k}.title`), points: [t(`how.${k}.b1`), t(`how.${k}.b2`)],
                picture: <Capture step={k} locale={locale} alt={t(`how.${k}.alt`)} />,
              }))}
            />
          </div>
        </div>
      </section>

      <section id="two-reviewers" className="bg-white py-16 md:py-24 lg:py-28">
        <div className="container-site grid gap-12 lg:grid-cols-2 lg:items-center xl:gap-24">
          <div className="max-w-[36rem]">
            <h2 className="title-section text-ink-950">{t("two.title")}</h2>
            <p className="lede mt-5 text-ink-700">{t("two.lede")}</p>
            <p className="mt-6 text-base leading-relaxed text-ink-700">{t("two.f1")} {t("two.f2")}</p>
            <p className="mt-6"><Link href={guideHref("start")} className={textLink}>{t("two.link")}</Link></p>
          </div>
          <figure className="mx-auto w-full max-w-[31rem]">
            <div className="overflow-hidden rounded-xl border border-ink-200 bg-white shadow-[0_24px_48px_-28px_rgb(15_31_58/0.35)]">
              <Capture step="conflict" locale={locale} alt={t("two.alt")} />
            </div>
            <figcaption className="mt-3 text-sm leading-6 text-ink-500">{t("two.caption")}</figcaption>
          </figure>
        </div>
      </section>

      <section id="ai" className="bg-white pb-16 md:pb-24 lg:pb-28">
        <div className="container-site">
          <div className="grid gap-8 border-t border-ink-300 pt-12 md:pt-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
            <h2 className="title-section text-ink-950">{t("ai.title")}</h2>
            <dl className="divide-y divide-ink-200">
              {AI.map((k) => (
                <div key={k} className="grid gap-x-8 gap-y-1 py-5 first:pt-0 last:pb-0 sm:grid-cols-[12rem_1fr]">
                  <dt className="text-lg font-semibold leading-snug text-ink-950">{t(`ai.${k}.title`)}</dt>
                  <dd className="max-w-[36rem] text-base leading-relaxed text-ink-700">
                    {t(`ai.${k}.text`)}
                    {k === "sent" && <> <Link href="/security#what-reaches-an-ai-provider" className={textLink}>{t("ai.sent.link")}</Link></>}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section id="phone" className="overflow-hidden bg-brand-50">
        <div className="container-site grid gap-12 pt-16 md:grid-cols-2 md:items-center md:gap-16 md:pt-20">
          <div className="mx-auto w-full max-w-[20rem] self-end md:order-none">
            <div className="max-h-[26rem] overflow-hidden rounded-t-[2rem] border-8 border-b-0 border-ink-950 bg-white md:max-h-[34rem]">
              <Capture step="screen" only="phone" locale={locale} alt={t("phone.alt")} />
            </div>
          </div>
          <div className="order-first max-w-[34rem] md:order-none md:pb-20">
            <h2 className="title-minor text-ink-950">{t("phone.title")}</h2>
            <p className="reading mt-4 text-ink-700">{t("phone.text")}</p>
            <p className="reading mt-3 text-ink-700">{t("phone.install")}</p>
          </div>
        </div>
      </section>

      <section id="terms" className="bg-white py-16 md:py-24">
        <div className="container-site">
          <h2 className="title-minor max-w-[30rem] text-ink-950">{t("terms.title")}</h2>
          <div className="mt-10 grid gap-x-16 gap-y-10 md:grid-cols-2">
            {([
              ["price", <Link key="l" href="/pricing" className={textLink}>{t("terms.price.link")}</Link>],
              ["data", <Link key="l" href="/security" className={textLink}>{t("terms.data.link")}</Link>],
              ["who", <Link key="l" href="/about" className={textLink}>{t("terms.who.link")}</Link>],
              ["stop", <a key="l" href={REPO_URL} target="_blank" rel="noreferrer" className={textLink}>{t("terms.stop.link")}</a>],
            ] as const).map(([k, link]) => (
              <div key={k} className="max-w-[36rem]">
                <h3 className="text-lg font-semibold leading-snug text-ink-950">{t(`terms.${k}.title`)}</h3>
                <p className="mt-2 text-base leading-relaxed text-ink-700">{t(`terms.${k}.text`)}</p>
                <p className="mt-3">{link}</p>
              </div>
            ))}
          </div>
          <div className="mt-14 grid gap-6 border-t border-ink-200 pt-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
            <div>
              <h3 className="text-lg font-semibold leading-snug text-ink-950">{t("terms.changes", { version: APP_VERSION })}</h3>
              <p className="mt-2"><a href={`${REPO_URL}/releases`} target="_blank" rel="noreferrer" className={textLink}>{t("terms.releases")}</a></p>
            </div>
            <Changelog />
          </div>
        </div>
      </section>

      <section id="faq" className="bg-white pb-16 md:pb-24">
        <div className="container-site grid gap-8 border-t border-ink-300 pt-12 md:pt-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
          <div>
            <h2 className="title-minor text-ink-950">{t("faq.title")}</h2>
            <p className="mt-3 text-base leading-relaxed text-ink-700">
              {t.rich("faq.more", {
                contact: (chunks) => <Link href="/contact" className="font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 hover:text-brand-800">{chunks}</Link>,
              })}
            </p>
          </div>
          <Faq items={FAQ.map((k) => ({ key: k, q: t(`faq.items.${k}.q`), a: t(`faq.items.${k}.a`) }))} />
        </div>
      </section>

      <section id="start" className="no-print bg-brand-700 py-16 text-white md:py-20">
        <div className="container-site flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-[36rem]">
            <h2 className="title-section">{t("closing.title")}</h2>
            <p className="lede mt-4 text-brand-100">{t("closing.lede")}</p>
          </div>
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-7">
            <Button size="lg" variant="outline" className="border-transparent text-brand-800 ring-offset-brand-700 hover:bg-brand-50" asChild><Link href="/sign-up">{t("closing.primary")}</Link></Button>
            <Link href="/guide" className="link-grow py-1 text-base font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">{t("closing.secondary")}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
