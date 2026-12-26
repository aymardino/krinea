import { GUIDE_CHAPTERS } from "@/lib/guide";

export type Heading = { line: number; level: 2 | 3; text: string; id: string };

/** Kebab-case id from a heading: lower case, accents removed, anything else becomes a hyphen. */
function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The headings of the second and third level of a Markdown page, with the line each one is on. */
function parse(source: string): Omit<Heading, "id">[] {
  let fenced = false;
  return source.split("\n").flatMap((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) fenced = !fenced;
    const found = fenced ? null : /^(##|###) +(.+?)\s*#*$/.exec(l);
    return found ? [{ line: i + 1, level: found[1].length as 2 | 3, text: found[2].replace(/[*_`]/g, "") }] : [];
  });
}

/** The headings of a page with their anchors. An anchor is the same in every language, so that a
 *  link works for all readers: it comes from the English text of the heading that has the same
 *  place, and for the chapters of the guide from lib/guide.ts, which the application links to. The
 *  build stops when the two texts, or the guide and its list of chapters, no longer match. */
export function headings(slug: string, source: string, english: string): Heading[] {
  const [mine, theirs] = [parse(source), parse(english)];
  if (mine.map((h) => h.level).join() !== theirs.map((h) => h.level).join())
    throw new Error(`content/*/${slug}.md: the French and the English pages do not have the same headings (${mine.length} and ${theirs.length}).`);
  let ids = theirs.map((h) => slugify(h.text));
  if (slug === "guide") {
    const chapters = theirs.filter((h) => h.level === 2).length;
    if (chapters !== GUIDE_CHAPTERS.length)
      throw new Error(`content/*/guide.md has ${chapters} chapters and lib/guide.ts names ${GUIDE_CHAPTERS.length}: give each chapter its anchor, in the same order.`);
    let n = 0;
    ids = theirs.map((h, i) => (h.level === 2 ? GUIDE_CHAPTERS[n++] : ids[i]));
  }
  if (new Set(ids).size !== ids.length) throw new Error(`content/*/${slug}.md: two headings have the same anchor.`);
  return mine.map((h, i) => ({ ...h, id: ids[i] }));
}
