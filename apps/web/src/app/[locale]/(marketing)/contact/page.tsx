import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import { Mail } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { pageMetadata } from "@/lib/page-metadata";
import { CONTACT_EMAIL, REPO_URL } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return pageMetadata((await params).locale, "contact");
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Contact />;
}

/* The addresses are fixed (/contact#pro), whatever the language: the pricing page links to them. */
const TOPICS = [
  { key: "pro", id: "pro" },
  { key: "institutions", id: "institutions" },
  { key: "lowIncome", id: "free-access" },
  { key: "support", id: "support" },
] as const;

const textLink = "font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";

/** One block for each reason to write, with a button that opens an e-mail whose subject is ready;
 *  bugs and ideas go to the issues first, where others can read them. */
function Contact() {
  const t = useTranslations("contact");
  const mailto = (key: (typeof TOPICS)[number]["key"]) =>
    `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t(`${key}.subject`))}${key === "pro" ? `&body=${encodeURIComponent(t("pro.body"))}` : ""}`;
  return (
    <section className="bg-white">
      <div className="container-site grid gap-x-16 gap-y-10 py-14 md:py-20 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
        <div>
          <h1 className="title-page text-ink-950">{t("title")}</h1>
          <p className="lede mt-5 max-w-[30rem] text-ink-700">{t("lede")}</p>
          <p className="mt-6 text-base leading-relaxed text-ink-700">
            {t("email")} <a href={`mailto:${CONTACT_EMAIL}`} className={`${textLink} whitespace-nowrap`}>{CONTACT_EMAIL}</a>
          </p>
        </div>
        <div className="divide-y divide-ink-200 border-y border-ink-200">
          {TOPICS.map(({ key, id }) => (
            <section key={key} id={id} aria-labelledby={`${id}-title`} className="scroll-mt-16 py-8 target:bg-brand-50 sm:px-4">
              <h2 id={`${id}-title`} className="text-lg font-semibold leading-snug text-ink-950">{t(`${key}.title`)}</h2>
              <p className="mt-2 max-w-[38rem] text-base leading-relaxed text-ink-700">{t(`${key}.text`)}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                {key === "support" && <Button variant="outline" asChild><a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer">{t("support.issues")}</a></Button>}
                <Button variant={key === "support" ? "ghost" : "outline"} asChild><a href={mailto(key)}><Mail aria-hidden="true" />{t(`${key}.cta`)}</a></Button>
              </div>
              {key === "support" && (
                <p className="mt-5 max-w-[38rem] text-base leading-relaxed text-ink-700">{t("security")} <Link href="/security#reporting-a-vulnerability" className={textLink}>{t("securityLink")}</Link>.</p>
              )}
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
