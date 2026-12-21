const push = require("web-push");
const { VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE } = process.env;
push.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
const { rows, message } = JSON.parse(require("fs").readFileSync(0, "utf8"));
async function worker() {
  while (rows.length) {
    const sub = JSON.parse(rows.pop());
    try {
      await push.sendNotification(sub, message, { TTL: 60, timeout: 8000 });
    } catch (e) {
      if ([404, 410].includes(e.statusCode))
        console.log(
          require("crypto")
            .createHash("sha256")
            .update(sub.endpoint)
            .digest("hex"),
        );
      else console.error("Push failed", e.statusCode);
    }
  }
}
Promise.all(Array.from({ length: 8 }, worker));
