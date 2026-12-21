import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("home, menu, saved games and video recaps", async ({ page }) => {
  test.setTimeout(100000);
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto(process.env.BASE || "http://localhost:8181", {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator(".fixture").first()).toBeVisible({
    timeout: 35000,
  });
  await expect(page.locator(".spotTeam").first()).toBeVisible();
  await page
    .waitForSelector(".stars .portrait", { timeout: 20000 })
    .catch(() => {});
  await page.waitForTimeout(1300);
  console.log(
    "Loaded images",
    await page
      .locator(".spotlight img")
      .evaluateAll((a) => a.map((x) => x.naturalWidth)),
  );
  for (const width of [1366, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: "target/home" + width + ".png" });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  const card = page.locator(".fixture").first();
  await card.locator(".saveMatch").click();
  await card.getByText("Score recap", { exact: true }).click();
  await expect(card.locator("video")).toBeVisible();
  await expect
    .poll(() => card.locator("video").evaluate((el) => el.videoWidth))
    .toBe(960);
  await card.getByLabel("Pause recap").click();
  await page.getByLabel("Open menu").click();
  await page.getByRole("dialog").getByText("Saved", { exact: true }).click();
  await expect(page.locator(".fixture")).toHaveCount(1);
  await page.locator(".fixture .saveMatch").click();
  await expect(page.locator(".fixture")).toHaveCount(0);
});
