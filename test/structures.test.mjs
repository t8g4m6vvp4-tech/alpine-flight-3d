import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldData } from '../src/world/WorldData.js';
import { Colliders } from '../src/physics/Colliders.js';
import { assemble } from '../src/world/structures/assemble.js';
import { Span } from '../src/world/structures/bridges.js';
import { RunwayFrame } from '../src/world/structures/util.js';

const w = await WorldData.load(), m = w.meta, col = new Colliders(), t0 = performance.now(), d = await assemble(w, col), ms = performance.now() - t0;

test('budget de construction', (t) => {
  t.diagnostic(`${ms | 0} ms, ${col.size} obstacles, ${d.zones.length} zones`);
  const n = d.zones.reduce((s, z) => s + z.near.vertices + (z.far?.vertices || 0), 0); assert.ok(n * 32 < 48e6, `${n} sommets`);
  for (const z of d.zones) for (const g of [z.near, z.far]) if (g) assert.ok(Number.isFinite(g.radius) && g.triangles > 0, z.name);
});

test('un tube de 12 m de rayon passe sous chaque tablier de tirant ≥ 25 m', (t) => {
  let n = 0;
  for (const b of m.bridges) {
    if (b.clearance < 25) continue; n++; const s = new Span(w, b); let found = 0, deck = 0;
    for (let x = 14; x < s.len - 14; x += 2) {
      for (let y = s.y(x) - 14; y > s.g(x) + 13; y -= 3) {
        // le tube traverse perpendiculairement, au-dessus du relief local sous l'ouvrage
        const a = { x: s.f.wx(x, -40), y: s.f.y + y, z: s.f.wz(x, -40) }, c = { x: s.f.wx(x, 40), y: s.f.y + y, z: s.f.wz(x, 40) }; let ground = true; for (let z = -s.hw - 6; z <= s.hw + 6; z += 3) for (const e of [-12, 0, 12]) if (s.g(x + e, z) > y - Math.sqrt(144 - e * e)) ground = false;
        if (ground && !col.sweep(a, c, 12)) found++;
      }
      const p = { x: s.f.wx(x, -30), y: s.f.y + s.y(x) - 0.3, z: s.f.wz(x, -30) }, q = { x: s.f.wx(x, 30), y: p.y, z: s.f.wz(x, 30) }; if (col.sweep(p, q, 0.5)) deck++;
    }
    t.diagnostic(`${b.name} : ${found} passages`); assert.ok(found > 0, `${b.name} infranchissable`); assert.ok(deck > (s.len - 30) / 2 - 2, `${b.name} : tablier troué`);
  }
  assert.ok(n >= 8);
});

test('aucun obstacle sur les pistes ni dans l’axe utile (800 m, pente 5 %)', () => {
  for (const a of m.airports) for (const r of a.runways) {
    const R = new RunwayFrame(r), L = r.length / 2, hit = [];
    const probe = (u, v, y, rad) => { const p = { x: R.x(u, v), y, z: R.z(u, v) }, h = col.sweep(p, { x: p.x, y: y + 0.01, z: p.z }, rad); if (h) hit.push(`${a.id} u=${u | 0} v=${v | 0} ${h.kind}`); };
    for (let u = -L; u <= L; u += 8) for (let v = -r.width / 2; v <= r.width / 2; v += 6) for (const h of [4, 14, 30]) probe(u, v, R.y(u) + h, 4);
    for (const s of a.type === 'altiport' ? [-1] : [-1, 1]) for (let e = 0; e <= 800; e += 8) for (let v = -r.width / 2 - e * 0.05; v <= r.width / 2 + e * 0.05; v += 6) for (const h of [4, 14, 34]) probe(s * (L + e), v, R.y(s * L) + e * 0.05 + h, 4);
    assert.deepEqual(hit.slice(0, 5), []);
  }
});

test('obstacles alignés sur les géométries : boîtes ancrées au relief, villages hors de l’eau', () => {
  for (const T of d.towns) { assert.ok(T.buildings.length >= 10, T.town.name); for (const b of T.buildings) { assert.ok(!(w.waterHeightAt(b.f.x, b.f.z) > -Infinity), T.town.name); assert.ok(b.f.y - b.dn < w.heightAt(b.f.x, b.f.z), 'fondation en l’air'); assert.ok(w.roadEdgeAt(b.f.x, b.f.z) > 2, 'maison sur la route'); } }
});

test('mobiles : trajets continus et voitures au niveau de la chaussée', () => {
  const { set, cars, km } = d.traffic; assert.ok(cars.length > 200 && km > 100); let worst = 0;
  for (const p of set.paths) for (let i = 1; i < p.len / set.step; i++) { const a = (p.start + i - 1) * 4, b = a + 4, D = set.data; worst = Math.max(worst, Math.hypot(D[b] - D[a], D[b + 1] - D[a + 1], D[b + 2] - D[a + 2])); }
  assert.ok(worst < 45, `saut de ${worst} m`);
});
