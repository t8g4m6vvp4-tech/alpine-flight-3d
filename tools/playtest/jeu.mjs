/**
 * Scénarios dans le jeu complet : Chromium 956×440, marges d'iPhone, vrais événements tactiles par CDP, temps avancé par __game.advance.
 * Ne remplace pas un essai sur l'appareil. Captures dans shots/playtest/.
 */
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'shots/playtest/', W = 956, HGT = 440;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Ouvre le jeu, joue les scénarios à la suite, ferme tout. */
export async function play(names, ok) {
  process.env.NO_HMR = '1'; mkdirSync(OUT, { recursive: true });
  const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error', cacheDir: 'node_modules/.vite-shot' });
  await server.listen();
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium_headless_shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const context = await browser.newContext({ viewport: { width: W, height: HGT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'fr-FR' }), page = await context.newPage();
    page.setDefaultTimeout(120000);
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
    page.on('pageerror', (e) => errors.push(e.stack?.slice(0, 400)));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 62, right: 62, bottom: 21, top: 0 } });
    const t0 = performance.now();
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?quality=eco&loop=0&capture=1&dpr=0.5`);
    await page.waitForFunction(() => window.__ready || window.__error);
    const err = await page.evaluate(() => window.__error); if (err) throw new Error(err);
    console.log(`     chargement ${((performance.now() - t0) / 1000).toFixed(0)} s`);
    const u = tools(page, cdp);
    await u.G(() => { window.__log = []; for (const n of ['toast', 'crash', 'stall', 'gear', 'flaps', 'touchdown', 'liftoff', 'fx:smoke', 'mission:complete', 'mission:fail', 'mission:checkpoint', 'sonicBoom']) window.__game.ctx.bus.on(n, (d) => window.__log.push([n, d && typeof d === 'object' ? { ...d, position: undefined } : d])); });
    for (const name of names) {
      if (!JEU[name]) { ok(false, `scénario inconnu : ${name}`); continue; }
      const t = performance.now(); console.log(`— jeu:${name}`); errors.length = 0;
      try { await u.home(); await JEU[name](u, ok); } catch (e) { ok(false, `${name} interrompu`, e.stack?.slice(0, 700)); await u.shot(`echec-${name}`).catch(() => {}); }
      ok(!errors.length, `${name} : aucune erreur dans la console`, errors.slice(0, 3).join(' | '));
      console.log(`     (${((performance.now() - t) / 1000).toFixed(1)} s)`);
    }
  } finally { await browser.close(); await server.close(); }
}

function tools(page, cdp) {
  const G = (f, a) => page.evaluate(f, a), F = new Map();
  const pts = () => [...F].map(([id, p]) => ({ id, x: p[0], y: p[1], radiusX: 12, radiusY: 12, force: 1 }));
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const u = {
    page, G,
    down: async (id, x, y) => { F.set(id, [x, y]); await send('touchStart', pts()); },
    move: async (id, x, y) => { F.set(id, [x, y]); await send('touchMove', pts()); },
    up: async (id) => { const p = F.get(id); if (!p) return; F.delete(id); await send('touchEnd', F.size ? [{ id, x: p[0], y: p[1] }] : []); },
    /** Avance le jeu puis rend l'essentiel de l'état. */
    step: (s = 0.1) => G((t) => {
      const g = window.__game; g.advance(t); const c = g.ctx.controls, a = g.ctx.aircraft, s = a?.state;
      return { game: g.ctx.state, menu: g.ctx.systems.menu.current, c: { ...c }, ...(s && { ias: s.ias, agl: s.agl, y: s.position.y, roll: s.rollDeg, pitch: s.pitchDeg, vz: s.verticalSpeed, hdg: s.heading, g: s.gForce, stall: s.stall, ground: s.onGround, crashed: s.crashed, gear: s.gear, flaps: s.flaps, airbrake: s.airbrake, ab: s.afterburner, engine: s.engineOn, mach: s.mach, x: s.position.x, z: s.position.z }) };
    }, s),
    /** Avance par petits pas jusqu'à la condition (sur l'état) ; rend l'état, `done` vrai si atteinte. */
    until: async (cond, max = 30, dt = 0.25) => { let s; for (let t = 0; t < max; t += dt) { s = await u.step(dt); if (cond(s)) return { ...s, t, done: true }; } return { ...s, t: max, done: false }; },
    at: (id) => G((k) => { const q = window.__game.ctx.systems.input.touch.layout[k]; return [q.x, q.y]; }, id),
    tapControl: async (id, hold = 0) => { const [x, y] = await u.at(id); await u.down(9, x, y); if (hold) await u.step(hold); await u.up(9); return u.step(0.1); },
    /** Pouce droit : écart (px) depuis la position de repos ; +dx = droite, +dy = tiré vers soi. */
    stick: async (dx, dy) => { if (!F.has(2)) { const [x, y] = u.base = await u.at('stick'); await u.down(2, x, y); } await u.move(2, u.base[0] + dx, u.base[1] + dy); },
    release: () => u.up(2),
    /** Pouce gauche : glisse la manette de `dy` px (négatif = plus de gaz) en plusieurs gestes d'écran. */
    throttle: async (dy) => { const [x, y] = await u.at('throttle'); await u.down(1, x, y); for (let k = 1; k <= 6; k++) await u.move(1, x + k, y + (dy * k) / 6); await u.up(1); },
    tap: async (sel) => {
      const el = typeof sel === 'string' ? page.locator(sel).first() : sel; await el.waitFor({ state: 'visible', timeout: 8000 }); await el.scrollIntoViewIfNeeded(); const b = await el.boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); u.touches++; await wait(260);
    },
    btn: (t) => page.locator('.af-ui button, .af-map button, .af-tuto button').filter({ hasText: new RegExp(`^${t}`) }).first(),
    touches: 0,
    shot: async (f) => { await G(() => { window.__game.renderOnce(); }); await wait(320); writeFileSync(`${OUT}${f}.png`, await page.screenshot({ timeout: 120000 })); },
    log: (n) => G((k) => { const l = window.__log.filter((e) => !k || e[0] === k); window.__log = []; return l; }, n),
    hud: () => G(() => ({ alertes: [...document.querySelectorAll('.h-al .on')].map((e) => e.textContent), vitesse: document.querySelector('.h-l .h-big').textContent, alt: document.querySelector('.h-r .h-big').textContent, vs: document.querySelector('.h-r .h-b').textContent, etats: [...document.querySelectorAll('.h-st .on')].map((e) => e.textContent) })),
    home: async () => {
      for (const id of [...F.keys()]) await u.up(id);
      await G(() => { const g = window.__game; g.ctx.settings.set('flightMode', 'assisted'); g.ctx.systems.menu.prefs.set('tutorialSeen', true); g.ctx.systems.menu.prefs.set('startKind', 'runway'); g.ctx.systems.menu.prefs.set('airportId', 'valmont'); if (g.ctx.state === 'menu') g.ctx.systems.menu.replace('home'); else g.quitToMenu(); window.__log = []; });
      u.touches = 0; await wait(150);
    },
    /** Départ en vol direct. */
    air: async (aircraftId, o = {}) => { await G(({ id, o }) => { const g = window.__game, m = o.mode || 'assisted'; g.start({ aircraftId: id, weather: o.weather || 'clear', time: o.time ?? 10, flightMode: m, missionId: null, start: { type: 'air', x: 0, y: 2600, z: 4800, heading: 90, ...o } }); window.__log = []; }, { id: aircraftId, o }); await u.step(1); },
  };
  return u;
}

const PLANES = ['trainer', 'aero', 'fighter'], VS = { trainer: 28, aero: 28, fighter: 60 };
const turned = (a, b) => ((b - a + 540) % 360) - 180;

export const JEU = {
  /** Depuis l'accueil, au doigt : choix de l'avion, gaz glissés, manche tiré, montée, virage. */
  async decollage(u, ok) {
    for (const [i, id] of PLANES.entries()) {
      await u.home(); await u.tap(u.btn('Vol libre')); await u.tap(u.page.locator('.planes button').nth(i)); await u.tap(u.page.locator('.wx button').nth(0)); await u.tap(u.btn('Décoller'));
      let s = await u.step(0.5); ok(s.game === 'flying' && s.ground && s.c.throttle === 0, `${id} : en piste`, `${u.touches} touches`);
      await u.throttle(-260); s = await u.step(0.1); ok(s.c.throttle === 1, `${id} : gaz à fond d'un seul glissé`, `${Math.round(s.c.throttle * 100)} %${s.c.afterburner ? ' + PC' : ''}`);
      s = await u.until((q) => q.ias > VS[id] * 1.12, 40); ok(s.done, `${id} : vitesse de rotation`, `${s.t} s`);
      await u.stick(0, 26); s = await u.until((q) => q.agl > 40, 25); ok(s.done && !s.crashed, `${id} : décolle manche tiré`, `${s.t} s, ${Math.round(s.pitch)}°`);
      await u.shot(`decollage-${id}`);
      if (id === 'fighter') await u.tapControl('gear');
      await u.stick(0, 14); s = await u.until((q) => q.agl > 150, 60); await u.release(); ok(s.done && s.stall < 0.3, `${id} : montée à 150 m`, `${s.t} s, ${Math.round(s.ias * 3.6)} km/h`);
      s = await u.step(5); const h0 = s.hdg, y0 = s.y; await u.stick(-40, 0); s = await u.step(id === 'fighter' ? 9 : 6); await u.shot(`virage-${id}`); ok(turned(h0, s.hdg) < -12 && s.roll < -20 && s.y > y0 - 15, `${id} : virage à gauche d'un demi-manche`, `${Math.round(turned(h0, s.hdg))}°, inclinaison ${Math.round(s.roll)}°, ${Math.round(s.y - y0)} m`);
      await u.release(); s = await u.step(4); ok(Math.abs(s.roll) < 4 && !s.crashed, `${id} : manche lâché, ailes à plat`, `${Math.round(s.roll)}°`);
    }
  },

  /** Voltige au manche tactile en Assisté ; décrochage et vrille en Simulation. */
  async voltige(u, ok) {
    for (const id of PLANES) {
      await u.air(id, { throttle: 1, y: id === 'trainer' ? 1700 : 3000, speed: { trainer: 66, aero: 95, fighter: 230 }[id] }); await u.log();
      let s = await u.step(0.2); const y0 = s.y; await u.stick(0, 80); let up = false, inv = false; for (let t = 0; t < 26; t += 0.25) { s = await u.step(0.25); if (s.pitch > 60) up = true; if (up && Math.abs(s.roll) > 120) { if (!inv && id !== 'trainer') await u.shot(`looping-${id}`); inv = true; } if (inv && Math.abs(s.roll) < 60 && s.pitch > 4) break; }
      await u.release(); s = await u.step(3); ok(up && inv && !s.crashed && Math.abs(s.roll) < 5, `${id} : looping au pouce`, `${Math.round(s.y - y0)} m, ${(await u.log('toast')).map((e) => e[1].text).join()}`); const y1 = s.y;
      await u.stick(80, 0); let n = 0, prev = s.roll, tr = 0; for (let t = 0; t < 9; t += 0.1) { s = await u.step(0.1); n += turned(prev, s.roll); prev = s.roll; tr += 0.1; if (n > 330) break; } await u.release(); s = await u.step(3);
      ok(n > 330 && Math.abs(s.roll) < 5, `${id} : tonneau au pouce`, `${tr.toFixed(1)} s, ${Math.round(s.y - y1)} m`);
      const f = (await u.log('toast')).map((e) => e[1].text); ok(f.some((x) => /Tonneau/.test(x)), `${id} : tonneau salué`, f.join(', '));
    }
    for (const id of ['trainer', 'aero']) {
      await u.air(id, { mode: 'simulation', throttle: 0, y: 3000, speed: 34 }); await u.throttle(260); await u.stick(0, 80); let s = await u.until((q) => q.stall > 0.6, 12); ok(s.done, `${id} : décrochage en Simulation`, `${Math.round(s.ias * 3.6)} km/h`);
      await u.step(0.4); ok((await u.hud()).alertes.some((x) => /DÉCROCHAGE/.test(x)), `${id} : bandeau DÉCROCHAGE`);
      const [rx, ry] = await u.at('rudder'); await u.down(3, rx, ry); await u.move(3, rx + 60, ry); s = await u.step(6); await u.shot(`vrille-${id}`); ok(s.stall > 0.4 && s.vz < -15, `${id} : vrille`, `${Math.round(s.vz)} m/s`);
      await u.move(3, rx - 60, ry); await u.stick(0, -40); await u.step(2.5); await u.up(3); await u.release(); await u.throttle(-260); s = await u.step(2); await u.stick(0, 22); s = await u.until((q) => q.vz > 0, 20); await u.release(); ok(s.done && !s.crashed, `${id} : sortie de vrille et ressource`, `${Math.round(3000 - s.y)} m perdus`);
    }
  },

  async systemes(u, ok) {
    await u.air('fighter', { throttle: 0.6, speed: 130 }); let s = await u.tapControl('gear'); s = await u.step(4); ok(s.gear === 1 && (await u.log('gear')).length === 1, 'train sorti');
    ok((await u.hud()).etats.includes('TRAIN SORTI'), 'HUD : train sorti'); await u.shot('train-chasseur'); await u.tapControl('gear'); s = await u.step(4); ok(s.gear === 0, 'train rentré');
    const v0 = s.ias; await u.tapControl('airbrake'); s = await u.step(4); ok(s.airbrake === 1 && s.ias < v0, 'aérofreins : ralentit malgré 60 % de gaz', `${Math.round((v0 - s.ias) * 3.6)} km/h en 4 s`); await u.tapControl('airbrake');
    await u.throttle(-420); s = await u.step(3); ok(s.c.afterburner && s.ab > 0.8, 'postcombustion au bout de la course'); await u.shot('pc-chasseur'); const v1 = s.ias; s = await u.step(5); ok(s.ias > v1 + 30, 'PC : accélération franche', `+${Math.round((s.ias - v1) * 3.6)} km/h en 5 s`);
    await u.throttle(40); s = await u.step(0.5); ok(!s.c.afterburner, 'PC coupée en tirant un peu');
    const vis = () => u.G(() => Object.keys(window.__game.ctx.systems.input.occupiedRects()));
    let r = await vis(); ok(!r.includes('flaps') && !r.includes('smoke'), 'chasseur : ni volets ni fumigènes');
    await u.air('aero'); r = await vis(); ok(r.includes('smoke') && !r.includes('gear') && !r.includes('flaps') && !r.includes('airbrake'), 'voltige : bouton fumigènes seulement', r.join(' '));
    await u.tapControl('smoke'); await u.step(2.5); ok(await u.G(() => window.__game.ctx.systems.fx.smoke), 'fumigènes allumés'); await u.shot('fumigenes'); await u.tapControl('smoke'); ok(!await u.G(() => window.__game.ctx.systems.fx.smoke), 'fumigènes éteints');
    await u.tapControl('smoke'); await u.G(() => window.__game.restart()); await u.step(0.2); ok(!await u.G(() => window.__game.ctx.systems.fx.smoke || window.__game.ctx.systems.input.smoking), 'fumigènes éteints au redémarrage');
    await u.air('trainer', { speed: 42, throttle: 0.5 }); await u.tapControl('flaps'); await u.tapControl('flaps'); s = await u.step(3); ok(s.flaps === 1, 'volets : deux crans'); await u.shot('volets');
    s = await u.tapControl('engine', 0.9); s = await u.step(2); ok(!s.engine && (await u.hud()).etats.includes('MOTEUR COUPÉ'), 'moteur coupé'); s = await u.tapControl('engine'); s = await u.step(1); ok(s.engine, 'moteur relancé en vol');
    await u.G(() => window.__game.start({ aircraftId: 'trainer', weather: 'clear', time: 10, start: { type: 'runway', airportId: 'valmont' } })); await u.throttle(-120); s = await u.step(9); const v = s.ias; await u.throttle(260); const [bx, by] = await u.at('brake'); await u.down(4, bx, by); s = await u.until((q) => q.ias < 1, 15); await u.up(4); ok(s.done && !s.crashed, 'frein tenu : arrêt', `depuis ${Math.round(v * 3.6)} km/h en ${s.t} s`);
  },

  /** Pause, reprise, réinitialisation, accident puis reprise en une touche. */
  async reprises(u, ok) {
    await u.air('trainer', { heading: 30 }); let s = await u.step(1); await u.stick(30, 0); await u.step(1); s = await u.tapControl('pause'); ok(s.game === 'paused', 'pause'); const p = await u.step(2); await u.shot('pause'); ok(p.x === s.x && p.y === s.y, 'temps figé en pause');
    await u.release(); u.touches = 0; await u.tap(u.btn('Reprendre')); s = await u.step(0.5); ok(s.game === 'flying' && s.c.roll === 0 && s.x !== p.x, 'reprise au neutre', `${u.touches} touche`);
    await u.tapControl('reset', 1.1); s = await u.step(0.3); ok(s.game === 'flying' && Math.abs(s.x) < 60, 'réinitialisation par appui long');
    for (const [label, want] of [['Recommencer', (q) => Math.abs(q.y - 2600) < 40], ['Repartir en altitude', (q) => q.agl > 200]]) {
      await u.air('trainer'); await u.G(() => window.__game.ctx.aircraft.model.crash('terrain')); u.touches = 0; s = await u.until((q) => q.menu === 'crash', 4); ok(s.done && s.t < 2.2, `fiche d'accident`, `après ${s.t.toFixed(1)} s`); if (label === 'Recommencer') await u.shot('accident');
      await u.tap(u.btn(label)); s = await u.step(0.6); ok(s.game === 'flying' && !s.crashed && want(s) && u.touches <= 2, `accident → ${label}`, `${u.touches} touche`); s = await u.step(20); ok(!s.crashed, `${label} : vol sain ensuite`);
    }
    await u.G(() => { const g = window.__game; g.start({ aircraftId: 'trainer', weather: 'clear', time: 10, start: { type: 'air', x: 0, y: g.ctx.world.heightAt(0, 4800) + 90, z: 4800, heading: 90, pitch: -30 } }); }); await u.stick(0, -80); s = await u.until((q) => q.crashed, 12); await u.release(); ok(s.done, 'accident réel au pouce', JSON.stringify((await u.log('crash'))[0]?.[1]?.reason)); await u.step(0.8); await u.shot('accident-reel');
  },

  /** Avion, météo, heure et lieu changés dix fois : la mémoire GPU doit se stabiliser. */
  async fuites(u, ok) {
    const seq = []; const weathers = ['clear', 'cloudy', 'rain', 'fog', 'storm'];
    for (let i = 0; i < 20; i++) {
      seq.push(await u.G(({ i, weathers }) => {
        const g = window.__game, id = ['trainer', 'aero', 'fighter'][i % 3];
        if (i % 4 === 3) g.quitToMenu();
        g.start({ aircraftId: id, weather: weathers[i % 5], time: [9, 13, 20.3, 23][i % 4], missionId: null, start: i % 2 ? { type: 'runway', airportId: 'valmont' } : { type: 'air', x: [-9000, 9000][(i >> 1) % 2], y: 3200, z: 4000, heading: 40 } });
        g.advance(1.2, { throttle: 0.8 }); g.renderOnce(); if (i % 5 === 4) { g.ctx.aircraft.model.crash('terrain'); g.advance(1); g.renderOnce(); }
        const m = g.ctx.renderer.info; return { geo: m.memory.geometries, tex: m.memory.textures, prog: m.programs.length, enfants: g.ctx.scene.children.length, dom: document.querySelectorAll('*').length };
      }, { i, weathers }));
    }
    console.log('     ', seq.map((q) => `${q.geo}/${q.tex}/${q.prog}/${q.dom}`).join(' ')); const a = seq[9], b = seq[19];
    for (const k of ['geo', 'tex', 'prog', 'enfants', 'dom']) ok(b[k] - a[k] <= (k === 'dom' ? 12 : 2), `${k} stable entre le 10e et le 20e départ`, `${a[k]} → ${b[k]}`);
  },

  /** Une mission de chaque catégorie, lancée par les menus et volée par les pilotes des essais jusqu'aux résultats. */
  async missions(u, ok) { await missions(u, ok, ['ecole-decollage', 'anneaux-lac', 'atterrissage-valmont', 'panne-veronne']); },
  async missions2(u, ok) { await missions(u, ok, ['course-viaducs', 'rase-arvane', 'voltige-programme']); },

  async orage(u, ok) {
    for (const id of PLANES) {
      await u.air(id, { weather: 'storm', y: id === 'fighter' ? 3600 : 1500, x: -9000, throttle: 0.7 }); let r = 0, s, bad = 0; for (let t = 0; t < 14; t += 0.5) { s = await u.step(0.5); r = Math.max(r, Math.abs(s.roll)); if (![s.x, s.y, s.g].every(Number.isFinite)) bad++; }
      const h0 = s.hdg; await u.stick(38, 0); s = await u.step(4); if (id === 'trainer') await u.shot('orage'); const d = turned(h0, s.hdg); await u.release(); s = await u.step(4); ok(!bad && !s.crashed && r < 25 && d > (id === 'fighter' ? 3 : 8) && Math.abs(s.roll) < 12, `${id} : orage pilotable au pouce`, `roulis ±${r.toFixed(0)}°, virage ${d.toFixed(0)}°`);
    }
  },

  /** Alertes, horizon, cap, limites de carte, réglage des félicitations. */
  async interface(u, ok) {
    await u.air('trainer', { heading: 0, y: 2600 }); await u.G(() => { window.__game.advance(1); }); let s = await u.step(0.2), h = await u.hud(); ok(Math.abs(+h.vitesse.replace(/\D/g, '') - s.ias * 3.6) < 6 && Math.abs(+h.alt.replace(/\D/g, '') - s.y) < 4, 'HUD : vitesse et altitude', JSON.stringify(h));
    const g = await u.G(() => ({ ...window.__game.ctx.systems.hud.guidance.att })); ok(Math.abs(g.roll - s.roll) < 1 && Math.abs(g.pitch - s.pitch) < 1 && Math.abs(turned(g.heading, s.hdg)) < 1, 'HUD : horizon et cap', JSON.stringify(g));
    // klaxon et bandeau : mêmes instants
    const sync = await u.G(async () => { const { evalAlerts } = await import('/src/audio/Alerts.js'), { PROFILES } = await import('/src/audio/profiles.js'); const g = window.__game, a = {}; let diff = 0, on = 0; g.start({ aircraftId: 'trainer', weather: 'clear', time: 10, flightMode: 'simulation', start: { type: 'air', x: 0, y: 3000, z: 4800, heading: 90, speed: 33, throttle: 0 } }); for (let i = 0; i < 120; i++) { g.advance(0.1, { pitch: Math.min(1, i / 60), throttle: 0 }); const c = g.ctx; evalAlerts(a, c.aircraft.state, c.aircraft.spec, PROFILES.trainer, c.controls, () => -999); const b = c.systems.hud.alerts.stall; if (a.stall) on++; if (a.stall !== b) diff++; } return { diff, on }; });
    ok(sync.on > 5 && sync.diff <= 4, 'klaxon et bandeau de décrochage synchronisés', JSON.stringify(sync));
    await u.air('fighter', { x: 20300, y: 3600, z: 0, speed: 260 }); s = await u.step(3); h = await u.hud(); ok(h.alertes.some((x) => /HORS CARTE/.test(x)), 'bandeau hors carte', h.alertes.join()); await u.shot('hors-carte'); const t = (await u.log('toast')).map((e) => e[1].text); ok(t.some((x) => /demi-tour/.test(x)), 'message hors carte', t.join());
    await u.G(() => window.__game.ctx.systems.menu.show('settings', { tab: 'ui' })); await wait(300); const sw = u.page.locator('.opt').filter({ hasText: 'Félicitations en vol' }).locator('[role=switch],button').first(); await u.tap(sw); ok(await u.G(() => window.__game.ctx.settings.get('flightTips') === false), 'réglage « Félicitations en vol »'); await u.shot('reglage-felicitations'); await u.tap(sw);
  },
};

async function missions(u, ok, ids) {
  await u.G(async () => { window.__pilots ??= await import('/test/missions.helpers.mjs'); });
  for (const id of ids) {
    await u.home(); await u.G(() => window.__game.ctx.systems.missions.clearRecords()); const title = await u.G((k) => window.__game.ctx.systems.missions.list.find((m) => m.id === k).title, id);
    await u.tap(u.btn('Missions')); await u.tap(u.page.locator('.mlist .row').filter({ hasText: title })); await u.tap(u.btn('Lancer la mission')); let s = await u.step(0.3); ok(s.game === 'flying', `${title} : lancée depuis les menus`, `${u.touches} touches`);
    let r; for (let k = 0; k < 40; k++) {
      r = await u.G((first) => {
        const g = window.__game, c = g.ctx, P = window.__pilots, sys = c.systems.missions, H = 1 / 60;
        if (first) {
          const def = sys.defs.get(c.mission.id), st = sys._setup(def, c.aircraft.id), sim = { ctx: c, s: c.aircraft.state, c: c.controls, spec: c.aircraft.spec };
          window.__p = def.mode === 'landing' ? new P.LandingPilot(sim, st.landing, { dead: def.engineOut }) : def.mode === 'aerobatics' ? new P.AcroPilot(sim, def.program, st.center) : def.mode === 'takeoff' || def.mode === 'circuit' ? new P.SchoolPilot(sim, st.circuit, sys.mode.gates, def.mode === 'circuit') : new P.CoursePilot(sim, st.course);
          if (def.engineOut) window.__p.ld *= 0.85;    // le vent varie d'une partie à l'autre : garder de la hauteur face au vent
        }
        for (let i = 0; i < 20 && c.state === 'flying'; i++) g.advance(0.5, () => { if (c.state === 'flying') window.__p.update(H); return { ...c.controls }; });
        return { state: c.state, menu: c.systems.menu.current, obj: c.mission?.objective };
      }, !k);
      if (k === 1) await u.shot(`mission-${id}`); if (r.state !== 'flying') break;
    }
    const log = await u.log(), end = log.find((e) => /mission:(complete|fail)/.test(e[0])); ok(r.menu === 'results' && end?.[0] === 'mission:complete', `${title} : écran de résultats`, `${JSON.stringify(end?.[1]?.value ?? end?.[1]?.reason)} ${end?.[1]?.medal ?? ''}`);
    await wait(250); await u.shot(`resultat-${id}`);
    const saved = await u.G((k) => ({ mem: window.__game.ctx.systems.missions.getRecords(k)[0]?.value, disk: JSON.parse(localStorage.getItem('alpineflight.records.v1') || '{}')[k]?.[0]?.value }), id); ok(saved.mem === end?.[1]?.value && saved.disk === saved.mem, `${title} : record enregistré`, String(saved.disk));
    await u.tap(u.btn('Menu')); await u.step(0.2); ok(await u.G(() => window.__game.ctx.systems.menu.current) === 'missions', `${title} : retour à la liste`);
    await u.home(); await u.tap(u.btn('Records')); ok(await u.page.locator('.mlist .row').filter({ hasText: title }).count() === 1, `${title} : relu dans Records`);
  }
}
