/**
 * Invitations and passwords: an invitation is still there after a new account, a change of page or
 * the link of an e-mail; a forgotten password is replaced through that link; the forms say what is
 * wrong beside the field.
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import fr from "../messages/fr.json";

const a = fr.auth;
const address = (who: string) => `e2e-${who}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.org`;
const TITLE = "Mini-grids and household income";

/** A review of somebody else, and the page of the invitation sent to an address. */
async function invited(playwright: { request: { newContext: (o: object) => Promise<APIRequestContext> } }, baseURL: string, email: string) {
  const owner = await playwright.request.newContext({ baseURL });
  await owner.post("/api/auth/register", { data: { email: address("owner"), password: "password123", name: "Awa Diallo" } });
  const rid = (await (await owner.post("/api/reviews", { data: { title: TITLE, locale: "fr", required_reviewers: 2 } })).json()).id as string;
  const inv = await owner.post(`/api/reviews/${rid}/invitations`, { data: { email, role: "reviewer", locale: "fr" } });
  expect(inv.ok(), await inv.text()).toBeTruthy();
  const url = (await inv.json()).accept_url as string;
  return { owner, rid, path: new URL(url).pathname };
}
const inReview = (page: Page, rid: string) => expect(page).toHaveURL(new RegExp(`/fr/app/reviews/${rid}$`));
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

test("an invitation survives a new account and lands in the review", async ({ page, playwright, baseURL }) => {
  const email = address("invited");
  const { rid, path } = await invited(playwright, baseURL!, email);
  await page.goto(path);
  await expect(page.getByText(TITLE)).toBeVisible();
  // To the sign-in form and back to the sign-up one: the invitation follows.
  await page.getByRole("link", { name: a.inviteHaveAccount }).click();
  await expect(field(page, a.email)).toHaveValue(email);
  await page.getByRole("link", { name: fr.common.signUp }).click();
  await expect(page.getByRole("heading", { name: a.signUpTitle })).toBeVisible();
  await expect(field(page, a.email)).toHaveValue(email);
  await field(page, a.password).fill("password123");
  await page.getByRole("button", { name: fr.common.signUp }).click();
  await page.getByRole("button", { name: a.inviteAccept }).click();
  await inReview(page, rid);
  // A word on what is expected, that can be put away.
  await expect(page.getByRole("heading", { name: fr.review.welcome.title })).toBeVisible();
  await page.getByRole("button", { name: fr.review.welcome.dismiss }).click();
  await expect(page.getByRole("heading", { name: fr.review.welcome.title })).toBeHidden();
  // The link of the e-mail still opens the review, though it has been used.
  await page.goto(path);
  await inReview(page, rid);
  await expect(page.getByRole("heading", { name: fr.review.welcome.title })).toBeHidden();
});

test("an invitation survives the link of an e-mail", async ({ page, playwright, baseURL }) => {
  const email = address("linked");
  const { rid, path } = await invited(playwright, baseURL!, email);
  await page.goto(path);
  await page.getByRole("link", { name: fr.common.signUp }).click();
  await expect(field(page, a.email)).toHaveValue(email);
  await page.getByRole("button", { name: a.magicButton }).click();
  await expect(page.getByRole("heading", { name: a.sentTitle })).toBeVisible();
  const link = await page.getByRole("link", { name: "(dev link)" }).getAttribute("href");
  await page.goto(link!);
  await page.getByRole("button", { name: a.inviteAccept }).click();
  await inReview(page, rid);
});

test("an account finds the invitations sent to its proven address in its list", async ({ page, playwright, baseURL }) => {
  const email = address("listed");
  const { rid } = await invited(playwright, baseURL!, email);
  const sent = await (await page.request.post("/api/auth/magic-link", { data: { email, locale: "fr" } })).json();
  await page.goto(sent.dev_link);
  await expect(page).toHaveURL(/\/fr\/app$/);
  await page.getByRole("button", { name: a.inviteAccept.split(" ")[0] }).click();
  await inReview(page, rid);
});

test("a withdrawn invitation says so and leaves a way out", async ({ page, playwright, baseURL }) => {
  const { owner, rid, path } = await invited(playwright, baseURL!, address("withdrawn"));
  const [inv] = await (await owner.get(`/api/reviews/${rid}/invitations`)).json();
  await owner.delete(`/api/reviews/${rid}/invitations/${inv.id}`);
  await page.goto(path);
  await expect(page.getByRole("heading", { name: a.inviteErrorTitle })).toBeVisible();
  await expect(page.getByText(fr.apiErrors.invitation_invalid)).toBeVisible();
  await expect(page.getByRole("link", { name: fr.common.signIn })).toBeVisible();
});

test("a forgotten password is replaced through the link of an e-mail, which says why it went", async ({ page }) => {
  const email = address("forgot");
  await page.request.post("/api/auth/register", { data: { email, password: "password123" } });
  await page.context().clearCookies();
  await page.goto("/fr/sign-in");
  await field(page, a.email).fill(email);
  await page.getByRole("button", { name: a.forgot }).click();
  await expect(field(page, a.email)).toHaveValue(email);
  await page.getByRole("button", { name: a.forgotSend }).click();
  await page.goto((await page.getByRole("link", { name: "(dev link)" }).getAttribute("href"))!);
  // The first proof of the address removes the password chosen before it: the page says so.
  await expect(page.getByRole("heading", { name: a.clearedTitle })).toBeVisible();
  await field(page, a.newPassword).fill("short");
  await page.getByRole("button", { name: a.savePassword }).click();
  await expect(page.getByText(a.errorPasswordShort)).toBeVisible();
  await expect(field(page, a.newPassword)).toBeFocused();
  await field(page, a.newPassword).fill("another-password");
  await page.getByRole("button", { name: a.savePassword }).click();
  await expect(page).toHaveURL(/\/fr\/app$/);
  for (const [password, status] of [["password123", 401], ["another-password", 200]] as const) {
    expect((await page.request.post("/api/auth/login", { data: { email, password } })).status()).toBe(status);
  }
});

test("the forms of the accounts say what is wrong beside the field", async ({ page }) => {
  await page.goto("/fr/sign-up");
  await page.getByRole("button", { name: fr.common.signUp }).click();
  await expect(page.getByText(a.errorEmail)).toBeVisible();
  await expect(page.getByText(a.errorPasswordShort)).toBeVisible();
  await expect(field(page, a.email)).toBeFocused();
  // An address that has an account: the way to sign in, with the address kept.
  const email = address("twice");
  await page.request.post("/api/auth/register", { data: { email, password: "password123" } });
  await page.context().clearCookies();
  await field(page, a.email).fill(email);
  await field(page, a.password).fill("password123");
  await page.getByRole("button", { name: fr.common.signUp }).click();
  await page.getByRole("link", { name: a.signInInstead }).click();
  await expect(page.getByRole("heading", { name: a.signInTitle })).toBeVisible();
  await expect(field(page, a.email)).toHaveValue(email);
});

test("an address that leads nowhere says so in the language of the site", async ({ page }) => {
  for (const path of ["/fr/nowhere", "/fr/nowhere/at/all"]) {
    const r = await page.goto(path);
    expect(r?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: fr.common.notFound.title })).toBeVisible();
  }
});
