/** The home page (D-91): one screen, one button, and a deck of cards the visitor can play with. */
import { expect, test, type Page } from "@playwright/test";
import fr from "../messages/fr.json";

const home = fr.marketing.home;
const step = (page: Page, name: string) => page.getByRole("group", { name: home.steps }).getByRole("button", { name });
const front = (page: Page) => page.locator(".deck-sheet:not([data-exit])");

test("the page holds in one screen, and its button opens the sign-up page", async ({ page }) => {
  await page.goto("/fr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(home.title);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: home.cta }).click();
  await expect(page).toHaveURL(/\/fr\/sign-up$/);
});

test("the deck plays alone, from the screening to the diagram", async ({ page }) => {
  await page.goto("/fr");
  await expect(step(page, fr.review.tabs.screening)).toHaveAttribute("aria-pressed", "true");
  await expect(step(page, fr.review.tabs.extraction)).toHaveAttribute("aria-pressed", "true");
  await expect(front(page).getByRole("button")).toHaveText(fr.review.extraction.status.verified);
  await expect(step(page, fr.review.tabs.prisma)).toHaveAttribute("aria-pressed", "true");
});

test("a card is dragged to decide, or decided with its buttons", async ({ page }) => {
  await page.goto("/fr");
  await page.getByRole("button", { name: home.pause }).click();
  await expect(front(page)).toContainText("Scopus");
  const box = (await front(page).boundingBox())!;
  const drag = async (by: number) => {
    await page.mouse.move(box.x + 200, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + 200 + by, box.y + 204, { steps: 6 });
    await page.waitForTimeout(200);
    await page.mouse.up();
  };
  // Short of the line the card comes back.
  await drag(-40);
  await expect(front(page)).toContainText("Scopus");
  await drag(-180);
  await expect(front(page)).toContainText("Web of Science");
  await front(page).getByRole("button", { name: fr.common.decision.include }).click();
  await expect(step(page, fr.review.tabs.extraction)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".deck-sheet")).toHaveCount(1);
});

test("with less motion asked for, nothing moves until a step is chosen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/fr");
  await expect(page.getByRole("button", { name: home.pause })).toHaveCount(0);
  await page.waitForTimeout(3500);
  await expect(front(page)).toContainText("Scopus");
  await step(page, fr.review.tabs.prisma).click();
  await expect(front(page)).toContainText(`${home.prisma.included}5`);
});
