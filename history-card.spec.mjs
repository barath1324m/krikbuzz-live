import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("History shows individual player scores for both innings", async ({
  page,
}) => {
  test.setTimeout(70000);
  if (!process.env.LIVE_HISTORY) {
    const card = {
      id: "3ea967bb-e850-4e54-a8c7-8cd654e3af1d",
      source: "CricketData",
      date: "2026-12-21",
      finished: true,
      format: "T20",
      status: "Thailand won by 20 runs",
      series: "Thailand vs Philippines, Final",
      teams: [{ name: "Thailand" }, { name: "Philippines" }],
    };
    await page.route(/\/api\/(scores|cricket\/history)$/, (route) =>
      route.fulfill({
        json: { source: "CricketData", checked: Date.now(), matches: [card] },
      }),
    );
  }
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto((process.env.BASE || "http://localhost:8181") + "/#history");
  const game = page
    .locator(".fixture")
    .filter({ hasText: "Thailand vs Philippines, Final" })
    .first();
  await game
    .getByRole("button", { name: "Full scorecard" })
    .click({ timeout: 25000 });
  const dialog = page.locator("dialog.scoreSheet");
  await expect(
    dialog.getByRole("row").filter({ hasText: "Akshaykumar Yadav" }).first(),
  ).toContainText("Tuffin");
  await expect(dialog.getByText("Bowling", { exact: true })).toBeVisible();
  await expect(
    dialog.getByText("Fall of wickets", { exact: true }),
  ).toBeVisible();
  await dialog.locator(".innings button").nth(1).click();
  const batter = dialog
    .getByRole("row")
    .filter({ hasText: "Daniel Smith" })
    .first();
  await expect(batter.getByRole("cell").nth(1)).toHaveText("54");
  await expect(batter.getByRole("cell").nth(2)).toHaveText("43");
  expect(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBeTruthy();
  await dialog.getByRole("button", { name: "Partnerships" }).click();
  await expect(dialog.getByText("Partner", { exact: true })).toBeVisible();
});
