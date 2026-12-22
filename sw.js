/* Service worker d'Alpine Flight 3D. __VERSION__ et __FILES__ sont remplis à la compilation (vite.config.js). */
const VERSION = '76d29b098dc0';
const FILES = {"assets/AircraftFactory-BZlJHU0w.js":"8bbdd095611e","assets/Alerts-BIdNRLAl.js":"693f59df23b2","assets/AudioSystem-C-hAkdJF.js":"0aae5f69b106","assets/CameraRig-ffpiryuH.js":"620af6bbe445","assets/CloudField-CDZTYPaM.js":"9b010707a189","assets/Clouds-D7rHznjF.js":"115f80d5510b","assets/FullscreenQuad-CzrHYfV7.js":"3ef386dfbcc4","assets/FxSystem-CAQ9CC_T.js":"fe9bb807a9f9","assets/GateField-3wdsXk1U.js":"299599dddec4","assets/Hud-DTZZnVap.js":"32124c569720","assets/InputSystem-DMJKoxwf.js":"75f66b06aaa2","assets/Lifecycle-oLPotveY.js":"b1c6bc353d31","assets/Lighting-B8cZhV5_.js":"23186c291cc5","assets/Menu-7DIEzwua.js":"e77abfa56736","assets/Minimap-C6iQQEdQ.js":"a283da3f3f4c","assets/MissionSystem-CN-IjE69.js":"9fa2d84ba939","assets/Performance-DUYepDl5.js":"8ef4c105a7b6","assets/PostFX-MToDUNxJ.js":"db3badab0dcd","assets/Precipitation-lOq8SZlO.js":"50e23c121831","assets/Sky-CWEAK7Cs.js":"6be69cc9d489","assets/Structures-D6AYP8BV.js":"b7c1d631f4a6","assets/TerrainRenderer-KgsS3ed7.js":"79e2851b554e","assets/Vegetation-DwFrUWaY.js":"b199e57c573d","assets/Water-CDNvOeS-.js":"98b1ad4e2b6f","assets/WeatherSystem-DiVbwPvT.js":"51beed226594","assets/astro-DIFSqQGh.js":"c178b280802f","assets/format-Doyfltng.js":"f038b8fa258c","assets/heavy.worker-B0mC6TSK.js":"f657a71e10ec","assets/heightGlsl-BU5vJPSx.js":"a1ca8b3a1bc7","assets/hudCanvas-D0oN8mKP.js":"ea295af41138","assets/icons-3B8jNb-w.js":"679b2e71ec2e","assets/index-B2eXqySr.js":"a845b7c87926","assets/nav-D0dX_kPB.js":"efef66b92ad9","assets/noise-C_YqWykr.js":"3b09e4c2f250","assets/postShaders-Dz04M7Lh.js":"8d24282b9bc6","assets/presets-D_XBiRXg.js":"e94d1eae4e5a","assets/releaseSource-BQVDVaIV.js":"46d9ff1ef3f4","assets/rolldown-runtime-P3Pd_6ND.js":"2c55c133304e","assets/three-CW-1cMLF.js":"787991ec7d26","icons/apple-touch-icon.png":"7a6ed052f9f9","icons/favicon-64.png":"9769853c380c","icons/icon-192.png":"bd2f3886bfae","icons/icon-512.png":"12cea0c1ffe2","icons/maskable-512.png":"cca409859929","index.html":"0e2808affa52","manifest.webmanifest":"410cbd4c8141","world/README.md":"cc874b4bd88d","world/height.bin.gz":"852e3a0a2d54","world/masks.bin.gz":"f858f6cdc638","world/minimap.jpg":"6296db0be55c","world/outer.bin.gz":"121f824443dc","world/world.json":"f674f41a04fd"};                              // { chemin relatif : empreinte du contenu }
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
