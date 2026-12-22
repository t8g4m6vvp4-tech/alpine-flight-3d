import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldData } from '../src/world/WorldData.js';
import { CELL, CROWN, Placement, SIDE, SLOTS, SPECIES, STEP, crownRadius } from '../src/world/vegetation/Placement.js';
import { EMPTY, H_UNIT } from '../src/world/vegetation/Placement.js';
import { CHUNK, Forest, SEG } from '../src/world/vegetation/Forest.js';
import { N_SPECIES, QUADS, buildModels } from '../src/world/vegetation/models.js';

const w = await WorldData.load(), OPT = { distance: 6500, density: 0.85, near0: 85, near1: 250 };
const planes = new Float32Array(24); for (let i = 0; i < 6; i++) planes[i * 4 + 3] = 1e9; // tout est visible
const trees = (F, layer = null) => { const o = []; for (const L of layer === null ? F.layers : [F.layers[layer]]) for (let i = 0; i < L.count.length; i++) for (let k = 0; k < L.count[i]; k++) o.push((L.base + i * L.segs) * SEG + k); return o; };
const forest = async (x, z, o = OPT) => { const F = new Forest(new Placement(w), o); await F.prefill(x, z); return F; };

test('ordre des nœuds : permutation, inverse cohérent, aucun doublon', () => {
  const P = new Placement(w); assert.equal(new Set(P.order).size, SLOTS); for (let n = 0; n < SLOTS; n++) assert.equal(P.rank[P.order[n]], n);
  for (const [cx, cz] of [[-16, 35], [9, 31], [-80, -80]]) for (let n = 0; n < SLOTS; n++) if (P.slotOfCell(cx, cz, n)) { const gi = Math.floor(P.x / STEP), gj = Math.floor(P.z / STEP); if (gi >= cx * SIDE + 1 && gi < (cx + 1) * SIDE - 1 && P.rankOf(gi, gj) !== n) { const x = P.x; assert.ok(P.slot(gi, gj, P.rankOf(gi, gj)) ? P.x !== x : true); } }
});
test('déterminisme : même peuplement par deux chemins de vol', async () => {
  const A = await forest(-3968, 9088), B = new Forest(new Placement(w), OPT); await B.prefill(2000, 2000); for (let i = 0; i <= 400; i++) { B.nDirty = 0; B.generate(2000 - 14.92 * i, 2000 + 17.72 * i, 0, 0, 20000); }
  const key = (F) => { const m = new Map(); for (const i of trees(F)) { const x = F.f32[i * 4], z = F.f32[i * 4 + 2]; if (Math.hypot(x + 3968, z - 9088) < 1500) m.set(x + ',' + z, F.u32[i * 4 + 3]); } return m; }, a = key(A), b = key(B);
  assert.ok(a.size > 20000, `${a.size} sujets`); assert.equal(a.size, b.size); for (const [k, v] of a) assert.equal(b.get(k), v);
});
test('forêts denses et variées, étagement', async () => {
  const count = async (x, z) => { const F = await forest(x, z), c = new Array(7).fill(0); for (const i of trees(F)) if (Math.hypot(F.f32[i * 4] - x, F.f32[i * 4 + 2] - z) < 300) c[F.u32[i * 4 + 3] & 7]++; return c; };
  const low = await count(-4736, 640), mid = await count(-3968, 9088), high = await count(6016, -6272); const ha = Math.PI * 9;
  assert.ok((mid[0] + mid[1]) / ha > 90, `${mid}`); assert.ok(low[SPECIES.beech] > low[SPECIES.spruce], `${low}`); assert.ok(high[SPECIES.pine] + high[SPECIES.larch] > 3 * (high[SPECIES.spruce] + high[SPECIES.beech]), `${high}`);
});
test('rien sur pistes, routes, eau, ouvrages ni approches immédiates', async () => {
  for (const a of w.meta.airports) {
    const F = await forest(a.x, a.z, { ...OPT, density: 1 }), m = {};
    for (const i of trees(F)) {
      const x = F.f32[i * 4], y = F.f32[i * 4 + 1], z = F.f32[i * 4 + 2], h = ((F.u32[i * 4 + 3] >>> 3) & 255) * H_UNIT; if (Math.hypot(x - a.x, z - a.z) > 3500) continue;
      assert.ok(w.roadEdgeAt(x, z) > 2, 'route'); assert.equal(w.waterHeightAt(x, z), -Infinity); assert.notEqual(w.surfaceAt(x, z), 'asphalt'); assert.ok(w.maskAt(x, z, m).snow < 0.6 || m.forest > 0);
      for (const r of a.runways) { const s = Math.sin(r.heading * Math.PI / 180), c = Math.cos(r.heading * Math.PI / 180), dx = x - r.x, dz = z - r.z, u = dx * s - dz * c, v = Math.abs(dx * c + dz * s), d = Math.abs(u) - r.length / 2;
        assert.ok(v > r.width / 2 + 20 || d > 200, `${a.id} piste`); if (v < r.width / 2 + 0.1 * Math.max(0, d) && d < 2400) assert.ok(y + h < r.y + r.slope * Math.sign(u) * r.length / 2 + 0.031 * d, `${a.id} approche`); }
    }
  }
});
test('treeHit coïncide avec les arbres affichés, sans arbre fantôme', async () => {
  for (const density of [0.35, 0.85]) {
    const F = await forest(-4736, 640, { ...OPT, density }), P = F.P, T = trees(F).filter((i) => Math.hypot(F.f32[i * 4] + 4736, F.f32[i * 4 + 2] - 640) < 400); let n = 0;
    const list = T.filter((i) => (F.u32[i * 4 + 3] & 7) < 5).map((i) => { const b = F.u32[i * 4 + 3]; return [F.f32[i * 4], F.f32[i * 4 + 1], F.f32[i * 4 + 2], ((b >>> 3) & 255) * H_UNIT, b & 7]; });
    for (const t of list) { assert.ok(P.hit(t[0], t[1] + t[3] * 0.5, t[2], 0.3), 'arbre affiché ignoré'); assert.ok(!P.hit(t[0], t[1] + t[3] + 40, t[2], 0.6)); n++; }
    assert.ok(n > 100);
    let hits = 0; for (let k = 0; k < 20000; k++) { const x = -4736 + ((k * 37.31) % 500) - 250, z = 640 + ((k * 91.73) % 500) - 250, y = w.heightAt(x, z) + (k % 23); const near = list.some((t) => { const e = (y - t[1]) / t[3], R = crownRadius(t[4], e) * t[3] + 0.3; return e > -0.1 && e < 1 + 0.3 / t[3] && (x - t[0]) ** 2 + (z - t[2]) ** 2 < R * R; }), h = P.hit(x, y, z, 0.3); assert.equal(h, near, `écart en ${x},${y},${z}`); hits += h; }
    assert.ok(hits > 200);
  }
});
test('treeHit : coût', () => {
  const P = new Placement(w); let s = 0; const run = (v, n) => { const t = performance.now(); for (let i = 0; i < n; i++) for (let q = 0; q < 5; q++) { const x = -9000 + (v * i) / 120 + q * 2, z = 9000 + q * 2; s += P.hit(x, 1000 + q, z, 0.5); } return ((performance.now() - t) / n / 5) * 1000; };
  run(60, 5000); const a = run(60, 20000), b = run(300, 20000); assert.ok(a < 2 && b < 2, `${a.toFixed(2)} / ${b.toFixed(2)} µs`); assert.ok(Number.isFinite(s));
});
test('passage rapide : listes bornées, aucun trou visible', async () => {
  for (const v of [200, 300]) {
    const F = await forest(-16000, 8000); let x = -16000; const all = [];
    for (let i = 0; i < 2400; i++) {
      x += v / 60; const z = 8000, y = w.heightAt(x, z) + 30, t = performance.now(); F.time = i / 60; F.generate(x, z, v, 0, 900); F.collect(x, y, z, planes, 240); all.push(performance.now() - t); F.nDirty = 0;
      if (i % 20 === 0) for (const L of F.layers) for (let j = 0; j < L.offsets.length; j += 2) { const cx = Math.floor(x / CELL) + L.offsets[j], cz = Math.floor(z / CELL) + L.offsets[j + 1], k = L.index(cx, cz); if (L.cx[k] === cx && L.cz[k] === cz) continue; const d = Math.hypot(Math.max(cx * CELL - x, 0, x - cx * CELL - CELL), Math.max(cz * CELL - z, 0, z - cz * CELL - CELL)); assert.ok(d > (L.first ? F.d1 * 1.4 : F.distance * 0.75), `trou à ${d.toFixed(0)} m, ${v} m/s`); }
    }
    all.sort((a, b) => a - b); assert.ok(all[1200] < 1.5, `médiane ${all[1200]} ms`);
  }
});
test('paquets : fin de cellule marquée vide', async () => { const F = await forest(0, 0); for (const L of F.layers) for (let i = 0; i < L.count.length; i++) for (let k = L.count[i]; k % CHUNK; k++) assert.equal(F.u32[((L.base + i * L.segs) * SEG + k) * 4 + 3], EMPTY); });
test('modèles : budget de quads, enveloppe conforme à la collision', () => {
  const M = buildModels(); for (let s = 0; s < N_SPECIES; s++) { const b = M.bounds[s]; assert.ok(b.quads <= QUADS[s < 5 ? 0 : 1] && b.y1 > 0.85 && b.y1 < 1.15, `${s} ${JSON.stringify(b)}`); if (s < 5) assert.ok(b.R > CROWN[s] * 0.8 && b.R < CROWN[s] * 1.5, `${s} rayon ${b.R}`); } assert.ok(M.data.every(Number.isFinite));
});
