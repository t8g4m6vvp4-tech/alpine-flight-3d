import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Quaternion, Euler } from 'three';
import * as nav from '../src/ui/nav.js';
import * as F from '../src/ui/format.js';
import { Prefs } from '../src/ui/prefs.js';
import { pickAlerts } from '../src/ui/warnings.js';
import { corridor } from '../src/ui/hudLayout.js';
import { computeLayout } from '../src/input/layout.js';
import { SPECS } from '../src/physics/aircraftSpecs.js';

const meta = JSON.parse(readFileSync(new URL('../public/world/world.json', import.meta.url)));
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const D = Math.PI / 180;

test('assiette, inclinaison et cap depuis le quaternion', () => {
  const o = {};
  for (const [h, p, r] of [[0, 0, 0], [90, 10, 30], [274, -25, -60], [180, 80, 5], [359, 0, 170]]) {
    const q = new Quaternion().setFromEuler(new Euler(p * D, -h * D, -r * D, 'YXZ'));
    nav.attitude(q, o);
    near(o.pitch, p, 1e-4); near(o.roll, r, 1e-4); near(nav.wrap180(o.heading - h), 0, 1e-4);
  }
});
test('cap magnétique = vrai − 3°', () => { near(nav.toMagnetic(82.4), 79.4); near(nav.toMagnetic(1), 358); });
test('gisements', () => { near(nav.bearing(0, -1), 0); near(nav.bearing(1, 0), 90); near(nav.bearing(0, 1), 180); near(nav.bearing(-1, 0), 270); });

test('numéros de piste cohérents avec le cap magnétique', () => {
  for (const a of meta.airports) for (const rw of a.runways) for (const rev of [false, true]) {
    const e = nav.runwayEnd(rw, rev);
    assert.ok(Math.abs(nav.wrap180(nav.toMagnetic(e.heading) - Number(e.name) * 10)) <= 8, `${a.id} ${e.name} ${e.heading}`);
  }
});
test('approche : sur l’axe et le plan, puis décalé', () => {
  const ap = meta.airports[0], e = nav.runwayEnd(ap.runways[0], false), o = {};
  const at = (along, lat, up) => { const g = nav.glideAngle(ap); return nav.approach(e, g, e.x - e.dx * along - e.dz * lat, e.aimY + (along + e.aim) * Math.tan(g * D) + up, e.z - e.dz * along + e.dx * lat, e.heading, o); };
  at(4000, 0, 0); near(o.along, 4000, 1e-3); near(o.lateral, 0, 1e-3); near(o.vertical, 0, 1e-3); near(o.glide, 0, 1e-3); assert.ok(o.active);
  at(4000, 100, 50); near(o.lateral, 100, 1e-3); near(o.vertical, 50, 1e-3); assert.ok(o.loc > 0 && o.glide > 0);
  // le côté droit du pilote : cap + 90°
  const rx = Math.sin((e.heading + 90) * D), rz = -Math.cos((e.heading + 90) * D);
  nav.approach(e, 3, e.x + rx * 50, e.y, e.z + rz * 50, e.heading, o); near(o.lateral, 50, 1e-6);
  nav.approach(e, 3, e.x - e.dx * 3000, 900, e.z - e.dz * 3000, e.heading + 180, o); assert.ok(!o.active);
});
test('sens d’atterrissage', () => {
  const rw = meta.airports[0].runways[0], h = rw.heading * D;
  assert.equal(nav.landingReverse(rw, rw.x - Math.sin(h) * 5000, rw.z + Math.cos(h) * 5000), false);
  assert.equal(nav.landingReverse(rw, rw.x + Math.sin(h) * 5000, rw.z - Math.cos(h) * 5000), true);
  const alti = meta.airports.find((a) => a.type === 'altiport');
  assert.equal(nav.landingReverse(alti.runways[0], 0, 0), alti.runways[0].slope < 0);
  assert.equal(nav.runwayStart(alti).reverse, alti.runways[0].slope > 0);
  const small = meta.airports.find((a) => a.type === 'airfield'), r = small.runways[0];   // vallée fermée : un seul sens
  assert.equal(nav.landingReverse(r, r.x + Math.sin(r.heading / 57.29578) * 5000, r.z - Math.cos(r.heading / 57.29578) * 5000, null, nav.oneWay(small)), false);
  assert.equal(nav.runwayStart(small).reverse, true); assert.equal(nav.runwayStart(meta.airports[0]).reverse, false);
});
test('lever et coucher', () => { const s = nav.sunTimes(); near(s.rise, 6.09, 0.05); near(s.set, 20.91, 0.05); });
test('départs en vol : au-dessus du relief', () => {
  const world = { heightAt: () => 1000 }, list = nav.airPlaces(meta);
  assert.ok(list.length >= 5); assert.equal(new Set(list.map((p) => p.id)).size, list.length);
  for (const p of list) { const s = nav.airStart(world, p); assert.ok(s.y >= 1280 && Math.abs(s.x) < 20480 && Math.abs(s.z) < 20480); }
});

test('formats', () => {
  assert.equal(F.int(12345), '12\u202f345'); assert.equal(F.int(-0.3), '0'); assert.equal(F.signed(3.24), '+3,2'); assert.equal(F.signed(-0.02), '0,0'); assert.equal(F.dec(-1.25, 1), '−1,3');
  assert.equal(F.clock(9.5), '09:30'); assert.equal(F.clock(23.9999), '00:00'); assert.equal(F.duration(83.42), '1:23,4'); assert.equal(F.duration(59.999), '0:59,9'); assert.equal(F.duration(3725, 0), '1:02:05');
  assert.equal(F.heading(359.7), '000'); assert.equal(F.distance(540), '540\u202fm'); assert.equal(F.distance(12400), '12,4\u202fkm');
  assert.equal(F.result(null, 'time'), '—'); assert.equal(F.result(61.5, 'time'), '1:01,50');
  assert.ok(F.crashText('hardLanding').title.includes('dur') && F.crashText('inconnu').title);
});
test('préférences : stockage abîmé ou absent', () => {
  assert.equal(new Prefs({ getItem: () => '{oops' }).get('startKind'), 'runway');
  assert.equal(new Prefs(null).get('tutorialSeen'), false);
  let v = null; const st = { getItem: () => v, setItem: (k, x) => { v = x; }, removeItem: () => { v = null; } };
  new Prefs(st).set('airportId', 'ourse'); assert.equal(new Prefs(st).get('airportId'), 'ourse');
});

test('alertes : priorité et cause de survitesse', () => {
  const s = { gear: 0, flaps: 0, ias: 100, mach: 0.2 }, out = [];
  pickAlerts({ stall: true, terrain: true, gear: true, overspeed: true, overG: false }, s, SPECS.fighter, out);
  assert.deepEqual(out, ['stall', 'terrain']);
  pickAlerts({ overspeed: true }, { ...s, flaps: 1, ias: 60 }, SPECS.trainer, out); assert.deepEqual(out, ['overspeedFlaps']);
  pickAlerts({ overspeed: true }, { ...s, gear: 1, ias: 170 }, SPECS.fighter, out); assert.deepEqual(out, ['overspeedGear']);
  pickAlerts({}, s, SPECS.trainer, out); assert.equal(out.length, 0);
});

test('bandeau d’instruments : jamais sur les commandes', () => {
  const none = { l: 0, r: 0, t: 0, b: 0 }, pro = { l: 62, r: 62, t: 0, b: 21 };
  for (const [w, h, insets] of [[956, 440, pro], [852, 393, { l: 59, r: 59, t: 0, b: 21 }], [667, 375, none], [844, 390, { l: 47, r: 47, t: 0, b: 21 }]]) {
    for (const leftHanded of [false, true]) for (const scale of [0.8, 1, 1.15]) {
      const L = computeLayout({ w, h, insets, leftHanded, scale }), rects = {};
      for (const id in L) if (id !== 'zone') rects[id] = { x: L[id].x - L[id].w / 2, y: L[id].y - L[id].h / 2, w: L[id].w, h: L[id].h };
      const c = corridor(rects, w, h, insets);
      const bw = 300 * c.scale, bh = 92 * c.scale, x0 = c.x - bw / 2, y0 = c.bottom - bh;
      for (const id in rects) { const r = rects[id]; assert.ok(x0 >= r.x + r.w - 0.5 || x0 + bw <= r.x + 0.5 || y0 >= r.y + r.h || c.bottom <= r.y, `${w}×${h} ${leftHanded} ${scale} ${id}`); }
      assert.ok(c.scale >= 0.7 && c.tape >= 150, JSON.stringify(c));
    }
  }
});
