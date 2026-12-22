import test from 'node:test';
import assert from 'node:assert/strict';
import { Governor, Pacer, snapPeriod } from '../src/core/pacing.js';
import { FrameSlots } from '../src/core/FrameSlots.js';

/** Écran simulé ; work(t) = durée d'une image en ms (synchronisation manquée si trop longue). quant : arrondi des horodatages. */
function screen(p, hz, seconds, { quant = 0, work = () => 2, t0 = 1000 } = {}) {
  const P = 1000 / hz, times = [], dts = []; let v = 0, now = 0;
  const end = Math.round(seconds * hz);
  while (v < end) {
    now = t0 + v * P; const stamp = quant ? Math.round(now / quant) * quant : now;
    let cost = 0; if (p.accept(stamp)) { dts.push(p.delta(stamp)); times.push(now); cost = work(now); }
    v += Math.max(1, Math.ceil(cost / P));
  }
  const gaps = times.slice(1).map((t, i) => t - times[i]); return { times, gaps, dts, fps: (times.length - 1) * 1000 / (times.at(-1) - times[0]) };
}
const warm = (p, hz) => { for (let i = 0; !p.idle(500 + i * 1000 / hz) && i < 30; i++); return p; };

test('limiteur : cadence exacte et régulière pour 30, 60 et 120 sur écrans à 60 et 120 Hz', () => {
  for (const hz of [60, 120]) for (const target of [30, 60, 120]) for (const quant of [0, 1]) {
    const p = warm(new Pacer(target), hz), r = screen(p, hz, 10, { quant }), want = Math.min(hz, target);
    assert.ok(Math.abs(r.fps - want) < 0.1, `${hz} Hz, cible ${target} : ${r.fps}`);
    assert.ok(Math.max(...r.gaps) - Math.min(...r.gaps) < 0.01, `battement ${hz}/${target}`);
    const d = r.dts.slice(5); assert.ok(Math.max(...d) - Math.min(...d) < 0.0008, 'pas de temps régulier malgré l’arrondi');
    assert.ok(Math.abs(r.dts.reduce((a, b) => a + b, 0) - (r.times.at(-1) - r.times[0]) / 1000 - 1 / want) < 0.012, 'l’horloge ne dérive pas');
  }
});

test('écran découvert en route : 120 Hz non annoncé, puis plafonné à 60', () => {
  const p = new Pacer(60); let r = screen(p, 120, 4);
  assert.ok(Math.abs(p.period - 1000 / 120) < 0.01 && Math.abs(screen(p, 120, 5, { t0: 6000 }).fps - 60) < 0.1);
  r = screen(p, 60, 5, { t0: 12000 }); assert.ok(Math.abs(r.fps - 60) < 0.5, `${r.fps}`);
});

test('économie d’énergie (30 i/s imposés) reconnue, lenteur du jeu non confondue', () => {
  const a = warm(new Pacer(60), 60); screen(a, 30, 6); assert.ok(a.capped && Math.abs(a.period - 1000 / 30) < 0.01);
  screen(a, 60, 4, { t0: 9000 }); assert.ok(!a.capped, 'levée du plafond');
  const b = warm(new Pacer(60), 60); screen(b, 60, 10, { work: () => 25 }); assert.ok(!b.capped && Math.abs(b.period - 1000 / 60) < 0.01);
});

test('régulateur : baisse en moins de 2 s, stabilité sous charge, remontée lente', () => {
  const g = new Governor(), P = 1000 / 60; let changes = 0, t = 0, reached = 0;
  const run = (sec, gpu) => { for (let s = 0; s < sec;) { const ms = Math.max(1, Math.ceil(gpu(g) / P)) * P; if (g.push(ms, 4, P, P)) changes++; s += ms / 1000; t += ms / 1000; if (!reached && gpu(g) < P) reached = t; } };
  const heavy = (x) => 6 + 15 * (0.6 + 0.4 * x.resolution) ** 2; // 21 ms à pleine résolution
  run(180, heavy); assert.ok(reached > 0 && reached < 3, `atteint en ${reached}`); assert.ok(g.level > 0.4 && g.level < 0.95, `${g.level}`);
  changes = 0; run(300, heavy); assert.ok(changes < 16, `${changes} changements en 5 min`);
  run(600, () => 8); assert.equal(g.level, 1);
  g.reset(); run(20, () => 40); assert.equal(g.level, 0); assert.equal(g.adapt, 0);
  g.reset(); for (let i = 0; i < 100; i++) g.push(2 * P, 20, P, P); assert.ok(g.level < 0.4, 'processeur saturé : allège la scène');
  g.reset(); for (let i = 0; i < 2000; i++) g.push(i % 100 ? P : 2 * P, 4, P, P); assert.equal(g.level, 1, 'à-coups isolés ignorés');
  for (let i = 0; i < 30; i++) g.push(500, 4, P, P); assert.equal(g.level, 0, 'extrême lenteur traitée');
});

test('ordonnanceur : une tranche par image, chacun son tour', () => {
  const s = new FrameSlots(), n = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 300; i++) { s.begin(); let k = 0; for (const id in n) if (s.claim(id)) { n[id]++; k++; } assert.ok(k <= 1); }
  for (const id in n) assert.ok(n[id] >= 95, `${id} ${n[id]}`);
  assert.equal(snapPeriod(17), 1000 / 60);
});
