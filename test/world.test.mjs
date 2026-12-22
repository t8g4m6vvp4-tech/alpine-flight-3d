import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldData } from '../src/world/WorldData.js';
const w = await WorldData.load(), m = w.meta, DEG = Math.PI / 180;
const wp = (r, u, v) => { const s = Math.sin(r.heading * DEG), c = Math.cos(r.heading * DEG); return [r.x + u * s + v * c, r.z - u * c + v * s]; };

test('contenu exigé', () => {
  const n = (t) => m.airports.filter((a) => a.type === t).length;
  assert.equal(n('airport'), 1); assert.ok(n('airfield') >= 4); assert.equal(n('altiport'), 1);
  assert.ok(m.airports.some((a) => a.runways[0].surface === 'grass'));
  assert.ok(m.lakes.length >= 3); assert.ok(m.canyons.length >= 2); assert.ok(m.peaks.length >= 10); assert.ok(m.waterfalls.length >= 5);
  assert.equal(m.towns.filter((t) => t.type === 'city').length, 1); assert.ok(m.towns.filter((t) => t.type === 'town').length >= 3);
  assert.ok(m.towns.filter((t) => t.type === 'village' || t.type === 'hamlet').length >= 12);
  assert.ok(m.bridges.filter((b) => b.clearance >= 25).length >= 8); assert.ok(m.bridges.filter((b) => b.clearance >= 60).length >= 3);
  assert.ok(m.maxHeight > 4000 && m.maxHeight < 4500);
});
test('relief exactement plan sous les pistes (marge 60 m)', () => {
  for (const a of m.airports) for (const r of a.runways) {
    let e = 0;
    for (let u = -r.length / 2 - 60; u <= r.length / 2 + 60; u += 7.3) for (let v = -r.width / 2 - 60; v <= r.width / 2 + 60; v += 6.1) { const [x, z] = wp(r, u, v); e = Math.max(e, Math.abs(w.heightAt(x, z) - (r.y + r.slope * u))); }
    assert.ok(e < 0.005, `${a.id} écart ${e}`);
    assert.equal(w.surfaceAt(r.x, r.z), r.surface);
    const p = a.apron; assert.ok(Math.abs(w.heightAt(p.x, p.z) - r.y) < 30); assert.equal(w.surfaceAt(p.x, p.z), 'asphalt');
  }
});
test('au moins une approche dégagée à 5 % par aérodrome', () => {
  for (const a of m.airports) for (const r of a.runways) {
    const obst = (dir) => { let o = -1e9; for (let d = 150; d <= 4000; d += 40) for (const k of [-1, 0, 1]) { const [x, z] = wp(r, dir * (r.length / 2 + d), k * (r.width / 2 + 15 + d * 0.05)); o = Math.max(o, w.heightAt(x, z) - (r.y + r.slope * dir * r.length / 2 + d * 0.05)); } return o; };
    const best = a.type === 'altiport' ? obst(-1) : Math.min(obst(1), obst(-1));
    assert.ok(best < 8, `${a.id} obstacle ${best.toFixed(1)} m`);
    if (a.type === 'airport') assert.ok(Math.max(obst(1), obst(-1)) < 8);
  }
});
test('altiport : bas de piste dominant le vide', () => {
  const r = m.airports.find((a) => a.type === 'altiport').runways[0], [x, z] = wp(r, -r.length / 2 - 450, 0);
  assert.ok(r.slope > 0.08 && r.y > 1700); assert.ok(w.heightAt(r.x, r.z) - w.heightAt(x, z) > 150);
});
test('rivières descendantes et dans leur lit', () => {
  let bad = 0, n = 0;
  for (const r of m.rivers) for (let i = 1; i < r.points.length; i++) {
    const p = r.points[i], q = r.points[i - 1]; assert.ok(p[1] <= q[1] + 1e-6, `${r.id} remonte`);
    if (i > 2 && i < r.points.length - 3 && Math.max(Math.abs(p[0]), Math.abs(p[2])) < 20200) { n++; if (w.heightAt(p[0], p[2]) > p[1] + 0.3) bad++; }
  }
  assert.ok(bad / n < 0.02, `${bad}/${n} points hors du lit`);
});
test('ponts : tirant d’air réel', () => {
  for (const b of m.bridges.filter((q) => q.clearance >= 25)) {
    let low = 1e9; for (let t = 0.1; t < 0.9; t += 0.01) { const x = b.a[0] + (b.b[0] - b.a[0]) * t, z = b.a[2] + (b.b[2] - b.a[2]) * t; low = Math.min(low, Math.max(w.heightAt(x, z), w.waterHeightAt(x, z)) - (b.a[1] + (b.b[1] - b.a[1]) * t)); }
    assert.ok(-low - 4 >= b.clearance - 6, `${b.name} ${(-low - 4).toFixed(1)} < ${b.clearance}`);
    for (const p of [b.a, b.b]) assert.ok(Math.abs(w.heightAt(p[0], p[2]) - p[1]) < 9, `${b.name} culée à ${(w.heightAt(p[0], p[2]) - p[1]).toFixed(1)} m`);
  }
});
test('canyons volables', () => {
  for (const c of m.canyons) { let deep = 0; const P = c.points.slice(4, -4);
    for (let i = 1; i < P.length; i++) { const [x, y, z] = P[i], dx = x - P[i - 1][0], dz = z - P[i - 1][2], l = Math.hypot(dx, dz), wall = Math.min(...[-1, 1].map((s) => Math.max(...[100, 140, 180, 240].map((d) => w.heightAt(x - (s * dz * d) / l, z + (s * dx * d) / l))))) - y; if (wall > 150) deep++; assert.ok(w.heightAt(x, z) < y + 25); }
    assert.ok(deep / P.length > 0.75, `${c.id} ${deep}/${P.length}`); }
});
test('continuité au bord et hors carte', () => {
  for (let k = -20000; k <= 20000; k += 777) for (const s of [-20440, 20420]) { assert.ok(Math.abs(w.heightAt(s - 0.5, k) - w.heightAt(s + 0.5, k)) < 4); assert.ok(Math.abs(w.heightAt(k, s - 0.5) - w.heightAt(k, s + 0.5)) < 4); }
  assert.ok(Number.isFinite(w.heightAt(55000, -60000))); assert.ok(Number.isFinite(w.heightAt(1e6, 1e6)));
});
test('eau : lacs à niveau, rien sur les crêtes', () => {
  for (const l of m.lakes) assert.equal(w.waterHeightAt(l.x, l.z), l.level); assert.equal(w.waterHeightAt(m.peaks[0].x, m.peaks[0].z), -Infinity);
});
test('heightAt rapide', () => {
  let s = 0; const n = 1e6; for (let i = 0; i < 2e5; i++) s += w.heightAt(i % 9000, i % 7000);
  const t = performance.now(); for (let i = 0; i < n; i++) s += w.heightAt((i * 37.7) % 30000 - 15000, (i * 91.3) % 30000 - 15000);
  const ns = ((performance.now() - t) / n) * 1e6; assert.ok(ns < 900, `${ns} ns`); assert.ok(Number.isFinite(s));
});
