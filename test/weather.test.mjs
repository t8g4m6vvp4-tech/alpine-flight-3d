import test from 'node:test';
import assert from 'node:assert/strict';
import { Wind } from '../src/weather/Wind.js';
import { CloudField, MAP_SIZE } from '../src/weather/CloudField.js';
import { WEATHERS, PARAMS } from '../src/weather/presets.js';

// Relief d'essai : vallée plate puis crête nord-sud gaussienne de 1200 m centrée en x = 5000.
const world = { size: 40960, heightAt: (x) => 450 + 1200 * Math.exp(-(((x - 5000) / 900) ** 2)) };
const field = new CloudField();
await field.generate();

function make(id, windFrom = 270) {
  const p = PARAMS[id], w = new Wind(world, field), a = (windFrom * Math.PI) / 180;
  Object.assign(field, { base: p.base, top: p.top, cover: p.cover, soft: p.soft, type: p.type, tower: p.tower, ox: 0, oz: 0, oy: 0 });
  w.speed = p.wind; w.mx = -Math.sin(a) * p.wind; w.mz = Math.cos(a) * p.wind;
  w.gust = p.gust; w.storm = p.tower; w.thermal = p.thermal;
  return w;
}
const V = (x, y, z) => ({ x, y, z });
const probe = (i) => V(((i * 7919) % 36000) - 18000, 460 + ((i * 131) % 6000), ((i * 4057) % 36000) - 18000);

test('préréglages complets', () => {
  assert.deepEqual(WEATHERS.map((w) => w.id), ['clear', 'cloudy', 'rain', 'fog', 'storm']);
  const keys = Object.keys(PARAMS.clear).sort();
  for (const w of WEATHERS) {
    assert.ok(w.label && w.description && w.icon);
    assert.deepEqual(Object.keys(PARAMS[w.id]).sort(), keys);
    assert.ok(PARAMS[w.id].top > PARAMS[w.id].base);
  }
});

test('vent borné et fini pour toutes les météos', () => {
  const limit = { clear: 14, cloudy: 28, rain: 34, fog: 10, storm: 62 };
  for (const { id } of WEATHERS) {
    const w = make(id), o = V(0, 0, 0);
    let max = 0;
    for (let i = 0; i < 20000; i++) {
      w.windAt(probe(i), i * 0.37, o);
      const s = Math.hypot(o.x, o.y, o.z);
      assert.ok(Number.isFinite(s));
      if (s > max) max = s;
      const k = w.turbulenceAt(probe(i));
      assert.ok(k >= 0 && k <= 1);
    }
    assert.ok(max < limit[id], `${id}: ${max.toFixed(1)} m/s`);
  }
});

test('vent continu dans l\'espace et le temps', () => {
  const w = make('storm'), a = V(0, 0, 0), b = V(0, 0, 0);
  // Avion à 80 m/s, pas de 1/120 s : variation par pas faible.
  let max = 0;
  for (let i = 0; i < 24000; i++) {
    const t = i / 120, p = V(-9000 + t * 80, 1400 + 400 * Math.sin(t * 0.1), 200);
    w.advance(t, 1 / 120);
    w.windAt(p, t, i % 2 ? a : b);
    if (i) max = Math.max(max, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
  }
  assert.ok(max < 0.4, `saut ${max.toFixed(3)} m/s`);
});

test('vent déterministe', () => {
  const run = () => {
    const w = make('storm'), o = V(0, 0, 0); let s = '';
    for (let i = 0; i < 400; i++) { w.advance(i / 120, 1 / 120); w.windAt(probe(i), i / 120, o); s += `${o.x},${o.y},${o.z};`; }
    return s;
  };
  assert.equal(run(), run());
});

test('relief : ascendance au vent, rabattant et turbulence sous le vent', () => {
  const w = make('rain'), o = V(0, 0, 0);
  const mean = (x) => {
    const y = world.heightAt(x) + 150; let s = 0, k = 0;
    for (let i = 0; i < 400; i++) { const p = V(x, y, i * 97 - 18000); s += w.windAt(p, i, o).y; k += w.turbulenceAt(p); }
    return { up: s / 400, turb: k / 400 };
  };
  const up = mean(4300), down = mean(5700);     // vent d'ouest
  assert.ok(up.up > 2, `au vent ${up.up}`);
  assert.ok(down.up < -1.5, `sous le vent ${down.up}`);
  assert.ok(down.turb > up.turb + 0.2);
});

test('vent plus faible au sol qu\'en altitude, orage plus agité que beau temps', () => {
  const w = make('cloudy'), o = V(0, 0, 0);
  let lo = 0, hi = 0;
  for (let i = 0; i < 500; i++) { lo += w.windAt(V(-8000, 455, i * 60 - 15000), i, o).x; hi += w.windAt(V(-8000, 1500, i * 60 - 15000), i, o).x; }
  assert.ok(lo > 0 && lo < hi * 0.75);
  const p = V(-8000, 900, 0);
  const calm = make('clear').turbulenceAt(p);
  assert.ok(make('storm').turbulenceAt(p) > calm + 0.3);
});

test('coût du vent < 5 µs', () => {
  const w = make('storm'), o = V(0, 0, 0), pts = Array.from({ length: 1024 }, (_, i) => probe(i));
  for (let i = 0; i < 100000; i++) w.windAt(pts[i & 1023], i * 0.01, o);
  const t = performance.now();
  for (let i = 0; i < 200000; i++) w.windAt(pts[i & 1023], i * 0.01, o);
  const us = ((performance.now() - t) * 1000) / 200000;
  console.info(`windAt : ${us.toFixed(2)} µs`);
  assert.ok(us < 5, `${us} µs`);
});

test('champ de nuages : couverture conforme, nul hors couche, périodique', () => {
  make('cloudy');
  let n = 0; const T = 20000;
  for (let i = 0; i < T; i++) if (field.coverAt((i * 7919) % MAP_SIZE, (i * 104729) % MAP_SIZE) > 0) n++;
  assert.ok(Math.abs(n / T - field.cover) < 0.03, `${n / T}`);
  assert.equal(field.density(0, field.base - 1, 0), 0);
  assert.equal(field.density(0, field.top + 1, 0), 0);
  let any = 0;
  for (let i = 0; i < 4000; i++) {
    const p = V((i * 811) % 30000, field.base + 300, (i * 577) % 30000), d = field.density(p.x, p.y, p.z);
    assert.ok(d >= 0 && d <= 1);
    assert.ok(Math.abs(d - field.density(p.x + MAP_SIZE, p.y, p.z)) < 1e-6);
    if (d > 0.3) any++;
  }
  assert.ok(any > 100, `${any}`);
});
