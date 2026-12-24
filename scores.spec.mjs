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
  const dialog = page.getByRole("dialog");
  if (await page.getByText("Match details", { exact: true }).count()) {
    const before = page.url();
    await page.getByText("Match details", { exact: true }).first().click();
    await expect(page.locator(".liveCentre")).toContainText("Checked", {
      timeout: 30000,
    });
    await expect(page).toHaveURL(/#live\?match=/);
    await page.goBack();
    await expect(page).toHaveURL(before);
  }
  await page.getByRole("link", { name: "Match history", exact: true }).click();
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
  const url = page.url();
  await page.getByText("Full scorecard", { exact: true }).first().click();
  await expect(dialog.locator("table").first()).toContainText("Virat Kohli", {
    timeout: 30000,
  });
  await page.screenshot({ path: "target/scorecard.png" });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await dialog.getByText("SA · 169/8").click();
  await expect(dialog).toContainText("Quinton de Kock");
  await dialog.getByText("Partnerships", { exact: true }).click();
  await expect(dialog).toContainText("Partner");
  await dialog.getByText("Overs", { exact: true }).click();
  await expect(dialog.locator("tbody tr")).toHaveCount(20);
  await page.getByLabel("Close scorecard").click();
  expect(page.url()).toBe(url);
  expect(page.context().pages()).toHaveLength(1);
  await expect(page.getByLabel("Search matches")).toHaveValue("India");
  await expect(page.locator('a[href^="http"]')).toHaveCount(0);
});
