/**
 * Parcours tactile complet de l'interface, avec captures. Lancer : flock /tmp/gpu.lock node tools/test-ui.mjs [--shots 956,667] [--only 956]
 * Chromium émule la taille, le tactile et les marges d'un iPhone : ne remplace pas un essai dans Safari.
 */
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
process.env.NO_HMR = '1';
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const OUT = 'shots/ui/'; mkdirSync(OUT, { recursive: true });
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error', cacheDir: 'node_modules/.vite-shot' });
await server.listen();
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium_headless_shell',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
let fails = 0, n = 0;
const ok = (c, m, extra = '') => { n++; if (!c) fails++; console.log(c ? 'ok  ' : 'KO  ', m, c ? '' : extra); };

const SIZES = { 956: { w: 956, h: 440, inset: { left: 62, right: 62, bottom: 21, top: 0 } }, 667: { w: 667, h: 375, inset: { left: 0, right: 0, bottom: 0, top: 0 } } };

async function run(name) {
  const Z = SIZES[name];
  const context = await browser.newContext({ viewport: { width: Z.w, height: Z.h }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true, locale: 'fr-FR' });
  const page = await context.newPage();
  page.setDefaultTimeout(240000);
  page.on('console', (m) => { if (m.type() === 'error') { console.log('[error]', m.text().slice(0, 500)); if (/ui\/|bus:|update (hud|menu|minimap)/.test(m.text())) fails++; } });
  page.on('pageerror', (e) => { fails++; console.log('[pageerror]', e.stack?.slice(0, 500)); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: Z.inset });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?quality=eco&loop=0&capture=1&dpr=0.6`);
  await page.waitForFunction(() => window.__ready || window.__error);
  const err = await page.evaluate(() => window.__error); if (err) throw new Error(err);
  await page.waitForTimeout(900); page.setDefaultTimeout(15000);

  const G = (f, a) => page.evaluate(f, a);
  const step = (s = 0.2) => G((t) => { __game.advance(t); return __game.ctx.state; }, s);
  const shot = async (f) => { await G(() => { __game.renderOnce(); }); await page.waitForTimeout(330); writeFileSync(`${OUT}${f}-${name}.png`, await page.screenshot({ timeout: 120000 })); };
  const tap = async (sel) => {
    const el = typeof sel === 'string' ? page.locator(sel).first() : sel; await el.scrollIntoViewIfNeeded(); const b = await el.boundingBox();
    if (!b) throw new Error(`introuvable : ${sel}`);
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(260);
  };
  const btn = (t) => page.locator('.af-ui button, .af-map button, .af-tuto button').filter({ hasText: new RegExp(`^${t}`) }).first();
  /** Débordements, textes coupés, cibles trop petites, hors marges. */
  const audit = async (label, root = '.af-ui') => {
    const bad = await G(({ root, inset, w, h }) => {
      const out = [], R = document.querySelector(root);
      const vis = (e) => { for (let p = e; p && p !== R; p = p.parentElement) { const s = getComputedStyle(p); if (s.visibility === 'hidden' || s.display === 'none') return false; } return true; };
      const clip = (e) => { let r = e.getBoundingClientRect(), a = { l: r.left, t: r.top, r: r.right, b: r.bottom }; return a; };
      for (const e of R.querySelectorAll('button,[role=slider]')) {
        if (!vis(e)) continue; const r = clip(e), sc = e.closest('.scroll,.tabs');
        if (r.r - r.l < 43.5 || r.b - r.t < 43.5) out.push(`petit ${e.className} « ${e.textContent.slice(0, 20)} » ${Math.round(r.r - r.l)}×${Math.round(r.b - r.t)}`);
        if (!sc && (r.l < inset.left - 1 || r.r > w - inset.right + 1 || r.t < 0 || r.b > h + 1)) out.push(`hors écran ${e.className} « ${e.textContent.slice(0, 20)} » ${JSON.stringify(r)}`);
      }
      for (const e of R.querySelectorAll('.panel,.card,.stage,.dock,.scroll,.cols,.side,.fiche')) if (vis(e) && e.scrollWidth > e.clientWidth + 1) out.push(`déborde en largeur ${e.className} ${e.scrollWidth}>${e.clientWidth}`);
      for (const e of R.querySelectorAll('.panel,.stage,.card')) if (vis(e)) { const r = e.getBoundingClientRect(); if (r.bottom > h + 1 || r.top < -1) out.push(`déborde en hauteur ${e.className}`); }
      for (const e of R.querySelectorAll('b,small,button>span,.btn,.t1,h3,dd,dt,.seg button,.chips button')) if (vis(e) && e.clientWidth && e.scrollWidth > e.clientWidth + 1) out.push(`coupé « ${e.textContent.slice(0, 40)} »`);
      return out;
    }, { root, inset: Z.inset, w: Z.w, h: Z.h });
    ok(!bad.length, `${label} : mise en page`, `\n      ${bad.join('\n      ')}`);
  };
  /** Le HUD visible ne recouvre aucune commande affichée. */
  const overlap = async (label) => {
    const bad = await G(() => {
      const out = [], rects = __game.ctx.systems.input.occupiedRects(); delete rects.stickZone;
      const els = [...document.querySelectorAll('.h-strip,.h-tape,.h-line,.h-al span,.h-st span,.h-fps,.af-mm')].filter((e) => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden'; }).map((e) => [e.className, e.getBoundingClientRect()]);
      els.forEach(([c, r], i) => {
        for (const id in rects) { const q = rects[id]; if (r.left < q.x + q.w - 0.5 && r.right > q.x + 0.5 && r.top < q.y + q.h - 0.5 && r.bottom > q.y + 0.5) out.push(`${c} / ${id}`); }
        for (let j = i + 1; j < els.length; j++) { const q = els[j][1]; if (r.left < q.right - 0.5 && r.right > q.left + 0.5 && r.top < q.bottom - 0.5 && r.bottom > q.top + 0.5) out.push(`${c} / ${els[j][0]}`); }
        if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) out.push(`${c} hors écran`);
      });
      return out;
    });
    ok(!bad.length, `${label} : HUD et commandes disjoints`, bad.join(' ; '));
  };

  // Le parcours utilise le vrai système de missions s'il expose des missions, sinon un jeu d'essai conforme au contrat.
  const real = await G(() => {
    const c = __game.ctx; if (c.systems.missions?.list?.length) return true;
    const rec = [{ value: 92.4, medal: 'silver', aircraftId: 'trainer', date: 1766400000000 }, { value: 101.2, medal: 'bronze', aircraftId: 'aero', date: 1766300000000 }];
    const mk = (id, category, title, unit, medals, aircraft) => ({ id, category, title, unit, medals, aircraft, difficulty: 2, description: 'Traverse les huit portes au ras de l’eau, sans en manquer une seule, puis termine au-dessus du pont suspendu.', icon: '' });
    c.systems.missions = {
      list: [mk('a', 'rings', 'Slalom du lac de Montsereine', 'time', { gold: 80, silver: 95, bronze: 120 }, ['trainer', 'aero', 'fighter']), mk('b', 'rings', 'Le grand canyon', 'time', { gold: 70, silver: 85, bronze: 110 }, ['aero']), mk('c', 'landing', 'Précision à l’altiport', 'score', { gold: 900, silver: 750, bronze: 500 }, ['trainer'])],
      categories: [{ id: 'rings', label: 'Parcours' }, { id: 'landing', label: 'Atterrissage' }],
      getRecords: (id) => (id === 'a' ? rec : []), bestMedal: (id) => (id === 'a' ? 'silver' : null),
      prepare: (id, aircraftId) => ({ missionId: id, aircraftId, weather: 'clear', time: 10, start: { type: 'air', x: -13174, y: 1100, z: -9400, heading: 130 } }),
    };
    return false;
  });
  console.log(`— ${Z.w}×${Z.h}, missions ${real ? 'réelles' : 'd’essai (contrat)'}`);

  // 1. Accueil → vol en deux touches
  ok(await G(() => __game.ctx.systems.menu.current) === 'home', 'accueil'); await audit('accueil'); await step(2); await shot('01-accueil');
  await tap(btn('Vol libre')); await audit('vol libre'); await step(0.8); await shot('02-vol-libre');
  await tap(page.locator('.planes button').nth(2)); ok(await G(() => __game.ctx.settings.get('lastAircraft')) === 'fighter', 'choix du chasseur');
  await tap(page.locator('.wx button').nth(1)); await tap(btn('Coucher'));
  ok(await G(() => __game.ctx.env.timeOfDay > 20 && __game.ctx.env.weatherId === 'cloudy'), 'météo et heure appliquées à la vue');
  await tap('.pick'); await page.waitForTimeout(250); await audit('départs'); await shot('03-departs');
  await tap(btn('Altiport')); ok(await G(() => __game.ctx.systems.menu.airport.id) === 'aiguilles', 'choix du départ'); await step(0.8); await shot('04-chasseur');
  await tap('.pick'); await tap(btn('Valmont-Arvane')); await tap(btn('Matin')); await tap(page.locator('.wx button').nth(0)); await tap(page.locator('.planes button').nth(0));
  await tap(btn('Décoller')); ok(await step(0.3) === 'flying', 'décollage');

  // 2. Aide du premier vol
  ok(await page.locator('.af-tuto .tc').isVisible(), 'aide du premier vol'); await shot('05-aide');
  await tap(btn('Suivant')); await shot('06-aide-manche'); await tap(btn('Passer'));
  ok(await G(() => !document.querySelector('.af-tuto .tc') && __game.ctx.systems.menu.prefs.get('tutorialSeen')), 'aide ignorée et mémorisée');

  // 3. Vol, HUD
  await G(() => __game.ctx.settings.set('showFps', true));
  await G(() => __game.advance(28, (c, t) => ({ throttle: 1, pitch: t > 16 ? 0.12 : 0, roll: 0, yaw: 0, brake: 0 })));
  ok(await G(() => !__game.ctx.aircraft.state.onGround), 'avion en l’air'); await step(0.4); await overlap('vol'); await shot('07-vol');
  const txt = await G(() => ({ s: document.querySelector('.h-l .h-big').textContent, v: Math.round(__game.ctx.aircraft.state.ias * 3.6) })); ok(Math.abs(Number(txt.s) - txt.v) < 6, 'vitesse affichée', JSON.stringify(txt));

  // 4. Pause, réglages, carte
  const pauseBtn = async () => { const r = await G(() => __game.ctx.systems.input.occupiedRects().pause); await page.touchscreen.tap(r.x + r.w / 2, r.y + r.h / 2); await page.waitForTimeout(300); };
  await pauseBtn(); ok(await G(() => __game.ctx.state) === 'paused' && await G(() => __game.ctx.systems.menu.current) === 'pause', 'pause'); await audit('pause'); await shot('08-pause');
  await tap(btn('Réglages'));
  for (const [i, t] of ['Graphismes', 'Pilotage', 'Caméra', 'Son', 'Interface', 'Données'].entries()) { await tap(btn(t)); await audit(`réglages ${t}`); if (i < 2 || i === 4 || i === 5) await shot(`09-reglages-${i}`); }
  await tap(btn('Son')); const v0 = await G(() => __game.ctx.settings.get('volume')); const sl = await page.locator('.set .sl').first().boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sl.x + sl.width * 0.8, y: sl.y + 22 }] });
  for (let k = 1; k <= 6; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sl.x + sl.width * (0.8 - k * 0.08), y: sl.y + 22 }] });
  await page.waitForTimeout(250);          // doigt immobile avant de lever : sinon Chromium simule un élan et avale l'appui suivant
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const v1 = await G(() => __game.ctx.settings.get('volume')); ok(v1 < v0 - 0.2 && v1 > 0.1, 'curseur au doigt', `${v0} → ${v1}`);
  await tap(btn('Pilotage')); await page.locator('button', { hasText: 'Personnaliser' }).scrollIntoViewIfNeeded(); await tap(btn('Personnaliser'));
  ok(await page.locator('.afi-ed').isVisible(), 'éditeur de commandes ouvert'); await page.locator('.afi-ed [data-a=cancel]').tap(); await page.waitForTimeout(200);
  ok(await G(() => __game.ctx.systems.menu.current) === 'settings', 'retour de l’éditeur');
  await tap('.scr.on [aria-label=Retour]'); ok(await G(() => __game.ctx.systems.menu.current) === 'pause', 'retour à la pause');
  await tap(btn('Carte')); await page.waitForTimeout(300); await shot('10-carte'); await audit('carte', '.af-map');
  const pinch = async (d0, d1) => { const cx = Z.w / 2, cy = Z.h / 2, P = (d) => [{ id: 1, x: cx - d, y: cy }, { id: 2, x: cx + d, y: cy }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: P(d0) }); for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: P(d0 + ((d1 - d0) * k) / 8) }); await page.waitForTimeout(250); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(200); };
  const s0 = await G(() => __game.ctx.systems.minimap.full.v.s); await pinch(60, 150); const s1 = await G(() => __game.ctx.systems.minimap.full.v.s);
  ok(Math.abs(s1 / s0 - 2.5) < 0.15, 'pincement : facteur exact', s1 / s0); await shot('11-carte-proche');
  await pinch(150, 40);
  const pos = await G(() => { const f = __game.ctx.systems.minimap.full, a = __game.ctx.world.meta.airports.find((q) => q.id === 'ourse'); f._go(a.x, a.z, 0.03); return 1; }); await page.waitForTimeout(700 + pos);
  await page.touchscreen.tap(Z.w / 2, Z.h / 2); await page.waitForTimeout(350); ok(await page.locator('.fiche.on').isVisible(), 'fiche d’aérodrome'); await audit('fiche', '.af-map'); await shot('12-fiche');
  await tap(btn('Guider vers')); await tap(btn('Fermer')); ok(await G(() => __game.ctx.systems.menu.current === 'pause' && __game.ctx.systems.hud.guidance.airport.id === 'ourse'), 'guidage choisi, retour à la pause');
  await tap(btn('Reprendre')); ok(await step(0.5) === 'flying', 'reprise');
  await tap('.af-mm'); ok(await G(() => __game.ctx.state === 'paused' && __game.ctx.systems.minimap.isOpen), 'mini-carte → grande carte et pause'); await tap(btn('Fermer')); ok(await step(0.1) === 'flying', 'fermer la carte reprend le vol');
  await page.keyboard.press('KeyP'); ok(await G(() => __game.ctx.state) === 'paused', 'P met en pause'); await page.keyboard.press('KeyP'); ok(await G(() => __game.ctx.state) === 'flying', 'P reprend');
  await page.keyboard.press('Escape'); ok(await G(() => __game.ctx.state) === 'paused', 'Échap met en pause'); await page.keyboard.press('Escape'); ok(await G(() => __game.ctx.state) === 'flying', 'Échap reprend');

  // 5. HUD masqué puis rappelé
  await page.touchscreen.tap(Z.w / 2, Z.h / 2);
  await G(() => { __game.ctx.settings.set('hud', false); __game.ctx.bus.emit('ui:hudVisible', false); }); await page.waitForTimeout(250);
  ok(await G(() => getComputedStyle(document.querySelector('.af-hud')).visibility) === 'hidden' && !(await page.locator('.af-mm').isVisible()), 'HUD masqué'); await tap('.af-show'); ok(await G(() => __game.ctx.settings.get('hud') && getComputedStyle(document.querySelector('.af-hud')).visibility === 'visible'), 'HUD rappelé');

  // 6. Chasseur en approche de Valmont, puis alerte relief
  await G(() => { const g = __game, r = g.ctx.world.meta.airports[0].runways[0], h = r.heading * Math.PI / 180, d = 5600; g.ctx.systems.hud.guidance.select('valmont'); g.start({ aircraftId: 'fighter', weather: 'clear', time: 9.5, start: { type: 'air', x: r.x - Math.sin(h) * d + Math.cos(h) * 60, z: r.z + Math.cos(h) * d + Math.sin(h) * 60, y: r.y + 270, heading: r.heading, speed: 100, pitch: -1, gearDown: true, flaps: 0.5, throttle: 0.4 } }); g.advance(1.2, { throttle: 0.4, pitch: 0, roll: 0 }); });
  await overlap('approche'); await shot('13-approche');
  await G(() => { const g = __game, p = g.ctx.world.meta.peaks[0]; g.start({ aircraftId: 'fighter', weather: 'clear', time: 9.5, start: { type: 'air', x: p.x - 900, z: p.z + 1030, y: p.y - 700, heading: 41, speed: 230 } }); g.advance(0.5, { throttle: 1, afterburner: true, pitch: 0, roll: 0.35 }); });
  ok(await G(() => __game.ctx.systems.hud.alerts.terrain), 'alerte relief par projection de trajectoire'); await overlap('alerte'); await shot('14-terrain');

  await G(() => { __game.ctx.settings.set('leftHanded', true); __game.advance(0.3); }); await overlap('gaucher'); await shot('14b-gaucher'); await G(() => __game.ctx.settings.set('leftHanded', false));

  // 7. Accident
  await G(() => { __game.ctx.aircraft.model.crash('terrain'); __game.advance(2.2); });
  ok(await G(() => __game.ctx.systems.menu.current) === 'crash', 'fiche d’accident'); await audit('accident'); await shot('15-accident');
  await tap(btn('Repartir en altitude')); ok(await step(0.5) === 'flying' && await G(() => __game.ctx.aircraft.state.agl > 200 && !__game.ctx.aircraft.state.crashed), 'nouveau départ en altitude');

  // 8. Quitter, missions, résultats, records
  await pauseBtn(); await tap(btn('Quitter')); ok(await G(() => __game.ctx.state) === 'menu', 'retour au menu');
  await tap(btn('Missions')); await audit('missions'); await tap(page.locator('.tabs button').nth(2)); await page.waitForTimeout(200); await shot('16-missions'); await tap(page.locator('.tabs button').nth(0));
  await tap(btn('Lancer')); ok(await step(0.3) === 'flying', 'mission lancée');
  if (!real) await G(() => { __game.ctx.mission = { id: 'a', title: 'Slalom du lac de Montsereine', objective: 'Passe dans les 8 anneaux', time: 23.4, score: 0, progress: { done: 3, total: 8 }, target: { x: -11000, y: 900, z: -7600, label: 'Anneau 4' }, countdown: 0 }; });
  await step(0.6); await overlap('mission'); await shot('17-mission');
  await pauseBtn(); await audit('pause en mission'); await shot('18-pause-mission'); await tap(btn('Reprendre'));
  await G(() => { const l = __game.ctx.systems.missions.list[0]; __game.ctx.bus.emit('mission:complete', { id: l.id, value: l.medals.gold, unit: l.unit, medal: 'gold', isRecord: true, details: [{ label: 'Anneaux', value: '8 sur 8' }, { label: 'Pénalités', value: 'Aucune' }] }); __game.advance(1.4); });
  ok(await G(() => __game.ctx.systems.menu.current) === 'results', 'résultats'); await audit('résultats'); await shot('19-resultats');
  await tap(btn('Menu')); ok(await G(() => __game.ctx.systems.menu.current) === 'missions', 'retour aux missions'); await tap('.scr.on [aria-label=Retour]');
  if (real) await G(() => { const s = __game.ctx.systems.missions; for (const [i, k] of [[0, 'gold'], [3, 'silver'], [6, 'bronze']]) { const m = s.list[i]; if (m) s.records?.add(m, m.medals[k], m.aircraft[0]); } });
  await tap(btn('Records')); await audit('records'); await shot('20-records');

  // 9. Coût du HUD
  const cost = await G(() => { const g = __game, h = g.ctx.systems.hud, m = g.ctx.systems.minimap; g.start({ aircraftId: 'fighter', start: { type: 'air', x: 0, y: 3000, z: 0, heading: 0 } }); g.advance(1, { roll: 0.4, pitch: 0.2, throttle: 0.8 }); let t = performance.now(); const N = 600; for (let i = 0; i < N; i++) { g.ctx.aircraft.render.quaternion.setFromAxisAngle({ x: 0, y: 1, z: 0 }, i * 0.01); h.update(1 / 60); } const a = (performance.now() - t) / N; t = performance.now(); for (let i = 0; i < N; i++) m.update(1 / 60); return { hud: a, map: (performance.now() - t) / N }; });
  ok(cost.hud < 0.5, 'coût du HUD ≤ 0,5 ms par image'); console.log(`      hud ${cost.hud.toFixed(3)} ms, mini-carte ${cost.map.toFixed(3)} ms (processeur de test)`);
  await context.close();
}
for (const k of Object.keys(SIZES)) if (!only || only === k) { try { await run(k); } catch (e) { fails++; console.log('ÉCHEC', e.stack); } }
console.log(`${n - fails}/${n} vérifications réussies`);
await browser.close(); await server.close(); process.exit(fails ? 1 : 0);
