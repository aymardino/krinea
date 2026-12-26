/** The chapters of the guide, in the order of the headings of the second level in
 *  content/{en,fr}/guide.md. They are the anchors of its page, the same in both languages, so that
 *  the pages of the application can send to the chapter that explains them. */
export const GUIDE_CHAPTERS = ["start", "import", "duplicates", "screening", "ai", "full-text", "extraction", "exports", "prisma", "practice"] as const;
export type GuideChapter = (typeof GUIDE_CHAPTERS)[number];

export const guideHref = (chapter: GuideChapter) => `/guide#${chapter}`;
