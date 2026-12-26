/**
 * The picture that a chat or a social network shows under a link to the site, one for each
 * language: the title of the home page and, as proof, one value with the sentence it comes from.
 * The words come from the messages, so run it again when the title changes.
 *
 *   node scripts/share-image.mjs public/brand
 */
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const folder = process.argv[2];
if (!folder) { console.error("node scripts/share-image.mjs <folder>"); process.exit(1); }
const root = path.join(import.meta.dirname, "..");
const font = readFileSync(path.join(root, "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2")).toString("base64");
const mark = readFileSync(path.join(root, "public/brand/krinea-mark.svg"), "utf8");
const escape = (text) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

const html = (m) => `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Inter; src: url(data:font/woff2;base64,${font}) format("woff2"); font-weight: 100 900; }
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; padding: 64px 72px 0; overflow: hidden; background: #2459a9; color: #fff; font-family: Inter; font-feature-settings: "cv02", "cv03", "cv04", "cv11"; }
  .name { display: flex; align-items: center; gap: 14px; font-size: 34px; font-weight: 700; letter-spacing: -0.02em; }
  .name svg { width: 44px; height: 44px; color: #fff; }
  h1 { margin-top: 36px; max-width: 1000px; font-size: 62px; font-weight: 600; line-height: 1.1; letter-spacing: -0.028em; text-wrap: balance; }
  .card { display: grid; grid-template-columns: 340px 1fr; margin-top: 48px; height: 320px; border-radius: 24px 24px 0 0; background: #fff; color: #171716; }
  .value { padding: 36px 36px 0; border-right: 1px solid #e4e2dd; }
  .label { font-size: 24px; color: #67665f; }
  .number { margin-top: 6px; font-size: 64px; font-weight: 600; letter-spacing: -0.03em; }
  .text { padding: 38px 40px 0; font-family: Georgia, "Liberation Serif", serif; font-size: 31px; line-height: 1.5; }
  mark { padding: 3px 0; background: #c4d8f3; color: inherit; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
</style>
<div class="name">${mark.replaceAll(/#[0-9a-f]{6}/gi, "#ffffff")}Krinea</div>
<h1>${escape(m.marketing.hero.title)}</h1>
<div class="card"><div class="value"><p class="label">${escape(m.marketing.demo.lcoe)}</p><p class="number">0.62</p></div>
<p class="text">Over a 20-year life, <mark>we find a median LCOE of 0.62 USD/kWh</mark>, with a range of 0.41 to 1.15 USD/kWh.</p></div>`;

mkdirSync(folder, { recursive: true });
const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const locale of ["fr", "en"]) {
    await page.setContent(html(JSON.parse(readFileSync(path.join(root, "messages", `${locale}.json`), "utf8"))));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(folder, `og-${locale}.png`) });
    console.log(`og-${locale}.png`);
  }
} finally {
  await browser.close();
}
