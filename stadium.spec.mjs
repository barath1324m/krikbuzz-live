import { test, expect } from "@playwright/test";
test.use({ channel: "msedge", viewport: { width: 375, height: 850 } });
test("stadium controls, replay, download, network recovery and accessibility", async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto((process.env.BASE || "http://localhost:8181") + "/#demo");
  const score = page.locator("[data-seq]");
  await expect(score).toBeVisible({ timeout: 30000 });
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await expect(page.getByText(/Wagon wheel/).first()).toBeVisible({
    timeout: 10000,
  });
  await expect.poll(() => page.locator("[data-ball]").count(), {timeout: 26000}).toBeGreaterThan(7);
  await page.screenshot({ path: "target/stadium-mobile.png" });
  for (const lang of ["ta", "hi", "te", "kn", "en"])
    await page.getByLabel("Commentary language").selectOption(lang);
  await btn("Replay").click();
  await btn("Previous").click();
  const seq = Number(await score.getAttribute("data-seq"));
  await btn("Next").click();
  await expect(score).toHaveAttribute("data-seq", String(seq + 1));
  await btn("Play").click();
  await page.waitForTimeout(1500);
  await btn("Return live").click();
  const download = page.waitForEvent("download");
  await btn("Download share card").click();
  expect((await download).suggestedFilename()).toMatch(/krikbuzz-.*png/);
  for (const detail of [
    "Win trend",
    "Wagon wheel",
    "Stadium effects",
    "Live reliability",
  ])
    await page.locator("summary").filter({ hasText: detail }).click();
  await page.getByLabel("Batter 1").selectOption("2");
  await page.getByLabel("Show shots for").selectOption({ index: 1 });
  await btn("Motion").click();
  await btn("Crowd sound").click();
  await btn("Crowd sound").click();
  await btn("Listen").click();
  await btn("Listen").click();
  for (const width of [320, 390, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await btn("Disconnect for 7 seconds").click();
  await expect(page.locator(".mini")).toContainText("Simulated");
  await expect(page.getByText(/Recovered [1-9]/)).toBeVisible({
    timeout: 18000,
  });
  await expect(page.locator(".mini")).toContainText("Live");
  expect(errors).toEqual([]);
});
