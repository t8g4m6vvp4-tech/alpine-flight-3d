/** Règles, records, portes, notation et détecteur de figures. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, missionSim, world, H, DEG, SPECS } from './missions.helpers.mjs';
import { rng } from './physics.helpers.mjs';
import { crossGate, clearBridgeGates, HIT, MISS, NONE } from '../src/missions/gates.js';
import { Records, medalFor } from '../src/missions/records.js';
import { MISSIONS, CATEGORIES } from '../src/missions/catalog.js';
import { FigureDetector } from '../src/missions/FigureDetector.js';
import { LandingJudge } from '../src/missions/LandingJudge.js';
import { MissionSystem } from '../src/missions/MissionSystem.js';
import { BridgeWatch } from '../src/missions/FreeFlight.js';
import { clamp } from '../src/missions/geo.js';

const V = (x, y, z) => ({ x, y, z });

test('catalogue : contrat complet et médailles ordonnées', () => {
  assert.ok(MISSIONS.length >= 16, `${MISSIONS.length} missions`);
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
  for (const m of MISSIONS) {
    assert.ok(CATEGORIES.some((c) => c.id === m.category), m.id);
    for (const k of ['title', 'description', 'icon', 'mode', 'weather']) assert.ok(m[k], `${m.id}.${k}`);
    assert.ok(m.aircraft.length && m.aircraft.every((a) => SPECS[a]), m.id);
    assert.ok([1, 2, 3].includes(m.difficulty) && ['time', 'score', 'distance'].includes(m.unit), m.id);
    const { gold, silver, bronze } = m.medals;
    assert.ok(m.unit === 'time' ? gold < silver && silver < bronze : gold > silver && silver > bronze, `${m.id} médailles`);
  }
});

test('prepare : options jouables pour chaque mission et chaque avion', () => {
  const sys = new MissionSystem({ world, bus: { on: () => () => {}, emit() {} }, settings: { get() {} } });
  for (const m of sys.list) for (const id of m.aircraft) {
    const o = sys.prepare(m.id, id), s = o.start;
    assert.equal(o.missionId, m.id); assert.equal(o.aircraftId, id);
    if (s.type === 'air') assert.ok([s.x, s.y, s.z, s.heading].every(Number.isFinite) && s.y > world.heightAt(s.x, s.z) + 20, `${m.id} ${id} départ au-dessus du sol`);
  }
  assert.equal(sys.prepare('course-massif', 'trainer').aircraftId, 'fighter', 'avion non autorisé remplacé');
});

test('porte : franchie par segment, à 600 m/s comme à 15 m/s, quel que soit le pas', () => {
  const g = { x: 0, y: 500, z: 0, nx: 0, ny: 0, nz: -1, radius: 25, shape: 0 };
  for (const v of [15, 90, 600]) for (const dt of [1 / 240, 1 / 120, 1 / 20]) for (const x of [0, 24, 26]) {
    let hits = 0, misses = 0, time = 0;
    for (let i = 0, z = 200.3; z > -200; i++, z -= v * dt) { const o = { t: 0, off: 0 }, r = crossGate(g, V(x, 500, z), V(x, 500, z - v * dt), o); if (r === HIT) hits++; else if (r === MISS) misses++; if (r !== NONE) time = (i + o.t) * dt; }
    assert.equal(hits + misses, 1); assert.equal(hits, x < 25 ? 1 : 0);
    assert.ok(Math.abs(time - 200.3 / v) < 1e-6, 'instant exact');
  }
  assert.equal(crossGate(g, V(0, 500, -5), V(0, 500, 5)), NONE, 'à contresens');
  const sq = { ...g, shape: 1 };
  assert.equal(crossGate(sq, V(20, 520, 1), V(20, 520, -1)), HIT, 'coin du cadre');
  assert.equal(crossGate(g, V(20, 520, 1), V(20, 520, -1)), MISS, 'hors du cercle');
});

test('porte sous un pont : décalée seulement si une pile gêne', () => {
  const mk = () => ({ x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: -1, radius: 24, bridge: 'P' }), a = mk(), b = mk();
  clearBridgeGates([a], { sweep: () => null }); assert.equal(a.x, 0);
  clearBridgeGates([b], { sweep: (p) => (Math.abs(p.x) < 12 ? {} : null) }); assert.equal(Math.abs(b.x), 14);
});

test('records : tri, top 5, record, médaille, persistance et stockage défaillant', () => {
  const mem = new Map(), st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const def = { id: 'x', unit: 'time', medals: { gold: 60, silver: 70, bronze: 90 } }, r = new Records(st);
  assert.equal(r.add(def, 80, 'aero'), true); assert.equal(r.add(def, 85, 'aero'), false); assert.equal(r.add(def, 59, 'trainer'), true);
  for (const v of [100, 61, 62, 63]) r.add(def, v, 'aero');
  const again = new Records(st).get('x');
  assert.deepEqual(again.map((e) => e.value), [59, 61, 62, 63, 80]);
  assert.equal(again[0].medal, 'gold'); assert.ok(again[0].date && again[0].aircraftId === 'trainer');
  assert.equal(medalFor(def, 95), null); assert.equal(medalFor({ ...def, unit: 'score', medals: { gold: 9, silver: 5, bronze: 2 } }, 5), 'silver');
  for (const bad of ['{', '[]', 'null', '{"x":3}', '{"x":[null,{"value":"a"}]}']) { mem.set('alpineflight.records.v1', bad); assert.deepEqual(new Records(st).get('x'), []); }
  const broken = { getItem() { throw new Error('interdit'); }, setItem() { throw new Error('plein'); }, removeItem() { throw new Error('non'); } }, b = new Records(broken);
  assert.equal(b.add(def, 50, 'aero'), true); b.clear(); assert.deepEqual(b.get('x'), []); assert.deepEqual(b.get('constructor'), []);
});

test('note d’atterrissage : décroît avec l’écart, la brutalité, la vitesse et les rebonds', () => {
  const f = { x: 0, y: 0, z: 0, sx: 0, sz: -1, heading: 0, slope: 0, length: 800, width: 40 };
  const run = ({ along = 160, cross = 0, vs = 1, speed = 34, heading = 0, stop = 350, bounce = 0 }) => {
    const j = new LandingJudge(f, 160, SPECS.trainer), s = { position: V(cross, 0, -along), heading, velocity: V(0, 0, -speed), onGround: true, agl: 0 };
    j.touchdown({ verticalSpeed: -vs, speed }, s);
    for (let i = 0; i < bounce; i++) { s.onGround = false; for (let k = 0; k < 80; k++) j.step(H, s); s.onGround = true; j.touchdown({ verticalSpeed: -vs, speed }, s); }
    s.position = V(cross, 0, -stop); s.velocity = V(0, 0, 0); for (let i = 0; i < 120; i++) j.step(H, s);
    assert.ok(j.stopped); return { s: j.score(), j };
  };
  const best = run({}).s;
  assert.ok(best >= 985, `idéal ${best}`);
  for (const o of [{ along: 300 }, { cross: 12 }, { vs: 3 }, { speed: 46 }, { heading: 10 }, { stop: 780 }, { stop: 900 }, { bounce: 2 }]) assert.ok(run(o).s < best - 30, `${JSON.stringify(o)} ${run(o).s}`);
  assert.equal(run({ along: -40 }).j.onRunway, false); assert.equal(run({ cross: 40 }).j.onRunway, false);
  const j = new LandingJudge(f, 160, SPECS.trainer), s = { position: V(0, 0, -160), heading: 0, velocity: V(0, 5, -40), onGround: false, agl: 40 };
  j.touchdown({ verticalSpeed: -1, speed: 40 }, s); j.step(H, s); assert.equal(j.touched, false, 'remise de gaz');
});

// ---- figures volées par le vrai modèle ----
function fly(id, mode, air, secs, fn) {
  const m = makeSim(id, { mode }).air({ y: 2800, throttle: 1, ...air }), out = [], d = new FigureDetector((f) => { assert.ok(f.name && f.points > 0 && f.quality >= 0.5 && f.quality <= 1); out.push(f.id); }), st = { a: 0, r: 0, n: 0, w: 0 };
  m.run(secs, (t) => { d.update(H, m.s); st.a += m.s.angularVelocity.x * H; st.r -= m.s.angularVelocity.z * H; fn(m.c, m.s, t, st); });
  return out;
}
const level = (c) => { c.pitch = 0; c.roll = 0; c.yaw = 0; };
const SPEED = { trainer: 66, aero: 100, fighter: 230 };

test('figures reconnues en mode assisté : tonneau, looping, Immelmann, retournement, huit cubain', () => {
  for (const id of ['trainer', 'aero', 'fighter']) {
    assert.deepEqual(fly(id, 'assisted', { speed: SPEED[id] }, 30, (c, s, t, k) => { if (k.a < 6.1) c.pitch = 1; else level(c); }), ['loop'], `${id} looping`);
    assert.deepEqual(fly(id, 'assisted', { speed: SPEED[id] }, 16, (c, s, t, k) => { if (t > 1 && k.r < 12.4) c.roll = 1; else level(c); }), ['roll', 'roll'], `${id} deux tonneaux`);
    assert.deepEqual(fly(id, 'assisted', { speed: SPEED[id] * 0.75, throttle: 0.3 }, 25, (c, s, t, k) => { if (t < 0.5) { k.a = 0; k.r = 0; return; } if (k.r < 3 && !k.n) { c.roll = 1; k.a = 0; } else if (k.a < 3) { k.n = 1; c.roll = 0; c.pitch = 1; } else level(c); }), ['splitS'], `${id} retournement`);
  }
  for (const id of ['aero', 'fighter']) {
    assert.deepEqual(fly(id, 'assisted', { speed: SPEED[id] * 1.05 }, 25, (c, s, t, k) => { if (k.a < 3 && !k.n) c.pitch = 1; else { k.n = 1; c.pitch = 0; } }), ['immelmann'], `${id} Immelmann`);
    const cuban = fly(id, 'assisted', { speed: SPEED[id] * 1.05 }, 50, (c, s, t, k) => {
      if (k.n % 2 === 0 && k.n < 4) { c.roll = 0; c.pitch = 1; if (k.a > (k.n ? 4.4 : 3.75)) { k.n++; k.r = 0; } } else if (k.n < 4) { c.pitch = 0; c.roll = k.r < 2.9 ? 1 : 0; if (k.r >= 2.9 && (k.w += H) > 1) { k.n++; k.a = 0; k.w = 0; } } else level(c);
    });
    assert.ok(cuban[0] === 'halfCuban' && cuban.includes('cuban') && !cuban.includes('loop'), `${id} huit cubain : ${cuban}`);
  }
});

test('figures reconnues en simulation : dos, tranche, vrille, facettes, déclenché, renversement, looping', () => {
  const sim = (air, secs, fn, id = 'aero') => fly(id, 'simulation', air, secs, fn);
  assert.deepEqual(sim({ roll: 180, throttle: 0.85 }, 12, (c, s) => { const g = Math.atan2(s.velocity.y, s.airspeed), r = s.rollDeg; c.pitch = clamp(-0.1 + g * 2.5 - s.angularVelocity.x * 0.2, -1, 1); c.roll = (r > 0 ? 180 - r : -180 - r) * 0.01 + s.angularVelocity.z * 0.05; }), ['inverted', 'invertedLong']);
  assert.deepEqual(sim({ roll: 90 }, 5, (c, s) => { const g = s.velocity.y / s.airspeed; c.roll = clamp((90 - s.rollDeg) * 0.03 + s.angularVelocity.z * 0.1, -1, 1); c.yaw = clamp(g * 6 - 0.35, -1, 1); c.pitch = clamp(-s.alpha * 2 - 0.02, -1, 1); }), ['knife']);
  for (const id of ['trainer', 'aero']) for (const dir of [1, -1]) {
    const out = sim({ speed: 33, throttle: 0 }, 14, (c, s, t) => { if (t < 11) { c.pitch = Math.min(1, t); if (t > 1) c.yaw = dir; } else { c.yaw = t < 12.6 ? -dir : 0; c.pitch = t < 12.4 ? -0.5 : 0; } }, id);
    assert.ok(out.length >= 2 && out.every((x) => x === 'spin'), `${id} vrille ${dir} : ${out}`);
  }
  assert.deepEqual(sim({ speed: 95 }, 9, (c, s, t, k) => {
    if (t < 1) { k.r = 0; return; }
    const goal = ((k.n + 1) * Math.PI) / 2;
    if (k.n > 3) level(c); else if (k.w <= 0 && k.r < goal - 0.15) c.roll = 0.7; else { c.roll = clamp((goal - k.r) * 1.5 + s.angularVelocity.z * 0.15, -0.5, 0.5); if ((k.w += H) > 0.7) { k.w = 0; k.n++; } }
  }), ['hesitation']);
  assert.ok(sim({ speed: 55 }, 5, (c, s, t, k) => { if (t < 1) k.r = 0; else if (Math.abs(k.r) < 5.2) { c.pitch = 0.5; c.yaw = 1; c.roll = 1; } else level(c); }).includes('snap'), 'déclenché');
  const hammer = sim({ speed: 90 }, 12.5, (c, s, t, k) => {
    const w = s.angularVelocity;
    if (k.n === 0) { c.pitch = 0.6; if (s.pitchDeg > 84) k.n = 1; } else if (k.n === 1) { c.pitch = clamp(-w.x * 1.2, -1, 1); c.roll = clamp(w.z * 0.5, -1, 1); if (s.airspeed < 22) k.n = 2; } else if (k.n === 2) { c.yaw = -1; c.pitch = clamp(-w.x * 1.5, -1, 1); c.roll = clamp(w.z, -1, 1); if (s.pitchDeg < -70) k.n = 3; } else { c.yaw = 0; c.throttle = 0.5; }
  });
  assert.deepEqual(hammer, ['hammerhead']);
  for (const [id, k0] of [['trainer', 0.25], ['aero', 0.25]]) assert.deepEqual(sim({ speed: id === 'aero' ? 100 : 74 }, 20, (c, s, t, k) => { c.roll = clamp(s.angularVelocity.z * 0.3, -1, 1); c.pitch = k.a < 6.1 ? k0 : 0; }, id), ['loop'], `${id} looping en simulation`);
});

test('aucun faux positif en 5 minutes de vol normal (virages jusqu’à 60°, montées, descentes)', () => {
  for (const id of ['trainer', 'aero', 'fighter']) for (const mode of ['assisted', 'simulation']) {
    const r = rng(31 + id.length), out = []; let bank = 0, pitch = 0;
    const m = makeSim(id, { mode }).air({ y: 4000, throttle: 0.75 }), d = new FigureDetector((f) => out.push(f.id));
    m.run(300, (t) => {
      const s = m.s, i = Math.round(t / H);
      if (i % 360 === 0) { bank = (r() * 2 - 1) * 60; pitch = (r() * 2 - 1) * 0.12; }
      if (mode === 'assisted') { m.c.roll = bank / 72; m.c.pitch = clamp(((s.agl < 2500 ? 0.15 : pitch) - s.velocity.y / s.airspeed) * 1.2, -0.35, 0.45); }
      else { m.c.roll = clamp(((bank - s.rollDeg) * 0.035 + s.angularVelocity.z * 0.25) * (id === 'trainer' ? 1 : 0.5), -0.8, 0.8); m.c.pitch = clamp((pitch - s.pitchDeg * DEG) * 0.8 + (Math.abs(bank) / 60) * 0.12, -0.3, 0.4); }
      d.update(H, s);
    });
    assert.ok(!m.s.crashed); assert.deepEqual(out, [], `${id} ${mode}`);
  }
});

test('ponts : passage dessous détecté une fois, passage dessus ignoré', () => {
  const seen = [], w = new BridgeWatch(world.meta, (n) => seen.push(n)), b = world.meta.bridges.find((x) => x.clearance > 200);
  const mx = (b.a[0] + b.b[0]) / 2, mz = (b.a[2] + b.b[2]) / 2, l = Math.hypot(b.b[0] - b.a[0], b.b[2] - b.a[2]), nx = -(b.b[2] - b.a[2]) / l, nz = (b.b[0] - b.a[0]) / l;
  const pass = (y) => { for (let s = -300; s < 300; s += 5) w.step(H, V(mx + nx * s, y, mz + nz * s), V(mx + nx * (s + 5), y, mz + nz * (s + 5))); };
  pass(b.a[1] + 40); assert.equal(seen.length, 0); pass(b.a[1] - 60); assert.deepEqual(seen, [b.name]); pass(b.a[1] - 60); assert.equal(seen.length, 1, 'pas de répétition immédiate');
});

test('vol libre : aucune mission, figures félicitées, réglage respecté', async () => {
  const m = await missionSim('aero', null, { start: { type: 'air', x: -1500, y: 2600, z: 4700, heading: 262, speed: 100, throttle: 1 } });
  assert.equal(m.ctx.mission, null);
  let r = 0; const roll = () => { r -= m.s.angularVelocity.z * H; m.c.roll = r < 6.1 ? 1 : 0; };
  m.play(6, roll); assert.equal(m.events.filter((e) => e.name === 'toast' && e.data.text === 'Tonneau').length, 1);
  m.ctx.settings.set('flightTips', false); r = 0; m.play(6, roll);
  assert.equal(m.count('toast'), 1); assert.equal(m.count('mission:start'), 0);
});

test('échecs : écrasement, abandon, portes manquées', async () => {
  const c = await missionSim('trainer', 'course-viaducs');
  c.play(60, () => { c.c.pitch = -1; }); assert.equal(c.result().ok, false); assert.match(c.result().reason, /relief|eau/); assert.equal(c.ctx.mission.phase, 'failed');
  const l = await missionSim('trainer', 'anneaux-lac'), G = l.sys.mode.gates;
  l.play(200, () => { l.c.roll = 0; l.c.throttle = 1; if (l.s.position.y < G[0].y + 250) l.c.pitch = 0.3; else l.c.pitch = 0; });
  assert.ok(!l.result() || !l.result().ok, 'survoler les anneaux ne donne pas la course');
  const a = await missionSim('trainer', 'anneaux-lac'); a.sys.abort(); assert.equal(a.ctx.mission, null); a.sys.fixedUpdate(H); a.sys.update(H); assert.equal(a.count('mission:fail'), 0);
});
