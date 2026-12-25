import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("live innings show batter, bowler and pending players", async ({
  page,
}) => {
  const game = {
    id: 10,
    title: "Test fixture",
    series: "Test",
    date: "2026-12-21",
    teams: [{ name: "North", score: "42/1" }, { name: "South" }],
    card: "league-10/match-10",
  };
  const card = {
    checked: Date.now(),
    recent: [
      {
        id: 1,
        innings: 1,
        over: "4.6",
        batter: "A Rao",
        bowler: "S Roy",
        runs: 4,
      },
    ],
    squads: [],
    innings: [
      {
        team: "North",
        short: "NOR",
        number: 1,
        runs: 42,
        wickets: 1,
        balls: 30,
        perOver: 6,
        overs: 5,
        bat: [
          ["A Rao", 21, 18, 3, 0, 116.7, "Not out", 1, false, "yes"],
          ["B Ray", 10, 8, 1, 0, 125, "Not out", 2, false, "yes"],
          ["R Kumar", 11, 4, 1, 1, 275, "Caught", null, true, "yes"],
          ["P Das", null, null, null, null, null, "DNB", null, false, "DNB"],
        ],
        bowl: [["S Roy", 2, 0, 11, 1, 5.5, 1]],
        falls: [["R Kumar", 20, 1, 2.1]],
        oversLog: [],
      },
    ],
  };
  await page.route("**/api/scores", (r) => r.fulfill({ status: 503 }));
  await page.route("**/api/cricket/live", (r) =>
    r.fulfill({
      json: {
        matches: [
          {
            ...game,
            id: 9,
            teams: [{ name: "East", score: "15/0" }, { name: "West" }],
            card: "league-10/match-9",
          },
          game,
        ],
        checked: Date.now(),
      },
    }),
  );
  await page.route("**/api/cricket/history", (r) =>
    r.fulfill({ json: { matches: [] } }),
  );
  await page.route("**/api/cricket/card/**", (r) => r.fulfill({ json: card }));
  await page.goto(process.env.BASE || "http://localhost:8181");
  await page
    .locator(".fixture")
    .filter({ hasText: "North" })
    .getByText("North", { exact: true })
    .click();
  await expect(page).toHaveURL(/#live\?match=10$/);
  const d = page.locator(".liveCentre");
  await expect(d.locator("#matchTitle")).toContainText("North vs South");
  await expect(d.locator(".pitch")).toContainText("42/1");
  await expect(d.locator(".pitch .dots b")).toHaveText("4");
  await expect(d.locator(".pitch .pair > div")).toHaveText([
    "A Rao* 21 (18)",
    "B Ray 10 (8)",
  ]);
  await expect(d.locator(".arena h2")).toContainText([
    "Ask the match",
    "Ball by ball",
    "Predictions",
    "Fan chat",
  ]);
  await page.setViewportSize({ width: 375, height: 850 });
  await expect(d.locator(".pitch .pair")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await d.getByRole("button", { name: "Overview", exact: true }).click();
  for (const label of [
    "A Rao *",
    "S Roy *",
    "Yet to bat",
    "P Das",
    "Last wicket",
    "8.40",
  ])
    await expect(d).toContainText(label);
});
