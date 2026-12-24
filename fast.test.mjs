import test from "node:test";
import assert from "node:assert/strict";
import { combine, sameGame } from "./fast.mjs";
import api from "./api/deliveries.js";
const date = "2026-12-24T08:15:00Z";
const match = {
  start: date,
  teams: [{ name: "North" }, { name: "South" }],
  innings: [{ team: "North", number: 1, runs: 40, balls: 29, wickets: 1 }],
};
const feed = {
  date,
  teams: ["South", "North"],
  innings: [
    { team: "North", number: 1, runs: 44, balls: 30, wickets: 1, perOver: 6 },
  ],
  balls: [{ team: "North", innings: 1, legal: 30, score: 44, wickets: 1 }],
};
test("matches both teams regardless of order and checks start time", () => {
  assert.ok(sameGame(match, feed));
  assert.ok(!sameGame(match, { ...feed, date: "2026-12-25T08:15Z" }));
  assert.ok(!sameGame(match, { ...feed, teams: ["South", "West"] }));
});
test("rollover and conflicting older score", () => {
  const updated = combine(match, feed);
  assert.equal(updated.innings[0].overs, "5.0");
  assert.equal(updated.fastBalls.length, 1);
  assert.equal(
    combine(updated, { ...feed, innings: [{ ...feed.innings[0], balls: 29 }] }),
    updated,
  );
  assert.equal(
    combine(match, { ...feed, balls: [{ ...feed.balls[0], score: 40 }] })
      .fastBalls[0].score,
    null,
  );
});
test("a wide remains a distinct delivery and commentary prose is excluded", () => {
  const ball = {
    id: "1",
    sequence: 1,
    team: { id: 1 },
    over: { actual: 1.1 },
    innings: { number: 1, balls: 7, runs: 8, wickets: 0 },
    scoreValue: 1,
    batsman: { athlete: { name: "A" } },
    bowler: { athlete: { name: "B" } },
    text: "excluded",
  };
  const c = {
    id: "9",
    competitors: [
      { id: 1, team: { displayName: "North" } },
      { id: 2, team: { displayName: "South" } },
    ],
    status: { type: { state: "in" } },
    commentaries: {
      a: ball,
      b: {
        ...ball,
        id: "2",
        sequence: 2,
        over: { wide: 1, actual: 1.2 },
        innings: { ...ball.innings, runs: 9 },
      },
    },
  };
  const out = api.summary({ header: { competitions: [c] } }, "9");
  assert.deepEqual(
    out.balls.map((b) => b.legal),
    [7, 7],
  );
  assert.equal(out.balls[0].extra, "wide");
  assert.ok(!JSON.stringify(out).includes("excluded"));
});
