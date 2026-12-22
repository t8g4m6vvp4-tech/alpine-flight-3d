import test from 'node:test';
import assert from 'node:assert/strict';
import { deadzone, expo, sensitivity, shapeAxis, squareGain, approach, OneEuro, ThrottleLever, AB_DETENT, lateralRudder, FloatingStick } from '../src/input/curves.js';
import { computeLayout, toFraction, IDS, SIZE, MINIMAP } from '../src/input/layout.js';
import { screenAttitude, tiltToAxes } from '../src/input/Gyro.js';

const near = (a, b, e = 1e-6, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≉ ${b}`);

test('réponse d’axe : impaire, monotone, bornée, butée atteinte', () => {
  for (const s of [0.4, 1, 1.8]) for (const e of [0, 0.35, 0.8]) {
    let prev = -Infinity;
    for (let x = -1; x <= 1.0001; x += 0.01) {
      const y = shapeAxis(x, 0.06, s, e);
      assert.ok(y >= prev - 1e-12 && Math.abs(y) <= 1 + 1e-12);
      near(y, -shapeAxis(-x, 0.06, s, e), 1e-9);
      prev = y;
    }
    near(shapeAxis(1, 0.06, s, e), 1);
    assert.equal(shapeAxis(0.05, 0.06, s, e), 0);
  }
});
test('zone morte continue, expo adoucit le centre, sensibilité continue en 1', () => {
  assert.ok(deadzone(0.0601, 0.06) < 0.001);
  assert.ok(expo(0.3, 0.5) < 0.3);
  near(sensitivity(0.4, 0.9999), sensitivity(0.4, 1.0001), 1e-3);
  assert.ok(sensitivity(0.4, 0.5) < 0.4 && sensitivity(0.4, 1.5) > 0.4);
});
test('correction du rond : neutre sur les axes, 0,84 en diagonale', () => {
  near(squareGain(1, 0), 1);
  near(Math.SQRT1_2 * squareGain(Math.SQRT1_2, Math.SQRT1_2), 0.8409, 1e-3);
});
test('lissage identique à 30, 60 et 120 images/s', () => {
  const run = (fps) => { let v = 0; for (let i = 0; i < fps / 10; i++) v = approach(v, 1, 1 / fps, 0.06); return v; };
  near(run(30), run(60), 1e-9); near(run(60), run(120), 1e-9);
  assert.ok(approach(0, 1, 1 / 60, 0.014) > 0.65);
});
test('filtre 1 euro : bruit atténué au repos, mouvement suivi', () => {
  const f = new OneEuro(); let max = 0;
  for (let i = 0; i < 200; i++) { const v = f.filter(i % 2 ? 0.02 : -0.02, 1 / 60); if (i > 60) max = Math.max(max, Math.abs(v)); }
  assert.ok(max < 0.006, `bruit ${max}`);
  let v; for (let i = 0; i < 30; i++) v = f.filter(1, 1 / 60);
  assert.ok(v > 0.95);
});
test('gaz : relatif, cran PC avec hystérésis, sans PC borné à 100 %', () => {
  const l = new ThrottleLever();
  l.move(5); assert.equal(l.value, 1); assert.equal(l.ab, false); assert.equal(l.raw, 1);
  l.hasAb = true;
  assert.equal(l.move(AB_DETENT * 0.6), 0); l.settle(); assert.equal(l.raw, 1);
  assert.equal(l.move(AB_DETENT), 1); assert.equal(l.ab, true); assert.equal(l.value, 1);
  assert.equal(l.move(-AB_DETENT * 0.3), 0); assert.equal(l.ab, true);
  assert.equal(l.move(-AB_DETENT * 0.4), -1); assert.equal(l.value, 1);
  l.move(-0.3); near(l.value, 0.7);
  l.sync(0.2, true); assert.equal(l.value, 1); assert.equal(l.ab, true);
  l.sync(0.2); assert.equal(l.value, 0.2);
});
test('palonnier latéral : neutre sous 28 pt, progressif, plein même près du bord', () => {
  assert.equal(lateralRudder(20, 98, 956), 0);
  assert.ok(lateralRudder(40, 98, 956) > 0.1 && lateralRudder(40, 98, 956) < 0.3);
  assert.equal(lateralRudder(100, 98, 956), 1);
  assert.equal(lateralRudder(-94, 98, 956), -1);
});
test('joystick flottant : aucun saut, base entraînée, butée atteignable au bord', () => {
  const s = new FloatingStick();
  s.down(800, 300); assert.equal(s.x, 0);
  s.move(831, 300, 956, 440, 62); near(s.x, 0.5); assert.equal(s.bx, 800);
  s.move(900, 300, 956, 440, 62); near(s.x, 1); assert.ok(s.bx > 800);
  const bx = s.bx; s.move(bx, 300, 956, 440, 62); near(s.x, 0); 
  s.down(925, 410); s.move(954, 410, 956, 440, 62); near(s.x, 1, 0.02);
  s.down(800, 412); s.move(800, 439, 956, 440, 62); near(s.y, 1, 0.05);
  s.up(); assert.equal(s.x, 0); assert.equal(s.active, false);
});

const SCREENS = [
  ['16 Pro Max', 956, 440, { l: 62, r: 62, t: 0, b: 21 }],
  ['15 Pro', 852, 393, { l: 59, r: 59, t: 0, b: 21 }],
  ['SE', 667, 375, { l: 0, r: 0, t: 0, b: 0 }],
];
const rect = (q) => [q.x - q.w / 2, q.y - q.h / 2, q.x + q.w / 2, q.y + q.h / 2];
const hit = (a, b) => a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5;
test('disposition : dans la zone sûre, sans chevauchement, cibles ≥ 44 pt', () => {
  for (const [n, w, h, ins] of SCREENS) for (const leftHanded of [false, true]) {
    const L = computeLayout({ w, h, insets: ins, leftHanded });
    const map = [ins.l + 8, 8, ins.l + 128, 128], zone = [L.zone.x, L.zone.y, L.zone.x + L.zone.w, L.zone.y + L.zone.h];
    for (const id of IDS) {
      const r = rect(L[id]), m = `${n} ${id} gaucher=${leftHanded}`;
      assert.ok(r[0] >= ins.l && r[2] <= w - ins.r && r[1] >= ins.t && r[3] <= h - ins.b + 0.5, `hors zone sûre : ${m} ${r}`);
      assert.ok(!hit(r, map), `sur la mini-carte : ${m}`);
      if (id !== 'stick') assert.ok(!hit(r, zone), `sur la zone joystick : ${m}`);
      for (const j of IDS) if (j !== id) assert.ok(!hit(r, rect(L[j])), `${m} chevauche ${j}`);
      const pad = SIZE[id].util ? 6 : 6;
      assert.ok(Math.min(SIZE[id].w, SIZE[id].h) * L[id].s + pad * L[id].s >= 44, `cible trop petite : ${m}`);
    }
    assert.ok(L.throttle.y - L.throttle.h / 2 >= MINIMAP - 0.5);
  }
});
test('disposition personnalisée : aller-retour des fractions, gaucher en miroir, bornée à l’écran', () => {
  const [, w, h, insets] = SCREENS[0];
  for (const leftHanded of [false, true]) {
    const custom = { brake: toFraction('brake', 400, 200, w, h, leftHanded) };
    const L = computeLayout({ w, h, insets, leftHanded, custom });
    near(L.brake.x, 400, 0.1); near(L.brake.y, 200, 0.1);
  }
  const L = computeLayout({ w, h, insets, custom: { flaps: { x: 5, y: -3 }, gear: { x: NaN, y: 1 } } });
  assert.ok(L.flaps.x < w && L.flaps.y > 0 && Number.isFinite(L.gear.x));
});

test('gyroscope : signes corrects dans les deux paysages', () => {
  const a = {}, b = {}, ax = {};
  // Paysage 90 : haut de l'appareil à gauche, écran incliné à 45° → gamma = -45 ; -90 → +45.
  for (const [ang, g] of [[90, -45], [-90, 45], [270, 45]]) {
    screenAttitude(0, g, ang, a);
    near(a.roll, 0, 1e-6, `roulis ${ang}`); near(a.tilt, 45, 1e-6, `assiette ${ang}`);
    // Relever l'écran vers la verticale = cabrer
    screenAttitude(0, g * 1.2, ang, b); tiltToAxes(b, a, 1, ax);
    assert.ok(ax.pitch > 0.3, `cabrer ${ang}`); near(ax.roll, 0, 1e-6);
  }
  // Rotation horaire : en 90 le haut de l'appareil (à gauche) monte → beta > 0 ; en -90 (à droite) il descend.
  screenAttitude(0, -45, 90, a); screenAttitude(15, -45, 90, b); assert.ok(tiltToAxes(b, a, 1, ax).roll > 0.3);
  screenAttitude(0, 45, -90, a); screenAttitude(-15, 45, -90, b); assert.ok(tiltToAxes(b, a, 1, ax).roll > 0.3);
  // Neutre à plat : pas de saut de ±180°
  tiltToAxes({ roll: 0, tilt: -178 }, { roll: 0, tilt: 178 }, 1, ax); near(ax.pitch, -4 / 24, 1e-6);
});
