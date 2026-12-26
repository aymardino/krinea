/**
 * Title/abstract screening on a phone (D-68, D-74): the card alone, with its filters and what
 * goes with a decision in sheets, and the tabs of the review at the bottom; the record swiped sideways from anywhere but its
 * controls, and in every direction from its grip. Real touch events go through the DevTools
 * protocol, so the browser turns them into pointer events as it does for a finger.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { decisionOf, flash, L, onScreen, openScreening, records, seed, TITLES, type Seeded } from "./helpers";

let s: Seeded;

test.beforeEach(async ({ page }) => {
  s = await seed(page);
  await openScreening(page, s.rid);
});

/** A finger put down at the middle of `on` (or at its left side), moved by (dx, dy) and lifted. */
async function swipe(page: Page, on: Locator, dx: number, dy: number, from: "middle" | "left" = "middle") {
  await on.scrollIntoViewIfNeeded();
  const box = await on.boundingBox();
  if (!box) throw new Error("nothing to swipe");
  const x0 = from === "left" ? box.x + 30 : box.x + box.width / 2;
  const y0 = box.y + Math.min(box.height / 2, 40);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  await touch("touchStart", x0, y0);
  const steps = 16;
  for (let i = 1; i <= steps; i += 1) {
    await touch("touchMove", x0 + (dx * i) / steps, y0 + (dy * i) / steps);
    await page.waitForTimeout(16);
  }
  await touch("touchEnd", x0 + dx, y0 + dy);
  await cdp.detach();
}

test("swiped right across the text, the reference is included", async ({ page }) => {
  await swipe(page, page.locator("[data-swipe-text]"), 200, 0, "left");
  await expect(flash(page)).toContainText(L.decided.include);
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  await expect.poll(() => decisionOf(page.request, s.rid, s.ids[0])).toBe("include");
});

test("swiped left across the text, the reference is excluded", async ({ page }) => {
  const text = page.locator("[data-swipe-text]");
  const box = await text.boundingBox();
  await swipe(page, text, -Math.min(200, (box?.width ?? 300) - 40), 0);
  await expect(flash(page)).toContainText(L.decided.exclude);
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  await expect.poll(() => decisionOf(page.request, s.rid, s.ids[0])).toBe("exclude");
});

test("swiped up from the grip, the reference is a maybe", async ({ page }) => {
  // The grip is near the top of the window: the line up is within the room there is (D-74).
  await swipe(page, page.locator("[data-swipe-grip]"), 0, -110);
  await expect(flash(page)).toContainText(L.decided.maybe);
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  await expect.poll(() => decisionOf(page.request, s.rid, s.ids[0])).toBe("maybe");
});

test("a finger going up or down the text scrolls and decides nothing", async ({ page }) => {
  await swipe(page, page.locator("[data-swipe-text]"), 0, -200);
  await expect(page.locator(".swipe-ghost")).toHaveCount(0);
  await expect(onScreen(page)).toHaveText(TITLES[0]);
  expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
});

test("a short swipe brings the card back and decides nothing", async ({ page }) => {
  await swipe(page, page.locator("[data-swipe-text]"), 30, 0, "left");
  await expect(page.locator(".swipe-ghost")).toHaveCount(0);
  await expect(onScreen(page)).toHaveText(TITLES[0]);
  expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
});

test("the card comes without the list, with the suggestions at its top", async ({ page }) => {
  // No AI in the tests: the suggestions are written into the server's answer.
  await page.route(/\/api\/reviews\/[^/]+\/records\?/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.items[0].ai = { decision: "include", reason: "", rationale: "On topic.", confidence: 0.8, model: "test" };
    body.items[0].learned = { decision: "exclude", reason: "", score: 0.1 };
    await route.fulfill({ response, json: body });
  });
  await page.reload();
  await expect(onScreen(page)).toHaveText(TITLES[0]);
  await expect(page.getByText(TITLES[1])).toHaveCount(0);
  const chips = page.locator("article [data-suggestions] [data-chip]");
  await expect(chips).toHaveCount(2);
  await expect(chips.nth(0)).toContainText(L.button.include);
  await expect(chips.nth(1)).toContainText(L.button.exclude);
  await expect(chips.nth(1)).toBeInViewport();
});

test("the DOI is above the abstract, on screen without scrolling however long the abstract is", async ({ page }) => {
  await page.route(/\/api\/reviews\/[^/]+\/records\?/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.items[0].doi = "10.1016/j.example.2024.123456";
    body.items[0].abstract = "A sentence of a long abstract, as most of them are. ".repeat(60);
    await route.fulfill({ response, json: body });
  });
  await page.reload();
  const doi = page.locator("article").getByRole("link", { name: "doi:10.1016/j.example.2024.123456" });
  await expect(doi).toHaveCount(1);
  await expect(doi).toHaveAttribute("href", "https://doi.org/10.1016/j.example.2024.123456");
  const [link, bar] = [await doi.boundingBox(), await page.locator("[data-decision-bar]").boundingBox()];
  expect(link!.y).toBeGreaterThan(0);
  expect(link!.y + link!.height).toBeLessThan(bar!.y);
});

test("the arrows go from a record to the next and decide nothing", async ({ page }) => {
  await page.getByRole("button", { name: L.next, exact: true }).click();
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  await page.getByRole("button", { name: L.previous, exact: true }).click();
  await expect(onScreen(page)).toHaveText(TITLES[0]);
  expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
});

test("the buttons stay under the thumb, and the note typed in the sheet goes with the decision", async ({ page }) => {
  await page.getByRole("button", { name: L.details }).click();
  await page.getByPlaceholder(L.note).fill("Read on the train");
  await page.getByRole("button", { name: L.detailsDone, exact: true }).click();
  const exclude = page.locator("article").getByRole("button", { name: L.button.exclude, exact: true });
  await expect(exclude).toBeInViewport();
  await exclude.click();
  await expect(flash(page)).toContainText(L.decided.exclude);
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  const first = (await records(page.request, s.rid)).find((r) => r.id === s.ids[0]);
  expect(first?.my_decision).toMatchObject({ decision: "exclude", note: "Read on the train" });
});

test("the filters open in a sheet and show the records decided", async ({ page }) => {
  await swipe(page, page.locator("[data-swipe-text]"), 200, 0, "left");
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  await page.getByRole("button", { name: L.filters }).click();
  const sheet = page.getByRole("dialog");
  // Each view says how many references it holds.
  await sheet.getByRole("button", { name: `${L.views.todo} 3` }).click();
  await sheet.getByRole("button", { name: `${L.views.mine_include} 1` }).click();
  await page.keyboard.press("Escape");
  await expect(onScreen(page)).toHaveText(TITLES[0]);
  await expect(page.locator("article [data-suggestions] [data-chip=include]")).toBeVisible();
});

test("the Back button of the phone closes the sheet and stays on the page", async ({ page }) => {
  const address = page.url();
  await page.getByRole("button", { name: L.filters }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(page.url()).toBe(address);
  await expect(onScreen(page)).toHaveText(TITLES[0]);
});

test("the keys of a keyboard decide nothing while a sheet is open", async ({ page }) => {
  await page.getByRole("button", { name: L.filters }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("e");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(onScreen(page)).toHaveText(TITLES[0]);
  expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
});

test("the tabs of the review are at the bottom, the others behind More", async ({ page }) => {
  const nav = page.getByRole("navigation", { name: L.tabs.nav });
  await nav.getByRole("button", { name: L.tabs.more }).click();
  await page.getByRole("dialog").getByRole("link", { name: L.tabs.exports }).click();
  await expect(page).toHaveURL(/\/exports$/);
  await nav.getByRole("link", { name: L.tabs.screening }).click();
  await expect(onScreen(page)).toHaveText(TITLES[0]);
});

test("the browser can install Krinea", async ({ page }) => {
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const answer = await page.request.get(href ?? "");
  expect(answer.ok()).toBeTruthy();
  const manifest = await answer.json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/app" });
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok(), icon.src).toBeTruthy();
  // What Chrome itself finds missing. A test runs in a private window, where nothing installs.
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([]);
});
