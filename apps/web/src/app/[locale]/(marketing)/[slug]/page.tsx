import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { Capture } from "@/components/marketing/capture";
import { headings, type Heading } from "@/components/marketing/headings";
import { Markdown, ProseLayout } from "@/components/marketing/prose";
import type { GuideChapter } from "@/lib/guide";
import { pageMetadata } from "@/lib/page-metadata";

/** Markdown pages, one file per language under apps/web/content/<locale>/<slug>.md,
 *  rendered at build time. Legal texts and the user guide (D-50) stay editable without
 *  touching the code. */
const SLUGS = ["about", "guide", "privacy", "terms", "legal", "security"] as const;
type Slug = (typeof SLUGS)[number];

/** The long pages, which have their contents beside the text. */
const WITH_CONTENTS: Slug[] = ["guide", "privacy", "terms"];

/** The picture of the application shown in a chapter of the guide, after its first paragraph that
 *  does not lead to a list. */
const GUIDE_PICTURES: { [chapter in GuideChapter]?: "import" | "dedup" | "screen" | "extract" | "report" } = {
  import: "import", duplicates: "dedup", screening: "screen", extraction: "extract", prisma: "report",
};

/* Alt text of the About photograph, from public/photos/CREDITS.md. */
const ABOUT_ALT: Record<string, string> = {
  en: "The clock tower of the Balme Library at the University of Ghana in Accra, framed by palm trees",
  fr: "La tour de l'horloge de la bibliothèque Balme de l'Université du Ghana, à Accra, entourée de palmiers",
};

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => SLUGS.map((slug) => ({ locale, slug })));
}

/** The text of a page. In French, the spaces that must not end a line (before « ; », « : », « % »…)
 *  are written as ordinary ones in the file, which is easier to edit, and made unbreakable here. */
function read(locale: string, slug: Slug): string {
  const text = fs.readFileSync(path.join(process.cwd(), "content", locale, `${slug}.md`), "utf8");
  return locale === "fr" ? text.replace(/ ([;:?!»%])(?!-)/g, "\u00a0$1").replace(/« /g, "«\u00a0") : text;
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  return SLUGS.includes(slug as Slug) ? pageMetadata(locale, slug as Slug) : {};
}

export default async function ContentPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug: param } = await params;
  if (!SLUGS.includes(param as Slug)) notFound();
  const slug = param as Slug;
  setRequestLocale(locale);
  const source = read(locale, slug);
  const anchors = headings(slug, source, read("en", slug));
  const t = await getTranslations({ locale, namespace: "pages" });
  const m = await getTranslations({ locale, namespace: "marketing" });
  /* About is the one reading page with a photograph: a place photo (the Balme Library in
     Accra), credited, never presented as an affiliation. The legal pages stay text only. */
  const image = slug === "about" ? { slug: "accra-balme-library" as const, alt: ABOUT_ALT[locale] ?? ABOUT_ALT.en, credit: m("about.photoCredit"), position: "50% 60%" } : undefined;

  const figures = new Map(slug !== "guide" ? [] : anchors.flatMap((h) => {
    const step = h.level === 2 && GUIDE_PICTURES[h.id as GuideChapter];
    return step ? [[firstParagraph(source, h), <figure key={h.id}><Capture step={step} locale={locale} alt={m(`how.${step}.alt`)} /></figure>] as const] : [];
  }));
  return (
    <ProseLayout title={t(`${slug}.title`)} description={t(`${slug}.description`)} image={image} contents={WITH_CONTENTS.includes(slug) ? anchors : undefined}>
      <Markdown source={source} headings={anchors} figures={figures} />
    </ProseLayout>
  );
}

/** The line where the first paragraph of a chapter that is complete by itself starts. */
function firstParagraph(source: string, chapter: Heading): number {
  const lines = source.split("\n");
  for (let i = chapter.line; i < lines.length; i++) {
    if (lines[i].trim() === "" || lines[i - 1].trim() !== "" && i !== chapter.line) continue;
    const end = lines.findIndex((l, j) => j >= i && l.trim() === "");
    const last = lines[(end === -1 ? lines.length : end) - 1];
    if (!/^([-*|>#]|\d+\. | )/.test(lines[i]) && !last.trimEnd().endsWith(":")) return i + 1;
  }
  return 0;
}
