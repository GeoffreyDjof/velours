// Le générateur fournit la version du jeu et la liste des ressources.
const scope = self.registration.scope;
const prefix = 'velours:' + scope + ':';
const cacheName = prefix + version;
const index = new URL('index.html', scope).href;
const resources = assets.map((file) => new URL(file, scope).href);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([index, ...resources])));
});

async function activate() {
  const names = await caches.keys();
  const old = names.filter((name) => name.startsWith(prefix) && name !== cacheName);
  await Promise.all(old.map((name) => caches.delete(name)));
  await self.clients.claim();
}

self.addEventListener('activate', (event) => event.waitUntil(activate()));

async function networkFirst(request) {
  const response = await fetch(request).catch(() => null);
  if (!response?.ok) {
    const cache = await caches.open(cacheName);
    return await cache.match(index) || response || Response.error();
  }
  try {
    const cache = await caches.open(cacheName);
    await cache.put(index, response.clone());
  } catch {
    // Un quota dépassé ne doit pas priver le joueur de la réponse du réseau.
  }
  return response;
}

async function cacheFirst(url) {
  const cache = await caches.open(cacheName);
  return await cache.match(url) || fetch(url);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  if (url.href === scope || url.href === index) {
    event.respondWith(networkFirst(event.request));
  } else if (resources.includes(url.href)) {
    event.respondWith(cacheFirst(url.href));
  }
});
