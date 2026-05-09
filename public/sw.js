// halviinim-v1 — bump on every release
const CACHE_NAME = "halviinim-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Intentionally no fetch handler — let the browser handle caching so /api/* and /build.json stay fresh.

self.addEventListener("push", (event) => {
  let payload = { title: "הלווינים", body: "", url: "/", tag: "default" };
  try {
    if (event.data) {
      const txt = event.data.text();
      try { payload = { ...payload, ...JSON.parse(txt) }; }
      catch { payload.body = txt; }
    }
  } catch {}
  event.waitUntil(
    self.registration.showNotification(payload.title || "הלווינים", {
      body: payload.body || "",
      icon: "/icon.svg",
      badge: "/icon.svg",
      tag: payload.tag || "default",
      dir: "rtl",
      lang: "he",
      data: { url: payload.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if ("focus" in c) { try { await c.focus(); } catch {} }
      try { c.postMessage({ type: "open-url", url: target }); } catch {}
      return;
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
