/**
 * The public site: what it shows works, reads without a script and on paper, and fits every
 * window. Nobody is signed in. The words come from the messages file, so a change of wording does
 * not break a test.
 */
import { expect, test, type Page } from "@playwright/test";
import fr from "../messages/fr.json";
import en from "../messages/en.json";
import { GUIDE_CHAPTERS } from "../src/lib/guide";

const m = fr.marketing;
/** The interface puts a no-break space before « : ; ? ! », the tests type a plain one. */
const plain = (s: string) => s.replace(/\u00a0/g, " ");

const PAGES = [
  { path: "", key: null },
  { path: "/pricing", key: "pricing" },
  { path: "/contact", key: "contact" },
  { path: "/guide", key: "guide" },
  { path: "/about", key: "about" },
  { path: "/security", key: "security" },
  { path: "/privacy", key: "privacy" },
  { path: "/terms", key: "terms" },
  { path: "/legal", key: "legal" },
] as const;

/** How far the page can be pushed sideways, in pixels. */
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("the example of the first screen shows the sentence of each value, and the verdict of the person", async ({ page }) => {
  await page.goto("/fr");
  const demo = page.getByRole("region", { name: m.demo.label });
  // Readable before any press: one value, its sentence, and what is still to be done.
  await expect(demo.locator("mark")).toContainText("a median LCOE of 0.62 USD/kWh");
  await expect(demo.getByText(m.demo.draft)).toBeVisible();

  await demo.getByRole("button", { name: m.demo.country }).click();
  await expect(demo.getByRole("button", { name: m.demo.country })).toHaveAttribute("aria-pressed", "true");
  await expect(demo.locator("mark")).toHaveText("24 solar PV mini-grids operating in rural Kenya");

  await demo.getByRole("button", { name: m.demo.save }).click();
  await expect(demo.getByRole("status")).toHaveText(m.demo.verified);
  await expect(demo.getByText(m.demo.draft)).toHaveCount(0);
  await demo.getByRole("button", { name: m.demo.again }).click();
  await expect(demo.getByText(m.demo.draft)).toBeVisible();
});

test("the five stages are tabs that the keyboard moves through, each with a real picture", async ({ page }) => {
  await page.goto("/fr");
  const tabs = page.getByRole("tablist", { name: m.how.tabsLabel });
  await tabs.getByRole("tab", { name: m.how.tabs.import }).click();
  for (const key of ["dedup", "screen", "extract", "report"] as const) {
    await page.keyboard.press("ArrowRight");
    const tab = tabs.getByRole("tab", { name: m.how.tabs[key] });
    await expect(tab).toBeFocused();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    const panel = page.getByRole("tabpanel", { name: m.how.tabs[key] });
    await expect(panel.getByRole("heading")).toHaveText(m.how[key].title);
    const picture = panel.getByRole("img");
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
});

test("the video opens in the page, in the language of the page", async ({ page }) => {
  await page.goto("/fr");
  await expect(page.locator("video")).toHaveCount(0);
  await page.getByRole("link", { name: m.video.show }).click();
  const video = page.getByLabel(m.video.aria);
  await expect(video).toBeFocused();
  await expect(video.locator("source").first()).toHaveAttribute("src", "/video/krinea-tour-fr.mp4");
  await page.getByRole("button", { name: m.video.hide }).click();
  await expect(page.locator("video")).toHaveCount(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the home page says everything, the five stages included", async ({ page }) => {
    await page.goto("/fr");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const key of ["import", "dedup", "screen", "extract", "report"] as const) await expect(page.getByText(m.how[key].title)).toBeVisible();
    for (const text of [m.two.title, m.ai.title, m.phone.title, m.terms.title, m.closing.title]) await expect(page.getByRole("heading", { name: text })).toBeVisible();
  });
});

test("on paper, the home page keeps its text and loses its buttons", async ({ page }) => {
  await page.goto("/fr");
  await page.emulateMedia({ media: "print" });
  for (const key of ["import", "dedup", "screen", "extract", "report"] as const) await expect(page.getByText(m.how[key].title)).toBeVisible();
  await expect(page.getByRole("heading", { name: m.closing.title })).toBeHidden();
  await expect(page.getByRole("button", { name: m.demo.save })).toBeHidden();
});

for (const width of [320, 390, 768, 820, 1024, 1440]) {
  test(`no page moves sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const locale of ["fr", "en"]) {
      for (const { path } of PAGES) {
        // The pages in English have no prefix (see helpers.ts for the redirect of the bare address).
        if (locale === "en" && path === "") continue;
        await page.goto(locale === "fr" ? `/fr${path}` : path);
        expect(await sideways(page), `${locale}${path} at ${width} px`).toBeLessThanOrEqual(0);
      }
    }
  });
}

test("the menu of a phone held sideways reaches every link", async ({ page }) => {
  await page.setViewportSize({ width: 750, height: 342 });
  await page.goto("/fr/pricing");
  await page.getByRole("button", { name: fr.nav.menu }).click();
  const menu = page.getByRole("dialog", { name: fr.nav.menu });
  await expect(menu.getByRole("link", { name: fr.common.signIn })).toBeInViewport();
  const last = menu.getByRole("link", { name: fr.nav.github });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await menu.getByRole("link", { name: fr.nav.docs }).click();
  await expect(page).toHaveURL(/\/fr\/guide$/);
  await expect(menu).toHaveCount(0);
});

test("the guide has the same anchors in both languages, a contents list, and links to copy", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  for (const path of ["/guide", "/fr/guide"]) {
    await page.goto(path);
    expect(await page.locator("main h2[id]").evaluateAll((els) => els.map((el) => el.id))).toEqual([...GUIDE_CHAPTERS]);
  }
  const contents = page.getByRole("navigation", { name: m.contents });
  await expect(contents.getByRole("link")).toHaveCount(GUIDE_CHAPTERS.length);
  await contents.getByRole("link").nth(GUIDE_CHAPTERS.indexOf("extraction")).click();
  await expect(page).toHaveURL(/#extraction$/);
  const chapter = page.locator("h2#extraction");
  await expect(chapter).toBeInViewport();

  const title = (await chapter.innerText()).trim();
  await page.getByRole("link", { name: m.copyLink.replace("{title}", title) }).click();
  await expect(page.getByText(m.linkCopied)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/fr\/guide#extraction$/);
});

test("the lines of the guide stay readable", async ({ page }) => {
  await page.goto("/fr/guide");
  // The number of characters on the first line of the longest paragraphs.
  const longest = await page.locator(".prose-krinea > p").evaluateAll((els) => Math.max(...els.map((el) => {
    const text = el.textContent ?? "";
    const height = parseFloat(getComputedStyle(el).lineHeight);
    const lines = Math.round(el.getBoundingClientRect().height / height);
    return lines > 2 ? text.length / (lines - 0.5) : 0;
  })));
  expect(longest).toBeGreaterThan(40);
  expect(longest).toBeLessThan(85);
});

test("the waiting list of the pricing page opens a contact page that knows the subject", async ({ page }) => {
  await page.goto("/fr/pricing");
  await page.locator('main a[href$="/contact#pro"]').first().click();
  await expect(page).toHaveURL(/\/fr\/contact#pro$/);
  const block = page.getByRole("region", { name: fr.contact.pro.title });
  await expect(block).toBeInViewport();
  const href = await block.getByRole("link", { name: fr.contact.pro.cta }).getAttribute("href");
  expect(decodeURIComponent(href!)).toContain(`subject=${fr.contact.pro.subject}`);
});

test("each public page has its own title, description, address and picture, in its language", async ({ page, request }) => {
  const seen = new Set<string>();
  for (const { path, key } of PAGES) {
    await page.goto(`/fr${path}`);
    const own = key ? fr.pages[key].title : fr.seo.title;
    expect(plain(await page.title())).toBe(plain(own.includes("Krinea") ? own : `${own} · Krinea`));
    expect(seen.has(await page.title())).toBe(false);
    seen.add(await page.title());
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", key ? fr.pages[key].description : fr.seo.description);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/fr${path}$`));
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(3);
    await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute("content", /\/brand\/og-fr\.png$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  }
  // The site remembers the language that was read: here, the one of somebody who reads English.
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "en", url: new URL("/", page.url()).href }]);
  await page.goto("/pricing");
  expect(await page.title()).toBe(`${en.pages.pricing.title} · Krinea`);
  await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute("content", /\/brand\/og-en\.png$/);
  for (const l of ["fr", "en"]) expect((await request.get(`/brand/og-${l}.png`)).status()).toBe(200);
});

test("every link inside the site leads somewhere", async ({ page, request }) => {
  const links = new Set<string>();
  for (const { path } of PAGES) {
    await page.goto(`/fr${path}`);
    for (const href of await page.locator("a[href^='/']").evaluateAll((els) => els.map((el) => el.getAttribute("href")!))) links.add(href);
  }
  for (const href of links) {
    const [url, anchor] = href.split("#");
    // The English pages are served without a prefix; the bare address is the one that redirects.
    if (url === "/" || url === "/en") continue;
    const res = await request.get(url);
    expect(res.status(), href).toBe(200);
    if (anchor) expect(await res.text(), href).toContain(`id="${anchor}"`);
  }
});
