/**
 * Test de bout en bout de la version compilée, servie sous un sous-chemin comme sur GitHub Pages.
 * Usage : flock /tmp/gpu.lock node tools/test-pwa.mjs [--dist dossier-déjà-compilé] [--shots dossier]
 * Chromium émule l'iPhone (taille, tactile, user-agent) : ce test ne remplace pas un essai dans Safari.
 */
import { chromium } from 'playwright-core';
import { build } from 'vite';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeServiceWorker } from '../vite.config.js';

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ''; };
const shots = arg('shots');
const tmp = mkdtempSync(join(tmpdir(), 'alpine-pwa-'));
const dist = join(tmp, 'dist');
if (arg('dist')) cpSync(arg('dist'), dist, { recursive: true });
else await build({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'warn', build: { outDir: dist, emptyOutDir: true } });

const BASE = '/alpine-flight-3d/';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const outside = [];
let hits = 0;
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (path === '/embed.html') {
    res.writeHead(200, { 'content-type': MIME['.html'] });
    res.end(`<body style="margin:0"><iframe sandbox="allow-scripts" style="border:0;width:100vw;height:100vh" src="${BASE}?quality=eco&dpr=0.5"></iframe>`);
    return;
  }
  if (!path.startsWith(BASE)) { outside.push(path); res.writeHead(404); res.end(); return; }
  hits++;
  let file = join(dist, normalize(path.slice(BASE.length)));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'max-age=600', 'access-control-allow-origin': '*' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const origin = `http://127.0.0.1:${port}`;
const url = `${origin}${BASE}?quality=eco&dpr=0.5`;

let failures = 0;
const check = (name, ok, info = '') => { if (!ok) failures++; console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${name}${info !== '' ? ` — ${info}` : ''}`); };
const local = '/opt/pw-browsers/chromium_headless_shell';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || (existsSync(local) ? local : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
const IPHONE = {
  viewport: { width: 956, height: 440 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'fr-FR',
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
};
const LAND = IPHONE.viewport, PORT = { width: 440, height: 956 };

async function open(ctxOptions = {}, target = url) {
  const context = await browser.newContext({ ...IPHONE, ...ctxOptions });
  const page = await context.newPage();
  page.setDefaultTimeout(240000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.goto(target);
  return { context, page };
}
const ready = (page) => page.waitForFunction(() => window.__ready || window.__error);
const shot = async (page, name) => { if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: join(shots, `${name}.png`), timeout: 120000 }); } };
const state = (page) => page.evaluate(() => ({ s: __game.ctx.state, paused: __game.ctx.paused, run: __game._running }));
const fly = (page) => page.evaluate(() => { __game.start({ aircraftId: 'trainer', start: { type: 'air', x: 0, z: 0, y: 3000, heading: 0 } }); });

try {
  // ---- premier chargement, service worker ----
  const { context, page } = await open();
  await shot(page, 'splash');
  await ready(page);
  check('chargement sous un sous-chemin', !(await page.evaluate(() => window.__error)), `systèmes en échec : ${(await page.evaluate(() => __game.failed)).join(', ') || 'aucun'}`);
  await page.waitForFunction(() => __game.ctx.systems.pwa?.status.offlineReady);
  const cached = await page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).length);
  const expected = Object.keys(writeServiceWorker(dist)).length;
  check('service worker installé, précache complet', cached === expected, `${cached}/${expected} fichiers`);
  check('écran de chargement retiré', await page.waitForFunction(() => !document.getElementById('splash')).then(() => true));
  check('conseil d’installation (Safari iOS)', await page.waitForFunction(() => /plein écran/.test(document.querySelector('.af-chip.on')?.textContent || '')).then(() => true));
  await page.waitForTimeout(500);
  await shot(page, 'hint');
  await page.evaluate(() => __game.ctx.systems.pwa.showInstallHelp());
  await page.waitForTimeout(200);
  await shot(page, 'install');
  await page.locator('.af-card .af-btn').click();
  check('conseil refermé définitivement', await page.evaluate(() => localStorage.getItem('alpineflight.installHint.v1') === '1' && !document.querySelector('.af-chip.on')));

  // ---- pause automatique ----
  await fly(page);
  await page.waitForTimeout(400);
  check('vol en cours', (await state(page)).s === 'flying');
  await page.evaluate(() => {
    window.__vis = 'hidden';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  let st = await state(page);
  check('page cachée : pause et rendu coupé', st.s === 'paused' && !st.run);
  await page.evaluate(() => { window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')); });
  st = await state(page);
  check('retour : rendu repris, jeu toujours en pause', st.s === 'paused' && st.run);
  await page.evaluate(() => { __game.resume(); dispatchEvent(new Event('blur')); });
  st = await state(page);
  check('perte de focus : pause', st.s === 'paused' && st.run);

  // ---- orientation ----
  await page.evaluate(() => __game.resume());
  await page.setViewportSize(PORT);
  await page.waitForSelector('.af-turn.on');
  st = await state(page);
  check('portrait : écran « Tourne ton iPhone », pause', st.s === 'paused' && !st.run);
  await page.waitForTimeout(1200);
  await shot(page, 'portrait');
  await page.setViewportSize(LAND);
  await page.waitForSelector('.af-turn:not(.on)', { state: 'attached' });
  await page.waitForTimeout(900);
  st = await page.evaluate(() => ({ s: __game.ctx.state, run: __game._running, w: __game.ctx.size.w, h: __game.ctx.size.h, a: __game.ctx.camera.aspect }));
  check('paysage : dimensions rétablies, jeu en pause', st.s === 'paused' && st.run && st.w === 956 && st.h === 440 && Math.abs(st.a - 956 / 440) < 1e-6, `${st.w}×${st.h}`);

  // ---- contexte WebGL ----
  await page.evaluate(() => { __game.resume(); window.__ext = __game.ctx.renderer.getContext().getExtension('WEBGL_lose_context'); __ext.loseContext(); });
  await page.waitForSelector('.af-modal.on');
  st = await state(page);
  check('contexte WebGL perdu : pause et message', st.s === 'paused' && !st.run);
  await page.evaluate(() => __ext.restoreContext());
  await page.waitForFunction(() => !document.querySelector('.af-modal.on'));
  st = await page.evaluate(() => {
    __game.renderOnce();
    const gl = __game.ctx.renderer.getContext(), px = new Uint8Array(4);
    gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { run: __game._running, lost: gl.isContextLost(), px: [...px] };
  });
  check('contexte restauré : rendu repris', st.run && !st.lost && st.px[0] + st.px[1] + st.px[2] > 0, `pixel central ${st.px}`);
  await page.waitForTimeout(300);
  await shot(page, 'restored');
  await page.evaluate(() => __ext.loseContext());
  await page.waitForSelector('.af-card .af-btn', { timeout: 20000 });
  check('contexte non restauré : rechargement proposé', /Recharger/.test(await page.locator('.af-card .af-btn').textContent()));

  // ---- hors ligne : serveur coupé pour de bon ----
  await new Promise((r) => { server.close(r); server.closeAllConnections(); });
  await context.setOffline(true);
  await Promise.all([page.waitForNavigation(), page.locator('.af-card .af-btn').click()]);
  await ready(page);
  st = await page.evaluate(() => ({ e: window.__error, f: __game.failed, ctl: !!navigator.serviceWorker.controller }));
  check('rechargement HORS LIGNE', !st.e && st.ctl && !st.f.length, st.e || `systèmes en échec : ${st.f.join(', ') || 'aucun'}`);
  await page.waitForTimeout(1500);
  await shot(page, 'offline');
  await context.setOffline(false);
  await new Promise((r) => server.listen(port, '127.0.0.1', r));

  // ---- mise à jour ----
  writeFileSync(join(dist, 'index.html'), readFileSync(join(dist, 'index.html'), 'utf8').replace('</head>', '<meta name="test-version" content="2"></head>'));
  writeServiceWorker(dist);
  hits = 0;
  await fly(page);
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  await page.waitForFunction(() => __game.ctx.systems.pwa.status.updateAvailable);
  check('mise à jour détectée, rien d’affiché en vol', !(await page.evaluate(() => document.querySelector('.af-chip.on'))));
  check('mise à jour : seuls les fichiers modifiés sont retéléchargés', hits <= 3, `${hits} requêtes`);
  await page.evaluate(() => __game.quitToMenu());
  await page.waitForFunction(() => /Nouvelle version/.test(document.querySelector('.af-chip.on')?.textContent || ''));
  await page.waitForTimeout(500);
  await shot(page, 'update');
  await Promise.all([page.waitForNavigation(), page.locator('.af-chip button').first().click()]);
  await ready(page);
  check('mise à jour appliquée après accord', await page.evaluate(() => !!document.querySelector('meta[name=test-version]')));
  check('aucune exception', page.errors.length === 0, page.errors.join(' | '));
  await context.close();

  // ---- iframe en bac à sable (origine opaque) ----
  const emb = await open({}, `${origin}/embed.html`);
  const frame = emb.page.frames()[1];
  await ready(frame);
  st = await frame.evaluate(() => { let ls = true; try { void localStorage; } catch { ls = false; } return { e: window.__error, s: window.__game?.ctx.state, f: window.__game?.failed, ls }; });
  check('iframe en bac à sable sans stockage', !st.e && st.s === 'menu' && !st.ls && !emb.page.errors.length, st.e || emb.page.errors.join(' | ') || `systèmes en échec : ${st.f.join(', ') || 'aucun'}`);
  await emb.context.close();

  // ---- WebGL2 absent, module introuvable ----
  const nogl = await browser.newContext(IPHONE);
  await nogl.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  const p2 = await nogl.newPage();
  await p2.goto(url);
  await p2.waitForSelector('#splash.failed');
  check('WebGL 2 absent : message clair', /WebGL 2/.test(await p2.locator('.sp-err').textContent()));
  await shot(p2, 'nogl');
  await nogl.close();
  const broken = await browser.newContext({ ...IPHONE, serviceWorkers: 'block' });
  const p3 = await broken.newPage();
  await p3.route('**/assets/three-*.js', (r) => r.abort());
  await p3.goto(url);
  await p3.waitForSelector('#splash.failed');
  check('module non chargé : bouton Réessayer', await p3.locator('.sp-err button').isVisible());
  await p3.unroute('**/assets/three-*.js');
  await Promise.all([p3.waitForNavigation(), p3.locator('.sp-err button').click()]);
  await ready(p3);
  check('Réessayer relance le jeu', !(await p3.evaluate(() => window.__error)));
  await broken.close();
  check('aucune requête hors du sous-chemin', !outside.filter((p) => p !== '/favicon.ico').length, outside.join(', '));
} catch (e) {
  failures++;
  console.log('ÉCHEC', e.stack);
}
await browser.close();
server.closeAllConnections();
server.close();
rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `${failures} échec(s)` : 'Tout est vérifié.');
process.exit(failures ? 1 : 0);
