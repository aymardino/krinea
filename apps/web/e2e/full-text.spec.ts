/**
 * Full text (D-89): the card shows the abstract or the PDF of the study, one at a time.
 */
import { expect, test } from "@playwright/test";
import fr from "../messages/fr.json";
import { L, onScreen, seed, TITLES } from "./helpers";

const sc = fr.review.screening;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");

test("the PDF takes the place of the abstract, and stays the choice from a study to the next", async ({ page }) => {
  const { rid, ids } = await seed(page);
  for (const id of ids) {
    const r = await page.request.post(`/api/reviews/${rid}/records/${id}/decision`, { data: { stage: "ta", decision: "include" } });
    expect(r.ok()).toBeTruthy();
  }
  for (const id of [ids[0], ids[2]]) {
    const r = await page.request.post(`/api/reviews/${rid}/records/${id}/pdf`, { multipart: { file: { name: "a.pdf", mimeType: "application/pdf", buffer: PDF } } });
    expect(r.ok(), await r.text()).toBeTruthy();
  }
  await page.goto(`/fr/app/reviews/${rid}/full-text`);
  await expect(onScreen(page)).toHaveText(TITLES[0]);
  const card = page.locator("article");
  const pane = card.getByRole("group", { name: sc.fullText });
  const [abstract, pdf] = [pane.getByRole("button", { name: sc.paneAbstract }), pane.getByRole("button", { name: sc.panePdf })];
  const frame = card.locator('iframe[title="pdf"]');
  await expect(abstract).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByText("Abstract of the reference number 1.")).toBeVisible();
  await expect(frame).toHaveCount(0);

  await pdf.click();
  await expect(frame).toBeVisible();
  await expect(card.getByText("Abstract of the reference number 1.")).toHaveCount(0);
  await expect(card.getByRole("button", { name: sc.replacePdf })).toBeVisible();

  // The second study has no PDF: its abstract shows, with the place to add one.
  const next = page.locator("aside").getByRole("button", { name: L.next });
  await next.click();
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  await expect(abstract).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("button", { name: sc.uploadPdf })).toBeVisible();
  // Asked for, the PDF side says that there is none and offers the same.
  await pdf.click();
  await expect(card.getByText("Abstract of the reference number 2.")).toHaveCount(0);
  await expect(card.getByRole("button", { name: sc.uploadPdf })).toBeVisible();

  await next.click();
  await expect(onScreen(page)).toHaveText(TITLES[2]);
  await expect(frame).toBeVisible();
});
