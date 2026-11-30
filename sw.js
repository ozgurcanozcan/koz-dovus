// Ana ekrana kurulabilmesi için. Önbellek tutmaz: oyun her açılışta en güncel sürümü yükler.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
