import { test, expect } from "@playwright/test";
test.use({ channel: "msedge", viewport: { width: 375, height: 850 } });
const base = process.env.BASE || "http://localhost:8181";
test("fan preferences, accessible views, immersive demo and pinned score", async ({
  page,
}) => {
  test.setTimeout(45000);
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/#profile");
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await btn("Chennai Super Kings").click();
  await page.getByRole("combobox", { name: /Commentary/ }).selectOption("ta");
  await page.getByLabel("Player name").fill("V Kohli");
  await btn("Add").click();
  await btn("Light mode").click();
  await page.getByLabel("Reduce motion").check();
  await btn("Install app").click();
  await page.reload();
  await expect(page.locator(".fanHero")).toContainText("Chennai Super Kings");
  await expect(page.locator("body")).toHaveClass(/daylight/);
  await expect(page.locator(".fanGrid")).toContainText("V Kohli");
  await page.screenshot({ path: "target/new-profile.png" });
  await page.keyboard.press("d");
  await expect(page.locator("[data-seq]")).toBeVisible({ timeout: 25000 });
  await expect(page.getByLabel("Commentary language")).toHaveValue("ta");
  await btn("Pin score").click();
  await btn("Match Day").click();
  await expect(page.locator(".immersive")).toBeVisible();
  await expect(page.getByLabel("Share on WhatsApp")).toHaveAttribute(
    "href",
    /wa.me/,
  );
  await page.screenshot({ path: "target/new-day.png" });
  await btn("Exit Match Day").click();
  await page.keyboard.press("s");
  await expect(page.locator(".scorePin")).toContainText(/demo/i);
  await btn("Unpin score").click();
  await expect(page.locator(".scorePin")).toHaveCount(0);
  await btn("Open match assistant").click();
  await expect(page.getByLabel("Question", { exact: true })).toBeFocused();
  expect(errors).toEqual([]);
});
test("open player, favourite, expand real stadium and restore pinned match", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto(base + "/#ipl");
  await page
    .locator(".fixture")
    .first()
    .getByRole("button", { name: "Full scorecard" })
    .click();
  const sheet = page.locator("dialog.scoreSheet");
  await sheet.locator(".nameButton").first().click();
  await sheet.getByRole("button", { name: "Favourite", exact: true }).click();
  await sheet.getByLabel("Close player").first().click();
  await sheet.getByRole("button", { name: "Stadium", exact: true }).click();
  await sheet.getByLabel("Pin score").click();
  await sheet.getByText("Match Day", { exact: true }).click();
  await expect(page.locator(".immersive")).toBeVisible();
  await page.screenshot({ path: "target/new-real.png" });
  await sheet.getByText("Exit Match Day").click();
  await sheet.getByLabel("Close scorecard").click();
  await page.locator(".scorePin a").click();
  await expect(sheet).toContainText("Gujarat Titans");
  await sheet.getByLabel("Close scorecard").click();
  await page.goto(base + "/#profile");
  await expect(page.locator(".fanFlex").last()).not.toBeEmpty();
});
