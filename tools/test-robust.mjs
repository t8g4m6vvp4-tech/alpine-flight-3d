/**
 * Robustesse : changements de qualité et d'avion en vol, contexte WebGL perdu puis rétabli, écran de diagnostic, mémoire estimée.
 * Lancer : flock /tmp/gpu.lock node tools/test-robust.mjs   (Chromium : ne remplace pas un essai dans Safari)
 */
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync } from 'node:fs';
process.env.NO_HMR = '1';
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error', cacheDir: 'node_modules/.vite-shot' });
await server.listen();
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium_headless_shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
let fails = 0; const logs = [];
const ok = (c, m, extra = '') => { if (!c) fails++; console.log(c ? 'ok  ' : 'KO  ', m, extra); };
try {
  const page = await browser.newPage({ viewport: { width: 956, height: 440 }, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(400000);
  page.on('console', (m) => { if (m.type() === 'error' || /INVALID|Feedback|incomplete/i.test(m.text())) logs.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => logs.push(`exception ${e.message}`));
  // Compte les octets alloués sur le processeur graphique (textures, cibles de rendu, tampons).
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, B = { 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x822E: 4, 0x822D: 2, 0x8229: 1, 0x822B: 2, 0x8CAC: 4, 0x81A6: 4, 0x88F0: 4, 0x8C3A: 4, 0x8236: 4, 0x822F: 4, 0x8230: 8, 0x81A5: 2, 0x8D70: 16, 0x8D76: 8 };
    const size = new Map(), bound = new Map(), M = (window.__mem = { unknown: new Set(), total() { let t = 0; for (const v of size.values()) t += v; return t; } });
    const wrap = (n, f) => { const o = P[n]; P[n] = function (...a) { f.call(this, ...a); return o.apply(this, a); }; };
    const bpp = (f) => { if (!B[f]) M.unknown.add(f.toString(16)); return B[f] || 4; };
    wrap('bindTexture', (t, x) => bound.set(t, x)); wrap('bindRenderbuffer', (t, x) => bound.set(t, x)); wrap('bindBuffer', (t, x) => bound.set(t, x));
    const pyramid = (l, w, h, d = 1) => { let s = 0; for (let i = 0; i < l; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i) * d; return s; };
    wrap('texStorage2D', (t, l, f, w, h) => size.set(bound.get(t), pyramid(l, w, h) * bpp(f) * (t === 0x8513 ? 6 : 1)));
    wrap('texStorage3D', (t, l, f, w, h, d) => size.set(bound.get(t), pyramid(l, w, h, d) * bpp(f)));
    wrap('texImage2D', (t, l, f, w, h) => { if (l === 0 && typeof h === 'number') size.set(bound.get(t), w * h * bpp(f)); });
    wrap('renderbufferStorage', (t, f, w, h) => size.set(bound.get(t), w * h * bpp(f))); wrap('renderbufferStorageMultisample', (t, s, f, w, h) => size.set(bound.get(t), s * w * h * bpp(f)));
    wrap('bufferData', (t, d) => size.set(bound.get(t), typeof d === 'number' ? d : d?.byteLength || 0));
    for (const n of ['deleteTexture', 'deleteRenderbuffer', 'deleteBuffer']) wrap(n, (x) => size.delete(x));
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?quality=high&auto=1&start=air&loop=0&capture=1&dpr=0.4&time=10`);
  await page.waitForFunction(() => window.__ready || window.__error);
  const err = await page.evaluate(() => window.__error); if (err) throw new Error(err);
  const G = (f, a) => page.evaluate(f, a);
  const probe = () => G(() => {
    __game.ctx.renderer.getContext().getError(); __game.renderOnce(); __game.renderOnce(); const gl = __game.ctx.renderer.getContext();
    const c = document.createElement('canvas'); c.width = 48; c.height = 22; const x = c.getContext('2d'); x.drawImage(__game.ctx.canvas, 0, 0, 48, 22);
    const d = x.getImageData(0, 0, 48, 22).data; let s = 0, q = 0; const n = d.length / 4; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; q += l * l; }
    return { gl: gl.getError(), mean: +(s / n).toFixed(1), dev: +Math.sqrt(q / n - (s / n) ** 2).toFixed(1), mb: +(__mem.total() / 1048576).toFixed(1), tex: __game.ctx.renderer.info.memory.textures, geo: __game.ctx.renderer.info.memory.geometries };
  });
  const good = (p) => p.gl === 0 && p.mean > 25 && p.mean < 240 && p.dev > 6;
  let ref = await probe(); ok(good(ref), 'référence high', JSON.stringify(ref));
  await G(() => { const c = __game.debug; c.dpr = 2; __game.resize(); __game.renderOnce(); });
  console.log('     GPU estimé en high, densité 2 :', await G(() => +(__mem.total() / 1048576).toFixed(0)), 'Mo ; formats inconnus', await G(() => [...__mem.unknown].join())); await G(() => { __game.debug.dpr = 0.4; __game.resize(); });
  const court = process.argv.includes('--contexte');
  if (!court) for (const q of ['eco', 'balanced', 'ultra', 'eco', 'ultra', 'high']) { await G((v) => __game.ctx.settings.override('quality', v), q); const p = await probe(); ok(good(p), `qualité ${q} en vol`, JSON.stringify(p)); if (q === 'high') ok(p.mb < ref.mb * 1.1 && Math.abs(p.mean - ref.mean) < 25, 'retour à high : ni fuite ni écart visible', `${ref.mb} → ${p.mb} Mo`); }
  if (!court) for (const id of ['aero', 'fighter', 'trainer']) { await G((v) => { __game.start({ ...__game.lastStart, aircraftId: v }); __game.advance(1); }, id); const p = await probe(); ok(good(p) && await G((v) => __game.ctx.aircraft.id === v && __game.ctx.state === 'flying', id), `avion ${id}`, JSON.stringify(p)); }
  mkdirSync('shots/diag', { recursive: true });
  const before = await probe(); await page.screenshot({ path: 'shots/diag/avant.png' });
  await G(() => { const e = __game.ctx.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lose = e; e.loseContext(); });
  await page.waitForTimeout(400);
  ok(await G(() => __game.ctx.paused && !!document.querySelector('.af-modal.on')), 'contexte perdu : pause et message');
  await G(() => __lose.restoreContext()); await page.waitForFunction(() => !document.querySelector('.af-modal.on'), null, { timeout: 90000 });
  const after = await probe(); await page.screenshot({ path: 'shots/diag/apres.png' }); ok(good(after) && Math.abs(after.mean - before.mean) < 12 && Math.abs(after.dev - before.dev) < 10, 'contexte rétabli : même image', JSON.stringify({ before, after }));
  ok(await G(() => !document.querySelector('.af-modal.on')), 'message refermé');
  await G(() => { const p = document.querySelector('.af-modal'); p?.classList.remove('on'); __game.diag.open(); }); await page.waitForTimeout(1500);
  await page.screenshot({ path: 'shots/diag/diag.png' });
  const text = await G(() => document.querySelector('.af-diag textarea').value); console.log(text);
  ok(/MAX_TEXTURE_IMAGE_UNITS : \d+/.test(text) && /contexte perdu/.test(text) && /Images par seconde à l’écran : \d+/.test(text), 'rapport complet');
  await page.locator('.af-diag button', { hasText: 'Copier' }).tap(); await page.waitForTimeout(300);
  ok(/Copié|Texte sélectionné/.test(await page.locator('.af-diag button').first().textContent()), 'bouton Copier');
  await page.locator('.af-diag button', { hasText: 'Fermer' }).tap(); ok(await page.locator('.af-diag').count() === 0, 'fermeture');
  await G(() => { __game.quitToMenu(); __game.ctx.systems.menu.show('settings', { tab: 'data' }); }); await page.waitForTimeout(700);
  await page.screenshot({ path: 'shots/diag/reglages.png' });
  const heap = await G(() => performance.memory && Math.round(performance.memory.usedJSHeapSize / 1048576)); console.log('     mémoire JS (Chromium) :', heap, 'Mo');
} catch (e) { ok(false, e.stack); }
await browser.close(); await server.close();
for (const l of new Set(logs)) console.log('[console]', l);
console.log(fails ? `${fails} échec(s)` : 'Tout est bon');
process.exit(fails ? 1 : 0);
