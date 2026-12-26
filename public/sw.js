// The Learning Vault, service worker.
//
// Dokumenty stron: najpierw sieć, kopia dopiero bez internetu.
// Pliki z /_next/static: mają skrót treści w nazwie i nigdy się nie zmieniają,
// więc idą prosto z kopii. Tak samo obrazy z /art i ryciny z /prints, dlatego
// podmieniony obraz musi dostać nową nazwę. Mają osobne schowki, żeby nie wypychały
// plików aplikacji. Firebase i /api przechodzą bez naszego udziału.

const VERSION = "v3";
const SHELL = `tlv-shell-${VERSION}`;
const ART = `tlv-art-${VERSION}`;
const PRINTS = `tlv-prints-${VERSION}`;
const LIMITS = { [SHELL]: 160, [ART]: 40, [PRINTS]: 60 };

// Strony, które mają działać w metrze nawet wtedy, gdy nikt ich dziś nie otwierał.
const OFFLINE_PAGES = ["/", "/study", "/study/session/new", "/errors/quiz"];

async function trim(name) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  await Promise.all(
    keys.slice(0, Math.max(0, keys.length - LIMITS[name])).map((k) => cache.delete(k))
  );
}

async function store(name, request, response) {
  const cache = await caches.open(name);
  await cache.put(request, response);
  await trim(name);
}

/** Zapisuje stronę razem z plikami, które wymienia w HTML-u. */
async function precache(path) {
  const response = await fetch(path, { credentials: "same-origin" });
  if (!response.ok) return;
  const cache = await caches.open(SHELL);
  const html = await response.clone().text();
  await cache.put(path, response);
  const files = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || []);
  await Promise.all(
    [...files].map(async (file) => {
      if (!(await cache.match(file))) await cache.add(file).catch(() => {});
    })
  );
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // Nieudane pobranie jednej strony nie może zablokować instalacji.
  event.waitUntil(Promise.allSettled(OFFLINE_PAGES.map(precache)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !(k in LIMITS)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

async function fromCacheFirst(name, request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (fresh.ok) store(name, request, fresh.clone()).catch(() => {});
  return fresh;
}

async function fromNetworkFirst(event) {
  const { request } = event;
  // Każda strona jest jednym dokumentem dla wszystkich parametrów w adresie
  // (czyta je przeglądarka), więc kopię trzymamy pod samą ścieżką.
  const page = request.mode === "navigate";
  const key = page ? new URL(request.url).pathname : request;
  try {
    const fresh = await fetch(request);
    if (fresh.status === 200 && fresh.type === "basic") {
      event.waitUntil(store(SHELL, key, fresh.clone()).catch(() => {}));
    }
    return fresh;
  } catch {
    const cached = (await caches.match(key)) || (page && (await caches.match("/")));
    return (
      cached ||
      new Response("Brak internetu", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      })
    );
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(fromCacheFirst(SHELL, request));
  } else if (url.pathname.startsWith("/art/")) {
    event.respondWith(fromCacheFirst(ART, request));
  } else if (url.pathname.startsWith("/prints/")) {
    event.respondWith(fromCacheFirst(PRINTS, request));
  } else {
    event.respondWith(fromNetworkFirst(event));
  }
});
