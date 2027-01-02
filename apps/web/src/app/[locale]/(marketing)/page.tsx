import { setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import { HomeCta } from "@/components/marketing/home-cta";
import { HomeDemo } from "@/components/marketing/home-demo";
import { REPO_URL, SITE_URL } from "@/lib/site";

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Krinea",
  applicationCategory: "Research software",
  operatingSystem: "Web",
  url: SITE_URL,
  description: "Open-source workbench for systematic reviews: import references, remove duplicates, screen with your team, extract data with AI you verify, report with the PRISMA 2020 diagram.",
  license: "https://www.gnu.org/licenses/agpl-3.0.html",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
  sameAs: [REPO_URL],
};
const ORG_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Krinea",
  url: SITE_URL,
  logo: `${SITE_URL}/brand/krinea-mark-512.png`,
  sameAs: [REPO_URL],
};

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Home />;
}

/** One screen (D-91): what Krinea is, one button, and the deck that shows it. */
function Home() {
  const t = useTranslations("marketing.home");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_LD) }} />
      <section className="home-ui overflow-x-clip">
        <div className="container-site grid gap-8 pb-16 pt-7 sm:pt-12 lg:min-h-[calc(100dvh-11.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:items-center lg:gap-10 lg:py-10 xl:gap-24">
          <div className="text-center lg:text-left">
            <h1 className="hero-in font-display mx-auto max-w-[15ch] text-balance lg:max-w-[13ch] text-[clamp(2.1rem,10.2vw,2.5rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-ink-950 sm:text-[3.25rem] lg:mx-0 lg:text-5xl lg:leading-[1.04] xl:text-7xl xl:leading-[1.03]">{t("title")}</h1>
            <p className="hero-in mt-4 text-lg text-ink-700 [animation-delay:70ms] lg:mt-6 lg:text-[22px]">{t("line")}</p>
            <div className="hero-in mt-6 [animation-delay:140ms] lg:mt-9">
              <HomeCta className="w-full text-[17px] sm:w-auto sm:px-9 lg:h-14" />
            </div>
          </div>
          <HomeDemo className="hero-in mx-auto w-full max-w-[34rem] scroll-mt-20 [animation-delay:210ms]" />
        </div>
      </section>
    </>
  );
}
