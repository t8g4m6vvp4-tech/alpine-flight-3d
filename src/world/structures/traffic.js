/** Itinéraires routiers : tronçons et ponts mis bout à bout, voitures réparties sur les deux voies. */
import { rng } from './util.js';
import { PathSet } from './movers.js';

export function buildTraffic(world) {
  const m = world.meta, set = new PathSet(20), cars = [], r = rng(99), pieces = m.roads.map((q) => ({ type: q.type, w: q.width, pts: q.points.map((p) => [p[0], p[1], p[2]]) })), E = 9, ends = new Map();
  for (const b of m.bridges) pieces.push({ type: 'bridge', w: b.width - 2, pts: [b.a.slice(), b.b.slice()] });
  const key = (p, i, j) => `${Math.floor(p[0] / 40) + i},${Math.floor(p[2] / 40) + j}`, end = (q, e) => (e ? q.pts[q.pts.length - 1] : q.pts[0]);
  pieces.forEach((q) => { q.used = false; for (const e of [0, 1]) { const k = key(end(q, e), 0, 0); if (!ends.has(k)) ends.set(k, []); ends.get(k).push([q, e]); } });
  const link = (p, from) => { let best = null, d = E; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [q, e] of ends.get(key(p, i, j)) || []) { if (q.used || q === from) continue; const z = end(q, e), l = Math.hypot(z[0] - p[0], z[2] - p[2]); if (l < d) { d = l; best = [q, e]; } } return best; };
  const rank = { motorway: 0, road: 1, mountain: 2, bridge: 3 }; let km = 0;
  for (const s of pieces.slice().sort((a, b) => rank[a.type] - rank[b.type])) {
    if (s.used || s.type === 'bridge') continue; s.used = true; let pts = s.pts.slice();
    for (const dir of [1, 0]) for (;;) { const p = dir ? pts[pts.length - 1] : pts[0], n = link(p, s); if (!n) break; const [q, e] = n; q.used = true; const o = (e === 0) === !!dir ? q.pts : q.pts.slice().reverse(); pts = dir ? pts.concat(o) : o.concat(pts); }
    // chaussée réelle : la route suit le relief, le pont garde son tablier
    for (const p of pts) { const h = world.heightAt(p[0], p[2]); if (Math.abs(h - p[1]) < 2.5) p[1] = h; p[1] += 0.03; }
    const path = set.add(pts); if (!path || path.len < 350) continue; km += path.len / 1000; const type = s.type, every = type === 'motorway' ? 210 : type === 'road' ? 420 : 1100, v = type === 'motorway' ? 30 : type === 'road' ? 20 : 13, off = type === 'motorway' ? 6.6 : Math.max(1.7, s.w * 0.24), n = Math.ceil(path.len / every);
    for (let i = 0; i < n; i++) for (const d of [1, -1]) { const van = r() < 0.14; cars.push({ path, phase: r() * path.len, speed: d * v * r.range(0.985, 1.015), lane: off + (type === 'motorway' && r() < 0.3 ? -3.4 : 0), scale: van ? 1.35 : r.range(0.94, 1.08), tint: r.pick([[0.62, 0.62, 0.6], [0.05, 0.05, 0.06], [0.35, 0.03, 0.02], [0.04, 0.09, 0.22], [0.28, 0.3, 0.31], [0.7, 0.7, 0.68], [0.12, 0.17, 0.09]]) }); }
  }
  for (let i = cars.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [cars[i], cars[j]] = [cars[j], cars[i]]; } // densité réductible par troncature
  return { set, cars, km };
}
