import { test, expect } from "@playwright/test";
test.use({ channel: "msedge", viewport: { width: 375, height: 840 } });
const base = process.env.BASE || "http://localhost:8181";
test("Upcoming schedule uses IST and exports a calendar event", async ({
  page,
}) => {
  await page.goto(base + "/#schedule");
  const game = page
    .locator(".fixture")
    .filter({ hasText: "Add to calendar" })
    .first();
  await expect(game).toContainText("IST", { timeout: 20000 });
  await expect(game).toContainText("UPCOMING");
  const download = page.waitForEvent("download");
  await game.getByRole("button", { name: "Add to calendar" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.ics$/);
  await page.getByLabel("Fixture date").fill("2099-01-02");
  await expect(page.locator(".fixture")).toHaveCount(0);
});
test("IPL final has a real scorecard, stadium, replay, Q&A and chat", async ({
  page,
}) => {
  test.setTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/#ipl");
  await expect(page.locator(".fixture")).toHaveCount(74, { timeout: 20000 });
  await page
    .locator(".fixture")
    .first()
    .getByRole("button", { name: "Full scorecard" })
    .click();
  const sheet = page.locator("dialog.scoreSheet");
  const btn = (name) => sheet.getByRole("button", { name, exact: true });
  await expect(sheet).toContainText("V Kohli");
  await btn("Stadium").click();
  await expect(sheet).toContainText("Ball replay");
  await sheet.getByLabel("Score language").selectOption("ta");
  await expect(sheet.locator(".pitch")).toContainText("ரன்கள்");
  await btn("Play").click();
  await expect(btn("Pause")).toBeVisible();
  await btn("Latest").click();
  await expect(sheet.getByLabel("Player 1")).toBeVisible();
  expect(
    await sheet.evaluate((s) => s.scrollWidth <= s.clientWidth),
  ).toBeTruthy();
  await btn("Fan chat").click();
  await expect(sheet).toContainText("Start the conversation");
  await btn("Ask the match").click();
  await expect(sheet).toContainText("Ask");
  await btn("Commentary").click();
  expect(await sheet.locator(".delivery").count()).toBeGreaterThan(90);
  expect(errors).toEqual([]);
});
