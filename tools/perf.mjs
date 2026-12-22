/**
 * Mesures de performances répétables. Voir « Performances » dans README.md.
 *
 *   flock /tmp/gpu.lock node tools/perf.mjs --scenario fighter|city|descent|shaders|load|heap|memory|pacing|gpu
 *        [--quality high] [--seconds 40] [--root .] [--json fichier]
 *
 * Il n'y a pas de GPU ici : après le chargement, les appels de dessin sont neutralisés. Les temps obtenus sont donc
 * ceux du CPU (jeu, three.js et envois de données compris), jamais ceux du GPU. Les images sont produites
 * une par une, à pas de 1/60 s, sur des trajectoires imposées : deux exécutions comparent la même chose.
 */
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const A = process.argv.slice(2), o = { scenario: 'fighter', quality: 'high', seconds: 40, root: '.', w: 478, h: 220, dpr: 1, json: '' };
for (let i = 0; i < A.length; i += 2) o[A[i].slice(2)] = A[i + 1];

/**
 * Budget GPU ESTIMÉ, sans aucune mesure : lectures de texture (une trilinéaire ou 3D = 2) et flottants par pixel, comptés à la
 * main dans les shaders, contre des débits utiles supposés de l'A18 Pro (45 G lectures/s, 35 % de 2,1 TFLOPS). Marge : ± 50 %.
 */
async function gpuBudget() {
  const { QUALITY } = await import(new URL('../src/core/Quality.js', import.meta.url)), W = 956, H = 440, TEX = 45e9, FLOP = 0.35 * 2.1e12, out = {};
  for (const q of Object.values(QUALITY)) {
    const r = Math.min(3, q.pixelRatioMax), px = W * H * r * r, low = px * q.cloudScale ** 2, half = px / 4 * 4 / 3, st = q.cloudSteps * 1.25, t = {};
    const pass = (name, on, n, tex, flop, fixed = 0.05) => { if (on) t[name] = +((n * (tex / TEX + flop / FLOP)) * 1e3 + fixed).toFixed(2); }, vol = q.clouds === 'volumetric' && q.post;
    pass('ombres', q.shadows, q.shadowMapSize ** 2 * 0.6, 0.5, 12, 0.25);
    pass('relief', 1, px * 0.6, q.shadows ? 40 : 34, 1500); pass('végétation', 1, px * 0.6 * (0.4 + 0.6 * q.treeDensity), 10, 400, 0.8 * q.treeDensity);
    pass('avion, villages, eau', 1, px * 0.15, 30, 900); pass('ciel', 1, px * 0.4, 3, 200);
    pass('nuages : marche', vol, low * 0.55, st * 4 + st * 0.25 * 30, st * 80 + st * 0.25 * 600); pass('nuages : temporel', vol, low, 22, 300); pass('nuages : agrandissement et composition', vol, px, 11, 130);
    pass('nuages : imposteurs', !vol, px * 0.8, 6, 120); pass('effets', 1, px * 0.3, 4, 100);
    pass('bloom', q.bloom, half, 22, 120, 0.15); pass('rayons', q.godrays, px / 16 * 2, 10, 60); pass('image finale', q.post, px, 8, 250);
    const total = Object.values(t).reduce((a, b) => a + b, 0), worst = total + (t['nuages : marche'] || 0) * 0.8;
    out[q.label] = { pixelRatio: r, Mpx: +(px / 1e6).toFixed(2), ...t, 'TOTAL courant (ms)': +total.toFixed(1), 'TOTAL dans les nuages (ms)': +worst.toFixed(1) };
  }
  console.log('Estimation, pas une mesure (± 50 %)'); console.table(Object.fromEntries([...new Set(Object.values(out).flatMap((v) => Object.keys(v)))].map((k) => [k, Object.fromEntries(Object.entries(out).map(([n, v]) => [n, v[k] ?? '—']))])));
}
if (o.scenario === 'gpu') { await gpuBudget(); process.exit(0); }
process.env.NO_HMR = '1';
const root = resolve(o.root);
process.chdir(root);
const server = await createServer({
  root, logLevel: 'error', cacheDir: resolve(root, 'node_modules/.vite-shot'),
  // isolation : sans elle performance.now() est arrondi à 0,1 ms
  server: { port: 0, host: '127.0.0.1', hmr: false, watch: null, headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } },
});
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium_headless_shell',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'],
});

/** Avant tout script de la page : comptage des ressources GL et neutralisation des dessins à la demande. */
function instrument() {
  const P = WebGL2RenderingContext.prototype, S = window.__gl = {
    stub: false, sub: null, programs: 0, compiles: 0, draws: 0, targets: 0, uploads: 0, upBytes: 0, tex: new Map(), buf: new Map(), bind: {}, unit: 0, long: [],
    reset() { this.programs = this.compiles = this.draws = this.targets = this.uploads = this.upBytes = 0; },
  };
  const wrap = (n, f) => { const org = P[n]; P[n] = function (...a) { return f.call(this, org, a); }; };
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'clear', 'clearBufferfv', 'generateMipmap', 'blitFramebuffer']) {
    const draw = n.startsWith('draw'), org = P[n];
    P[n] = function (...a) { if (draw) S.draws++; if (n === 'generateMipmap') { const t = S.tex.get(S.bind[a[0]]); if (t) t.mips = true; } if (!S.stub) org.apply(this, a); };
  }
  wrap('linkProgram', function (f, a) { S.programs++; if (S.sub) S.sub(); return f.apply(this, a); });
  wrap('compileShader', function (f, a) { S.compiles++; return f.apply(this, a); });
  wrap('bindFramebuffer', function (f, a) { S.targets++; return f.apply(this, a); });
  // --- mémoire ---
  const cube = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t);
  wrap('bindTexture', function (f, a) { S.bind[a[0]] = a[1]; return f.apply(this, a); });
  const BPP = { 0x8058: 4, 0x8c43: 4, 0x8229: 1, 0x822b: 2, 0x881a: 8, 0x8814: 16, 0x822d: 2, 0x822e: 4, 0x822f: 4, 0x8c3a: 4, 0x8d70: 16, 0x8d76: 8, 0x8d7c: 4, 0x81a6: 4, 0x8cac: 4, 0x81a5: 2, 0x88f0: 4, 0x8cad: 8, 0x8051: 3, 0x1908: 4, 0x8815: 12, 0x8230: 8 };
  const put = (t, lvl, fmt, w, h, d, levels) => { const k = S.bind[cube(t)]; if (!k) return; let e = S.tex.get(k); if (!e) S.tex.set(k, e = { l: {} }); const faces = cube(t) === 0x8513 ? 6 : 1; for (let i = 0; i < levels; i++) e.l[lvl + i] = Math.max(1, w >> i) * Math.max(1, h >> i) * (t === 0x806f ? Math.max(1, d >> i) : d) * faces * (BPP[fmt] || 4); e.info = `${w}x${h}x${d} fmt ${fmt.toString(16)}`; };
  wrap('texStorage2D', function (f, a) { put(a[0], 0, a[2], a[3], a[4], 1, a[1]); return f.apply(this, a); });
  wrap('texStorage3D', function (f, a) { put(a[0], 0, a[2], a[3], a[4], a[5], a[1]); return f.apply(this, a); });
  wrap('texImage2D', function (f, a) { if (a.length >= 9) put(a[0], a[1], a[2], a[3], a[4], 1, 1); else put(a[0], a[1], a[2], a[5]?.width || 1, a[5]?.height || 1, 1, 1); return f.apply(this, a); });
  wrap('texImage3D', function (f, a) { put(a[0], a[1], a[2], a[3], a[4], a[5], 1); return f.apply(this, a); });
  wrap('deleteTexture', function (f, a) { S.tex.delete(a[0]); return f.apply(this, a); });
  wrap('bufferData', function (f, a) { const n = typeof a[1] === 'number' ? a[1] : a[1]?.byteLength || 0; const b = S.bbind?.[a[0]]; if (b) S.buf.set(b, n); S.uploads++; S.upBytes += n; return f.apply(this, a); });
  S.bbind = {}; wrap('bindBuffer', function (f, a) { S.bbind[a[0]] = a[1]; return f.apply(this, a); });
  wrap('deleteBuffer', function (f, a) { S.buf.delete(a[0]); return f.apply(this, a); });
  wrap('bufferSubData', function (f, a) { S.uploads++; S.upBytes += a.length > 4 ? a[4] * a[2].BYTES_PER_ELEMENT : a[2]?.byteLength || 0; return f.apply(this, a); });
  wrap('texSubImage2D', function (f, a) { S.uploads++; if (a.length >= 9) S.upBytes += a[4] * a[5] * 4; return f.apply(this, a); });
  S.memory = () => { let t = 0; const list = []; for (const e of S.tex.values()) { let n = 0; for (const k in e.l) n += e.l[k]; if (e.mips && Object.keys(e.l).length === 1) n *= 4 / 3; t += n; list.push([n, e.info]); } let b = 0; for (const n of S.buf.values()) b += n; list.sort((x, y) => y[0] - x[0]); return { textures: +(t / 1e6).toFixed(1), buffers: +(b / 1e6).toFixed(1), top: list.slice(0, 22).map((x) => `${(x[0] / 1e6).toFixed(1)} Mo ${x[1]}`) }; };
  // tâches longues du chargement
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) S.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch { /* absent */ }
}

/** Dans la page : pilote une trajectoire imposée et chronomètre chaque système. */
function flight({ scenario, seconds }) {
  const g = window.__game, { ctx } = g, w = ctx.world, m = w.meta, S = window.__gl;
  const surf = (x, z) => Math.max(w.heightAt(x, z), w.waterHeightAt(x, z));
  const T = {
    // vallées puis crêtes à 250 m/s et 90 m du sol, avec virages
    fighter: { id: 'fighter', v: 250, h: 90, look: 1.2, start: [-9000, 9000], path: (t) => 45 + 55 * Math.sin(t * 0.16) + 25 * Math.sin(t * 0.43) },
    city: { id: 'trainer', v: 62, h: 130, look: 3, start: [m.towns[0].x - 1200, m.towns[0].z - 500], path: (t) => 70 + t * 5.5 },
    descent: { id: 'fighter', v: 140, h: 0, look: 2, start: null, path: null },
  }[scenario];
  const ap = m.airports[0], rw = ap.runways[0], D = Math.PI / 180;
  let x, z, y, hdg;
  if (T.start) { [x, z] = T.start; hdg = T.path(0); y = surf(x, z) + T.h; } else { hdg = rw.heading; const d = T.v * seconds; x = rw.x - Math.sin(hdg * D) * d; z = rw.z + Math.cos(hdg * D) * d; y = 4200; }
  g.start({ aircraftId: T.id, weather: 'cloudy', time: 10, start: { type: 'air', x, y, z, heading: hdg, speed: T.v, gearDown: false } });
  const y0 = y, st = ctx.aircraft.state, model = ctx.aircraft.model, step = model.step.bind(model), Q = st.quaternion, V = st.velocity, W = st.angularVelocity;
  let t = 0, vy = 0, bank = 0;
  // le vrai modèle de vol calcule (son coût compte), puis la trajectoire est réimposée
  model.step = (h, c) => {
    step(h, c); t += h;
    const nh = T.path ? T.path(t) : rw.heading, dh = (nh - hdg) / h; hdg = nh; bank += (Math.max(-70, Math.min(70, dh * 3.2)) - bank) * h * 2;
    const sx = Math.sin(hdg * D), sz = -Math.cos(hdg * D); x += sx * T.v * h; z += sz * T.v * h;
    let want; if (T.path) { want = 0; for (let k = 0; k <= 3; k++) want = Math.max(want, surf(x + sx * T.v * T.look * k / 3, z + sz * T.v * T.look * k / 3) + T.h); } else want = Math.max(surf(x, z) + 45, y0 + (rw.y + 45 - y0) * Math.min(1, t / seconds));
    const a = (want - y) * 1.4 - vy * 1.9; vy += a * h * 1.4; y += vy * h; if (y < surf(x, z) + 25) { y = surf(x, z) + 25; vy = Math.max(vy, 0); }
    st.position.set(x, y, z); V.set(sx * T.v, vy, sz * T.v); W.set(0, 0, 0);
    Q.setFromEuler({ isEuler: true, _x: Math.atan2(vy, T.v), _y: -hdg * D, _z: -bank * D, _order: 'YXZ', x: Math.atan2(vy, T.v), y: -hdg * D, z: -bank * D, order: 'YXZ' }, false);
    st.crashed = false;
  };
  const names = [...g.order.map((e) => e[0]), 'physique', 'rendu', 'total'], acc = Object.fromEntries(names.map((n) => [n, new Float64Array(seconds * 60)]));
  let f = -1; const N = seconds * 60;
  const run = g._run; g._run = function (e, dt) { const a = performance.now(); run.call(g, e, dt); if (f >= 0) acc[e[0]][f] += performance.now() - a; };
  const fixed = g._fixed; g._fixed = function (dt) { const a = performance.now(); fixed.call(g, dt); if (f >= 0) acc.physique[f] += performance.now() - a; };
  ctx.controls.throttle = 0.9;
  let calls = 0, tris = 0, tg = 0, up = 0; const i = ctx.renderer.info;
  const frame = (now) => { ctx.systems.perf?.beginFrame?.(now, 1 / 60); g.tick(1 / 60); const a = performance.now(); g.render(); if (f >= 0) acc.rendu[f] = performance.now() - a; ctx.systems.perf?.endFrame?.(); };
  return {
    ctx, g, S, N, acc, names,
    async run(measure) {
      let clock = 0;
      // chauffe : 6 s de vol, compilation du JS comprise
      for (let k = 0; k < 360; k++) { frame(clock += 1000 / 60); if (k % 30 === 0) await new Promise((r) => setTimeout(r, 0)); }
      window.gc?.(); S.reset(); measure?.();
      for (f = 0; f < N; f++) {
        const a = performance.now(); frame(clock += 1000 / 60); acc.total[f] = performance.now() - a;
        calls = Math.max(calls, i.render.calls); tris = Math.max(tris, i.render.triangles); tg += S.targets; up += S.upBytes; S.targets = S.upBytes = 0;
        if (f % 30 === 29) await new Promise((r) => setTimeout(r, 0));
      }
      f = -1;
      const q = (a, p) => [...a].sort((u, v) => u - v)[Math.min(a.length - 1, Math.floor(a.length * p))], mean = (a) => a.reduce((u, v) => u + v, 0) / a.length, r2 = (v) => +v.toFixed(3);
      const table = {}; for (const n of names) table[n] = { moy: r2(mean(acc[n])), p99: r2(q(acc[n], 0.99)), max: r2(Math.max(...acc[n])) };
      const worst = [...acc.total.keys()].sort((a, b) => acc.total[b] - acc.total[a]).slice(0, 8).map((k) => ({ image: k, ms: r2(acc.total[k]), dont: names.filter((n) => n !== 'total').map((n) => [n, r2(acc[n][k])]).sort((a, b) => b[1] - a[1]).slice(0, 3).map((e) => e.join(' ')).join(', ') }));
      return { table, worst, over4: [...acc.total].filter((v) => v > 4).length, over8: [...acc.total].filter((v) => v > 8).length, images: N, appelsMax: calls, trianglesMax: tris, ciblesParImage: r2(tg / N), envoisKoParImage: r2(up / N / 1024), programmesEnVol: S.programs };
    },
  };
}

const out = { scenario: o.scenario, quality: o.quality }; let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: +o.w, height: +o.h }, deviceScaleFactor: +o.dpr, hasTouch: true });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 600)); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.stack?.slice(0, 1200)));
  page.setDefaultTimeout(280000);
  await page.addInitScript(instrument);
  if (o.scenario === 'load') await page.addInitScript(() => { window.__gl.stub = true; }); // CPU seul : SwiftShader fausserait tout
  const t0 = Date.now();
  await page.goto(`${base}?loop=0&dpr=${o.dpr}&quality=${o.quality}`);
  await page.waitForFunction(() => window.__ready || window.__error);
  const err = await page.evaluate(() => window.__error); if (err) throw new Error(err);
  out.chargementMs = Date.now() - t0;
  await page.evaluate(() => { window.__game.ctx.systems.audio && (window.__game.ctx.systems.audio.muted = true); });
  if (['fighter', 'city', 'descent', 'heap'].includes(o.scenario)) {
    const arg = { scenario: o.scenario === 'heap' ? o.flight || 'fighter' : o.scenario, seconds: +o.seconds };
    await page.evaluate(() => { window.__gl.stub = true; });
    if (o.scenario === 'heap') {
      const cdp = await page.context().newCDPSession(page);
      await page.exposeFunction('__heapStart', () => cdp.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }));
      const r = await page.evaluate(`(async()=>{const F=(${flight})(${JSON.stringify(arg)});window.__F=F;await F.run(()=>{});await window.__heapStart();return F.run()})()`);
      const { profile } = await cdp.send('HeapProfiler.stopSampling'), by = new Map(), images = r.images + 360;
      const walk = (n, path) => { const c = n.callFrame, k = `${c.functionName || '(anonyme)'} ${c.url.split('/').slice(-2).join('/').split('?')[0]}:${c.lineNumber + 1}`; if (n.selfSize) by.set(k, (by.get(k) || 0) + n.selfSize); n.children.forEach((x) => walk(x, k)); };
      walk(profile.head); let sum = 0; for (const v of by.values()) sum += v;
      out.octetsParImage = Math.round(sum / images); out.principaux = [...by].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${Math.round(v / images)} o  ${k}`);
    } else Object.assign(out, await page.evaluate(`(async()=>{const F=(${flight})(${JSON.stringify(arg)});return F.run()})()`));
  } else if (o.scenario === 'memory') {
    await page.evaluate(() => { const g = window.__game; g.start({ aircraftId: 'fighter', weather: 'cloudy', time: 10 }); g.renderOnce(); g.renderOnce(); });
    Object.assign(out, await page.evaluate(() => window.__gl.memory()));
    const cdp = await page.context().newCDPSession(page); await cdp.send('HeapProfiler.collectGarbage');
    const u = await cdp.send('Runtime.getHeapUsage'); out.tasJsMo = +(u.usedSize / 1e6).toFixed(1); out.tableauxMo = +((u.backingStorageSize ?? 0) / 1e6).toFixed(1);
  } else if (o.scenario === 'load') {
    out.etapes = await page.evaluate(() => window.__game.loadLog || null); out.tachesLongues = await page.evaluate(() => window.__gl.long.filter((e) => e[1] > 120));
  } else if (o.scenario === 'shaders') {
    Object.assign(out, await page.evaluate(async () => {
      const g = window.__game, { ctx } = g, S = window.__gl, seen = new Set(ctx.renderer.info.programs.map((p) => p.cacheKey)), found = [], before = ctx.renderer.info.programs.length;
      let at = ''; S.stub = true; S.reset();
      const step = (label, sec, c) => { at = label; const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { if (c) Object.assign(ctx.controls, c); g.tick(1 / 60); if (i % 6 === 0) g.render(); } check(); };
      const check = () => { for (const p of ctx.renderer.info.programs) if (!seen.has(p.cacheKey)) { seen.add(p.cacheKey); found.push(`${at} : ${p.name || p.type}`); } };
      const rest = () => new Promise((r) => setTimeout(r, 0));
      step('menu', 1);
      for (const id of ['trainer', 'aero', 'fighter']) {
        g.start({ aircraftId: id, weather: 'clear', time: 9.5, start: { type: 'runway', airportId: 'valmont' } }); step(`${id} décollage`, 5, { throttle: 1, afterburner: true, flaps: 0.5 }); await rest();
        for (const m of ['cockpit', 'far', 'flyby', 'chase']) { ctx.cam.setMode(m); step(`${id} vue ${m}`, 1.5, { throttle: 1, pitch: 0.25, afterburner: true }); }
        ctx.controls.flaps = 1; ctx.controls.gearDown = false; ctx.controls.airbrake = 1; step(`${id} volets, train, aérofreins`, 1); await rest();
      }
      const v = ctx.world.meta.towns[0], A = (t, w) => g.start({ aircraftId: 'fighter', weather: w, time: t, start: { type: 'air', x: v.x, z: v.z - 1500, y: 1600, heading: 180, speed: 180 } });
      for (const w of ['clear', 'cloudy', 'rain', 'fog', 'storm']) { A(11, w); step(`météo ${w}`, 2); ctx.systems.weather.strike(v.x, v.z); step(`éclair ${w}`, 0.6); ctx.cam.setMode('cockpit'); step(`cockpit ${w}`, 1.5); ctx.cam.setMode('chase'); await rest(); }
      for (const t of [19.8, 21, 0]) { A(t, 'clear'); step(`heure ${t}`, 1.5); await rest(); }
      A(10, 'clear'); ctx.aircraft.state.velocity.set(0, -200, 100); step('accident', 9, { pitch: -1, throttle: 1 }); await rest();
      g.start({ aircraftId: 'aero', weather: 'clear', time: 11, start: { type: 'air', x: -4000, z: 3000, y: 1500, heading: 0, speed: 80 } }); ctx.bus.emit('fx:smoke', true); step('fumigènes', 2);
      for (const m of ctx.systems.missions.list) { const id = m.id, a = (m.aircraft || ['trainer'])[0], p = ctx.systems.missions.prepare(id, a); if (!p) continue; g.start({ missionId: id, aircraftId: a, ...p }); step(`mission ${id}`, 0.7, { throttle: 0.8 }); await rest(); }
      g.pause(); step('pause', 0.3); g.quitToMenu(); step('retour menu', 0.5);
      return { avant: before, apres: ctx.renderer.info.programs.length, programmesCompilesEnVol: S.programs, manquants: found };
    }));
  } else if (o.scenario === 'pacing') {
    // limiteur : simulation pure du rAF, sans rendu
    out.cadence = await page.evaluate(() => window.__game.ctx.systems.perf.selfTest?.() ?? null);
  }
} catch (e) { console.log('ÉCHEC', e.stack || e.message); code = 1; }
await browser.close(); await server.close();
if (out.table) { console.log(`\n${out.scenario} · ${out.quality} · ${out.images} images`); console.table(out.table); const { table, ...r } = out; console.log(JSON.stringify(r, null, 1)); } else console.log(JSON.stringify(out, null, 1));
if (o.json) writeFileSync(o.json, JSON.stringify(out, null, 1));
process.exit(code);
