/**
 * The extraction page: where each study stands and what comes next, a form that never loses what
 * is typed in it, verified values that are only replaced after a question, and the quotes shown
 * in the text of the paper. No AI answers here: its drafts are written as the API would show them.
 */
import { expect, test, type Page } from "@playwright/test";
import { createTranslator } from "next-intl";
import fr from "../messages/fr.json";
import { seed, TITLES } from "./helpers";

const t = createTranslator({ locale: "fr", messages: fr, namespace: "review.extraction" });

const FORM = [
  { name: "country", label: "Pays", kind: "text", options: [], hint: "", required: true },
  { name: "design", label: "Devis", kind: "enum", options: ["essai", "cohorte"], hint: "", required: false },
  { name: "result", label: "Résultat", kind: "sentences", options: [], hint: "", required: false },
];

/** A PDF of one page with these lines of text. */
function pdf(lines: string[]): Buffer {
  const text = lines.map((l) => `(${l.replace(/[()\\]/g, "\\$&")}) Tj 0 -16 Td`).join("\n");
  const stream = `BT /F1 11 Tf 60 760 Td\n${text}\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const at = objects.map((o, i) => { const from = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return from; });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, "latin1");
}

const PAPER = ["Least-cost electrification of remote villages.", "We surveyed 120 vil-", "lages in rural Kenya between 2015 and 2018, and compared", "solar mini-grids with diesel in a cohort of households."];

type Study = { rid: number; ids: number[]; put: (id: number, values: object, quotes?: object) => Promise<void>; type: (id: number, values: object) => Promise<void> };

/** The four references of `seed`, included at full text, with a form and a PDF for the first ones. */
async function studies(page: Page, withPdf = 2): Promise<Study> {
  const { rid, ids } = await seed(page);
  const api = page.request;
  const ok = async (r: { ok(): boolean; text(): Promise<string> }) => { expect(r.ok(), await r.text()).toBeTruthy(); };
  await ok(await api.patch(`/api/reviews/${rid}`, { data: { extraction_schema: FORM } }));
  for (const id of ids) for (const stage of ["ta", "ft"]) await ok(await api.post(`/api/reviews/${rid}/records/${id}/decision`, { data: { stage, decision: "include" } }));
  for (const id of ids.slice(0, withPdf)) await ok(await api.post(`/api/reviews/${rid}/records/${id}/pdf`, { multipart: { file: { name: "p.pdf", mimeType: "application/pdf", buffer: pdf(PAPER) } } }));
  return {
    rid, ids,
    put: async (id, values, quotes = {}) => ok(await api.put(`/api/reviews/${rid}/extraction/${id}`, { data: { values, quotes } })),
    type: async (id, values) => ok(await api.patch(`/api/reviews/${rid}/extraction/${id}`, { data: { values } })),
  };
}

const open = (page: Page, rid: number, id?: number) => page.goto(`/fr/app/reviews/${rid}/extraction${id ? `?study=${id}` : ""}`);
const title = (page: Page, i: number) => page.getByRole("heading", { level: 1, name: TITLES[i] });
const list = (page: Page) => page.getByRole("heading", { level: 1, name: t("title") });
const country = (page: Page) => page.getByRole("textbox", { name: "Pays" });
const saved = (page: Page) => page.getByText(/^Brouillon enregistré à/).first();
const row = (page: Page, id: number) => page.locator(`#study-${id}`);
const values = async (page: Page, rid: number, id: number) => (await (await page.request.get(`/api/reviews/${rid}/extraction/${id}`)).json()) as { status: string; values: { [k: string]: string }; pending: { [k: string]: string } };
/** Says that the user has a key for the AI, so that its buttons are there. */
const withKey = (page: Page) => page.route("**/api/auth/keys", (r) => r.fulfill({ json: [{ provider: "gemini", masked: "AQ...", created_at: "2026-01-01T00:00:00" }] }));

test("from the list to the last draft with the keyboard", async ({ page }) => {
  const s = await studies(page);
  await s.type(s.ids[0], { country: "Kenya" });
  await s.type(s.ids[2], { country: "Pologne" });
  await open(page, s.rid);
  await expect(page.getByText(t("verifiedOf", { n: 0, total: 4 }))).toBeVisible();
  await expect(row(page, s.ids[0]).getByText(t("status.draft"))).toBeVisible();
  await expect(row(page, s.ids[1]).getByText(t("status.none"))).toBeVisible();
  // The filter of a status shows its studies.
  await page.getByRole("button", { name: `${t("show.draft")} 2` }).click();
  await expect(page.locator("[id^=study-]")).toHaveCount(2);
  await page.getByRole("button", { name: t("clearFilters") }).click();
  await expect(page.locator("[id^=study-]")).toHaveCount(4);

  await page.getByRole("button", { name: t("verifyNextDraft") }).press("Enter");
  await expect(title(page, 0)).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await country(page).focus();
  await page.keyboard.press("Control+Enter");
  await expect(title(page, 2)).toBeFocused();
  await page.keyboard.press("Control+Enter");
  // No draft is left: back to the list, at the study one comes from, with what remains.
  await expect(list(page)).toBeVisible();
  await expect(page.getByText(t("noDraftLeft", { n: 2 }))).toBeVisible();
  await expect(page.getByText(t("verifiedOf", { n: 2, total: 4 }))).toBeVisible();
  await expect(row(page, s.ids[2]).getByRole("link")).toBeFocused();
  expect((await values(page, s.rid, s.ids[0])).status).toBe("verified");
});

test("what is typed is a draft, whichever way the study is left", async ({ page }) => {
  const s = await studies(page);
  await open(page, s.rid);
  await row(page, s.ids[0]).getByRole("link").click();
  await country(page).fill("Kenya");
  await expect(saved(page)).toBeVisible();
  expect(await values(page, s.rid, s.ids[0])).toMatchObject({ status: "draft", values: { country: "Kenya" } });
  // A reload keeps the study and its values.
  await page.reload();
  await expect(country(page)).toHaveValue("Kenya");
  // Back at once after typing: the list shows, and the value arrives all the same.
  await page.getByRole("textbox", { name: "Résultat" }).fill("Moins cher que le diesel");
  await page.goBack();
  await expect(list(page)).toBeVisible();
  await expect.poll(async () => (await values(page, s.rid, s.ids[0])).values.result).toBe("Moins cher que le diesel");
  // To the next study at once after typing.
  await row(page, s.ids[1]).getByRole("link").click();
  await country(page).fill("Nigeria");
  await page.getByRole("button", { name: t("nextStudy") }).click();
  await expect(title(page, 2)).toBeVisible();
  await expect(country(page)).toHaveValue("");
  await expect.poll(async () => (await values(page, s.rid, s.ids[1])).values.country).toBe("Nigeria");
});

test("typed while the network is down, a value stays in the browser and is saved later", async ({ page }) => {
  const s = await studies(page);
  await open(page, s.rid);
  await row(page, s.ids[0]).getByRole("link").click();
  await page.route("**/extraction/*", (r) => (r.request().method() === "PATCH" ? r.abort() : r.continue()));
  await country(page).fill("Kenya");
  await expect(page.getByText(t("notSaved"))).toBeVisible();
  // Leaving asks first, and says where the value is.
  await page.getByRole("button", { name: t("backToList") }).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("Pays");
  await question.getByRole("button", { name: t("stay") }).click();
  await expect(country(page)).toHaveValue("Kenya");
  // The Back button cannot be held: the list says what is kept.
  await page.goBack();
  await expect(row(page, s.ids[0]).getByText(t("rowUnsent"))).toBeVisible();
  await page.unroute("**/extraction/*");
  await row(page, s.ids[0]).getByRole("link").click();
  await expect(country(page)).toHaveValue("Kenya");
  await expect(page.getByText(t("backAgain", { n: 1, fields: "Pays" }))).toBeVisible();
  await expect(saved(page)).toBeVisible();
  expect((await values(page, s.rid, s.ids[0])).values.country).toBe("Kenya");
});

test("verified values are only replaced after a question that names them", async ({ page }) => {
  const s = await studies(page);
  await s.put(s.ids[0], { country: "Kenya", design: "essai" });
  await withKey(page);
  await open(page, s.rid, s.ids[0]);
  await country(page).fill("Ouganda");
  await expect(page.getByText(t("correctionTitle", { n: 1 }))).toBeVisible();
  await page.keyboard.press("Control+Enter");
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("Kenya");
  await expect(question).toContainText("Ouganda");
  await question.getByRole("button", { name: t("keepEditing") }).click();
  expect(await values(page, s.rid, s.ids[0])).toMatchObject({ status: "verified", values: { country: "Kenya" }, pending: { country: "Ouganda" } });
  await page.keyboard.press("Control+Enter");
  await question.getByRole("button", { name: t("saveCorrection") }).click();
  await expect.poll(async () => (await values(page, s.rid, s.ids[0])).values.country).toBe("Ouganda");

  // The former values can be brought back.
  await open(page, s.rid, s.ids[0]);
  await page.getByText(t("versions", { n: 1 })).click();
  await page.getByRole("button", { name: t("restoreAction") }).click();
  await question.getByRole("button", { name: t("restoreAction") }).click();
  await expect(country(page)).toHaveValue("Kenya");

  // The AI asks as well, and nothing is sent when the answer is no.
  let asked = 0;
  await page.route("**/extraction/run", (r) => { asked += 1; return r.abort(); });
  await page.getByRole("button", { name: t("runAgain") }).click();
  await expect(question).toContainText(t("rerunVerifiedTitle"));
  await question.getByRole("button", { name: t("rerunKeepVerified") }).click();
  await expect(question).toHaveCount(0);
  expect(asked).toBe(0);
});

test("a draft that arrives while one types leaves the field under way alone", async ({ page }) => {
  const s = await studies(page);
  await withKey(page);
  await open(page, s.rid, s.ids[0]);
  // The run ends after a colleague's values, as those of the AI would, are on the server.
  await page.route("**/extraction/run", async (r) => {
    await s.type(s.ids[0], { result: "Moins cher que le diesel" });
    await r.fulfill({ json: { id: "j", kind: "extract", status: "done", progress: 1, result: { ok: 1, failed: 0, total: 1, done: 1 }, error: "", created_at: "2026-01-01T00:00:00", finished_at: "2026-01-01T00:00:01" } });
  });
  await page.getByRole("button", { name: t("draftWithAi") }).click();
  await country(page).fill("Kenya");
  await expect(page.getByRole("textbox", { name: "Résultat" })).toHaveValue("Moins cher que le diesel");
  await expect(country(page)).toHaveValue("Kenya");
  await expect(saved(page)).toBeVisible();
  expect((await values(page, s.rid, s.ids[0])).values).toMatchObject({ country: "Kenya", result: "Moins cher que le diesel" });
});

test("a value changed by somebody else is shown before the study is verified", async ({ page }) => {
  const s = await studies(page);
  await s.type(s.ids[0], { country: "Kenya", result: "Un" });
  await open(page, s.rid, s.ids[0]);
  await expect(country(page)).toHaveValue("Kenya");
  await s.type(s.ids[0], { result: "Deux" });
  await country(page).fill("Tanzanie");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByText("« Un » devient « Deux »")).toBeVisible();
  expect((await values(page, s.rid, s.ids[0])).status).toBe("draft");
  await page.keyboard.press("Control+Enter");
  await expect(list(page)).toBeVisible();
  expect(await values(page, s.rid, s.ids[0])).toMatchObject({ status: "verified", values: { country: "Tanzanie", result: "Deux" } });
});

test("a quote opens its passage in the text of the PDF, and says when it is not there", async ({ page }) => {
  const s = await studies(page);
  await s.put(s.ids[0], { country: "Kenya", result: "Diesel" }, { country: "120 villages in rural Kenya", result: "Diesel generators were abandoned by every household" });
  await open(page, s.rid, s.ids[0]);
  await page.getByRole("button", { name: `${t("showQuote")} (Pays)` }).click();
  await expect(page.locator("mark")).toBeFocused();
  await expect(page.locator("mark")).toHaveText(/120 vil-\s*lages in rural Kenya/);
  await page.keyboard.press("Escape");
  await expect(country(page)).toBeFocused();
  await expect(page.locator("mark")).toHaveCount(0);
  await expect(page.getByText(t("quoteMissing"))).toBeVisible();
});

test("a failure is told in a sentence, with the provider's words behind a disclosure", async ({ page }) => {
  const s = await studies(page);
  await s.type(s.ids[0], {});
  const failed = { status: "failed", values: {}, checks: {}, failure: { kind: "quota", detail: "429 RESOURCE_EXHAUSTED", provider: "gemini", model: "m" } };
  await page.route(`**/api/reviews/${s.rid}/extraction`, async (r) => {
    const rows = await (await r.fetch()).json();
    await r.fulfill({ json: rows.map((e: object) => ({ ...e, ...failed })) });
  });
  await open(page, s.rid);
  await expect(page.getByText(t("failedStudies", { n: 1 }))).toBeVisible();
  await expect(page.getByText(t("failure.quota", { provider: "Google Gemini", model: "m", n: 0, of: 0, fields: "" }))).toBeVisible();
  await expect(row(page, s.ids[0]).getByText(t("failureShort.quota"))).toBeVisible();
  await expect(page.getByText("429 RESOURCE_EXHAUSTED")).toBeHidden();
  await page.getByText(t("failureDetail")).click();
  await expect(page.getByText("429 RESOURCE_EXHAUSTED")).toBeVisible();
});

test("a list that cannot be read is not an empty list, and an empty one says where to go", async ({ page }) => {
  const { rid } = await seed(page);
  await open(page, rid);
  await expect(page.getByText(t("empty"))).toBeVisible();
  await page.getByRole("link", { name: t("emptyGo.screening") }).click();
  await expect(page).toHaveURL(/\/screening(\?|$)/);
  await page.route("**/records?stage=extract*", (r) => r.fulfill({ status: 500, json: { detail: "x" } }));
  await open(page, rid);
  await expect(page.getByText(fr.common.loadError.title)).toBeVisible();
  await expect(page.getByText(t("empty"))).toHaveCount(0);
});

for (const width of [390, 320]) {
  test(`on a phone ${width} px wide nothing goes out of the screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const s = await studies(page);
    await s.put(s.ids[0], { country: "Kenya" }, { country: "120 villages in rural Kenya" });
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await open(page, s.rid);
    await expect(row(page, s.ids[0])).toBeVisible();
    expect(await over()).toBe(0);
    await row(page, s.ids[0]).getByRole("button").click();
    await expect(title(page, 0)).toBeVisible();
    expect(await over()).toBe(0);
    // The text of the paper comes over the form, at the passage, and gives the place back.
    await page.getByRole("button", { name: `${t("showQuote")} (Pays)` }).click();
    await expect(page.getByRole("dialog").locator("mark")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: t("backToField") }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(country(page)).toBeFocused();
  });
}
