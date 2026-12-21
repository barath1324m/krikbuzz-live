import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("demo replay, scorecard, chat, picks, scope and offline reload", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  page.on("pageerror", (e) => console.log(e.message));
  page.on("requestfailed", (r) => console.log(r.url(), r.failure()));
  const base = process.env.BASE || "http://localhost:8181";
  await page.goto(base + "/#demo");
  const score = page.locator("[data-seq]");
  await expect(score).toBeVisible({ timeout: 15000 });
  for (const width of [1366, 375, 320]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page
        .locator("body")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
  }
  await page
    .getByLabel("Question", { exact: true })
    .fill("How many wickets did England lose?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText(/can't answer/)).toBeVisible();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const d = page.getByRole("dialog", { name: "Account" });
  await d.getByText("Create account").click();
  await d.getByPlaceholder("Display name").fill("Demo fan");
  await d.getByPlaceholder("Email").fill(Date.now() + "@example.org");
  await d
    .getByPlaceholder("Password (8+ characters)")
    .fill("ExamplePassword99");
  await d.getByText("Continue").click();
  await page.getByRole("button", { name: "6-10", exact: true }).click();
  await expect(page.getByText(/Your pick/)).toBeVisible();
  await page.getByLabel("Message", { exact: true }).fill("Go team!");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("log")).toContainText("Go team!");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const seq = Number(await score.getAttribute("data-seq"));
  await context.setOffline(true);
  await page.reload();
  await expect(score).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(5500);
  await context.setOffline(false);
  await expect
    .poll(async () => Number(await score.getAttribute("data-seq")), {
      timeout: 15000,
    })
    .toBeGreaterThan(seq + 1);
  const seen = await page
    .locator("[data-ball]")
    .evaluateAll((rows) => rows.map((r) => Number(r.dataset.ball)));
  expect(seen).toContain(seq);
  expect(seen).toContain(seq + 1);
  expect(seen).toContain(seq + 2);
  expect(seen.every((n, i) => n === seen[0] - i)).toBeTruthy();
});
