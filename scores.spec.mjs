import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("real feed, results, date and team filter", async ({ page }) => {
  test.setTimeout(100000);
  await page.goto(process.env.BASE || "http://localhost:8181");
  await expect(page.locator(".listing > p").first()).toContainText("Checked", {
    timeout: 30000,
  });
  await expect(page.locator(".score")).toHaveCount(0);
  console.log(
    await page
      .locator(".fixture")
      .first()
      .textContent({ timeout: 3000 })
      .catch(() => "No live matches"),
  );
  for (const width of [375, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({ path: "target/live" + width + ".png" });
  }
  await page.getByText("Match history", { exact: true }).click();
  await expect(page.locator(".fixture").first()).toBeVisible({
    timeout: 30000,
  });
  await page.setViewportSize({ width: 375, height: 850 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  const team = await page.locator(".teamLine strong").first().textContent();
  await page.getByLabel("Search matches").fill(team);
  await expect(page.locator(".fixture").first()).toContainText(team);
  await page.getByLabel("Search matches").fill("");
  await page.getByLabel("Results through").fill("2024-06-29");
  await expect(page.locator(".fixture").first()).toContainText("2024", {
    timeout: 30000,
  });
  await page.getByLabel("Search matches").fill("India");
  console.log(await page.locator(".fixture").first().textContent());
  await expect(
    page.locator(".fixture").filter({ hasText: "South Africa" }).first(),
  ).toContainText("India won by 7 runs");
});
