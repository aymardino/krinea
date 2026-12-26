/**
 * The data of a review, from the first file to the diagram: importing files with their database,
 * a file that cannot be read, a database corrected, duplicates compared and answered, an import
 * deleted with what it holds, and the overview and the PRISMA page that follow.
 */
import { expect, test, type Page } from "@playwright/test";
import fr from "../messages/fr.json";
import { seed, TITLES } from "./helpers";

const d = fr.review.data;
const o = fr.review.overview;
const p = fr.review.prisma;

/** A message of the interface with its numbers filled in, for the ones with a plural. */
const text = (s: string, v: { [k: string]: string | number }) => s
  .replace(/\{(\w+), plural,((?:\s*(?:=\d+|one|other)\s*\{(?:[^{}]|\{\w+\})*\})+)\s*\}/g, (_, name: string, forms: string) => {
    const n = Number(v[name]);
    const pick = (k: string) => new RegExp(`(?:^|\\s)${k}\\s*\\{((?:[^{}]|\\{\\w+\\})*)\\}`).exec(forms)?.[1];
    return (pick(`=${n}`) ?? (n < 2 ? pick("one") : undefined) ?? pick("other") ?? "").replaceAll("#", String(n));
  })
  .replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));

const ris = (...rows: { title: string; year?: number; doi?: string; db?: string }[]) => Buffer.from(rows.map((r) => [
  "TY  - JOUR", "AU  - Author, A.", `TI  - ${r.title}`, `PY  - ${r.year ?? 2020}`, ...(r.doi ? [`DO  - ${r.doi}`] : []), ...(r.db ? [`DB  - ${r.db}`] : []), "ER  - ", "",
].join("\n")).join("\n"));
const file = (name: string, buffer: Buffer) => ({ name, mimeType: "application/octet-stream", buffer });
const chooser = (page: Page) => page.locator("input[type=file]");
const open = (page: Page, rid: number, path = "/data") => page.goto(`/fr/app/reviews/${rid}${path}`);
const summary = async (page: Page, rid: number) => (await (await page.request.get(`/api/reviews/${rid}`)).json()).counts;

test("files are imported with their database, and a refused one says what to do", async ({ page }) => {
  const { rid } = await seed(page);
  await open(page, rid);
  await chooser(page).setInputFiles([
    file("embase-2026.ris", ris({ title: "Batteries for rural clinics in Senegal", doi: "10.1000/c1" })),
    file("search.ris", ris({ title: "Household demand after connection in Peru", doi: "10.1000/c2", db: "CAB Abstracts" })),
    file("notes.docx", Buffer.concat([Buffer.from("PK\x03\x04"), Buffer.alloc(200)])),
  ]);
  // The database is read in the name of the file or in the file itself.
  await expect(page.getByLabel(text(d.databaseOf, { file: "embase-2026.ris" }))).toHaveText("Embase");
  await expect(page.getByLabel(d.database.name)).toHaveValue("CAB Abstracts");
  await expect(page.getByText(d.noneHint)).toBeVisible();
  await page.getByRole("button", { name: text(d.import, { n: 3 }) }).click();

  await expect(page.getByRole("alert").filter({ hasText: fr.apiErrors.import_empty })).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.getByRole("row", { name: /embase-2026\.ris/ })).toContainText("Embase");
  await expect(table.getByRole("row", { name: /search\.ris/ })).toContainText("CAB Abstracts");
  await expect(table.getByText("notes.docx")).toHaveCount(0);
  expect((await summary(page, rid)).records).toBe(TITLES.length + 2);
});

test("a database is named afterwards, and PRISMA prints it", async ({ page }) => {
  const { rid } = await seed(page);
  await page.request.post(`/api/reviews/${rid}/imports`, { multipart: { files: file("search.ris", ris({ title: "Batteries for rural clinics in Senegal" })), source_db: "" } });
  await open(page, rid, "/prisma");
  await page.getByRole("link", { name: text(p.todo.unnamed, { n: 1 }) }).click();
  await page.getByRole("button", { name: text(d.renameOf, { name: d.unnamed, file: "search.ris" }) }).click();
  await page.getByRole("dialog").getByRole("combobox").click();
  await page.getByRole("option", { name: "Web of Science" }).click();
  await page.getByRole("button", { name: d.renameAction }).click();
  await expect(page.getByRole("row", { name: /search\.ris/ })).toContainText("Web of Science");
  await open(page, rid, "/prisma");
  await expect(page.getByRole("cell", { name: "Web of Science" })).toBeVisible();
  await expect(page.getByText(p.gaps)).toHaveCount(0);
});

test("pairs are answered one after the other, and an answer can be undone", async ({ page }) => {
  const { rid } = await seed(page);
  await page.request.post(`/api/reviews/${rid}/imports`, {
    multipart: { files: file("wos.ris", ris({ title: "Solar mini-grids in rural Uganda", year: 2018 }, { title: "Levelised cost of electricity of mini-grids in Zambia", year: 2021 })), source_db: "Web of Science" },
  });
  await open(page, rid);
  await page.getByRole("tab", { name: new RegExp(d.tabs.duplicates) }).click();
  await expect(page).toHaveURL(/tab=duplicates/);
  await page.getByRole("button", { name: d.runDedup }).click();
  await expect(page.getByRole("heading", { name: text(d.candidates, { n: 2 }) })).toBeVisible();

  const pairs = page.locator("article");
  const second = await pairs.nth(1).getByRole("heading").getAttribute("data-pair");
  await pairs.first().getByRole("button", { name: d.same }).click();
  await expect(page.getByRole("heading", { name: text(d.candidates, { n: 1 }) })).toBeVisible();
  await expect(page.locator(`[data-pair="${second}"]`)).toBeFocused();
  await expect(page.getByRole("heading", { name: text(d.removed, { n: 1 }) })).toBeVisible();
  await page.getByRole("button", { name: d.undo, exact: true }).click();
  await expect(page.getByRole("heading", { name: text(d.candidates, { n: 2 }) })).toBeVisible();
  expect((await summary(page, rid)).duplicates).toBe(0);

  // Answered "different", the pair stays in a list of its own.
  await page.locator(`article:has([data-pair="${second}"])`).getByRole("button", { name: d.different }).click();
  await expect(page.getByRole("heading", { name: text(d.candidates, { n: 1 }) })).toBeVisible();
  await page.getByText(text(d.differentList, { n: 1 })).click();
  await page.getByRole("button", { name: d.reopen }).click();
  await expect(page.getByRole("heading", { name: text(d.candidates, { n: 2 }) })).toBeVisible();
});

test("deleting an import says what goes, and asks for a word when decisions are lost", async ({ page }) => {
  const { rid, ids } = await seed(page);
  for (const id of ids.slice(0, 3)) await page.request.post(`/api/reviews/${rid}/records/${id}/decision`, { data: { stage: "ta", decision: "include" } });
  await open(page, rid);
  await page.getByRole("button", { name: text(d.deleteOf, { file: "refs.ris" }) }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(text(d.goes.records, { n: 4 }));
  await expect(dialog).toContainText(text(d.goes.decisions, { n: 3, name: "E2E" }));
  const go = dialog.getByRole("button", { name: text(d.deleteAction, { n: 4 }) });
  await expect(go).toBeDisabled();
  await dialog.getByRole("textbox").fill(d.deleteWord);
  await go.click();
  await expect(page.getByText(d.uploadHelp)).toBeVisible();
  expect((await summary(page, rid)).records).toBe(0);
});

test("the overview gives the next step as the review goes on", async ({ page }) => {
  const { rid, ids } = await seed(page);
  const step = page.locator("#next-step");
  await open(page, rid, "");
  await expect(step).toHaveText(text(o.next.dedup.title, { n: 4 }));
  await page.getByRole("link", { name: o.next.dedup.action }).click();
  await page.getByRole("button", { name: d.runDedup }).click();
  await expect(page.getByText(o.next.criteria.title)).toBeVisible();      // the page of the data sends on

  await page.request.patch(`/api/reviews/${rid}`, { data: { criteria: { inclusion: "Rural" }, settings: { required_reviewers: 1 } } });
  await open(page, rid, "");
  await expect(step).toHaveText(text(o.next.screen.title, { n: 4 }));
  await expect(page.getByRole("link", { name: o.next.screen.action })).toHaveAttribute("href", new RegExp(`/reviews/${rid}/screening$`));

  // A "Maybe" is work left: the overview leads to it, and PRISMA says that it is provisional.
  for (const [i, decision] of ["include", "maybe", "exclude", "exclude"].entries()) {
    await page.request.post(`/api/reviews/${rid}/records/${ids[i]}/decision`, { data: { stage: "ta", decision } });
  }
  await open(page, rid, "");
  await expect(step).toHaveText(text(o.next.maybeTa.title, { n: 1 }));
  await expect(page.getByRole("link", { name: o.next.maybeTa.action })).toHaveAttribute("href", /screening\?view=maybe$/);
  await open(page, rid, "/prisma");
  await expect(page.getByRole("heading", { name: p.provisional })).toBeVisible();
  await expect(page.getByRole("link", { name: text(p.todo.taMaybe, { n: 1 }) })).toBeVisible();
});

test("the diagram downloads as an image, three times its size", async ({ page }) => {
  const { rid } = await seed(page);
  await open(page, rid, "/prisma");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: p.downloadPng }).click()]);
  expect(download.suggestedFilename()).toBe("prisma-2020.png");
  const png = await (await import("node:fs/promises")).readFile(await download.path());
  const natural = await page.locator(`img[alt^="Diagramme"]`).evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(natural.map((x) => x * 3));
});

test("a list longer than a page says so and goes on", async ({ page }) => {
  const { rid } = await seed(page);
  const many = Array.from({ length: 57 }, (_, i) => ({ title: `Reference number ${i} of a long search`, doi: `10.1000/n${i}` }));
  await page.request.post(`/api/reviews/${rid}/imports`, { multipart: { files: file("many.ris", ris(...many)), source_db: "Scopus" } });
  await open(page, rid, "/data?tab=references");
  await expect(page.getByText(text(d.range, { from: 1, to: 50, total: 61 }))).toBeVisible();
  await page.getByRole("button", { name: fr.common.next, exact: true }).click();
  await expect(page.getByText(text(d.range, { from: 51, to: 61, total: 61 }))).toBeVisible();
  await page.getByRole("searchbox").fill("Nigeria");
  await expect(page.getByText(text(d.range, { from: 1, to: 1, total: 1 }))).toBeVisible();
});

test("a page that cannot load its data says so instead of looking empty", async ({ page }) => {
  const { rid } = await seed(page);
  await page.route(/\/api\/reviews\/[^/]+\/(imports|prisma\?.*|prisma\.svg.*)$/, (route) => route.fulfill({ status: 503, body: "down" }));
  await open(page, rid);
  await expect(page.getByText(d.importsFailed)).toBeVisible({ timeout: 20_000 });
  await open(page, rid, "/prisma");
  await expect(page.getByText(p.figureFailed)).toBeVisible({ timeout: 20_000 });
});
