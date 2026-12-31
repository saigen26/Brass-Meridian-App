const CACHE = 'brass-meridian-da4527c26ea1', FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'data.js', 'map-camera.js', 'map-models.js', 'live-map.js', 'vendor/three.core.min.js', 'vendor/three.module.min.js', 'vendor/LICENSE', 'art/city-0.webp', 'art/city-1.webp', 'art/city-2.webp', 'art/city-3.webp', 'art/coal-0.webp', 'art/coal-1.webp', 'art/coal-2.webp', 'art/coal-3.webp', 'art/grain-0.webp', 'art/grain-1.webp', 'art/grain-2.webp', 'art/grain-3.webp', 'art/ground.webp', 'art/objects.webp', 'art/oil-0.webp', 'art/oil-1.webp', 'art/oil-2.webp', 'art/oil-3.webp', 'art/ore-0.webp', 'art/ore-1.webp', 'art/ore-2.webp', 'art/ore-3.webp', 'art/ships.webp', 'art/timber-0.webp', 'art/timber-1.webp', 'art/timber-2.webp', 'art/timber-3.webp', 'art/title.webp', 'art/trains.webp', 'art/wool-0.webp', 'art/wool-1.webp', 'art/wool-2.webp', 'art/wool-3.webp'];
const OPTIONAL = ['data.js', 'map-camera.js', 'map-models.js', 'live-map.js', 'vendor/three.core.min.js', 'vendor/three.module.min.js', 'vendor/LICENSE'];
// A first install needs only the flat map. An upgrade must be complete, or the working copy stays.
self.addEventListener('install', e => e.waitUntil(caches.keys().then(async ks => {
  const working = ks.some(k => k.startsWith('brass-meridian-')), c = await caches.open(CACHE);
  try { await c.addAll(working ? FILES : FILES.filter(f => !OPTIONAL.includes(f))); }
  catch (err) { if (!ks.includes(CACHE)) await caches.delete(CACHE); throw err; }
  if (!working) await Promise.all(OPTIONAL.map(f => c.add(f).catch(() => {})));
  await self.skipWaiting();
})));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('brass-meridian-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request))); });
