/**
 * Accounts: signing up and in from the pages of the site, where the visitor is known to be
 * nobody a moment before; the way back given in the address; a session that ends while a page
 * is open. The API shows its refusals in the reader's language.
 */
import { expect, test } from "@playwright/test";
import fr from "../messages/fr.json";
import { decisionOf, seed, TITLES, onScreen, openScreening } from "./helpers";

const a = fr.auth;
const address = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.org`;

test("signing up from the home page opens the application", async ({ page }) => {
  await page.goto("/fr");
  await page.getByRole("link", { name: /créer un compte/i }).first().click();
  await expect(page).toHaveURL(/\/fr\/sign-up/);
  await page.getByLabel(a.email, { exact: true }).fill(address());
  await page.getByLabel(a.password, { exact: true }).fill("password123");
  await page.getByRole("button", { name: fr.common.signUp }).click();
  await expect(page).toHaveURL(/\/fr\/app$/);
  await expect(page.getByRole("heading", { level: 1, name: fr.reviews.title })).toBeVisible();
});

test("a way back that leads out of Krinea is not followed", async ({ page }) => {
  const email = address();
  await page.request.post("/api/auth/register", { data: { email, password: "password123" } });
  await page.context().clearCookies();
  await page.goto(`/fr/sign-in?next=${encodeURIComponent("https://example.org/")}`);
  await page.getByLabel(a.email, { exact: true }).fill(email);
  await page.getByLabel(a.password, { exact: true }).fill("password123");
  await page.getByRole("button", { name: fr.common.signIn }).click();
  await expect(page).toHaveURL(/\/fr\/app$/);
});

test("a wrong password is told in French", async ({ page }) => {
  await page.goto("/fr/sign-in");
  await page.getByLabel(a.email, { exact: true }).fill(address());
  await page.getByLabel(a.password, { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: fr.common.signIn }).click();
  await expect(page.getByText(fr.apiErrors.bad_credentials)).toBeVisible();
});

test("a session that ends keeps the page, and the decision leaves once signed in again", async ({ page }) => {
  const s = await seed(page);
  await openScreening(page, s.rid);
  const cookies = await page.context().cookies();
  await page.context().clearCookies();
  await page.keyboard.press("i");
  await expect(page.getByRole("dialog").getByText(fr.common.session.title)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/reviews/${s.rid}/screening`));
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  // Signed in again in another tab, then back to this one.
  await page.context().addCookies(cookies);
  expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => decisionOf(page.request, s.rid, s.ids[0])).toBe("include");
});

test("signing in again from the page itself sends the decision too", async ({ page }) => {
  const s = await seed(page);
  await openScreening(page, s.rid);
  await page.context().clearCookies();
  await page.keyboard.press("i");
  await page.getByRole("dialog").getByRole("link", { name: fr.common.session.here }).click();
  await page.getByLabel(a.email, { exact: true }).fill(s.email);
  await page.getByLabel(a.password, { exact: true }).fill("password123");
  await page.getByRole("button", { name: fr.common.signIn }).click();
  await expect(page).toHaveURL(new RegExp(`/reviews/${s.rid}/screening`));
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => decisionOf(page.request, s.rid, s.ids[0])).toBe("include");
});
