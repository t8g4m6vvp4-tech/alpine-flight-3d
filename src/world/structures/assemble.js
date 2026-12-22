/**
 * Construction de toutes les données bâties, sans rendu (navigateur et node) : géométries fusionnées par zone,
 * nappes de sol, câbles, feux, mobiles et obstacles.
 */
import { Avoid } from './util.js';
import { Geo } from './Geo.js';
import { LightList, COLORS as C, K } from './lights.js';
import { WireList } from './wires.js';
import { PathSet } from './movers.js';
import { buildAirport } from './airports.js';
import { buildBridge } from './bridges.js';
import { buildHouse, houseColliders, layoutTown } from './towns.js';
import { Landmarks } from './landmarks.js';
import { buildTraffic } from './traffic.js';
import { L } from './layers.js';
import { G } from './materials.js';
import { Paint } from './Paint.js';

const CELL = 4096;

/** @returns {{zones:Array, lights:LightList, wires:WireList, socks:Array, ropes:object, traffic:object, taxi:Array, towns:Array, landmarks:object}} */
export async function assemble(world, colliders, onProgress = () => {}) {
  const m = world.meta, avoid = new Avoid(world), lights = new LightList(), wires = new WireList(), zones = [], socks = [], taxi = [], cells = new Map();
  let t = performance.now(); const breathe = async (p) => { if (performance.now() - t > 14) { onProgress(p); await new Promise((r) => setTimeout(r, 0)); t = performance.now(); } };
  const cell = (x, z) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = `${i},${j}`; let g = cells.get(k); if (!g) cells.set(k, (g = new Geo((i + 0.5) * CELL, (j + 0.5) * CELL, 0))); return g; };

  for (const a of m.airports) {
    const r = a.runways[0], geo = new Geo(r.x, r.z, r.y), o = buildAirport(world, a, { geo, colliders, lights, wires, socks }); taxi.push(...o.taxi);
    zones.push({ name: a.id, near: geo.finish(), paint: o.paint.finish(), reach: a.type === 'airport' ? 13000 : 9000, paintReach: 26000 }); await breathe(0.1);
  }
  for (const b of m.bridges) {
    const big = b.type !== 'road', cx = (b.a[0] + b.b[0]) / 2, cz = (b.a[2] + b.b[2]) / 2;
    if (!big) { buildBridge(world, b, cell(cx, cz), { colliders, lights }); continue; }
    const near = new Geo(cx, cz, b.a[1]), far = new Geo(cx, cz, b.a[1]); buildBridge(world, b, near, { colliders, wires, lights }); buildBridge(world, b, far, { far: true }); zones.push({ name: b.name, near: near.finish(), far: far.finish(), nearDist: 1900, reach: 24000 }); await breathe(0.25);
  }
  const towns = [];
  for (const q of m.towns) {
    const T = layoutTown(world, avoid, q), n = q.type === 'city' ? 3 : 1, S = (q.radius * 2.3) / n; towns.push(T); await breathe(0.3);
    const parts = Array.from({ length: n * n }, (_, i) => { const x = q.x + ((i % n) - (n - 1) / 2) * S, z = q.z + (((i / n) | 0) - (n - 1) / 2) * S, y = world.heightAt(x, z); return { near: new Geo(x, z, y), far: new Geo(x, z, y), paint: new Paint(x, y, z) }; }), part = (x, z) => { const f = (v, c) => Math.max(0, Math.min(n - 1, Math.floor((v - c) / S + n / 2))); return parts[f(z, q.z) * n + f(x, q.x)]; };
    for (const b of T.buildings) { const p = part(b.f.x, b.f.z); buildHouse(p.near, b, false); buildHouse(p.far, b, true); houseColliders(colliders, b); await breathe(0.35); }
    const H = (x, z) => world.heightAt(x, z), old = q.type === 'village' || q.type === 'hamlet' ? 1 : 0;
    for (const s of T.streets) { const c = s.pts[s.pts.length >> 1]; part(c[0], c[1]).paint.strip(s.pts, s.w, [G.STREET, old, old ? 0 : 1], H, 0.09, 2, 0.4); await breathe(0.45); }
    const ch = T.buildings.find((b) => b.kind === 'church'); if (ch) part(ch.f.x, ch.f.z).paint.disc(ch.f.wx(0, ch.l + 9), ch.f.wz(0, ch.l + 9), 8 + 3 * ch.big, [G.PAVE], H, 0.1, 24);
    for (const [x, y, z] of T.lamps) { const g = part(x, z).near; lights.add(x, y + 5.6, z, C.warm, 1.7, 1.4, K.LAMP); g.frame({ x, y, z, c: 1, s: 0 }); g.use(L.PLAIN, [0.3, 0.3, 0.32]); g.cone(0, 0, -0.4, 5.6, 0.09, 0.06, 3); }
    parts.forEach((p, i) => { if (!p.near.empty) zones.push({ name: `${q.id}/${i}`, near: p.near.finish(), far: p.far.finish(), paint: p.paint.empty ? null : p.paint.finish(), nearDist: q.type === 'city' ? 620 : 800, reach: q.type === 'city' ? 20000 : q.type === 'town' ? 16000 : 12000, paintReach: q.type === 'city' ? 5500 : 3500 }); });
  }
  onProgress(0.75); const ropes = new PathSet(6), cabins = [], chairs = [], land = new Landmarks(world, avoid, { cell, colliders, lights, wires, ropePaths: ropes, cabins, chairs });
  for (const s of ['lifts', 'powerLine', 'dam', 'refuges', 'crosses', 'lakes', 'farms']) { land[s](); await breathe(0.85); }
  for (const [k, g] of cells) if (!g.empty) zones.push({ name: `cellule ${k}`, near: g.finish(), reach: 6500 });
  const traffic = buildTraffic(world); onProgress(0.95);
  return { zones, lights, wires, socks, ropes: { set: ropes, cabins, chairs }, traffic, taxi, towns, landmarks: land };
}
