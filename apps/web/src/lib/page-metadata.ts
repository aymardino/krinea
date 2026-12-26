import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { localePath } from "@/lib/site";

/** The public pages: the key of their title and description in the messages (`pages`), and their
 *  address without the language. */
const PAGES = {
  home: "",
  pricing: "/pricing",
  about: "/about",
  guide: "/guide",
  contact: "/contact",
  security: "/security",
  privacy: "/privacy",
  terms: "/terms",
  legal: "/legal",
  signIn: "/sign-in",
  signUp: "/sign-up",
  invite: "/invite",
} as const;
export type PublicPage = keyof typeof PAGES;

/** All that search engines and social cards read of a public page, in one place: its title, its
 *  description, its address in each language, and the picture of its language. */
export async function pageMetadata(locale: string, page: PublicPage): Promise<Metadata> {
  const seo = await getTranslations({ locale, namespace: "seo" });
  const pages = await getTranslations({ locale, namespace: "pages" });
  const path = PAGES[page];
  const own = page === "home" ? seo("title") : pages(`${page}.title`);
  const title = own.includes("Krinea") ? own : `${own} · Krinea`;
  const description = page === "home" ? seo("description") : pages(`${page}.description`);
  const images = [{ url: `/brand/og-${locale}.png`, width: 1200, height: 630, alt: seo("image") }];
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: localePath(locale, path),
      languages: { ...Object.fromEntries(routing.locales.map((l) => [l, localePath(l, path)])), "x-default": localePath(routing.defaultLocale, path) },
    },
    openGraph: {
      type: "website", siteName: "Krinea", locale: locale === "fr" ? "fr_FR" : "en_GB",
      alternateLocale: locale === "fr" ? ["en_GB"] : ["fr_FR"],
      title, description, url: localePath(locale, path), images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
