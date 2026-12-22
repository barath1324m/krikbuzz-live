self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open("krik-v1");
      const page = await fetch("/", { cache: "reload" });
      const html = await page.clone().text();
      await c.addAll([
        "/ground.png",
        "/manifest.webmanifest",
        "/ball.svg",
        ...Array.from(
          html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g),
          (m) => m[1],
        ),
      ]);
      await c.put("/", page);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("push", (e) =>
  e.waitUntil(
    self.registration.showNotification("Wicket! India vs Australia", {
      body: e.data.text(),
      icon: "/ball.svg",
    }),
  ),
);
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/#demo"));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== location.origin ||
    !/^\/(assets\/|crests\/|ipl\/|cards\/|calendar.json|ground.png|ball.svg|manifest.webmanifest|$)/.test(
      u.pathname,
    )
  )
    return;
  e.respondWith(
    caches.open("krik-v1").then(async (c) => {
      const cached = await c.match(e.request, { ignoreVary: true });
      if (cached && u.pathname.startsWith("/assets/")) return cached;
      try {
        const r = await fetch(e.request);
        if (r.ok) await c.put(e.request, r.clone());
        return r;
      } catch {
        return cached || Response.error();
      }
    }),
  );
});
