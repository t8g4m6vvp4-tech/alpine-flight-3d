/** Scénarios sans rendu : vrai relief, vrais ouvrages, vrais arbres, vrai modèle de vol. Chacun reçoit ok(condition, texte, détail). */
import { makeSim, missionSim, world, H, DEG, SPECS, LandingPilot, CoursePilot } from '../../test/missions.helpers.mjs';
import { rng, isFiniteState } from '../../test/physics.helpers.mjs';
import { Autopilot } from '../../src/physics/autopilot.js';
import { Colliders } from '../../src/physics/Colliders.js';
import { assemble } from '../../src/world/structures/assemble.js';
import { Placement } from '../../src/world/vegetation/Placement.js';
import { BridgeWatch } from '../../src/missions/FreeFlight.js';
import { aimAlong } from '../../src/missions/courses.js';
import { runwayFrame } from '../../src/missions/geo.js';
import { RUNWAY_NEED, runwayStart } from '../../src/ui/nav.js';
import { evalAlerts } from '../../src/audio/Alerts.js';
import { PROFILES } from '../../src/audio/profiles.js';
import { measure } from './feel.mjs';

const colliders = new Colliders(), trees = new Placement(world);
await assemble(world, colliders);
const PLANES = ['trainer', 'aero', 'fighter'];
const real = (m) => { m.ctx.colliders = colliders; m.ctx.systems.vegetation = { treeHit: (p, r) => trees.hit(p.x, p.y, p.z, r) }; return m; };
const plane = (id, o = {}) => real(makeSim(id, { world, ...o }));
const reason = (m) => m.first('crash')?.data.reason || '';

export const SIM = {
  sensations(ok) {
    const r = Object.fromEntries(PLANES.map((id) => [id, measure(id)])), t = r.trainer, a = r.aero, f = r.fighter;
    for (const id of PLANES) {
      const m = r[id]; console.log('   ', JSON.stringify(m));
      ok(m.roulisDelai < 0.4 && m.gDelai < 0.55, `${id} : réponse au manche`, `${m.roulisDelai} s en roulis, ${m.gDelai} s en tangage`);
      ok(Math.abs(m.libreAlt) < 25 && Math.abs(m.libreRoulis) < 1, `${id} : stable une minute mains libres`, `${m.libreAlt} m`);
      ok(m.t45 < 1.6 && m.pertVirage > -15 && m.tPlat < 3, `${id} : virage à 45° facile, sans perte d'altitude, retour à plat`, `${m.t45} s, ${m.pertVirage} m, ${m.tPlat} s`);
      ok(m.decrochage.roulis < 15 && m.decrochage.stall < 0.3, `${id} : protégé du décrochage en Assisté`, JSON.stringify(m.decrochage));
      ok(m.looping.tour >= 350 && m.looping.perte > (id === 'fighter' ? -120 : -90), `${id} : looping manche tiré`, JSON.stringify(m.looping));
    }
    ok(t.tonneau.perte > -90, 'trainer : tonneau assisté', `${t.tonneau.perte} m`); ok(a.tonneau.perte > -40 && f.tonneau.perte > -50, 'voltige et chasseur : tonneau assisté');
    ok(a.roulisMax > 180 && f.roulisMax > 150 && f.gMax > 6.5 && f.looping.haut > 800, 'chasseur et voltige impressionnants', `${a.roulisMax}°/s, ${f.roulisMax}°/s, ${f.gMax} g`);
    const s = measure('trainer', 'simulation'), v = measure('aero', 'simulation');
    ok(s.decrochage.stall > 0.9 && v.decrochage.stall > 0.9, 'Simulation : décrochage franc'); ok(s.vrille.tours > 1 && v.vrille.tours > 1, 'Simulation : vrille', `${s.vrille.tours} et ${v.vrille.tours} tours`);
    ok(Math.abs(s.sortieVrille.taux) < 40 && Math.abs(v.sortieVrille.taux) < 40, 'Simulation : sortie de vrille');
  },

  decollages(ok) {
    for (const id of PLANES) for (const a of world.meta.airports) {
      const rw = a.runways[0]; if (rw.length < RUNWAY_NEED[id]) continue;
      const m = plane(id), f = runwayFrame(rw, runwayStart(a).reverse), back = Math.min(35, rw.length * 0.06);
      m.runway({ x: f.x + f.sx * back, z: f.z + f.sz * back, heading: f.heading, pitch: Math.atan(f.slope) / DEG, flaps: id === 'trainer' ? 0.5 : 0 }); m.c.throttle = 1;
      m.run(80, () => m.s.crashed);
      ok(!m.s.crashed && m.s.agl > 40, `${id} ${a.id} : gaz à fond, mains libres`, `${m.first('liftoff')?.t.toFixed(0)} s, puis ${Math.round(m.s.agl)} m sol ${reason(m)}`);
    }
  },

  atterrissages(ok) {
    for (const id of PLANES) for (const a of world.meta.airports) {
      const rw = a.runways[0]; if (rw.length < RUNWAY_NEED[id]) { console.log(`     ${id} ${a.id} : piste trop courte (${rw.length} m)`); continue; }
      const m = plane(id), f = runwayFrame(rw), aim = aimAlong(f.length), dist = id === 'fighter' ? 3800 : 2600, glide = 4;
      const start = { x: f.x + f.sx * (aim - dist) - f.sz * 90, z: f.z + f.sz * (aim - dist) + f.sx * 90, y: f.y + f.slope * aim + dist * Math.tan(glide * DEG), heading: f.heading, speed: m.spec.vapp * 1.25, throttle: 0.4, gearDown: true, flaps: 0.5 };
      m.air(start); const p = new LandingPilot(m, { frame: f, aim, glide });
      m.run(240, (t) => { p.update(H); if (p.phase === 'roll') m.c.brake = Math.min(1, m.c.brake * 2.2); return m.s.crashed || (t > 20 && m.s.onGround && m.s.velocity.length() < 0.3); });
      const along = (m.s.position.x - f.x) * f.sx + (m.s.position.z - f.z) * f.sz, vz = m.first('touchdown')?.data.verticalSpeed;
      ok(!m.s.crashed && !m.s.damaged && m.s.onGround && along < f.length, `${id} ${a.id} : posé et arrêté`, `${vz?.toFixed(1)} m/s, arrêt à ${Math.round(along)}/${Math.round(f.length)} m ${reason(m)}`);
    }
  },

  /**
   * Débutant en Assisté : il regarde les instruments trois fois par seconde, réagit 0,3 s plus tard, ne connaît que quelques
   * positions du pouce et vise à ±15 %. Décollage, tour de piste, atterrissage de l'avion-école à Valmont, dix essais.
   */
  debutant(ok) {
    const f = runwayFrame(world.meta.airports[0].runways[0]), aim = 500; let good = 0, flown = 0; const notes = [];
    for (let seed = 1; seed <= 10; seed++) {
      const m = plane('trainer'), R = rng(seed), { s, c } = m, queue = []; let phase = 'roulage', next = 0, t0 = 0;
      const say = (o) => queue.push({ t: m.t + 0.3, o }), step = (x) => { const a = Math.abs(x), v = a < 0.08 ? 0 : a < 0.3 ? 0.2 : a < 0.55 ? 0.4 : 0.65; return Math.sign(x) * v * (0.85 + 0.3 * R()); };
      const wrap = (d) => ((d + 540) % 360) - 180;
      m.runway({ x: f.x + f.sx * 35, z: f.z + f.sz * 35, heading: f.heading, flaps: 0.5 }); c.throttle = 1;
      const t = m.run(420, () => {
        while (queue.length && queue[0].t <= m.t) Object.assign(c, queue.shift().o);
        if (s.crashed || (phase === 'arret' && s.velocity.length() < 0.5)) return true;
        if (m.t < next) return false; next = m.t + 0.33;
        const dx = s.position.x - f.x, dz = s.position.z - f.z, along = dx * f.sx + dz * f.sz, cross = -dx * f.sz + dz * f.sx, h = s.position.y - f.y;
        const turn = (hdg) => step(wrap(hdg - s.heading) / 60);
        if (phase === 'roulage') { say({ pitch: s.ias > 30 ? 0.35 : 0 }); if (s.agl > 40) phase = 'montee'; }
        else if (phase === 'montee') { say({ pitch: 0, roll: turn(f.heading) }); if (h > 200) { phase = 'virage'; } }
        else if (phase === 'virage') { say({ roll: turn(f.heading - 180 + (Math.abs(wrap(f.heading - 120 - s.heading)) > 65 ? 60 : 0)), pitch: 0, throttle: 0.7 }); if (Math.abs(wrap(f.heading - 180 - s.heading)) < 8) { phase = 'arriere'; } }
        else if (phase === 'arriere') { say({ roll: turn(f.heading - 180 + (cross > -1150 ? 12 : cross < -1500 ? -12 : 0)), pitch: h > 300 ? -0.08 : h < 200 ? 0.12 : 0, throttle: h > 300 ? 0.45 : 0.62 }); if (along < -2600) { phase = 'base'; } }
        else if (phase === 'base') { say({ roll: turn(f.heading + 90), pitch: 0, throttle: 0.55 }); if (cross > -420) phase = 'finale'; }
        else if (phase === 'finale') {
          const off = Math.max(-30, Math.min(30, -cross * 0.2)), want = (aim - along) * 0.0612, d = h - want;
          say({ roll: turn(f.heading + off), pitch: Math.abs(d) < 8 ? 0 : d > 0 ? -0.1 : 0.12, throttle: s.ias > 40 ? 0.2 : s.ias < 35 ? 0.7 : 0.45, flaps: 1 });
          if (s.agl < 9) { phase = 'arrondi'; t0 = m.t; say({ throttle: 0, roll: 0, pitch: 0.12 }); }
        } else if (phase === 'arrondi') { say({ throttle: 0, roll: 0, pitch: s.verticalSpeed < -1.6 ? 0.22 : s.verticalSpeed < -0.7 ? 0.08 : 0 }); if (s.onGround) { phase = 'arret'; say({ pitch: 0, brake: 1, throttle: 0 }); } }
        return false;
      });
      if (!s.crashed && s.agl > 0 || phase !== 'roulage') flown++;
      const td = m.first('touchdown') && m.events.filter((e) => e.name === 'touchdown').at(-1), dx = s.position.x - f.x, dz = s.position.z - f.z, cross = Math.abs(-dx * f.sz + dz * f.sx), fine = phase === 'arret' && !s.crashed && !s.damaged && cross < f.width / 2;
      if (fine) good++; notes.push(fine ? `${Math.abs(td.data.verticalSpeed).toFixed(1)} m/s` : `${phase} ${reason(m) || (s.damaged ? 'endommagé' : `écart ${Math.round(cross)} m`)} (${Math.round(t)} s)`);
    }
    ok(flown === 10, 'décollage et virage du premier coup', `${flown}/10`); ok(good >= 9, 'tour de piste posé du premier coup', `${good}/10 : ${notes.join(', ')}`);
  },

  freinage(ok) {
    for (const id of PLANES) for (const surf of ['asphalt', 'grass']) {
      const m = makeSim(id); m.ctx.world.surfaceAt = () => surf; m.runway({ speed: m.spec.vapp * 0.93 }); m.c.brake = 1; m.c.airbrake = m.spec.hasAirbrake ? 1 : 0;
      m.run(60, () => m.s.velocity.length() < 0.5 || m.s.crashed); ok(!m.s.damaged && m.s.pitchDeg > -8, `${id} : bouton FREIN tenu à fond sur ${surf === 'grass' ? 'herbe' : 'bitume'}`, `arrêt en ${Math.round(-m.s.position.z)} m`);
    }
  },

  accidents(ok) {
    for (const id of PLANES) {
      const V = SPECS[id].cruiseSpeed, hit = (o, want, label, secs = 40, fn) => { const m = plane(id); m.air({ throttle: 0.6, ...o }); m.run(secs, () => { fn?.(m); return m.s.crashed; }); ok(m.s.crashed && want.includes(reason(m)), `${id} : ${label}`, `${reason(m) || 'aucun choc'}`); ok(isFiniteState(m.s), `${id} : état sain après ${label}`); };
      const rw = world.meta.airports[0].runways[0], lake = world.meta.lakes[0], br = world.meta.bridges.find((b) => b.type === 'viaduct' && b.clearance > 60), city = world.meta.towns.find((t) => t.type === 'city'), pk = world.meta.peaks[0];
      hit({ x: rw.x, y: rw.y + 120, z: rw.z, heading: rw.heading, pitch: -25, speed: V, gearDown: true }, ['hardLanding', 'terrain'], 'atterrissage trop dur', 20, (m) => { m.c.pitch = -0.3; });
      hit({ x: pk.x - 2500, y: pk.y - 500, z: pk.z, heading: 90, speed: V }, ['terrain'], 'relief', 60);
      hit({ x: lake.x, y: lake.level + 90, z: lake.z, heading: 40, pitch: -12, speed: V }, ['water'], 'eau', 30, (m) => { m.c.pitch = -0.25; });
      const cx = (br.a[0] + br.b[0]) / 2, cy = (br.a[1] + br.b[1]) / 2, cz = (br.a[2] + br.b[2]) / 2, l = Math.hypot(br.b[0] - br.a[0], br.b[2] - br.a[2]), nx = -(br.b[2] - br.a[2]) / l, nz = (br.b[0] - br.a[0]) / l, d = 220;
      hit({ x: cx - nx * d, y: cy - 1.5, z: cz - nz * d, heading: Math.atan2(nx, -nz) / DEG, speed: V }, ['bridge', 'deck', 'pier', 'viaduct', 'cable'], `tablier de ${br.name}`, 12);
      const b = nearest(city, 'building|house|church|tower'); hit({ x: b.x - 260, y: b.y, z: b.z, heading: 90, speed: V }, ['building', 'house', 'church', 'tower', 'hangar', 'pylon', 'cable', 'tree'], `bâtiment de ${city.name}`, 12);
      const w = forest(); hit({ x: w.x - 150, y: w.y + 5, z: w.z, heading: 90, speed: V }, ['tree'], 'forêt', 10);
    }
  },

  viaducs(ok) {
    for (const b of world.meta.bridges.filter((q) => q.clearance >= 30)) for (const id of PLANES) {
      if (TIGHT.includes(b.name)) { if (id === 'trainer') console.log(`     ${b.name} : ravin trop court pour un passage droit, non essayé`); continue; }
      const run = under(id, b);
      ok(run.ok, `${id} : sous ${b.name}`, run.why);
    }
  },

  plane(ok) {
    for (const id of PLANES) {
      const m = makeSim(id); m.air({ y: 2000, speed: SPECS[id].bestGlideSpeed * 1.05, engineOn: false, throttle: 0 }); const ap = new Autopilot(m.ctx), z0 = m.s.position.z;
      m.run(60, () => { ap._fly(H, 0, -0.1 + (m.s.ias - SPECS[id].bestGlideSpeed) * 0.012); m.c.engineOn = false; });
      const fin = (z0 - m.s.position.z) / (2000 - m.s.position.y);
      ok(fin > 5 && fin < 16 && !m.s.crashed && m.s.stall < 0.2, `${id} : plané moteur coupé`, `finesse ${fin.toFixed(1)}, ${Math.round(m.s.ias * 3.6)} km/h`);
      const h = makeSim(id); h.air({ y: 1500, engineOn: false, throttle: 0 }); h.run(30); ok(h.s.stall < 0.2 && h.s.ias > SPECS[id].vs, `${id} : moteur coupé, manche lâché, l'avion garde sa vitesse`, `${Math.round(h.s.ias * 3.6)} km/h, ${Math.round(1500 - h.s.position.y)} m perdus`);
    }
  },

  async limites(ok) {
    const m = await missionSim('fighter', null, { start: { type: 'air', x: 19800, y: 3500, z: 0, heading: 90, speed: 300 } }); let calls = 0;
    m.ctx.game = { lastStart: {}, start: (o) => { calls++; m.air(o.start); } };
    m.run(3, () => { m.sys.fixedUpdate(H); m.sys.update(H); });
    const toast = m.events.find((e) => e.name === 'toast' && /région/.test(e.data.text)); ok(toast && m.ctx.outside, 'message hors carte', toast?.data.text);
    m.run(70, () => { m.sys.fixedUpdate(H); m.sys.update(H); return calls > 0; }); m.run(1, () => { m.sys.update(H); });
    ok(calls === 1 && !m.ctx.outside && Math.abs(m.s.position.x) < 20480 && !m.s.crashed, 'ramené au bord, tourné vers le centre', `cap ${Math.round(m.s.heading)}`);
  },

  endurance(ok) {
    for (const id of PLANES) for (const mode of ['assisted', 'simulation']) {
      const R = rng(7), g = [0, 0, 0], m = plane(id, { mode, wind: (p, t, o) => o.set(9 + 7 * Math.sin(t * 1.7 + p.x * 0.01), 5 * Math.sin(t * 2.3 + p.z * 0.02), 6 * Math.cos(t * 1.1)) });
      const place = () => m.air({ x: (R() - 0.5) * 30000, y: 4500, z: (R() - 0.5) * 30000, heading: R() * 360 }); place(); let bad = 0, crashes = 0, next = 0;
      m.run(600, (t) => {
        if (t >= next) { next = t + 0.4 + R() * 3; for (let i = 0; i < 3; i++) g[i] = R() < 0.35 ? 0 : (R() * 2 - 1); m.c.throttle = R(); m.c.afterburner = R() > 0.8; m.c.flaps = R() > 0.8 ? 1 : 0; m.c.gearDown = R() > 0.7; m.c.airbrake = R() > 0.8 ? 1 : 0; }
        m.c.pitch = g[0]; m.c.roll = g[1]; m.c.yaw = g[2];
        if (!isFiniteState(m.s)) bad++; if (m.s.crashed) { crashes++; place(); }
      });
      ok(!bad && !m.model.recoveries, `${id} ${mode} : 10 min de commandes aléatoires en rafales`, `${crashes} accidents, ${bad} états invalides, ${m.model.recoveries} rattrapages`);
    }
  },

  /** Vrai orage du jeu, au ras des nuages : l'Assisté tient l'assiette, un virage reste possible. */
  async orage(ok) {
    const { WeatherSystem } = await import('../../src/weather/WeatherSystem.js');
    for (const id of PLANES) {
      const m = plane(id), { ctx } = m; Object.assign(ctx, { camera: { position: m.s.position }, paused: false }); Object.assign(ctx.env, { sunDir: { x: 0.3, y: 0.8, z: 0.2 }, lightning: 0, timeOfDay: 12 });
      const w = new WeatherSystem(ctx); await w.init(); w.setWeather('storm', true);
      m.air({ x: -9000, y: id === 'fighter' ? 4600 : 1900, z: 4800, heading: 90, throttle: 0.7 }); let r = 0, p = 0, g0 = 9, g1 = -9, tb = 0, st = 0; const y0 = m.s.position.y;
      m.run(60, (t) => { w.fixedUpdate(H); if (Math.round(t / H) % 2 === 0) w.update(H * 2); r = Math.max(r, Math.abs(m.s.rollDeg)); p = Math.max(p, Math.abs(m.s.pitchDeg)); g0 = Math.min(g0, m.s.gForce); g1 = Math.max(g1, m.s.gForce); tb = Math.max(tb, m.s.turbulence); st = Math.max(st, m.s.stall); return m.s.crashed; });
      const dy = m.s.position.y - y0; m.c.roll = 0.6; m.run(6, () => { w.fixedUpdate(H); }); const bank = m.s.rollDeg; m.c.roll = 0; m.run(5, () => { w.fixedUpdate(H); });
      ok(!m.s.crashed && r < 25 && p < 20 && st < 0.3 && Math.abs(dy) < 250 && bank > 20 && Math.abs(m.s.rollDeg) < 12, `${id} : orage pilotable`, `roulis ±${r.toFixed(0)}°, tangage ±${p.toFixed(0)}°, ${g0.toFixed(1)} à ${g1.toFixed(1)} g, turbulence ${tb.toFixed(2)}, dérive ${dy.toFixed(0)} m, virage ${bank.toFixed(0)}°`);
      ok(tb > 0.1 && g1 - g0 > 0.2, `${id} : l'orage se sent`);
    }
  },

  async alertes(ok) {
    // courses et vol rasant : la voix « TERRAIN » ne doit pas hurler tant que le tracé est suivi
    for (const [mid, id] of [['course-canyon', 'aero'], ['course-viaducs', 'trainer'], ['rase-vallee', 'fighter'], ['rase-arvane', 'trainer'], ['course-massif', 'fighter']]) {
      const count = [];
      for (const low of [false, true]) {
        const m = await missionSim(id, mid, { mode: id === 'trainer' ? 'assisted' : 'simulation' }); real(m); const p = new CoursePilot(m, m.sys._setup(m.sys.defs.get(mid), id).course), a = {}; let n = 0, on = 0;
        m.play(400, () => { p.update(H); if (++n % 12 === 0 && evalAlerts(a, m.s, m.spec, PROFILES[id], m.c, (x, z) => Math.max(world.heightAt(x, z), world.waterHeightAt(x, z)), low).terrain) on++; });
        count.push(Math.round((1200 * on) / n));
      }
      ok(count[1] <= 6, `${mid} : alerte TERRAIN`, `${count[1]} % du temps (sans atténuation : ${count[0]} %)`);
    }
    // l'alerte réduite prévient toujours avant un impact réel
    const pk = world.meta.peaks[0], m = plane('trainer'), a = {}; m.air({ x: pk.x - 2500, y: pk.y - 500, z: pk.z, heading: 90 }); let first = null, off = 0;
    const t = m.run(60, (t) => { if (evalAlerts(a, m.s, m.spec, PROFILES.trainer, m.c, (x, z) => world.heightAt(x, z), true).terrain) { first ??= t; off = 0; } else if ((off += H) > 0.3) first = null; return m.s.crashed; });
    ok(first !== null && t - first > 1, 'alerte réduite : prévient avant l’impact', `${(t - first).toFixed(1)} s`);
  },
};

/** Ravins qui se referment à moins de 60 m du tablier : pas de passage droit pour un pilote automatique. */
const TIGHT = ['Pont du Diable', 'Pont des Moines'];
/** Traverse un ouvrage en ligne droite, à plat ou en descente, par le couloir le plus long et le mieux dégagé. */
function under(id, b) {
  const l = Math.hypot(b.b[0] - b.a[0], b.b[2] - b.a[2]), ex = (b.b[0] - b.a[0]) / l, ez = (b.b[2] - b.a[2]) / l; let best = null;
  for (const L of [260, 120, 60]) {
    for (let u = 0.1; u < 0.91; u += 0.02) for (let ang = -50; ang <= 50; ang += 10) for (const side of [0, 180]) for (const g of [0, -0.1, -0.2]) {
      const w = (Math.atan2(ex, -ez) / DEG + 90 + ang + side) * DEG, sx = Math.sin(w), sz = -Math.cos(w), x = b.a[0] + (b.b[0] - b.a[0]) * u, z = b.a[2] + (b.b[2] - b.a[2]) * u, deck = b.a[1] + (b.b[1] - b.a[1]) * u;
      for (const drop of [14, 20, 28, 40, 60]) {
        const y = deck - drop; let clear = 1e9;
        for (let d = -L; d <= L && clear > 9; d += 8) clear = trees.hit(x + sx * d, y + g * d - 1, z + sz * d, 7) ? 0 : Math.min(clear, y + g * d - Math.max(world.heightAt(x + sx * d, z + sz * d), world.waterHeightAt(x + sx * d, z + sz * d)));
        if (clear < 9 || (best && clear <= best.clear)) continue;
        if (colliders.sweep({ x: x - sx * L, y: y - g * L, z: z - sz * L }, { x: x + sx * L, y: y + g * L, z: z + sz * L }, SPECS[id].wingSpan / 2 + 1.5)) continue;
        best = { clear, x, y, z, w, sx, sz, drop, g, L };
      }
    }
    if (best) break;
  }
  if (!best) return { ok: false, why: 'aucun passage rectiligne dégagé' };
  const names = [], m = plane(id), watch = new BridgeWatch(world.meta, (n) => names.push(n)), q = { x: 0, y: 0, z: 0 }, { L, g } = best, V = SPECS[id].cruiseSpeed;
  m.air({ x: best.x - best.sx * L, y: best.y - g * L, z: best.z - best.sz * L, heading: best.w / DEG, pitch: Math.atan(g) / DEG, speed: V, throttle: g ? 0.3 : 0.65 }); Object.assign(q, { x: m.s.position.x, y: m.s.position.y, z: m.s.position.z });
  m.run((L * 1.9) / V, () => { watch.step(H, q, m.s.position); q.x = m.s.position.x; q.y = m.s.position.y; q.z = m.s.position.z; return m.s.crashed; });
  return { ok: !m.s.crashed && names.includes(b.name), why: `${best.drop} m sous le tablier, ${Math.round(best.clear)} m du sol, couloir de ${2 * L} m${g ? ' en descente' : ''}, ${reason(m) || (names.includes(b.name) ? 'reconnu' : 'non reconnu')}` };
}
function nearest(town, kinds) {
  const re = new RegExp(kinds), p = { x: town.x, y: world.heightAt(town.x, town.z) + 8, z: town.z }; let best = null, bd = Infinity;
  colliders.query(p, 600, (c) => { if (c.type !== 'box' || !re.test(c.kind || 'building')) return; const y = Math.min(c.maxY - 2, c.y ?? c.maxY), d = Math.hypot(c.x - p.x, c.z - p.z) - c.maxY + world.heightAt(c.x, c.z); if (d < bd) { bd = d; best = { x: c.x, y: Math.max(y, world.heightAt(c.x, c.z) + 5), z: c.z }; } });
  return best;
}
/** Point de forêt dense à peu près plat. */
function forest() {
  for (let x = -9000; x < 9000; x += 170) for (let z = -9000; z < 9000; z += 170) {
    const h = world.heightAt(x, z); if (world.surfaceAt(x, z) !== 'forest' || world.slopeAt(x, z) > 0.12) continue;
    let flat = true, n = 0; for (let d = -150; d <= 250; d += 10) { if (Math.abs(world.heightAt(x + d, z) - h) > 14) flat = false; if (world.surfaceAt(x + d, z) === 'forest') n++; }
    if (flat && n > 30) return { x, y: h, z };
  }
  return null;
}
