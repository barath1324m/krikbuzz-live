import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("live match on phone and desktop", async ({ page, context }) => {
  await page.goto((process.env.BASE || "http://localhost:8181")+"/#demo");
  await expect(page.locator(".score")).toBeVisible();
  for (const width of [1366, 375, 320]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({ path: "target/view" + width + ".png" });
  }
  await page.getByText("Scorecard", { exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(11);
  await page.getByText("Ask the match", { exact: true }).click();
  await page.getByText("Who is the top scorer?").click();
  await expect(page.locator(".stream p")).toContainText("runs");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await expect(page.locator(".score")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".score")).toBeVisible();
});
