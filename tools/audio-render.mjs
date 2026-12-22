// Rend les scénarios sonores en WAV (OfflineAudioContext, chromium headless), les mesure et trace leurs spectrogrammes.
//   flock /tmp/gpu.lock node tools/audio-render.mjs [scénario…]     → shots/audio/<scénario>.wav / .png
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const OUT = 'shots/audio';
/** Mesures par seconde : RMS (dBFS), crête, plus grand saut d'échantillon rapporté à l'agitation locale. */
function measure(buf) {
  const n = (buf.length - 44) >> 2, L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = buf.readInt16LE(44 + i * 4) / 32767;
  const sec = [], W = 44100;
  let peak = 0, clipped = 0, worst = 0, worstAt = 0;
  for (let i = 0; i < n; i++) { const a = Math.abs(L[i]); if (a > peak) peak = a; if (a > 0.995) clipped++; }
  for (let s = 0; s + W <= n; s += W) { let e = 0; for (let i = s; i < s + W; i++) e += L[i] * L[i]; sec.push(+(10 * Math.log10(e / W + 1e-12)).toFixed(1)); }
  // un clic = saut isolé, très supérieur à la dérivée efficace des 5 ms voisines
  let e = 0; const M = 220, d = (i) => L[i] - L[i - 1];
  for (let i = 1; i <= 2 * M; i++) e += d(i) ** 2;
  for (let i = M + 1; i < n - M - 1; i++) {
    const v = Math.abs(d(i)), r = v / (Math.sqrt(Math.max(e - v * v, 0) / (2 * M)) + 0.002);
    if (r > worst) { worst = r; worstAt = i / W; }
    e += d(i + M) ** 2 - d(i - M) ** 2;
  }
  return { rmsDb: sec, peak: +peak.toFixed(3), clipped, click: +worst.toFixed(1), clickAt: +worstAt.toFixed(3) };
}

const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error', cacheDir: 'node_modules/.vite-audio' });
await server.listen();
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium_headless_shell', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { console.log(`[${m.type()}]`, m.text()); } });
  page.on('pageerror', (e) => { console.log('[pageerror]', e.stack); code = 1; });
  page.setDefaultTimeout(240000);
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/dev/audio-lab.html`);
  await page.waitForFunction(() => window.__ready);
  const all = await page.evaluate(() => window.__scenarios), pick = process.argv.slice(2);
  mkdirSync(OUT, { recursive: true });
  for (const name of pick.length ? all.filter((n) => pick.some((p) => n.includes(p))) : all) {
    const r = await page.evaluate((n) => window.__wav(n), name), b = Buffer.from(r.b64, 'base64');
    writeFileSync(`${OUT}/${name}.wav`, b);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${OUT}/${name}.wav`, '-lavfi', `aformat=channel_layouts=mono,showspectrumpic=s=900x400:legend=1:scale=log:stop=${/interface|fighter|start|landing|storm/.test(name) ? 9000 : 3000}:drange=80`, `${OUT}/${name}.png`]);
    console.log(name, JSON.stringify({ ...measure(b), renderMs: Math.round(r.ms), updateMs: +r.cpu.toFixed(3) }));
  }
} catch (e) { console.log('ÉCHEC', e.message); code = 1; }
await browser.close(); await server.close(); process.exit(code);
