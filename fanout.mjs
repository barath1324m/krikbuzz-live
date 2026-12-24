import WebSocket from "ws";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8080";
const timeout = setTimeout(() => {
  throw Error("Fan-out timed out");
}, 60000);
async function clock() {
  const start = Date.now();
  const r = await fetch(base + "/api/ready", { cache: "no-store" });
  assert.ok(r.ok);
  const { seq, serverTime } = await r.json();
  return { seq, min: serverTime - Date.now(), max: serverTime - start };
}
const samples = [];
for (let i = 0; i < 6; i++) samples.push(await clock());
const offset = Math.max(...samples.map((s) => s.min)),
  upper = Math.min(...samples.map((s) => s.max));
assert.ok(offset <= upper, "unstable clocks");
const since = samples.at(-1).seq - 4;
let ready = 0,
  cutoff,
  commentary = 0;
const times = [];
await Promise.all(
  Array.from(
    { length: 50 },
    () =>
      new Promise((resolve, reject) => {
        const s = new WebSocket(
          base.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + since,
        );
        let last = since,
          done = false;
        s.on("error", reject);
        s.on("close", () => {
          if (!done) reject(Error("Disconnected at " + last));
        });
        s.on("message", (raw) => {
          const b = JSON.parse(raw);
          if (b.type === "commentary") commentary++;
          if (b.type !== "ball" || done) return;
          assert.equal(b.seq, ++last);
          if (last === since + 4 && ++ready === 50)
            clock().then((v) => {
              cutoff = v.seq + 1;
            });
          if (last > cutoff) {
            times.push(Date.now() - b.stamp);
            if (last === cutoff + 8) {
              done = true;
              s.close();
              resolve();
            }
          }
        });
      }),
  ),
);
clearTimeout(timeout);
assert.equal(times.length, 400);
const worst = Math.max(...times);
console.log({
  ready,
  deliveries: times.length,
  commentary,
  first: cutoff + 1,
  last: cutoff + 8,
  rawMax: worst,
  lowerMs: worst + offset,
  upperMs: worst + upper,
});
assert.ok(worst + upper < 1000);
