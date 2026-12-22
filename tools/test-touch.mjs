// Essai réel des commandes tactiles (plusieurs doigts simultanés par CDP). Lancer : flock /tmp/gpu.lock node tools/test-touch.mjs
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
process.env.NO_HMR = '1';
const OUT = 'shots/input/'; mkdirSync(OUT, { recursive: true });
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error', cacheDir: 'node_modules/.vite-shot' });
await server.listen();
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium_headless_shell',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
let fails = 0, n = 0;
const ok = (c, m, extra = '') => { n++; if (!c) fails++; console.log(c ? 'ok  ' : 'KO  ', m, extra); };
try {
  const page = await browser.newPage({ viewport: { width: 956, height: 440 }, deviceScaleFactor: 1, hasTouch: true });
  page.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 600)); });
  page.on('pageerror', (e) => { fails++; console.log('[pageerror]', e.stack?.slice(0, 600)); });
  page.setDefaultTimeout(400000);
  await page.context().grantPermissions(['accelerometer', 'gyroscope', 'magnetometer']);
  const cdp = await page.context().newCDPSession(page);
  const safe = async (l, r, b) => { try { await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: l, right: r, bottom: b, top: 0 } }); return true; } catch { return false; } };
  const hasSafe = await safe(62, 62, 21);
  console.log('marges de sécurité simulées :', hasSafe);
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?auto=1&plane=fighter&start=air&x=0&z=0&hdg=30&quality=eco&loop=0&capture=1&dpr=1`);
  await page.waitForFunction(() => window.__ready || window.__error);
  const err = await page.evaluate(() => window.__error); if (err) throw new Error(err);

  // Doigts : id → point. Chaque appel envoie l'ensemble des points comme un vrai écran.
  const F = new Map();
  const pts = () => [...F].map(([id, p]) => ({ id, x: p[0], y: p[1], radiusX: 12, radiusY: 12, force: 1 }));
  const down = async (id, x, y) => { F.set(id, [x, y]); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts() }); };
  const move = async (o) => { for (const id in o) F.set(+id, o[id]); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() }); };
  // Protocole : touchEnd avec une liste lève les points cités ; liste vide = tous.
  const up = async (id) => { const p = F.get(id); F.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: F.size ? [{ id, x: p[0], y: p[1] }] : [] }); };
  const tick = (s = 0.2) => page.evaluate((t) => {
    const g = window.__game; g.advance(t); const c = g.ctx.controls;
    return { ...c, state: g.ctx.state, look: { ...window.__look } };
  }, s);
  const at = (id) => page.evaluate((k) => { const q = window.__game.ctx.systems.input.touch.layout[k]; return [q.x, q.y]; }, id);
  const tap = async (id, hold = 0) => { const [x, y] = await at(id); await down(9, x, y); if (hold) await tick(hold); await up(9); return tick(0.1); };
  const shot = async (f) => { await page.waitForTimeout(350); await page.evaluate(() => window.__game.renderOnce()); writeFileSync(OUT + f, await page.screenshot({ timeout: 120000 })); };
  await page.evaluate(() => {
    const L = window.__look = { dx: 0, dy: 0, zoom: 0, ends: 0, cam: 0, resets: 0, toasts: [] }, b = window.__game.ctx.bus;
    b.on('input:look', (e) => { L.dx += e.dx; L.dy += e.dy; }); b.on('input:zoom', (z) => { L.zoom += z; });
    b.on('input:lookEnd', () => L.ends++); b.on('cam:cycle', () => L.cam++); b.on('reset', () => L.resets++); b.on('toast', (t) => L.toasts.push(t.text));
  });

  if (process.env.TRACE) await page.evaluate(() => { window.__ev = []; for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'touchstart', 'touchend', 'touchcancel', 'blur']) addEventListener(t, (e) => window.__ev.push(`${t}:${e.pointerId ?? e.touches?.length}:${e.target.className?.baseVal ?? e.target.className ?? 'w'}`), true); });
  const trace = async (m) => { if (process.env.TRACE) console.log('   ', m, (await page.evaluate(() => window.__ev.splice(0))).join(' ')); };
  // 1. Quatre doigts simultanés
  let c = await tick(0.1);
  const [tx, ty] = await at('throttle'), [rx, ry] = await at('rudder'), t0 = c.throttle;
  await down(1, tx, ty); c = await tick(0.05); ok(Math.abs(c.throttle - t0) < 1e-6, 'gaz : aucun saut à la pose', c.throttle);
  await down(2, 780, 300); await down(3, rx, ry); await down(4, 460, 200);
  await move({ 1: [tx, ty + 40], 2: [811, 269], 3: [rx + 60, ry], 4: [500, 215] });
  c = await tick(0.4);
  ok(c.throttle < t0 - 0.2, 'gaz baissés', c.throttle.toFixed(3)); ok(c.roll > 0.3, 'roulis à droite', c.roll.toFixed(3));
  ok(c.pitch < -0.3, 'pousser vers le haut = piquer', c.pitch.toFixed(3)); ok(c.yaw > 0.95, 'palonnier à droite', c.yaw.toFixed(3));
  ok(c.look.dx === 40 && c.look.dy === 15, 'regard en même temps', JSON.stringify([c.look.dx, c.look.dy]));
  await shot('multi-956.png');
  await up(4); await move({ 2: [780, 390] }); c = await tick(0.3);
  ok(c.pitch > 0.9, 'tirer vers le bas = cabrer', c.pitch.toFixed(3)); ok(c.yaw > 0.95 && c.look.ends === 1, 'lever un doigt ne perturbe pas les autres', JSON.stringify([c.yaw, c.look.ends, c.throttle]));
  await up(2); await up(3); await trace('1'); c = await tick(0.6); ok(Math.abs(c.pitch) + Math.abs(c.roll) + Math.abs(c.yaw) < 0.01, 'retour au centre', JSON.stringify([c.pitch, c.roll, c.yaw]));
  const th = c.throttle; await up(1); c = await tick(0.1); ok(c.throttle === th, 'les gaz restent où on les laisse');

  // 2. Latence : une seule image suffit à transmettre l'ordre
  await down(2, 780, 300); await tick(1 / 60); await move({ 2: [842, 300] }); c = await tick(1 / 60);
  ok(c.roll > 0.6, 'réponse en une image', c.roll.toFixed(3)); await up(2); await tick(0.5);

  // 3. PC et palonnier latéral
  await down(1, tx, ty); await move({ 1: [tx, ty - 420] }); c = await tick(0.1); ok(c.afterburner && c.throttle === 1, 'PC au-delà du cran');
  await shot('pc-956.png');
  await move({ 1: [tx, ty - 380] }); c = await tick(0.1); ok(!c.afterburner, 'PC coupée en tirant');
  const tl = c.throttle; await move({ 1: [tx + 95, ty - 380] }); c = await tick(0.3); ok(c.yaw > 0.9 && c.throttle === tl, 'palonnier latéral depuis les gaz', c.yaw.toFixed(2)); await up(1);

  // 4. Pincement
  await down(5, 420, 200); await down(6, 520, 200); await move({ 5: [370, 200], 6: [570, 200] }); c = await tick(0.05);
  ok(Math.abs(c.look.zoom - Math.log(2)) < 0.02, 'pincement', c.look.zoom.toFixed(3)); await up(5); await up(6); await tick(0.1);

  // 5. Boutons
  ok(await page.evaluate(() => !window.__game.ctx.systems.input.occupiedRects().flaps), 'chasseur sans volets : pas de bouton');
  const relaunch = (id) => page.evaluate((p) => { const g = window.__game; g.start({ aircraftId: p, start: { type: 'air', x: 0, y: 2500, z: 0, heading: 30 } }); }, id);
  await relaunch('trainer'); await tick(0.1);
  const f0 = c.flaps; c = await tap('flaps'); const f1 = c.flaps; c = await tap('flaps'); const f2 = c.flaps; c = await tap('flaps');
  ok(f0 === 0 && f1 === 0.5 && f2 === 1 && c.flaps === 0, 'volets 3 crans');
  await relaunch('fighter'); c = await tick(0.1);
  const g0 = await page.evaluate(() => window.__game.ctx.controls.gearDown); c = await tap('gear'); ok(c.gearDown !== g0, 'train'); await tap('gear');
  c = await tap('airbrake'); ok(c.airbrake === 1, 'aérofreins'); c = await tap('airbrake'); ok(c.airbrake === 0, 'aérofreins rentrés');
  c = await tap('camera'); ok(c.look.cam === 1, 'caméra');
  const [bx, by] = await at('brake');
  await down(9, bx, by); c = await tick(0.5); ok(c.brake > 0.95, 'frein tenu'); await up(9); c = await tick(0.6); ok(c.brake < 0.01, 'frein relâché', c.brake);
  await page.waitForTimeout(500);
  await down(9, bx, by); await up(9); await down(9, bx, by); await up(9); c = await tick(0.6); ok(c.brake > 0.95, 'double appui : parking');
  c = await tap('brake'); c = await tick(0.6); ok(c.brake === 0, 'parking desserré');
  c = await tap('engine'); ok(c.engineOn, 'appui court : moteur conservé'); c = await tap('engine', 0.8); ok(!c.engineOn, 'appui long : moteur coupé'); c = await tap('engine'); ok(c.engineOn, 'moteur relancé');
  c = await tap('reset'); ok(c.look.resets === 0, 'réinitialisation protégée');
  const [ex, ey] = await at('reset'); await down(9, ex, ey); await tick(0.5); await shot('reset-956.png'); c = await tick(0.5); await up(9);
  ok(c.look.resets === 1 && c.state === 'flying', 'réinitialisation après appui long');
  c = await tap('hud'); ok(await page.evaluate(() => window.__game.ctx.settings.get('hud') === false), 'instruments masqués'); await tap('hud');

  // 6. Interruptions
  await down(2, 780, 300); await move({ 2: [842, 300] }); await tick(0.1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); F.clear(); await trace('cancel'); c = await tick(0.6); ok(c.roll === 0, 'touchcancel : manche relâché');
  await down(2, 780, 300); await move({ 2: [842, 300] }); await tick(0.1); await page.evaluate(() => dispatchEvent(new Event('blur'))); await trace('blur'); c = await tick(0.6); ok(c.roll === 0, 'perte de focus : manche relâché', `${c.roll} (${c.state})`); await up(2); await page.evaluate(() => window.__game.resume());
  await down(2, 780, 300); await move({ 2: [842, 300] }); await tick(0.1);
  c = await tap('pause'); ok(c.state === 'paused', 'pause');
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('.afi')).pointerEvents === 'none' && !document.querySelector('.afi').classList.contains('on')), 'commandes masquées en pause');
  await up(2); await page.evaluate(() => window.__game.resume()); c = await tick(0.6); ok(c.roll === 0 && c.state === 'flying', 'reprise au neutre');
  c = await page.evaluate(() => { const g = window.__game; g.advance(0.2, { roll: 0.77, throttle: 0.33 }); return { r: g.ctx.controls.roll, t: g.ctx.controls.throttle }; }); ok(c.r === 0.77 && c.t === 0.33, 'controlsOverride respecté');
  await tick(0.05); ok(await page.evaluate(() => document.querySelector('.afi-handle').textContent) === '33%', 'manette alignée sur une valeur extérieure');

  // 7. Clavier
  await page.keyboard.down('ArrowDown'); await page.keyboard.down('KeyE'); c = await tick(1); ok(c.pitch > 0.9 && c.yaw > 0.9, 'clavier : cabrer + palonnier');
  ok(await page.evaluate(() => !document.querySelector('.afi').classList.contains('touch')), 'commandes tactiles effacées au clavier');
  await page.keyboard.up('ArrowDown'); await page.keyboard.up('KeyE');
  await down(4, 460, 200); await up(4); ok(await page.evaluate(() => document.querySelector('.afi').classList.contains('touch')), 'retour au tactile');

  // 8. Gyroscope : événements synthétiques
  c = await page.evaluate(async () => {
    const g = window.__game, i = g.ctx.systems.input; const send = (b, y) => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: b, gamma: y }));
    Object.defineProperty(window, 'orientation', { value: 90, configurable: true });
    const p = i.enableGyro(), rep = setInterval(() => send(0, -45), 30); const on = await p; clearInterval(rep);
    g.advance(0.1); const r0 = g.ctx.controls.roll; send(20, -45); g.advance(0.5); const r1 = g.ctx.controls.roll;
    i.recenterGyro(); g.advance(0.5); const r2 = g.ctx.controls.roll; i.disableGyro();
    const off = await i.enableGyro();
    return { on, r0, r1, r2, off, set: g.ctx.settings.get('gyro') };
  });
  ok(c.on && c.r0 === 0 && c.r1 > 0.3 && Math.abs(c.r2) < 0.01, 'gyroscope : activation, inclinaison, recentrage', JSON.stringify(c)); ok(!c.off && !c.set, 'gyroscope muet : repli');

  // 9. Formats d'écran
  const size = async (w, h, l, r, b) => { await page.setViewportSize({ width: w, height: h }); await safe(l, r, b); await page.evaluate(() => window.__game.resize()); await tick(0.05); };
  await tick(0.5); await shot('repos-956.png');
  await size(852, 393, 59, 59, 21); await shot('repos-852.png');
  await size(667, 375, 0, 0, 0); await shot('repos-667.png');
  await page.evaluate(() => { const g = window.__game; g.ctx.settings.set('leftHanded', true); g.start({ aircraftId: 'trainer', start: { type: 'air', x: 0, y: 2500, z: 0, heading: 30 } }); });
  await size(956, 440, 62, 62, 21); await shot('gaucher-956.png');
  ok(await page.evaluate(() => { const r = window.__game.ctx.systems.input.occupiedRects(); return !r.gear && !r.airbrake && r.throttle.x > 700; }), 'avion-école : ni train ni aérofreins ; gaucher en miroir');
  await page.evaluate(() => window.__game.ctx.settings.set('leftHanded', false));

  // 10. Éditeur
  await page.evaluate(() => { window.__saved = null; window.__game.pause(); window.__game.ctx.systems.input.openLayoutEditor((s) => { window.__saved = s; }); });
  const [px, py] = await at('flaps'); await down(7, px, py); await move({ 7: [px + 100, py - 90] }); await up(7); await shot('editeur-956.png');
  const btn = async (a) => { const b = await page.locator(`.afi-ed [data-a=${a}]`).boundingBox(); await down(7, b.x + b.width / 2, b.y + b.height / 2); await up(7); await page.waitForTimeout(80); };
  await btn('save');
  c = await page.evaluate(() => ({ s: window.__saved, l: window.__game.ctx.settings.get('controlsLayout'), q: window.__game.ctx.systems.input.touch.layout.flaps, on: document.querySelector('.afi').className }));
  ok(c.s === true && Math.abs(c.q.x - px - 100) < 1 && Math.abs(c.q.y - py + 90) < 1, 'éditeur : déplacement enregistré', JSON.stringify(c));
  await page.evaluate(() => window.__game.ctx.systems.input.openLayoutEditor((s) => { window.__saved = s; }));
  await btn('reset'); await btn('cancel'); ok(await page.evaluate(() => window.__saved === false && !!window.__game.ctx.settings.get('controlsLayout')), 'éditeur : annuler ne change rien');
} catch (e) { fails++; console.log('ÉCHEC', e.stack); }
console.log(`${n - fails}/${n} vérifications réussies`);
await browser.close(); await server.close(); process.exit(fails ? 1 : 0);
