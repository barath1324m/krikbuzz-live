import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("real match centre and fan features", async ({ page }) => {
  test.setTimeout(120000);
  const base = process.env.BASE || "http://localhost:8181";
  await page.goto(base + "/#demo");
  await expect(
    page.getByRole("heading", { name: "India vs Australia" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Match history", exact: true }).click();
  await page.getByLabel("Results through").fill("2024-06-29");
  const game = page
    .locator(".fixture")
    .filter({ hasText: "India won by 7 runs" })
    .first();
  await game.getByText("Full scorecard").click({ timeout: 40000 });
  const d = page.locator("dialog.scoreSheet");
  await expect(d.getByText("Scorecard", { exact: true })).toBeVisible({
    timeout: 35000,
  });
  await d.getByText("Overview").click();
  await expect(d).toContainText("Virat Kohli");
  await d.getByText("SA · 169/8").click();
  await d.getByText("Commentary").click();
  await expect(d.locator(".delivery").first()).toContainText("Pandya");
  await d.getByText("Squads").click();
  await expect(d).toContainText("Rohit Sharma");
  await d.getByText("Graphs").click();
  await expect(d.locator(".bars span")).toHaveCount(20);
  await d.getByText("Ask the match").click();
  await d.getByText("Who is the top scorer?").click();
  await expect(d).toContainText("Klaasen");
  await d.getByText("Predictions", { exact: true }).click();
  await expect(d).toContainText("No upcoming over", { timeout: 15000 });
  await d.getByText("Fan chat", { exact: true }).click();
  await expect(d.getByRole("log")).toBeVisible();
  await d.getByRole("button", { name: "Sign in", exact: true }).click();
  const auth = page.getByRole("dialog", { name: "Account" });
  await auth.getByText("Create account").click();
  await auth.getByPlaceholder("Display name").fill("Fan");
  await auth
    .getByPlaceholder("Email")
    .fill("krik" + Date.now() + "@example.org");
  await auth
    .getByPlaceholder("Password (8+ characters)")
    .fill("SamplePassword01");
  await auth.getByText("Continue").click();
  await expect(d.getByPlaceholder("Send a message")).toBeEnabled({
    timeout: 10000,
  });
  await d.getByPlaceholder("Send a message").fill("What a final!");
  await d.getByRole("button", { name: "Send", exact: true }).click();
  await expect(d.getByRole("log")).toContainText("What a final!");
  await d.getByText("Overview").click();
  for (const width of [1366, 375, 320]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await d.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await page.screenshot({ path: "target/centre" + width + ".png" });
  }
});
