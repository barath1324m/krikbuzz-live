import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test.use({ channel: "msedge", viewport: { width: 375, height: 850 } });
const base = process.env.BASE || "http://localhost:8181";
test("mobile team marks and IPL celebrations", async ({ page }, info) => {
  test.setTimeout(75000);
  for (const [route, selector, count] of [
    ["profile", ".clubGrid .crest img", 10],
    ["demo", ".matchNames img", 2],
  ]) {
    await page.goto(base + "/#" + route);
    const marks = page.locator(selector);
    await expect(marks).toHaveCount(count);
    await marks.last().scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        marks.evaluateAll((items) => items.every((i) => i.naturalWidth > 0)),
      )
      .toBe(true);
    await page
      .locator(route === "demo" ? ".pitch" : ".clubGrid")
      .first()
      .screenshot({ path: info.outputPath(route + ".png") });
  }
  await page.goto(base + "/#ipl");
  const deliveries = JSON.parse(
    readFileSync("public/ipl/f95e87e1-a9a1-57ba-8601-9f9ea856b3b8.json"),
  )
    .recent.filter((x) => x.innings === 2)
    .reverse();
  await page
    .locator(".fixture")
    .filter({ hasText: "Qualifier 2" })
    .first()
    .getByRole("button", { name: "Full scorecard" })
    .click();
  const sheet = page.locator("dialog.scoreSheet");
  const button = (name) => sheet.getByRole("button", { name, exact: true });
  await button("Stadium").click();
  const slider = sheet.getByLabel("Replay position");
  for (const type of ["gold", "out", "six", "four"]) {
    if (type === "four") await page.emulateMedia({ reducedMotion: "reduce" });
    const idx = deliveries.findIndex(
      (x, k) =>
        k > 0 &&
        (type === "gold"
          ? x.milestone === 100
          : !x.milestone &&
            (type === "out"
              ? x.wicket
              : x.boundary === (type === "six" ? 6 : 4))),
    );
    expect(idx).toBeGreaterThan(0);
    await slider.evaluate((el, n) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(el, String(n));
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, idx - 1);
    await button("Play").click();
    const effect = sheet.locator(".moment." + type);
    await expect(effect).toBeVisible({ timeout: 4000 });
    await button("Pause").click();
    await expect(sheet.locator(".pitch h2")).toHaveCount(1);
    if (type === "four")
      await expect(effect.locator(".salute")).toHaveCSS(
        "animation-name",
        "none",
      );
    await page.waitForTimeout(320);
    await sheet
      .locator(".pitch")
      .screenshot({ path: info.outputPath(type + ".png") });
  }
});
