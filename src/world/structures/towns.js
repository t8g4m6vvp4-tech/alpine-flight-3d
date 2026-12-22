/**
 * Localités : trame de rues organique calée sur la route principale, parcelles le long des rues et des routes,
 * densité et gabarits décroissants vers la périphérie. Résultat = données pures (utilisées aussi par les tests).
 */
import { Frame, clamp, hash, lerp, rng } from './util.js';
import * as H from './houses.js';

const CFG = {
  city: { a: 92, b: 74, warp: 16, drop: 0.06, street: 4.2, reach: 1.02 }, town: { a: 78, b: 60, warp: 15, drop: 0.14, street: 3.4, reach: 1 },
  village: { a: 62, b: 48, warp: 17, drop: 0.36, street: 2.4, reach: 0.95 }, hamlet: { a: 58, b: 46, warp: 16, drop: 0.52, street: 2, reach: 0.85 },
};

/** Occupation du sol au pas de 2 m. */
class Raster {
  constructor(x, z, r) { this.n = Math.ceil(r) + 1; this.x = x - r; this.z = z - r; this.d = new Uint8Array(this.n * this.n); }
  i(x, z) { const u = ((x - this.x) / 2) | 0, v = ((z - this.z) / 2) | 0; return u < 0 || v < 0 || u >= this.n || v >= this.n ? -1 : v * this.n + u; }
  rect(f, w, l, set) { for (let x = -w; x <= w + 0.01; x += Math.min(1.6, w)) for (let z = -l; z <= l + 0.01; z += Math.min(1.6, l)) { const i = this.i(f.wx(x, z), f.wz(x, z)); if (i < 0) return true; if (set) this.d[i] = 1; else if (this.d[i]) return true; } return false; }
  line(a, b, w) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; for (let s = 0; s <= l; s += 1.5) for (let v = -w; v <= w; v += 1.5) { const i = this.i(a[0] + dx * s - dz * v, a[1] + dz * s + dx * v); if (i >= 0) this.d[i] = 1; } }
}

export function layoutTown(world, avoid, t) {
  const c = CFG[t.type], r = rng(hash(t.id)), R = t.radius * c.reach, ras = new Raster(t.x, t.z, t.radius * 1.35 + 40), H0 = (x, z) => world.heightAt(x, z), city = t.type === 'city', small = t.type === 'village' || t.type === 'hamlet';
  // axe principal : route la plus proche du centre, sinon courbe de niveau
  const near = []; let best = 1e9, ax = 1, az = 0;
  for (const road of world.meta.roads) {
    let run = [];
    for (let i = 0; i < road.points.length; i++) { const p = road.points[i], d = Math.hypot(p[0] - t.x, p[2] - t.z); if (d < R * 1.12) { run.push([p[0], p[2]]); const q = road.points[i + 1] || road.points[i - 1]; if (d < best && q && road.type !== 'motorway') { best = d; const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1; ax = (q[0] - p[0]) / l; az = (q[2] - p[2]) / l; } } else { if (run.length > 1) near.push({ pts: run, w: road.width / 2, type: road.type }); run = []; } }
    if (run.length > 1) near.push({ pts: run, w: road.width / 2, type: road.type });
  }
  const n = world.normalAt(t.x, t.z, { x: 0, y: 0, z: 0 }); if (best > R * 0.8) { const l = Math.hypot(n.x, n.z); if (l > 0.03) { ax = -n.z / l; az = n.x / l; } }
  const s1 = r() * 9, s2 = r() * 9, node = (i, j) => { const u = i * c.a, v = j * c.b, wu = c.warp * (Math.sin(v * 0.013 + s1) + 0.6 * Math.sin(v * 0.031 + s2 + i)), wv = c.warp * (Math.sin(u * 0.011 + s2) + 0.6 * Math.sin(u * 0.029 + s1 + j)); return [t.x + (u + wu) * ax - (v + wv) * az, t.z + (u + wu) * az + (v + wv) * ax]; };
  const lim = (x, z) => { const a = Math.atan2(z - t.z, x - t.x); return R * (0.86 + 0.13 * Math.sin(a * 3 + s1) + 0.08 * Math.sin(a * 5 + s2)); };
  const okPt = (x, z) => Math.hypot(x - t.x, z - t.z) < lim(x, z) && !avoid.wet(x, z) && !avoid.onFlat(x, z, 25) && !avoid.nearBridge(x, z, 14) && !avoid.nearCanyon(x, z, 25);
  const streets = [], M = Math.ceil(R / Math.min(c.a, c.b)) + 1;
  const edge = (p, q) => {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(2, Math.ceil(L / 9)), pts = []; let prev = null, close = 0;
    for (let i = 0; i <= k; i++) { const x = lerp(p[0], q[0], i / k), z = lerp(p[1], q[1], i / k); if (!okPt(x, z)) return null; const h = H0(x, z); if (prev !== null && Math.abs(h - prev) > (L / k) * 0.26) return null; prev = h; if (world.roadEdgeAt(x, z) < 5) close++; pts.push([x, z]); }
    return close > k * 0.5 ? null : pts;
  };
  for (let i = -M; i <= M; i++) for (let j = -M; j <= M; j++) { const a = node(i, j), d = Math.hypot(a[0] - t.x, a[1] - t.z) / R; if (d > 1.1) continue; for (const [di, dj] of [[1, 0], [0, 1]]) { if (r() < c.drop * (0.6 + d)) continue; const pts = edge(a, node(i + di, j + dj)); if (pts) streets.push({ pts, w: c.street * (city && (i % 4 === 0 || j % 4 === 0) ? 1.35 : 1) }); } }
  for (const s of streets) for (let i = 1; i < s.pts.length; i++) ras.line(s.pts[i - 1], s.pts[i], s.w + 1.4);
  const buildings = [], f = new Frame(0, 0, 0, 0);
  const place = (kind, x, z, yaw, w, l, o = {}) => {
    const fr = new Frame(x, 0, z, yaw), m = o.margin ?? 1.4; if (ras.rect(fr, w + m, l + m, false)) return false; let lo = 1e9, hi = -1e9;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const X = fr.wx(a * w, b * l), Z = fr.wz(a * w, b * l), h = H0(X, Z); if (avoid.wet(X, Z) || world.roadEdgeAt(X, Z) < 2.2 || avoid.nearBridge(X, Z, 12) || avoid.onFlat(X, Z, 15) || avoid.nearCanyon(X, Z, 30)) return false; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > 1.2 + 0.34 * Math.min(w, l) * 2) return false; fr.y = lerp(lo, hi, 0.62) + 0.15; ras.rect(fr, w + m * 0.6, l + m * 0.6, true);
    buildings.push({ kind, f: fr, w, l, floors: o.floors || 2, seed: (r() * 256) | 0, dn: fr.y - lo + 0.8, shop: !!o.shop, big: o.big || 1, height: o.height }); return true;
  };
  // église au cœur, orientée librement
  const churches = city ? 4 : t.type === 'town' ? 2 : t.type === 'village' || r() < 0.45 ? 1 : 0;
  for (let k = 0, tries = 0; k < churches && tries < 120; tries++) { const q = (k ? R * 0.55 : R * 0.16) * Math.sqrt(r()) + tries * 0.5, a = r() * 6.28, big = city && !k ? 1.7 : t.type === 'town' && !k ? 1.3 : t.type === 'hamlet' ? 0.75 : 1; const yaw = Math.atan2(-az, ax) + (r() < 0.5 ? 0 : Math.PI / 2) + r.range(-0.1, 0.1); f.x = t.x + Math.cos(a) * q; f.z = t.z + Math.sin(a) * q; if (place('church', f.x, f.z, yaw, 5 * big, 13.5 * big, { big, margin: 4 })) k++; }
  // parcelles
  const fronts = [...near.filter((q) => q.type !== 'motorway').map((q) => ({ ...q, road: true })), ...streets]; const cap = city ? 1250 : t.type === 'town' ? 330 : t.type === 'village' ? 74 : 22;
  for (const s of fronts.map((q) => { const m = q.pts[q.pts.length >> 1]; return [Math.hypot(m[0] - t.x, m[1] - t.z), q]; }).sort((a, b) => a[0] - b[0]).map((q) => q[1])) {
    for (const side of [1, -1]) {
      let next = r.range(2, 8), acc = 0;
      for (let i = 1; i < s.pts.length && buildings.length < cap; i++) {
        const a = s.pts[i - 1], b = s.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
        while (next < acc + L) {
          const q = next - acc, px = a[0] + dx * q, pz = a[1] + dz * q, d = clamp(Math.hypot(px - t.x, pz - t.z) / R), nx = -dz * side, nz = dx * side; let step = 6;
          if (d < 1.02) {
            const roll = r(); let kind, w, l, floors, o = {};
            if (city || t.type === 'town') {
              const core = d < (city ? 0.36 : 0.34);
              if (core) { kind = 'townhouse'; w = r.range(5, 7.5); l = r.range(6, 9); floors = city ? 3 + ((r() * 3) | 0) : 2 + ((r() * 2.4) | 0); o = { shop: r() < 0.7, margin: 0.4 }; step = 2 * w + 1.2; if (city && roll < 0.22) { kind = 'block'; w = r.range(7, 11); l = r.range(8, 11); floors = 5 + ((r() * 4) | 0); step = 2 * w + 3; } }
              else if (city && roll < 0.42 && d < 0.82) { kind = 'block'; w = r.range(8, 22); l = r.range(5.5, 7.5); floors = roll < 0.07 ? 9 + ((r() * 6) | 0) : 4 + ((r() * 4) | 0); if (floors > 8) { w = 9; l = 9; } step = 2 * w + 8; }
              else if (roll > (city ? 0.95 : 0.95) && d > 0.55) { kind = 'shed'; w = r.range(9, 14); l = r.range(14, 24); step = 2 * w + 10; o.height = r.range(6, 9); }
              else { kind = roll < 0.75 ? 'townhouse' : 'chalet'; w = r.range(4.6, 6.6); l = r.range(5.2, 7.6); floors = 2 + ((r() * 1.5) | 0); step = 2 * w + r.range(4, 14); }
            } else if (t.id === 'v5' && roll < 0.4 && d < 0.8) { kind = 'hotel'; w = r.range(7, 9.5); l = r.range(11, 20); floors = 3 + ((r() * 3) | 0); step = 2 * w + 8; }
            else { kind = roll < 0.16 ? 'barn' : roll < 0.27 && small ? 'townhouse' : 'chalet'; w = kind === 'barn' ? r.range(3.6, 5) : r.range(4.4, 6.6); l = w * r.range(1.1, 1.5); floors = 2 + (r() < 0.45 ? 1 : 0); step = 2 * w + r.range(2.5, 6 + 16 * d); }
            const m = world.normalAt(px, pz, n), g = Math.hypot(m.x, m.z); let yaw = Math.atan2(-nx, -nz), back = s.w + 2.2 + r.range(0.3, small ? 5 : 1.5) + l; // pignon côté rue
            if (small && g > 0.06) { yaw = Math.atan2(m.x, m.z) + r.range(-0.12, 0.12); const fc = Math.abs(Math.cos(yaw - Math.atan2(nx, nz))); back = s.w + 2.2 + r.range(0.5, 5) + l * fc + w * Math.sqrt(1 - fc * fc); } else if (small) yaw += r.range(-0.25, 0.25);
            if (r() > (small ? 0.12 : d * 0.35)) { if (!place(kind, px + nx * back, pz + nz * back, yaw, w, l, { ...o, floors })) step = 5; }
          }
          next += step;
        }
        acc += L;
      }
    }
  }
  // rues sans riverain et sans issue : élaguées de proche en proche
  const k0 = (p) => `${Math.round(p[0])},${Math.round(p[1])}`, ends = (s) => [k0(s.pts[0]), k0(s.pts[s.pts.length - 1])], built = new Set(streets.filter((s) => buildings.some((b) => s.pts.some((p) => Math.hypot(p[0] - b.f.x, p[1] - b.f.z) < s.w + 24))));
  for (let cut = true; cut;) { cut = false; const deg = new Map(); for (const s of streets) for (const e of ends(s)) deg.set(e, (deg.get(e) || 0) + 1); for (let i = streets.length - 1; i >= 0; i--) if (!built.has(streets[i]) && ends(streets[i]).some((e) => deg.get(e) < 2)) { fronts.splice(fronts.indexOf(streets[i]), 1); streets.splice(i, 1); cut = true; } }
  // éclairage public
  const lamps = []; for (const s of fronts) { let acc = r() * 30, sd = 1; for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1], b = s.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; acc += L; if (acc > (city ? 46 : small ? 40 : 42)) { acc = 0; sd = -sd; const x = b[0] - ((b[1] - a[1]) / L) * (s.w + 0.8) * sd, z = b[1] + ((b[0] - a[0]) / L) * (s.w + 0.8) * sd; if (Math.hypot(x - t.x, z - t.z) < R * 1.05 && !avoid.onFlat(x, z, 10) && !avoid.wet(x, z)) lamps.push([x, H0(x, z), z]); } } }
  return { town: t, streets, buildings, lamps };
}

/** Construit un bâtiment dans une géométrie. */
export function buildHouse(g, b, far) { g.frame(b.f); return H[b.kind](g, { ...b, far }); }
/** Obstacles d'un bâtiment (gabarit réel, toit en deux tranches). */
export function houseColliders(col, b) {
  const { f } = b, add = (x, y0, y1, z, hx, hz) => col.addBox({ x: f.wx(x, z), y: f.y + (y0 + y1) / 2, z: f.wz(x, z), hx, hy: (y1 - y0) / 2, hz, yaw: f.yaw, kind: 'building' }), F = 2.85;
  if (b.kind === 'church') { const k = b.big; add(0, -b.dn, 6.4 * k, 0, 4.6 * k, 10 * k); add(0, 6.4 * k, 9 * k, 0, 2.3 * k, 10 * k); add(0, -b.dn, 17 * k, 12.4 * k, 2.8 * k, 2.8 * k); add(0, 17 * k, 24 * k, 12.4 * k, 1.5 * k, 1.5 * k); return; }
  const top = b.kind === 'block' ? b.floors * F + 1 : b.kind === 'townhouse' ? b.floors * F + 0.3 : b.kind === 'hotel' ? 3.2 + b.floors * F : b.kind === 'barn' ? 4.4 : b.kind === 'shed' ? b.height || 7 : 2.5 + (b.floors - 1) * F;
  add(0, -b.dn, top, 0, b.w, b.l); if (b.kind !== 'block' && b.kind !== 'shed') add(0, top, top + b.w * 0.25, 0, b.w * 0.5, b.l);
}
