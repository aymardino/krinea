/**
 * What two people and a poor connection ask of the screening pages: the decisions sent behind the
 * page and kept when the network goes (D-75), the blind mode that says nothing (D-76), the conflict
 * settled where one decides (D-77), the reasons of the full texts, and what is typed or filtered
 * that a reload must not lose.
 */
import { expect, test, type Page } from "@playwright/test";
import { breathe, colleague, decide, decisionOf, flash, L, onScreen, openScreening, records, seed, TITLES, type Seeded } from "./helpers";

let s: Seeded;
const button = (page: Page, decision: "include" | "maybe" | "exclude") => page.locator("[data-decision-bar]").getByRole("button", { name: new RegExp(`^${L.button[decision]}`) });

test.beforeEach(async ({ page }) => {
  s = await seed(page);
  await openScreening(page, s.rid);
});

test.describe("a connection that drops", () => {
  test("the decisions wait, then leave in order", async ({ page, context }) => {
    // Everything the page needs is there before the network goes.
    await page.waitForLoadState("networkidle");
    await context.setOffline(true);
    await page.keyboard.press("i");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await breathe(page);
    await page.keyboard.press("e");
    await expect(onScreen(page)).toHaveText(TITLES[2]);
    await expect(page.locator("[data-decision-bar]")).toContainText("2 décisions");
    await context.setOffline(false);
    await expect.poll(() => decisionOf(page.request, s.rid, s.ids[0])).toBe("include");
    await expect.poll(() => decisionOf(page.request, s.rid, s.ids[1])).toBe("exclude");
    await expect(page.locator("[data-decision-bar]")).not.toContainText("2 décisions");
    await expect(onScreen(page)).toHaveText(TITLES[2]);
  });

  test("a decision the server refuses says so, and can be sent again", async ({ page }) => {
    let refuse = true;
    await page.route(/\/records\/\d+\/decision$/, (route) => (refuse ? route.fulfill({ status: 422, json: { detail: "No" } }) : route.continue()));
    await page.keyboard.press("i");
    const alert = page.getByRole("alert").filter({ hasText: TITLES[0] });
    await expect(alert).toBeVisible();
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    refuse = false;
    await alert.getByRole("button").first().click();
    await expect.poll(() => decisionOf(page.request, s.rid, s.ids[0])).toBe("include");
    await expect(alert).toHaveCount(0);
  });
});

test.describe("nothing is lost", () => {
  test("a note typed and not sent is there after a reload, with the same reference", async ({ page }) => {
    await page.keyboard.press("ArrowRight");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await page.getByRole("button", { name: L.details }).click();
    await page.getByPlaceholder(L.note).fill("Ask Nadia");
    await page.reload();
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await expect(page.getByPlaceholder(L.note)).toHaveValue("Ask Nadia");
  });

  test("a view has its address, and the tab comes back to it", async ({ page }) => {
    await decide(page.request, s.rid, s.ids[2], "include");
    await page.goto(`/fr/app/reviews/${s.rid}/screening?view=mine_include`);
    await expect(onScreen(page)).toHaveText(TITLES[2]);
    await page.getByRole("link", { name: L.tabs.prisma }).click();
    await expect(page).toHaveURL(/\/prisma/);
    await page.getByRole("link", { name: new RegExp(`^${L.tabs.screening}`) }).click();
    await expect(onScreen(page)).toHaveText(TITLES[2]);
    await expect(page).toHaveURL(/view=mine_include/);
  });

  test("the end of the list says what comes next", async ({ page }) => {
    for (const id of s.ids) await decide(page.request, s.rid, id, "include");
    await page.reload();
    await expect(page.getByRole("link", { name: /\(4\)/ })).toHaveAttribute("href", new RegExp(`/${s.rid}/full-text$`));
  });
});

test.describe("keys", () => {
  test("a digit excludes with the reason of that number", async ({ page }) => {
    await page.keyboard.press("2");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await expect.poll(async () => (await records(page.request, s.rid))[0].my_decision?.decision ?? "").toBe("exclude");
    const review = await (await page.request.get(`/api/reviews/${s.rid}`)).json();
    expect((await records(page.request, s.rid))[0].my_decision?.reason).toBe(review.criteria.exclusion_reasons[1]);
  });

  test("the single-key shortcuts can be turned off, the arrows stay", async ({ page }) => {
    await page.keyboard.press("?");
    const help = page.getByRole("dialog", { name: L.sc.help.title });
    await help.getByRole("switch", { name: L.sc.help.oneKey }).click();
    await page.keyboard.press("Escape");
    await expect(help).toHaveCount(0);
    await page.keyboard.press("i");
    await page.keyboard.press("ArrowRight");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
    // The choice is that of the browser: it holds after a reload.
    await page.reload();
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await page.keyboard.press("i");
    await page.waitForTimeout(300);
    await expect(onScreen(page)).toHaveText(TITLES[1]);
  });
});

test.describe("two reviewers", () => {
  test("an admin sees the vote of a colleague after their own, then settles the conflict", async ({ page, playwright }) => {
    const other = await colleague(page, playwright, s.rid);
    await decide(other, s.rid, s.ids[0], "exclude", { reason: "Language", note: "In German" });
    await page.reload();
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    await expect(page.locator("article")).toContainText("1 autre relecteur a décidé");
    await expect(page.locator("article")).not.toContainText("Nadia");
    await expect(page.locator("article")).not.toContainText("In German");
    await button(page, "include").click();
    await expect(flash(page)).toContainText(L.decided.include);

    await page.goto(`/fr/app/reviews/${s.rid}/screening?view=conflict`);
    const bar = page.locator("[data-decision-bar]");
    await expect(bar).toContainText(L.sc.settle.title);
    await expect(bar).toContainText("Nadia");
    await expect(bar).toContainText("In German");
    // "Maybe" would settle nothing.
    await expect(button(page, "maybe")).toHaveCount(0);
    await button(page, "exclude").click();
    await expect(flash(page)).toContainText(L.decided.settled_exclude);
    const settled = async () => (await (await page.request.get(`/api/reviews/${s.rid}/records/${s.ids[0]}`)).json());
    await expect.poll(async () => (await settled()).ta_status).toBe("exclude");
    // The vote of the admin is still theirs.
    expect((await settled()).my_decision.decision).toBe("include");
    await other.dispose();
  });

  test("a blind reviewer is not told that a colleague disagrees", async ({ page, playwright }) => {
    const other = await colleague(page, playwright, s.rid);
    await decide(page.request, s.rid, s.ids[0], "exclude", { note: "Not in Africa" });
    await decide(other, s.rid, s.ids[0], "include");
    await page.context().clearCookies();
    await page.context().addCookies((await other.storageState()).cookies);
    await page.goto(`/fr/app/reviews/${s.rid}/screening?view=mine_include`);
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    await expect(page.locator("article")).not.toContainText("Not in Africa");
    await expect(page.locator("article")).not.toContainText(L.button.conflict);
    await expect(page.getByText(L.sc.settle.title)).toHaveCount(0);
    await other.dispose();
  });
});

test.describe("full text", () => {
  test("an exclusion asks for its reason, and none is a choice", async ({ page }) => {
    await decide(page.request, s.rid, s.ids[0], "include");
    await decide(page.request, s.rid, s.ids[1], "include");
    await page.goto(`/fr/app/reviews/${s.rid}/full-text`);
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    const mine = async (i: number) => (await (await page.request.get(`/api/reviews/${s.rid}/records?stage=ft&view=all`)).json()).items[i].my_decision;
    await page.keyboard.press("e");
    await expect(page.getByText(L.sc.why.title)).toBeVisible();
    expect(await mine(0)).toBeNull();
    // Escape leaves without deciding.
    await page.keyboard.press("Escape");
    await expect(page.getByText(L.sc.why.title)).toHaveCount(0);
    await page.keyboard.press("e");
    await page.keyboard.press("1");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await expect.poll(async () => (await mine(0))?.reason ?? "").not.toBe("");
    await breathe(page);
    await page.keyboard.press("e");
    await page.getByRole("button", { name: L.sc.why.none }).click();
    await expect.poll(async () => (await mine(1))?.decision ?? "").toBe("exclude");
    expect((await mine(1)).reason).toBe("");
  });
});
