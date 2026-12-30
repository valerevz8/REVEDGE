// Shows what HALVER sends and opens the right page. It stores nothing and never touches how pages load.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let note = {};
  try { note = event.data.json(); } catch { /* shown with the name alone */ }
  event.waitUntil(self.registration.showNotification(note.title || "HALVER", { body: note.body || "", tag: note.tag, renotify: Boolean(note.tag), icon: "/icon-192.png", badge: "/badge-96.png", data: { url: note.url || "/" } }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const page of open) { try { await page.focus(); await page.navigate(url.href); return; } catch { /* try the next one */ } }
    await self.clients.openWindow(url.href);
  })());
});
