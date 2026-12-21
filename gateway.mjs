import { createClient } from "redis";
import { WebSocketServer, WebSocket } from "ws";
const base = process.env.UPSTREAM || "http://app:8080";
const redis = createClient({
  url: process.env.REDIS_URL || "redis://redis:6379",
  disableOfflineQueue: true,
});
redis.on("error", (e) => console.error(e.message));
await redis.connect();
const channel = "krikbuzz.demo";
async function get(path) {
  const r = await fetch(base + path, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Error("Replay unavailable");
  return r.json();
}
if (process.env.PUBLISHER === "yes") {
  // Only one bridge connects to the ordered writer. Subscribers replay on gaps.
  async function bridge() {
    try {
      const seq = (await get("/api/matches")).matches[0].score.seq;
      const ws = new WebSocket(
        base.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + seq,
      );
      ws.on("message", (data) =>
        redis.publish(channel, data.toString()).catch(() => ws.terminate()),
      );
      ws.on("error", () => ws.terminate());
      ws.on("close", () => setTimeout(bridge, 500));
    } catch {
      setTimeout(bridge, 1000);
    }
  }
  bridge();
} else {
  const server = new WebSocketServer({
    port: Number(process.env.PORT || 8090),
    path: "/ws",
    maxPayload: 1024,
  });
  const fans = new Set();
  let last = Date.now();
  await redis.subscribe(channel, (raw) => {
    const event = JSON.parse(raw);
    if (event.type === "ball") last = Date.now();
    for (const fan of fans) fan(event, raw);
  });
  setInterval(() => {
    if (Date.now() - last > 9000)
      for (const ws of server.clients) ws.terminate();
  }, 3000);
  server.on("connection", async (ws, req) => {
    const q = new URL(req.url, "http://localhost").searchParams;
    let seq = Number(q.get("since") || 0);
    if (!Number.isSafeInteger(seq) || seq < 0 || q.get("matchId") !== "demo")
      return ws.close(1008);
    let pending = [];
    function send(b, raw) {
      if (ws.readyState !== 1) return;
      if (ws.bufferedAmount > 1048576) return ws.terminate();
      if (b.type === "ball") {
        if (b.seq <= seq) return;
        if (b.seq !== seq + 1) return ws.terminate();
        seq = b.seq;
      }
      ws.send(raw);
    }
    function live(b, raw) {
      if (!pending) return send(b, raw);
      if (pending.length >= 512) return ws.terminate();
      pending.push([b, raw]);
    }
    fans.add(live);
    ws.on("close", () => fans.delete(live));
    ws.on("error", () => ws.terminate());
    try {
      const { balls } = await get("/api/matches/demo/balls?since=" + seq);
      for (const b of balls) send(b, JSON.stringify(b));
      for (const pair of pending) send(...pair);
      pending = null;
    } catch {
      ws.terminate();
    }
  });
}
