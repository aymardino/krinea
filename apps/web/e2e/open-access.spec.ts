import { expect, test } from "@playwright/test";
import fr from "../messages/fr.json";
import { L, seed, TITLES } from "./helpers";

// Unpaywall and the publishers are not asked in a test: the two answers of the API that depend
// on them are given here, everything else is the real API.
test("the open-access PDFs of all the studies are looked for, and what is left says why", async ({ page }) => {
  const { rid, ids } = await seed(page);
  for (const id of ids) {
    const r = await page.request.post(`/api/reviews/${rid}/records/${id}/decision`, { data: { stage: "ta", decision: "include" } });
    expect(r.ok()).toBeTruthy();
  }
  const oa = fr.review.openAccess;
  const row = (i: number, outcome: string, version: string, host: string) =>
    ({ id: ids[i], title: TITLES[i], year: "2020", authors: "", doi: `10.1000/${i}`, outcome, version, url: host && `https://${host}/${i}.pdf`, host });
  let asked: unknown = null;
  await page.route("**/pdfs/open-access", async (route) => {
    if (route.request().method() === "POST") {
      asked = route.request().postDataJSON();
      const result = { total: 4, done: 4, added: 1, blocked: 1, preprint: 1, none: 1, failed: 0, versions: { published: 1 } };
      return route.fulfill({ json: { id: "job", kind: "open_access", status: "done", progress: 1, result, error: "", created_at: "2026-12-30T10:00:00", finished_at: "2026-12-30T10:01:00" } });
    }
    return route.fulfill({ json: asked
      ? { to_search: 3, no_doi: 0, left: [row(1, "blocked", "published", "journal.example"), row(2, "preprint", "submitted", "arxiv.org"), row(3, "none", "", "")] }
      : { to_search: 4, no_doi: 0, left: [] } });
  });

  await page.goto(`/fr/app/reviews/${rid}/full-text`);
  await page.getByRole("group", { name: L.tools }).getByRole("button", { name: fr.review.bulkPdf.cardTitle }).click();
  await page.getByRole("button", { name: oa.open }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("4 études sans PDF à chercher.")).toBeVisible();
  await dialog.getByRole("button", { name: oa.start }).click();
  await expect(page.getByText("1 PDF en accès libre ajouté")).toBeVisible();
  expect(asked).toEqual({ preprints: false });                  // left out unless ticked
  await expect(dialog.getByRole("region")).toHaveCount(3);
  await expect(dialog.getByRole("link", { name: `${oa.version.published} · journal.example` })).toHaveAttribute("href", "https://journal.example/1.pdf");
  await expect(dialog.getByRole("region").nth(1)).toContainText(TITLES[2]);
  if (process.env.OA_SHOT) await page.screenshot({ path: process.env.OA_SHOT });
});
