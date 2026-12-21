import WebSocket from "ws";
import assert from "node:assert/strict";
const url = process.env.BASE || "http://localhost:8080",
  path = "/api/matches/demo";
async function api(p, body, token = "", status = 200) {
  const r = await fetch(url + p, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, status, p + " " + r.status);
  return status === 200 ? r.json() : null;
}
assert.equal((await api("/api/health")).status, "ok");
const fan = {
  name: "Test",
  email: Date.now() + "@example.org",
  password: "testing89",
  role: "admin",
};
assert.equal((await api("/api/auth/signup", fan)).user.role, "fan");
const { token } = await api("/api/auth/login", fan);
await api(path + "/simulate", {}, token, 403);
const latest = async () => (await api("/api/matches")).matches[0].score;
let m = await latest();
while (m.over === 20 || m.ended || m.legal % 6 === 5) {
  await new Promise((r) => setTimeout(r, 700));
  m = await latest();
}
const pick = { innings: m.innings, over: m.over + 1, bucket: "6-10" };
await api(path + "/predictions", pick, token);
await api(path + "/predictions", pick, token, 409);
await api(path + "/chat", { text: "you idiot" }, token, 422);
for (let i = 0; i < 6; i++)
  await api(path + "/chat", { text: "Go India!" }, token, i === 5 ? 429 : 200);
assert.ok(
  (
    await api(path + "/ask", { question: "Who is the top scorer?" })
  ).answer.includes("runs"),
);
const s = (await latest()).seq;
const since = Math.max(0, s - 4);
assert.equal(
  (await api(path + "/balls?since=" + since)).balls[0].seq,
  since + 1,
);
let max = 0;
const timeout = setTimeout(() => {
  throw Error("socket timeout");
}, 20000);
await Promise.all(
  Array.from(
    { length: 50 },
    () =>
      new Promise((resolve, reject) => {
        let last = since;
        const ws = new WebSocket(
          url.replace("http", "ws") + "/ws?matchId=demo&since=" + last,
        );
        ws.on("error", reject);
        ws.on("message", (raw) => {
          const b = JSON.parse(raw);
          if (b.type !== "ball") return;
          assert.equal(b.seq, ++last);
          if (b.seq > s) max = Math.max(max, Date.now() - b.stamp);
          if (last === s + 4) {
            ws.close();
            resolve();
          }
        });
      }),
  ),
);
clearTimeout(timeout);
console.log(
  "50 clients, ordered replay + four deliveries, maximum latency",
  max,
  "ms",
);
assert.ok(max < 1000);
assert.ok(Array.isArray((await api(path + "/leaderboard")).leaderboard));
assert.match(
  (await api(path + "/ask", { question: "How many wickets did England lose?" }))
    .answer,
  /can.t answer/,
);
await api("/api/auth/logout", {}, token);
await api(path + "/chat", { text: "Signed out" }, token, 401);
