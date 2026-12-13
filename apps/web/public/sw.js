// Offline shell. Records are not here: they live in localStorage and IndexedDB.
const CACHE = 'kural-saatchi-v2';
const PAGES = ['/', '/sign', '/verify', '/about', '/flow', '/flow/khata', '/flow/store'];
const FILES = ['/zxing_reader.wasm', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

async function precache() {
  const cache = await caches.open(CACHE);
  const assets = new Set(FILES);
  for (const page of PAGES) {
    const res = await fetch(page, { cache: 'reload' });
    if (!res.ok) throw new Error('could not cache ' + page);
    await cache.put(page, res.clone());
    for (const [url] of (await res.text()).matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g)) assets.add(url);
  }
  // Fonts are only named inside the stylesheets.
  for (const sheet of [...assets].filter((a) => a.endsWith('.css'))) {
    const css = await (await fetch(sheet)).text();
    for (const [, url] of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (!url.startsWith('data:')) assets.add(new URL(url, new URL(sheet, self.location.origin)).pathname);
    }
  }
  await Promise.allSettled([...assets].map((a) => cache.add(a)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

async function page(request) {
  const cache = await caches.open(CACHE);
  const path = new URL(request.url).pathname;
  try {
    // Fresh when the network answers, cached when it is slow or gone.
    const res = await fetch(request, { signal: AbortSignal.timeout(4000) });
    if (res.ok) await cache.put(path, res.clone());
    return res;
  } catch (error) {
    // Only the page asked for. Falling back to the home screen would show the
    // worker's own record to someone who opened a signing link.
    const saved = await cache.match(path);
    if (saved) return saved;
    throw error;
  }
}

async function asset(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  if (saved) return saved;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else if (url.pathname.startsWith('/_next/static/') || FILES.includes(url.pathname)) event.respondWith(asset(request));
});
