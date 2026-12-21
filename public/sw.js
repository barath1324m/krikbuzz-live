self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(u.origin!==location.origin||!/^\/(assets\/|ground.png|ball.svg|manifest.webmanifest|$)/.test(u.pathname))return
 e.respondWith(caches.open('krik-v1').then(async c=>{
  try{const r=await fetch(e.request);if(r.ok)await c.put(e.request,r.clone());return r}
  catch{return await c.match(e.request)||Response.error()}
 }))
})
