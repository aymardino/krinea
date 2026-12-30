/** The light, dark and system themes (D-82): the choice holds from page to page, and is on the
 *  page before anything is painted. */
import { expect, test, type Page } from "@playwright/test";
import fr from "../messages/fr.json";
import { seed } from "./helpers";

const dark = (page: Page) => page.evaluate(() => document.documentElement.classList.contains("dark"));
const ground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const WHITE = "rgb(255, 255, 255)";

test("without a choice the page is light, even on a dark system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/fr/pricing");
  await expect(page.getByLabel(fr.nav.theme.label)).toHaveValue("light");
  expect(await ground(page)).toBe(WHITE);
});

test("the dark theme chosen at the foot of the site holds", async ({ page }) => {
  await page.goto("/fr/pricing");
  await page.getByLabel(fr.nav.theme.label).selectOption("dark");
  expect(await dark(page)).toBe(true);
  expect(await ground(page)).not.toBe(WHITE);
  await page.reload();
  expect(await dark(page)).toBe(true);
  await page.goto("/fr/sign-in");
  expect(await dark(page)).toBe(true);
});

test("the dark theme is there before the first paint", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("krinea-theme", "dark");
    // The class as it is when the body is opened, before any script of the application has run.
    new MutationObserver((_, o) => {
      if (!document.body) return;
      (window as unknown as { atBody: boolean }).atBody = document.documentElement.classList.contains("dark");
      o.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/fr/pricing");
  expect(await page.evaluate(() => (window as unknown as { atBody: boolean }).atBody)).toBe(true);
});

test("the system theme follows the system, and paper stays white", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/fr/pricing");
  await page.getByLabel(fr.nav.theme.label).selectOption("system");
  expect(await dark(page)).toBe(false);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => dark(page)).toBe(true);
  await page.emulateMedia({ colorScheme: "dark", media: "print" });
  expect(await ground(page)).toBe(WHITE);
});

test("the account menu changes the theme and stays open", async ({ page }) => {
  await seed(page);
  await page.goto("/fr/app");
  await page.locator("header button[aria-haspopup=menu]").click();
  const choice = (name: string) => page.getByRole("menuitemradio", { name });
  await expect(choice(fr.nav.theme.light)).toBeChecked();
  await choice(fr.nav.theme.dark).click();
  await expect(choice(fr.nav.theme.dark)).toBeChecked();
  expect(await dark(page)).toBe(true);
  await choice(fr.nav.theme.light).click();
  expect(await dark(page)).toBe(false);
});
