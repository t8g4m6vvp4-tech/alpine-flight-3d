import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, flatWorld, SPECS, H, DEG, isFiniteState } from './physics.helpers.mjs';
import { Colliders } from '../src/physics/Colliders.js';
import { Autopilot } from '../src/physics/autopilot.js';

const IDS = Object.keys(SPECS), MODES = ['assisted', 'simulation'];
const windy = (x, z) => (p, t, o) => o.set(x + 1.2 * Math.sin(p.x * 0.02 + t * 1.3), 0.6 * Math.sin(p.z * 0.03 + t * 2), z + Math.sin(t * 0.9));

test('parking : immobile 60 s, au vent, sur piste plate et en pente', () => {
  for (const id of IDS) for (const slope of [0, 0.06]) for (const mode of MODES) {
    const world = flatWorld({ heightAt: (x, z) => -z * slope, surfaceAt: () => 'grass' });
    const m = makeSim(id, { mode, world, wind: windy(8, -3) }).runway({ pitch: Math.atan(slope) / DEG });
    m.run(1); const p = m.s.position.clone(), q = m.s.quaternion.clone(); m.run(60);
    assert.ok(p.distanceTo(m.s.position) < 0.05, `${mode} ${id} pente ${slope} dérive ${p.distanceTo(m.s.position).toFixed(3)} m`);
    assert.ok(q.angleTo(m.s.quaternion) < 0.02, `${id} pivote`);
    assert.ok(m.s.onGround && m.s.wheels.every((w) => w.contact), `${id} trois roues au sol`);
    assert.ok(m.s.wheels.every((w) => w.compression > 0.1 && w.compression < 0.7));
    assert.equal(m.count('touchdown') + m.count('liftoff'), 0, `${id} aucun événement parasite`);
    assert.ok(m.s.agl < 0.15);
  }
});

test('suspension : chute de 40 cm amortie, ni rebond infini ni enfoncement', () => {
  for (const id of IDS) {
    const m = makeSim(id).air({ y: 0 + m0(id) + 0.4, speed: 0.01, throttle: 0, gearDown: true });
    m.run(4);
    let a = 1e9, b = -1e9; m.run(2, () => { a = Math.min(a, m.s.position.y); b = Math.max(b, m.s.position.y); });
    assert.ok(b - a < 0.004, `${id} oscillation résiduelle ${(b - a).toFixed(4)}`);
    assert.ok(m.s.onGround && !m.s.crashed && !m.s.damaged, id);
    assert.ok(a > 0.5 * m0(id));
  }
});
const m0 = (id) => -SPECS[id].wheels[1].y;

test('circuit automatique complet : décollage, tenue, approche, atterrissage (calme et vent de travers 6 m/s)', () => {
  for (const mode of MODES) for (const id of IDS) for (const w of [0, 6]) {
    const m = makeSim(id, { mode, wind: w ? windy(w, -2) : undefined }), rw = { x: 0, y: 0, z: 0, heading: 0, length: id === 'fighter' ? 2600 : 1200, width: 30, slope: 0 };
    m.runway({ z: rw.length / 2 - 30 });
    const ap = new Autopilot(m.ctx).takeoff(rw), tag = `${mode} ${id} vent ${w}`;
    m.run(80, () => { ap.update(H); return ap.done; });
    assert.ok(ap.done && !m.s.damaged, `${tag} décollage`);
    const alt = id === 'trainer' ? 260 : 500; ap.hold({ heading: 90, altitude: alt, speed: m.spec.cruiseSpeed });
    m.run(100, () => ap.update(H));
    assert.ok(Math.abs(m.s.position.y - alt) < 12, `${tag} altitude ${m.s.position.y.toFixed(0)}`);
    assert.ok(Math.abs(m.s.heading - 90) < 3, `${tag} cap ${m.s.heading.toFixed(1)}`);
    assert.ok(Math.abs(m.s.ias - m.spec.cruiseSpeed) < 8, `${tag} vitesse ${m.s.ias.toFixed(0)}`);
    m.events.length = 0;
    const d = id === 'fighter' ? 6000 : 2500;
    m.air({ x: 60, y: d * Math.tan(3.5 * DEG), z: rw.length / 2 + d, speed: m.spec.vapp * 1.1, gearDown: true, throttle: 0.4, flaps: 1 });
    ap.land(rw);
    m.run(200, () => { ap.update(H); return ap.done || m.s.crashed; });
    assert.ok(ap.done && !m.s.crashed && !m.s.damaged, `${tag} atterrissage ${ap.phase} ${JSON.stringify(m.events)}`);
    assert.ok(Math.abs(ap.cross) < 8 && ap.along < rw.length, `${tag} arrêt sur la piste (${ap.cross.toFixed(1)}, ${ap.along.toFixed(0)})`);
    assert.ok(m.count('touchdown') >= 1 && m.count('touchdown') <= 6, `${tag} ${m.count('touchdown')} touchers`);
    const y = m.s.position.y; m.run(3); assert.ok(Math.abs(m.s.position.y - y) < 0.05 && m.s.velocity.length() < 0.05, `${tag} arrêt stable`);
  }
});

test('suivi de points avec relief', () => {
  const m = makeSim('trainer').air({ y: 500 });
  const pts = [{ x: 0, y: 550, z: -1500 }, { x: 1500, y: 600, z: -2500 }, { x: 2500, y: 550, z: -800 }], ap = new Autopilot(m.ctx).follow(pts);
  let hits = 0, idx = 0; m.run(150, () => { ap.update(H); if (ap.index > idx) { idx = ap.index; const p = pts[idx - 1]; if (Math.hypot(p.x - m.s.position.x, p.y - m.s.position.y, p.z - m.s.position.z) < 140) hits++; } return ap.done; });
  assert.ok(ap.done && hits === 3, `${hits} points`);
});

test('freinage : distances selon la surface, sans mise en pylône', () => {
  const stop = (id, surf) => { const m = makeSim(id, { world: flatWorld({ surfaceAt: () => surf }) }).runway({ speed: SPECS[id].vs * 0.8 }); m.c.brake = id === 'aero' ? 0.6 : 1; if (id === 'aero') m.c.pitch = 0.6; let pitch = 0; m.run(60, () => { pitch = Math.min(pitch, m.s.pitchDeg); return m.s.velocity.length() < 0.2; }); assert.ok(pitch > -6 && !m.s.damaged, `${id} ${surf} pique ${pitch.toFixed(1)}`); return -m.s.position.z; };
  for (const id of IDS) {
    const a = stop(id, 'asphalt'), g = stop(id, 'grass'), n = stop(id, 'snow');
    assert.ok(a > 20 && a < 420, `${id} asphalte ${a.toFixed(0)} m`);
    assert.ok(g > a && n > 1.3 * g, `${id} ${a.toFixed(0)} / ${g.toFixed(0)} / ${n.toFixed(0)}`);
  }
});

test('roulage : virage à la roue, sens correct, rayon plausible', () => {
  for (const id of IDS) for (const mode of MODES) {
    const m = makeSim(id, { mode }).runway();
    m.run(7, () => { m.c.throttle = m.s.airspeed < 5 ? 0.3 : 0; m.c.yaw = m.s.airspeed > 3 ? 0.6 : 0; });
    assert.ok(m.s.heading > 15 && m.s.heading < 350, `${mode} ${id} tourne à droite (${m.s.heading.toFixed(0)}°)`);
    assert.ok(Math.abs(m.s.rollDeg) < 6 && !m.s.damaged, `${id} roulis ${m.s.rollDeg.toFixed(1)}`);
  }
});

test('atterrissage dur : intact, endommagé puis écrasé ; plus tolérant en assisté', () => {
  const drop = (id, mode, vz) => {
    const m = makeSim(id, { mode }).air({ y: -SPECS[id].wheels[1].y + 0.05, speed: SPECS[id].vapp, gearDown: true, throttle: 0.2 });
    m.model.body.s[4] = -vz; m.run(1.5); return m.s.crashed ? 2 : m.s.damaged ? 1 : 0;
  };
  for (const id of IDS) {
    assert.equal(drop(id, 'simulation', 1.5), 0, `${id} normal`); assert.equal(drop(id, 'simulation', id === 'fighter' ? 6 : 4.8), 1, `${id} dur`); assert.equal(drop(id, 'simulation', 11), 2, `${id} fatal`);
    assert.ok(drop(id, 'assisted', id === 'fighter' ? 6 : 4.5) < 1, `${id} tolérance assistée`);
  }
});

test('train rentré : glissade sur le ventre non fatale ; le chasseur s’arrête endommagé', () => {
  const m = makeSim('fighter').air({ y: 1.6, speed: 78, gearDown: false, throttle: 0 });
  m.c.gearDown = false; m.run(25);
  assert.ok(!m.s.crashed && m.s.damaged, JSON.stringify(m.events)); assert.ok(m.s.velocity.length() < 0.5, `v ${m.s.velocity.length().toFixed(1)}`);
});

test('frottement léger d’un saumon : pas de destruction', () => {
  const m = makeSim('trainer').air({ y: 1.55, speed: 33, roll: 14, throttle: 0.4 });
  m.run(1.2); assert.ok(!m.s.crashed);
});

test('relief : percussion de face, écrêtage de pente par une aile, aucun passage au travers', () => {
  for (const id of IDS) for (const speed of [1, 1.6]) {
    const world = flatWorld({ heightAt: (x, z) => Math.max(0, (-z - 400) * 1.5) });
    const m = makeSim(id, { world }).air({ y: 200, speed: SPECS[id].cruiseSpeed * speed });
    m.run(20);
    assert.ok(m.s.crashed, id); const e = m.first('crash');
    assert.equal(e.data.reason, 'terrain'); assert.ok(e.data.speed > 20 && m.count('crash') === 1);
    assert.ok(m.s.position.y >= world.heightAt(m.s.position.x, m.s.position.z) - 0.01);
    const p = m.s.position.clone(); m.run(5); assert.ok(p.equals(m.s.position) && isFiniteState(m.s), 'état figé');
  }
});

test('eau : amerrissage = crash « water »', () => {
  const m = makeSim('trainer', { world: flatWorld({ heightAt: () => -20, waterHeightAt: () => 0 }) }).air({ y: 30, pitch: -10, throttle: 0 });
  m.c.pitch = -0.3; m.run(15); assert.equal(m.first('crash')?.data.reason, 'water'); assert.ok(m.s.agl < 3);
});

test('obstacles : immeuble, pylône fin et câble à grande vitesse, passage sous un pont', () => {
  for (const id of IDS) for (const k of [1, id === 'fighter' ? 1.5 : 1.2]) {
    const go = (fill) => { const m = makeSim(id).air({ y: 300, speed: SPECS[id].cruiseSpeed * k }); fill(m.ctx.colliders); m.run(7); return m; };
    assert.equal(go((c) => c.addBox({ x: 0, y: 300, z: -300, hx: 10, hy: 20, hz: 8, yaw: 0.5, kind: 'building' })).first('crash')?.data.reason, 'building', id);
    assert.equal(go((c) => c.addCapsule({ a: [2.2, 200, -300], b: [2.2, 400, -300], r: 0.3, kind: 'pylon' })).first('crash')?.data.reason, 'pylon', `${id} pylône entre deux points`);
    assert.equal(go((c) => c.addCapsule({ a: [-300, 300.1, -300], b: [300, 300.1, -310], r: 0.04, kind: 'cable' })).first('crash')?.data.reason, 'cable', `${id} câble`);
    const ok = go((c) => { c.addBox({ x: 0, y: 312, z: -300, hx: 60, hy: 2, hz: 6 }); c.addCapsule({ a: [-20, 200, -300], b: [-20, 310, -300], r: 2 }); });
    assert.ok(!ok.s.crashed && !ok.s.damaged, `${id} passe sous le tablier`);
  }
});

test('tablier de pont : on peut rouler dessus', () => {
  const m = makeSim('trainer'); m.ctx.colliders.addBox({ x: 0, y: 48, z: 0, hx: 10, hy: 2, hz: 400, kind: 'bridge' });
  m.air({ y: 51.7, speed: 33, throttle: 0 }); m.run(6);
  assert.ok(m.s.onGround && !m.s.crashed && m.s.position.y > 50.8 && m.s.position.y < 51.3, `y ${m.s.position.y.toFixed(2)}`);
});

test('arbres : tronc fatal de face, cime accrochée par l’aile tolérée en assisté', () => {
  const m = makeSim('trainer').air({ y: 10 }); m.ctx.systems.vegetation = { treeHit: (p, r) => Math.hypot(p.x, p.z + 200) < 0.5 + r && p.y < 20 };
  m.run(6); assert.equal(m.first('crash')?.data.reason, 'tree');
  const w = makeSim('trainer').air({ y: 12 }); w.ctx.systems.vegetation = { treeHit: (p, r) => Math.hypot(p.x - 4.3, p.z + 100) < 0.3 + r && p.y < 20 };
  w.run(3); assert.ok(!w.s.crashed && w.s.damaged);
});

test('train et volets : animation, événements uniques, train fixe inamovible', () => {
  const m = makeSim('fighter').air({ speed: 110 });
  assert.equal(m.s.gear, 0); m.c.gearDown = true; m.c.flaps = 0.5; m.run(1.5); assert.ok(m.s.gear > 0.3 && m.s.gear < 0.7); m.run(3); assert.equal(m.s.gear, 1);
  assert.equal(m.count('gear'), 1); assert.equal(m.first('gear').data.down, true); assert.equal(m.count('flaps'), 1);
  const t = makeSim('trainer').air(); t.c.gearDown = false; t.run(5); assert.equal(t.s.gear, 1); assert.equal(t.count('gear'), 0);
});

test('Colliders : balayage exact boîte orientée, capsule, départ interne, requête et vidage', () => {
  const c = new Colliders(), b = c.addBox({ x: 100, y: 10, z: 50, hx: 5, hy: 10, hz: 2, yaw: Math.PI / 2, kind: 'b' });
  let h = c.sweep({ x: 0, y: 10, z: 50 }, { x: 200, y: 10, z: 50 }, 0.5);
  assert.ok(Math.abs(h.point.x - 97.5) < 1e-6 && Math.abs(h.normal.x + 1) < 1e-6 && h.collider === b, 'boîte tournée : hz porte sur x');
  assert.equal(c.sweep({ x: 0, y: 25, z: 50 }, { x: 200, y: 25, z: 50 }, 0.5), null);
  c.addCapsule({ a: [0, 0, -500], b: [0, 60, -500], r: 1, kind: 'mât' });
  h = c.sweep({ x: 0, y: 30, z: 0 }, { x: 0, y: 30, z: -1000 }, 0.5); assert.ok(Math.abs(h.point.z + 498.5) < 1e-6 && Math.abs(h.normal.z - 1) < 1e-6);
  h = c.sweep({ x: 0, y: 100, z: -500 }, { x: 0, y: 0, z: -500 }, 0.5); assert.ok(Math.abs(h.point.y - 61.5) < 1e-6 && h.normal.y > 0.99);
  h = c.sweep({ x: 100, y: 19, z: 50 }, { x: 100, y: 19, z: 51 }, 0.1); assert.equal(h.t, 0); assert.equal(h.normal.y, 1);
  let n = 0; c.query({ x: 95, y: 5, z: 50 }, 10, () => { n++; }); assert.equal(n, 1);
  assert.equal(c.topAt(100, 50, 30), 20); assert.equal(c.topAt(100, 50, 15), -Infinity);
  c.clear(); assert.equal(c.size, 0); assert.equal(c.sweep({ x: 0, y: 10, z: 50 }, { x: 200, y: 10, z: 50 }, 1), null);
});

test('Colliders : 20 000 obstacles, balayage local rapide', () => {
  const c = new Colliders(); for (let i = 0; i < 20000; i++) c.addBox({ x: (i % 200) * 100 - 10000, y: 5, z: Math.floor(i / 200) * 100 - 5000, hx: 6, hy: 5, hz: 6, yaw: i });
  const p = { x: 0, y: 6, z: 0 }, q = { x: 1, y: 6, z: 1 }, t = process.hrtime.bigint();
  for (let i = 0; i < 20000; i++) { p.x = (i * 37) % 9000; q.x = p.x + 1; c.sweep(p, q, 0.2); }
  assert.ok(Number(process.hrtime.bigint() - t) / 20000 < 10000, '< 10 µs');
});
