/**
 * Title/abstract screening with a mouse and a keyboard: the keys I, M and E, the message that
 * follows a decision (D-67), the card dragged the way of a decision (D-68) and the last
 * decision undone (D-71). Every decision is checked on the server too.
 */
import { expect, test, type Page } from "@playwright/test";
import { decisionOf, flash, L, onScreen, openScreening, records, seed, TITLES, type Seeded } from "./helpers";

let s: Seeded;

test.beforeEach(async ({ page }) => {
  s = await seed(page);
  await openScreening(page, s.rid);
});

/** Drags the sheet by its grip, by (dx, dy), in small steps. */
async function drag(page: Page, dx: number, dy: number, opts: { steps?: number; release?: boolean } = {}) {
  const grip = page.locator("[data-swipe-grip]");
  const box = await grip.boundingBox();
  if (!box) throw new Error("no grip");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: opts.steps ?? 20 });
  if (opts.release !== false) await page.mouse.up();
}

test.describe("keyboard", () => {
  test("I, M and E decide, and the next reference comes", async ({ page }) => {
    await page.keyboard.press("i");
    await expect(flash(page)).toContainText(L.decided.include);
    await expect(flash(page)).toContainText(TITLES[0]);
    await expect(onScreen(page)).toHaveText(TITLES[1]);

    await page.keyboard.press("m");
    await expect(flash(page)).toContainText(L.decided.maybe);
    await expect(onScreen(page)).toHaveText(TITLES[2]);

    await page.keyboard.press("e");
    await expect(flash(page)).toContainText(L.decided.exclude);
    await expect(onScreen(page)).toHaveText(TITLES[3]);

    const mine = (await records(page.request, s.rid)).map((r) => r.my_decision?.decision ?? "");
    expect(mine).toEqual(["include", "maybe", "exclude", ""]);
  });

  test("a key held down decides once", async ({ page }) => {
    await page.keyboard.down("i");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    // The key is still down: the repeats come once the next reference is on screen.
    await page.keyboard.down("i");
    await page.keyboard.down("i");
    await page.waitForTimeout(500);
    await page.keyboard.up("i");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await expect(flash(page)).toContainText(TITLES[0]);
    const mine = (await records(page.request, s.rid)).map((r) => r.my_decision?.decision ?? "");
    expect(mine).toEqual(["include", "", "", ""]);
  });

  test("keys typed in a text field decide nothing", async ({ page }) => {
    const note = page.getByPlaceholder(L.note);
    await note.click();
    await page.keyboard.type("Ime");
    await expect(note).toHaveValue("Ime");
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
  });

  test("arrows and J/K move through the list without deciding", async ({ page }) => {
    await page.keyboard.press("ArrowRight");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await page.keyboard.press("j");
    await expect(onScreen(page)).toHaveText(TITLES[2]);
    await page.keyboard.press("k");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await page.keyboard.press("ArrowLeft");
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    expect((await records(page.request, s.rid)).every((r) => !r.my_decision)).toBe(true);
  });
});

test.describe("buttons", () => {
  test("Include, Maybe and Exclude decide", async ({ page }) => {
    await page.getByRole("button", { name: new RegExp(`^${L.button.exclude}`) }).click();
    await expect(flash(page)).toContainText(L.decided.exclude);
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await page.getByRole("button", { name: new RegExp(`^${L.button.include}`) }).click();
    await expect(onScreen(page)).toHaveText(TITLES[2]);
    await page.getByRole("button", { name: new RegExp(`^${L.button.maybe}`) }).click();
    await expect(onScreen(page)).toHaveText(TITLES[3]);
    const mine = (await records(page.request, s.rid)).map((r) => r.my_decision?.decision ?? "");
    expect(mine).toEqual(["exclude", "include", "maybe", ""]);
  });
});

test.describe("undo", () => {
  test("the Undo button takes the decision back and the reference returns", async ({ page }) => {
    await page.keyboard.press("i");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await flash(page).getByRole("button", { name: L.undo }).click();
    await expect(flash(page)).toContainText(L.decided.undone);
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
  });

  test("Z and Ctrl+Z take the decision back", async ({ page }) => {
    await page.keyboard.press("e");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await expect(flash(page).getByRole("button", { name: L.undo })).toBeVisible();
    await page.keyboard.press("z");
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    await expect.poll(() => decisionOf(page.request, s.rid, s.ids[0])).toBe("");

    await page.keyboard.press("m");
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await expect(flash(page).getByRole("button", { name: L.undo })).toBeVisible();
    await page.keyboard.press("Control+z");
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    await expect.poll(() => decisionOf(page.request, s.rid, s.ids[0])).toBe("");
  });

  test("the note typed for the reference comes back with it", async ({ page }) => {
    await page.getByPlaceholder(L.note).fill("Wrong country");
    await page.getByRole("button", { name: new RegExp(`^${L.button.exclude}`) }).click();
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await expect(page.getByPlaceholder(L.note)).toHaveValue("");
    await page.keyboard.press("z");
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    await expect(page.getByPlaceholder(L.note)).toHaveValue("Wrong country");
  });

  test("Z decides nothing once there is no message to undo", async ({ page }) => {
    await page.keyboard.press("z");
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    expect((await records(page.request, s.rid)).every((r) => !r.my_decision)).toBe(true);
  });
});

test.describe("drag", () => {
  test("dragged right past the line, the reference is included", async ({ page }) => {
    await drag(page, 260, 0);
    await expect(flash(page)).toContainText(L.decided.include);
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("include");
  });

  test("dragged left past the line, the reference is excluded", async ({ page }) => {
    await drag(page, -260, 0);
    await expect(flash(page)).toContainText(L.decided.exclude);
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("exclude");
  });

  test("dragged up past the line, the reference is a maybe", async ({ page }) => {
    await drag(page, 0, -220);
    await expect(flash(page)).toContainText(L.decided.maybe);
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("maybe");
  });

  test("the card shows the word of the decision while it is dragged", async ({ page }) => {
    await drag(page, 260, 0, { release: false });
    const card = page.locator(".swipe-ghost");
    await expect(card).toHaveAttribute("data-decision", "include");
    await expect(card).toHaveClass(/swipe-armed/);
    await expect(card.locator(".swipe-stamp")).toHaveText(L.stamp.include);
    await page.mouse.up();
    await expect(onScreen(page)).toHaveText(TITLES[1]);
  });

  test("released short of the line, the card comes back and nothing is decided", async ({ page }) => {
    await drag(page, 40, 0, { steps: 40 });
    await expect(page.locator(".swipe-ghost")).toHaveCount(0);
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    await expect(page.locator("[data-swipe]")).toBeVisible();
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
  });

  test("Escape drops the drag without a decision", async ({ page }) => {
    await drag(page, 260, 0, { release: false });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.locator(".swipe-ghost")).toHaveCount(0);
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
  });

  test("a press on the text selects it rather than drag the card", async ({ page }) => {
    // The page reads the filters and the keywords after the list: let it settle, so that the
    // text selected is not rendered again under the pointer.
    await page.waitForLoadState("networkidle");
    // From the first letter of the abstract to 300 px to the right, on its first line.
    const line = await page.locator("[data-swipe-text]").evaluate((el) => {
      const range = document.createRange();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const first = walker.nextNode();
      if (!first) return null;
      range.setStart(first, 0);
      range.setEnd(first, 1);
      const r = range.getBoundingClientRect();
      return { x: r.left + 1, y: r.top + r.height / 2 };
    });
    if (!line) throw new Error("no text");
    await page.mouse.move(line.x, line.y);
    await page.mouse.down();
    await page.mouse.move(line.x + 300, line.y, { steps: 20 });
    await page.mouse.up();
    await expect(page.locator(".swipe-ghost")).toHaveCount(0);
    expect(await page.evaluate(() => window.getSelection()?.toString().length ?? 0)).toBeGreaterThan(0);
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
  });

  test("a dragged decision can be undone too", async ({ page }) => {
    await drag(page, -260, 0);
    await expect(onScreen(page)).toHaveText(TITLES[1]);
    await flash(page).getByRole("button", { name: L.undo }).click();
    await expect(onScreen(page)).toHaveText(TITLES[0]);
    await expect(page.locator("[data-swipe]")).toBeVisible();
    expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("");
  });
});

test("the list and the record fill the window, each with its own scroll", async ({ page }) => {
  const more = Array.from({ length: 40 }, (_, i) => `TY  - JOUR\nAU  - Other${i}, B.\nTI  - Reference ${i} of a longer list\nPY  - 2020\nAB  - ${"A long abstract to scroll. ".repeat(160)}\nER  - \n`).join("\n");
  const imported = await page.request.post(`/api/reviews/${s.rid}/imports`, {
    multipart: { files: { name: "more.ris", mimeType: "text/plain", buffer: Buffer.from(more) }, source_db: "Scopus" },
  });
  expect(imported.ok(), await imported.text()).toBeTruthy();
  const list = page.locator("aside").filter({ has: page.locator("ol") });
  const card = page.locator("article");
  const left = (el: typeof card) => el.evaluate((e) => Math.round(window.innerHeight - e.getBoundingClientRect().bottom));
  // Tall, then the height a laptop leaves to a page.
  for (const height of [900, 640]) {
    await page.setViewportSize({ width: 1440, height });
    await openScreening(page, s.rid);
    await page.getByText("Reference 39 of a longer list").last().click();
    await expect.poll(() => left(list)).toBe(24);
    await expect.poll(() => left(card)).toBe(24);
    // The page itself does not scroll: the keys of a page move the record above its buttons.
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("End");
    await expect(onScreen(page)).not.toBeInViewport();
    await expect(card.getByRole("button", { name: L.button.include })).toBeInViewport({ ratio: 1 });
    await expect(list.getByRole("button", { name: L.next })).toBeInViewport({ ratio: 1 });
    // The next record is read from its title.
    await page.keyboard.press("k");
    await expect(onScreen(page)).toHaveText("Reference 38 of a longer list");
    await expect(onScreen(page)).toBeInViewport();
  }
});

test("in a window too short for the columns the page scrolls, and nothing is cut", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 520 });
  await openScreening(page, s.rid);
  const include = page.locator("article").getByRole("button", { name: L.button.include });
  await include.scrollIntoViewIfNeeded();
  await expect(include).toBeInViewport({ ratio: 1 });
  await include.click();
  await expect(flash(page)).toContainText(L.decided.include);
});

test("the filters open beside the list and change it", async ({ page }) => {
  await page.keyboard.press("i");
  await expect(onScreen(page)).toHaveText(TITLES[1]);
  await page.getByRole("button", { name: L.filters }).click();
  const panel = page.getByRole("dialog", { name: L.filters });
  await panel.getByRole("button", { name: L.views.todo, exact: true }).click();
  await panel.getByRole("button", { name: L.views.mine_include, exact: true }).click();
  // The keys decide nothing while the panel is open.
  await page.keyboard.press("e");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(onScreen(page)).toHaveText(TITLES[0]);
  await expect(page.locator("aside ol li")).toHaveCount(1);
  expect(await decisionOf(page.request, s.rid, s.ids[0])).toBe("include");
});

test("a round button opens its tool, another takes its place, a second press closes it", async ({ page }) => {
  const tools = page.getByRole("group", { name: L.tools });
  const panel = page.locator("#screening-tools");
  await expect(panel).toBeHidden();
  await tools.getByRole("button", { name: L.shortcuts }).click();
  await expect(panel.getByText(L.shortcutList)).toBeVisible();
  await tools.getByRole("button", { name: L.ai, exact: true }).click();
  await expect(panel.getByText(L.shortcutList)).toBeHidden();
  await expect(panel.getByRole("button", { name: L.runAi })).toBeVisible();
  await tools.getByRole("button", { name: L.ai, exact: true }).click();
  await expect(panel).toBeHidden();
});
