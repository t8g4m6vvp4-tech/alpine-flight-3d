/* Service worker d'Alpine Flight 3D. __VERSION__ et __FILES__ sont remplis à la compilation (vite.config.js). */
const VERSION = '__VERSION__';
const FILES = __FILES__;                              // { chemin relatif : empreinte du contenu }
const SCOPE = self.registration.scope;
// Un seul cache, indexé par empreinte : une mise à jour ne retélécharge que les fichiers modifiés.
const CACHE = `alpine-flight:${new URL(SCOPE).pathname}`;
const keyOf = (path) => `${new URL(path, SCOPE).href}?v=${FILES[path]}`;
const HASHED = /^assets\//;

async function fetchFile(path) {
  // Les fichiers à nom haché viennent d'être chargés par la page : le cache HTTP suffit. Les autres sont revalidés.
  const res = await fetch(new URL(path, SCOPE), { cache: HASHED.test(path) ? 'default' : 'no-cache', credentials: 'same-origin' });
  if (!res.ok) throw new Error(`${path} : ${res.status}`);
  // Safari refuse une navigation servie par une réponse redirigée : on la recopie.
  return res.redirected ? new Response(await res.blob(), { headers: res.headers }) : res;
}

async function report(done, total) {
  for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })) c.postMessage({ type: 'precache', version: VERSION, done, total });
}

async function precache() {
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map((r) => r.url));
  const queue = Object.keys(FILES).filter((p) => !have.has(keyOf(p)));
  const total = Object.keys(FILES).length;
  let done = total - queue.length;
  const worker = async () => {
    for (let path; (path = queue.shift());) {
      let res;
      try { res = await fetchFile(path); } catch {
        await new Promise((r) => setTimeout(r, 1500));
        res = await fetchFile(path);
      }
      await cache.put(keyOf(path), res);
      report(++done, total);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

self.addEventListener('install', (e) => e.waitUntil(precache()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const keep = new Set(Object.keys(FILES).map(keyOf));
  await Promise.all((await cache.keys()).filter((r) => !keep.has(r.url)).map((r) => cache.delete(r)));
  await self.clients.claim();
})()));

// La page ne demande l'activation d'une mise à jour qu'après accord du joueur, jamais en vol.
self.addEventListener('message', (e) => { if (e.data?.type === 'activate') self.skipWaiting(); });

async function respond(path, request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(keyOf(path));
  if (hit) return hit;
  // Entrée évincée par le système : on la restaure depuis le réseau.
  const res = await fetch(request);
  if (res.ok && !res.redirected) cache.put(keyOf(path), res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (!url.href.startsWith(SCOPE)) return;
  let path;
  try { path = decodeURI(url.href.slice(SCOPE.length).split(/[?#]/)[0]); } catch { return; }
  if (path === '') path = 'index.html';
  if (Object.hasOwn(FILES, path)) e.respondWith(respond(path, request));
});
