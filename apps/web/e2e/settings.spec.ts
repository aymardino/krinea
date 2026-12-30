import { expect, test } from "@playwright/test";
import fr from "../messages/fr.json";
import { seed } from "./helpers";

test("an empty model field names the default model of the provider chosen", async ({ page }) => {
  const { rid } = await seed(page);
  await page.goto(`/fr/app/reviews/${rid}/settings`);
  const ai = page.locator("#ai");
  await expect(ai.getByPlaceholder(/^gemini-.+ \(par défaut\)$/)).toHaveCount(2);
  await ai.getByRole("combobox").click();
  await page.getByRole("option", { name: /Claude/ }).click();
  await expect(ai.getByPlaceholder(/^claude-haiku-.+ \(par défaut\)$/)).toBeVisible();
  await expect(ai.getByPlaceholder(/^claude-sonnet-.+ \(par défaut\)$/)).toBeVisible();
  await expect(ai.getByText(fr.review.settings.aiModelScreening)).toBeVisible();
  if (process.env.SHOT) await ai.screenshot({ path: process.env.SHOT });
});
