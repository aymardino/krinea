/**
 * The pictures of the product: the public site and the video show the application itself, on the
 * sample review of scripts/sample.mjs, on a computer and on a phone, in French and in English.
 *
 *   node scripts/sample.mjs   http://127.0.0.1:3000                    (once, makes the reviews)
 *   node scripts/captures.mjs http://127.0.0.1:3000 public/screens     (retakes those of the site)
 *   node scripts/captures.mjs http://127.0.0.1:3000 ../video/assets/screens desktop import dedup screen conflict extract diagram
 *
 * Files: <step>-<language>.webp for a computer, <step>-phone-<language>.webp for a phone, with
 * <step> among STEPS. What to open is found by its role and by the words of the messages files,
 * so that a page laid out differently gives a new picture, not an error. When a step cannot be
 * reached the script says which one and goes on, then ends with an error. Any copy will do that
 * has the sample; a local one is best, so that no real account is near.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { PASSWORD, PEOPLE, SHOWN_STUDY, TITLES } from "./sample.mjs";

const [, , address, folder, ...only] = process.argv;
if (!address || !folder) { console.error("node scripts/captures.mjs <address of a running copy> <output folder> [desktop|phone] [step…]"); process.exit(1); }
const origin = address.replace(/\/+$/, "");
const words = Object.fromEntries(["fr", "en"].map((l) => [l, JSON.parse(readFileSync(new URL(`../messages/${l}.json`, import.meta.url), "utf8"))]));

/* The windows: a small laptop, where the application has its columns, and a phone. Twice the
   pixels, so that the text stays sharp on the screens of today. */
const DEVICES = {
  desktop: { suffix: "", viewport: { width: 1120, height: 760 }, deviceScaleFactor: 2 },
  phone: { suffix: "-phone", viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const devices = only.filter((name) => name in DEVICES);
const steps = only.filter((name) => !(name in DEVICES));

/** Puts an element at the top of the window, under the header of the application. */
async function toTop(page, target, gap = 20) {
  await target.first().evaluate((el, g) => {
    const bar = document.querySelector("header");
    const under = bar && ["sticky", "fixed"].includes(getComputedStyle(bar).position) ? bar.getBoundingClientRect().height : 0;
    window.scrollBy({ top: el.getBoundingClientRect().top - under - g, behavior: "instant" });
  }, gap);
}

const STEPS = {
  import: async ({ page, open, w }) => {
    await open("open", "data");
    await page.getByText("scopus_2026-11-12.ris").first().waitFor();
    if (w.phone) await toTop(page, page.getByText(w.review.data.upload, { exact: true }).last(), 60);
  },
  dedup: async ({ page, open, w }) => {
    await open("open", "data");
    const pair = page.getByRole("button", { name: w.review.data.keepThis }).first();
    await pair.waitFor();
    await toTop(page, page.getByRole("heading", { name: new RegExp(`^${w.review.data.candidates}`) }), w.phone ? 16 : 24);
  },
  screen: async ({ page, open }) => {
    await open("open", "screening");
    await page.locator("article h2").first().waitFor();
  },
  conflict: async ({ page, open, w }) => {
    await open("open", "screening");
    await page.locator("article h2").first().waitFor();
    const s = w.review.screening;
    if (w.phone) {
      await page.getByRole("button", { name: new RegExp(`^${s.filters}`) }).click();
      const sheet = page.getByRole("dialog");
      await sheet.getByRole("button", { name: s.views.conflict, exact: true }).click();
      await sheet.getByRole("button", { name: s.views.todo, exact: true }).click();
      await page.keyboard.press("Escape");
    } else {
      await page.getByRole("button", { name: s.viewFilter }).click();
      await page.getByRole("menuitemcheckbox", { name: s.views.conflict, exact: true }).click();
      await page.getByRole("menuitemcheckbox", { name: s.views.todo, exact: true }).click();
      await page.keyboard.press("Escape");
    }
    // The card alone, whole: the two votes, their reasons and what settles them.
    await page.locator("article h2", { hasText: "Willingness" }).waitFor();
    await page.setViewportSize({ width: page.viewportSize().width, height: 1300 });
    return page.locator("article").first();
  },
  extract: async ({ page, open, w }) => {
    await open("done", "extraction");
    // The study is opened from its row, or from its title where the page shows cards.
    const row = page.getByRole("row").filter({ hasText: SHOWN_STUDY });
    await page.getByText(SHOWN_STUDY).first().waitFor();
    const inRow = row.getByRole("button").or(row.getByRole("link"));
    await ((await inRow.count()) ? inRow.last() : page.getByText(SHOWN_STUDY).first()).click();
    const field = page.getByText(/LCOE médian|Median LCOE/).first();
    await field.waitFor();
    await page.waitForTimeout(1500);                                  // the PDF viewer has no event to wait for
    if (w.phone) await toTop(page, page.getByText(/^Pays|^Country/).first(), 16);
    else await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  },
  report: async ({ page, open }) => {
    await open("done", "prisma");
    await page.locator("main img").first().waitFor();
  },
  // For the video only: the whole diagram, without the page around it.
  diagram: async ({ page, open }) => {
    await open("done", "prisma");
    const image = page.locator("main img").first();
    await image.waitFor();
    await page.setViewportSize({ width: page.viewportSize().width, height: 1600 });
    return image;
  },
};

/** The browser turns its own picture into WebP, at a third of the size of the PNG. */
async function webp(page, png) {
  const url = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.88);
  }, png.toString("base64"));
  return Buffer.from(url.split(",")[1], "base64");
}

const unknown = steps.filter((name) => !(name in STEPS));
if (unknown.length) { console.error(`No such step: ${unknown.join(", ")}. There are ${Object.keys(STEPS).join(", ")}.`); process.exit(1); }
mkdirSync(folder, { recursive: true });
// The whole browser, not the headless shell: only the first shows a PDF, and its viewer reads the
// density of the screen from the command line.
// A browser already on the machine can stand in for Playwright's own, as in the tests.
const browser = await chromium.launch({
  args: ["--force-device-scale-factor=2"],
  ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : { channel: "chromium" }),
});
const failed = [];
try {
  for (const locale of ["fr", "en"]) {
    for (const [device, { suffix, ...window }] of Object.entries(DEVICES)) {
      if (devices.length && !devices.includes(device)) continue;
      const context = await browser.newContext({ ...window, locale: locale === "fr" ? "fr-FR" : "en-GB", timezoneId: "Europe/Paris", reducedMotion: "reduce" });
      context.setDefaultTimeout(8000);
      const signed = await context.request.post(`${origin}/api/auth/login`, { data: { email: PEOPLE[locale].me.email, password: PASSWORD }, headers: { Origin: origin } });
      if (!signed.ok()) throw new Error("The sample is not there: run scripts/sample.mjs first.");
      const reviews = await (await context.request.get(`${origin}/api/reviews`)).json();
      const id = (which) => reviews.find((r) => r.title === TITLES[locale][which]).id;
      const plain = await context.newPage();
      for (const [step, take] of Object.entries(STEPS)) {
        if (steps.length ? !steps.includes(step) : step === "diagram") continue;
        const name = `${step}${suffix}-${locale}.webp`;
        const page = await context.newPage();
        const open = (which, tab) => page.goto(`${origin}/${locale}/app/reviews/${id(which)}/${tab}`, { waitUntil: "networkidle" });
        try {
          const part = await take({ page, open, w: { ...words[locale], phone: device === "phone" } });
          await page.evaluate(() => document.activeElement?.blur?.());
          await page.waitForTimeout(400);
          const file = await webp(plain, await (part ?? page).screenshot());
          writeFileSync(path.join(folder, name), file);
          console.log(name, `${Math.round(file.length / 1024)} KB`);
        } catch (e) {
          failed.push(name);
          console.error(name, "not taken:", String(e.message).split("\n")[0]);
        }
        await page.close();
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}
if (failed.length) process.exit(1);
