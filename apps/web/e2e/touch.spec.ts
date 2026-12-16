/**
 * Title/abstract screening on a phone (D-68): the record swiped sideways from anywhere but its
 * controls, and in every direction from its grip. Real touch events go through the DevTools
 * protocol, so the browser turns them into pointer events as it does for a finger.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { decisionOf, flash, L, onScreen, openScreening, seed, TITLES, type Seeded } from "./helpers";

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
  expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("include");
});

test("swiped left across the text, the reference is excluded", async ({ page }) => {
  const text = page.locator("[data-swipe-text]");
  const box = await text.boundingBox();
  await swipe(page, text, -Math.min(200, (box?.width ?? 300) - 40), 0);
  await expect(flash(page)).toContainText(L.decided.exclude);
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("exclude");
});

test("swiped up from the grip, the reference is a maybe", async ({ page }) => {
  await swipe(page, page.locator("[data-swipe-grip]"), 0, -200);
  await expect(flash(page)).toContainText(L.decided.maybe);
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("maybe");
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
