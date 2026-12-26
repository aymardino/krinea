/**
 * The settings of a review: one bar saves everything, what is typed is kept until then, a form
 * that cannot be saved says where, and the team, the words and the end of a review.
 */
import { expect, test, type Page } from "@playwright/test";
import fr from "../messages/fr.json";

const s = fr.review.settings;
const c = fr.common;
const email = (who: string) => `e2e-${who}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.org`;
/** A message with its parameters filled in, plurals aside. */
const say = (text: string, params: { [k: string]: string }) => Object.entries(params).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, v), text);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const bar = (page: Page) => page.locator("[data-save-bar]");
const save = (page: Page) => bar(page).getByRole("button", { name: c.unsavedBar.save }).click();
const section = (page: Page, name: string) => page.getByRole("navigation", { name: s.navLabel }).getByRole("link", { name }).click();

/** A user signed in in the browser, with a review of its own, on a section of its settings. */
async function open(page: Page, at: string, data: object = {}) {
  await page.request.post("/api/auth/register", { data: { email: email("owner"), password: "password123", name: "Awa Diallo" } });
  const made = await page.request.post("/api/reviews", { data: { title: "Mini-réseaux", locale: "fr", ...data } });
  expect(made.ok(), await made.text()).toBeTruthy();
  const rid = (await made.json()).id as string;
  await page.goto(`/fr/app/reviews/${rid}/settings#${at}`);
  await expect(page.getByRole("heading", { name: s.title })).toBeVisible();
  return rid;
}
const review = async (page: Page, rid: string) => (await page.request.get(`/api/reviews/${rid}`)).json();

test("the answers of a choice are typed as text and split when saved", async ({ page }) => {
  const rid = await open(page, "form");
  await button(page, s.addField).click();
  await page.keyboard.type("Type de réseau");
  const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: say(s.detailsOf, { field: "Type de réseau" }) }) });
  await row.getByRole("combobox").click();
  await page.getByRole("option", { name: s.kinds.enum }).click();
  const answers = row.getByLabel(s.field.options);
  await answers.click();
  // Spaces, separators and empty lines stay as they are typed.
  await page.keyboard.type("Réseau solaire \n\n  Réseau hybride, avec diesel");
  await expect(answers).toHaveValue("Réseau solaire \n\n  Réseau hybride, avec diesel");
  await save(page);
  await expect(bar(page)).toBeHidden();
  const added = (await review(page, rid)).extraction_schema.at(-1);
  expect(added).toMatchObject({ name: "type_de_reseau", label: "Type de réseau", kind: "enum", options: ["Réseau solaire", "Réseau hybride, avec diesel"] });
});

test("one bar for the page: named, kept from section to section, put back, asked before leaving", async ({ page }) => {
  const rid = await open(page, "general");
  await expect(bar(page)).toBeHidden();
  await page.getByLabel(fr.reviews.fields.title, { exact: true }).fill("Mini-réseaux solaires");
  await section(page, s.criteria);
  await page.getByLabel(s.inclusion, { exact: true }).fill("Coût mesuré");
  await expect(bar(page)).toContainText(say(c.unsavedBar.in, { where: `${s.general}, ${s.criteria}` }));
  // Cancelled, then put back.
  await button(page, c.unsavedBar.cancel).click();
  await expect(bar(page)).toBeHidden();
  await expect(page.getByLabel(s.inclusion, { exact: true })).toHaveValue("");
  await button(page, c.unsavedBar.restore).click();
  await expect(page.getByLabel(s.inclusion, { exact: true })).toHaveValue("Coût mesuré");
  // A link of the application asks first.
  await page.getByRole("link", { name: fr.review.tabs.exports }).click();
  await expect(page.getByRole("alertdialog")).toContainText(c.unsaved.title);
  await button(page, c.unsaved.stay).click();
  await save(page);
  await expect(page.getByText(say(s.savedWhat, { what: `${s.general}, ${s.criteria}` }))).toBeVisible();
  await expect(bar(page)).toBeHidden();
  const now = await review(page, rid);
  expect([now.title, now.criteria.inclusion]).toEqual(["Mini-réseaux solaires", "Coût mesuré"]);
  await page.getByRole("link", { name: fr.review.tabs.exports }).click();
  await expect(page).toHaveURL(/\/exports$/);
});

test("what cannot be saved is said beside its field", async ({ page }) => {
  const rid = await open(page, "general");
  await page.getByLabel(fr.reviews.fields.title, { exact: true }).fill(" ");
  await section(page, s.form);
  await button(page, s.addField).click();
  await save(page);
  // The first section to correct opens, with the focus on the field.
  await expect(page.getByLabel(fr.reviews.fields.title, { exact: true })).toBeFocused();
  await expect(page.getByText(s.errorTitle)).toBeVisible();
  await page.getByLabel(fr.reviews.fields.title, { exact: true }).fill("Mini-réseaux");
  await save(page);
  await expect(page.getByText(s.errors.label)).toBeVisible();
  await expect(page.locator("input:focus")).toHaveAttribute("aria-invalid", "true");
  await page.keyboard.type("Population");              // the key of a field of the form
  await expect(page.getByText(say(s.errors.keyTwice, { key: "population" }))).toBeVisible();
  expect((await review(page, rid)).extraction_schema).toHaveLength(12);
});

test("a model replaces the form until it is put back, and a field removed comes back", async ({ page }) => {
  const rid = await open(page, "form");
  const { extraction_schema: form } = await review(page, rid);
  await button(page, say(s.removeField, { field: form[0].label })).click();
  await button(page, s.fieldBack).click();
  await expect(bar(page)).toBeHidden();
  await button(page, s.start).click();
  await page.getByRole("menuitem").nth(1).click();
  await expect(bar(page)).toBeVisible();
  await button(page, s.putBack).click();
  await expect(bar(page)).toBeHidden();
  await expect(page.getByLabel(s.field.label, { exact: true }).first()).toHaveValue(form[0].label);
});

test("inviting a second reviewer offers two decisions for each reference", async ({ page }) => {
  const rid = await open(page, "team");
  const who = email("second");
  await page.getByLabel(s.inviteEmail).fill("amina");
  await page.keyboard.press("Enter");
  await expect(page.getByText(fr.auth.errorEmail)).toBeVisible();
  await page.getByLabel(s.inviteEmail).fill(who);
  await page.keyboard.press("Enter");
  await expect(page.getByText(say(s.invitedTitle, { email: who }))).toBeVisible();
  await expect(page.getByLabel(s.inviteLink)).toHaveValue(/\/fr\/invite\//);
  await expect(page.getByRole("heading", { name: s.double.title })).toBeVisible();
  await button(page, s.double.yes).click();
  await expect(page.getByRole("heading", { name: s.double.title })).toBeHidden();
  expect((await review(page, rid)).settings.required_reviewers).toBe(2);
  // Sent again, then withdrawn after a question.
  const link = await page.getByLabel(s.inviteLink).inputValue();
  await button(page, say(s.resendOne, { email: who })).click();
  await expect(page.getByLabel(s.inviteLink)).not.toHaveValue(link);
  await button(page, say(s.withdrawOne, { email: who })).click();
  await page.getByRole("alertdialog").getByRole("button", { name: s.withdraw }).click();
  await expect(page.getByText(s.pending)).toBeHidden();
});

test("a member is removed after a question that says what stays", async ({ page, playwright, baseURL }) => {
  const rid = await open(page, "team");
  const who = email("member");
  const inv = await (await page.request.post(`/api/reviews/${rid}/invitations`, { data: { email: who, role: "reviewer", locale: "fr" } })).json();
  const member = await playwright.request.newContext({ baseURL });
  await member.post("/api/auth/register", { data: { email: who, password: "password123", name: "Théo Marchand" } });
  expect((await member.post("/api/reviews/invitations/accept", { data: { token: new URL(inv.accept_url).searchParams.get("token") ?? new URL(inv.accept_url).pathname.split("/").pop() } })).ok()).toBeTruthy();
  await page.reload();
  // A role is saved with the bar, like the rest.
  await page.getByLabel(say(s.roleOf, { name: "Théo Marchand" })).click();
  await page.getByRole("option", { name: c.role.viewer, exact: true }).click();
  await save(page);
  await expect(bar(page)).toBeHidden();
  expect((await review(page, rid)).members.map((m: { role: string }) => m.role).sort()).toEqual(["owner", "viewer"]);
  await button(page, say(s.removeOne, { name: "Théo Marchand" })).click();
  await expect(page.getByRole("alertdialog")).toContainText("Théo Marchand n'a encore pris aucune décision.");
  await button(page, say(s.removeAction, { name: "Théo Marchand" })).click();
  await expect(page.getByText(say(s.removed, { name: "Théo Marchand" }))).toBeVisible();
  expect((await review(page, rid)).members).toHaveLength(1);
  await member.dispose();
});

test("a review created in English is read in French, and put in French by its owner", async ({ page }) => {
  const rid = await open(page, "criteria", { locale: "en" });
  const english = (await review(page, rid)).criteria.exclusion_reasons as string[];
  expect(english).toContain("Language");
  await expect(page.getByLabel(s.reasons, { exact: true })).toHaveValue(/^Population ou contexte non éligible\n/);
  await expect(page.getByText(s.foreign.text)).toBeVisible();
  // Reading changes nothing, and neither does saving something else.
  await page.getByLabel(s.inclusion, { exact: true }).fill("Coût mesuré");
  await save(page);
  await expect(bar(page)).toBeHidden();
  expect((await review(page, rid)).criteria.exclusion_reasons).toEqual(english);
  await button(page, s.foreign.action).click();
  await page.getByRole("alertdialog").getByRole("button", { name: s.foreign.action }).click();
  await expect(page.getByText(s.foreign.text)).toBeHidden();
  const now = await review(page, rid);
  expect(now.criteria.exclusion_reasons).toContain("Langue");
  expect(now.extraction_schema[0].label).toBe("Auteurs");
});

test("a review is archived, brought back and deleted by writing its title", async ({ page }) => {
  await open(page, "danger");
  await button(page, s.archive).click();
  await button(page, s.unarchive).click();
  await expect(button(page, s.archive)).toBeVisible();
  await button(page, s.deleteReview).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("button", { name: s.deleteReview })).toBeDisabled();
  await dialog.getByLabel(s.deleteConfirm).fill("Mini-réseaux");
  await dialog.getByRole("button", { name: s.deleteReview }).click();
  await expect(page).toHaveURL(/\/fr\/app$/);
  await expect(page.getByRole("heading", { name: fr.reviews.empty })).toBeVisible();
});
