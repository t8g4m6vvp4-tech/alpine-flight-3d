// Capture d'écran sans GPU. Voir ARCHITECTURE.md « Tester ».
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
const A = process.argv.slice(2), o = { w: 932, h: 430, dpr: 1, url: '?auto=1', out: 'shots/out.png', steps: 60, page: '', timeout: 240 };
for (let i = 0; i < A.length; i += 2) o[A[i].slice(2)] = A[i + 1];
process.env.NO_HMR = '1';
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error', cacheDir: 'node_modules/.vite-shot' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium_headless_shell',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: +o.w, height: +o.h }, deviceScaleFactor: +o.dpr, hasTouch: true });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) || o.verbose) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.stack?.slice(0, 1500)));
  page.setDefaultTimeout(+o.timeout * 1000);
  const url = base + o.page + o.url + (o.page && !o.url.includes('loop') ? '' : '&loop=0&capture=1&dpr=' + o.dpr);
  await page.goto(url);
  await page.waitForFunction(() => window.__ready || window.__error);
  const err = await page.evaluate(() => window.__error);
  if (err) { console.log('ERREUR DE CHARGEMENT', err); code = 1; }
  const res = await page.evaluate(async ({ steps, code }) => {
    const g = window.__game; let r;
    if (g && steps > 0) g.advance(steps / 60);
    if (code) r = await (0, eval)(`(async()=>{${code}})()`);
    const t = performance.now(); g?.renderOnce(); g?.renderOnce();
    const i = g?.ctx.renderer.info;
    return { r, ms: Math.round(performance.now() - t), calls: i?.render.calls, tris: i?.render.triangles, geo: i?.memory.geometries, tex: i?.memory.textures, failed: g?.failed };
  }, { steps: +o.steps, code: o.eval || '' });
  console.log(JSON.stringify(res));
  for (const f of o.out.split(',')) {
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, await page.screenshot({ timeout: 120000 }));
    console.log('écrit', f);
  }
} catch (e) { console.log('ÉCHEC', e.message); code = 1; }
await browser.close(); await server.close(); process.exit(code);
