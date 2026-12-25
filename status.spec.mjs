import { test, expect } from "@playwright/test";
import feed from "./src/main/resources/fixtures.cjs";
test.use({channel:"msedge"});

test("final result overrides live state",()=>{
  for(const statusText of ["Match Over","India won by 7 runs","Match drawn","Match abandoned"]){
    expect(feed.matchStatus({state:"LIVE",statusText}).finished).toBe(true);
  }
  expect(feed.matchStatus({state:"LIVE",statusText:"India won the toss"}).finished).toBe(false);
  expect(feed.matchStatus({state:"POST"}).finished).toBe(true);
  expect(feed.matchStatus({state:"LIVE",status:"Not covered Live"}).coverage).toBe("unavailable");
});

test("refresh changes a live match to match over",async({page})=>{
  let ended=false;
  await page.route("**/api/scores",route=>route.fulfill({status:503}));
  await page.route("**/api/cricket/history",route=>route.fulfill({json:{matches:[]}}));
  await page.route("**/api/cricket/live",route=>route.fulfill({json:{
    checked:Date.now(), matches:[{id:1,teams:[{name:"India"},{name:"Australia"}],...feed.matchStatus({state:"LIVE",statusText:ended?"Match Over":"India need 8 runs"})}]
  }}));
  await page.goto(process.env.BASE||"http://localhost:8181");
  await expect(page.locator(".meta span")).toHaveText("● LIVE");
  ended=true;
  await page.getByLabel("Refresh scores").click();
  await expect(page.locator(".meta span")).toHaveText("MATCH OVER");
  await expect(page.getByText("Full scorecard")).toBeVisible();
});
