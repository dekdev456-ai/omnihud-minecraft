const CACHE_NAME = "omnihud-v6-1-offline";

const CORE_ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/manifest.webmanifest",
  "/assets/bat-icon.png"
];

const DOWNLOAD_FILES = [
  "/downloads/OmniHUD-PvP-Creative-World.mcworld",
  "/downloads/OmniHUD-Bedrock-AllInOne.mcaddon",
  "/downloads/OmniHUD-ResourcePack.mcpack",
  "/downloads/OmniHUD-BehaviorPack.mcpack",
  "/downloads/Bat-Radar-Weapons-Bedrock.mcaddon",
  "/downloads/OmniHUD-Fabric-26.x-Latest.jar",
  "/downloads/OmniHUD-Fabric-Quilt-1.21.x.jar",
  "/downloads/OmniHUD-Forge-1.21.x.jar",
  "/downloads/OmniHUD-NeoForge-1.21.x.jar",
  "/downloads/OmniHUD-Fabric-Quilt-1.20.x.jar",
  "/downloads/OmniHUD-Forge-1.20.1.jar",
  "/downloads/Bat-Radar-Weapons-Java-26.x-Latest.jar",
  "/downloads/Bat-Radar-Weapons-Java-1.21.x.jar",
  "/downloads/Bat-Radar-Weapons-Java-1.20.x.jar"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CACHE_ALL_PACKS") {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        let done = 0;
        const all = [...CORE_ASSETS, ...DOWNLOAD_FILES];
        for (const url of all) {
          try {
            const res = await fetch(url, { cache: "no-cache" });
            if (res.ok) await cache.put(url, res);
          } catch {
            // continue even if individual fetch fails
          }
          done++;
          const clients = await self.clients.matchAll();
          for (const client of clients) {
            client.postMessage({ type: "OFFLINE_PROGRESS", done, total: all.length });
          }
        }
      })()
    );
  }
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/downloads/")) {
    event.respondWith(
      caches.match(event.request).then(
        (cached) =>
          cached ||
          fetch(event.request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
