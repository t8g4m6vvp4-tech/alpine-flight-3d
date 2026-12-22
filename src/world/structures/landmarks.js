/**
 * Ouvrages isolés : remontées mécaniques, ligne haute tension, barrage, refuges, croix de sommet, phare,
 * bateaux, fermes et granges d'alpage. Tout est déduit du relief et de world.meta, hors des axes d'approche.
 */
import { DEG, Frame, lerp, rng } from './util.js';
import { Kit, hexTint } from './Geo.js';
import { L } from './layers.js';
import { COLORS as C, K } from './lights.js';
import * as H from './houses.js';
import { vehicle } from './planes.js';

const T = (r, g = r, b = r) => [r, g, b];
const GALVA = hexTint(0x9aa3a6), RED = hexTint(0xd23320);

export class Landmarks {
  /** out : { cell(x,z) → Geo, colliders, lights, wires, ropePaths, cabins, chairs, rejects } */
  constructor(world, avoid, out) { this.w = world; this.avoid = avoid; this.out = out; this.h = (x, z) => world.heightAt(x, z); }
  kit(f) { return new Kit(this.out.cell(f.x, f.z), this.out.colliders).at(f); }


  // ---- remontées mécaniques ----
  /** Meilleur tracé rectiligne partant d'un point : gain régulier, sommet dégagé. */
  #slope(x, z, len0, len1, grade0, grade1, used) {
    let best = null; for (let a = 0; a < 72; a++) {
      const s = Math.sin(a * 5 * DEG), c = -Math.cos(a * 5 * DEG); if (used.some((u) => Math.cos((u - a * 5) * DEG) > 0.86)) continue;
      for (let d0 = 180; d0 <= 420; d0 += 80) for (let len = len0; len <= len1; len += 100) {
        const X = x + s * (d0 + len), Z = z + c * (d0 + len); if (Math.max(Math.abs(X), Math.abs(Z)) > this.w.half - 150) continue; const h0 = this.h(x + s * d0, z + c * d0), h1 = this.h(X, Z), g = (h1 - h0) / len; if (g < grade0 || g > grade1 || h1 > 2750) continue;
        let rough = 0, ok = true; for (let i = 1; i < 12 && ok; i++) { const p = i / 12, xx = x + s * (d0 + len * p), zz = z + c * (d0 + len * p), y = this.h(xx, zz); rough = Math.max(rough, Math.abs(y - lerp(h0, h1, p))); if (this.avoid.wet(xx, zz) || this.avoid.onFlat(xx, zz, 60) || this.avoid.ceiling(xx, zz) < y + 45 || this.avoid.nearBridge(xx, zz, 70)) ok = false; }
        const q = h1 - h0 - rough * 2.2 - d0 * 0.2; if (ok && rough < 0.16 * len && (!best || q > best.q)) best = { q, x0: x + s * d0, z0: z + c * d0, x1: X, z1: Z, a: a * 5, len };
      }
    }
    return best;
  }
  lifts() {
    const towns = this.w.meta.towns, st = towns.find((t) => t.name.includes('1900')) || towns.filter((t) => t.type === 'village').sort((a, b) => this.h(b.x, b.z) - this.h(a.x, a.z))[0]; this.liftList = []; const used = [];
    const add = (t, args, type) => { const l = this.#slope(t.x, t.z, ...args, t === st ? used : []); if (l) { if (t === st) used.push(l.a); this.#lift(l, type); } };
    if (st) { add(st, [700, 1500, 0.25, 0.62], 'chair'); add(st, [900, 2000, 0.3, 0.75], 'gondola'); add(st, [600, 1300, 0.18, 0.6], 'chair'); }
    const others = towns.filter((t) => t !== st && t.type !== 'city' && t.type !== 'town' && this.h(t.x, t.z) > 900).sort((a, b) => b.population - a.population).slice(0, 2); for (const t of others) add(t, [900, 1900, 0.28, 0.7], 'gondola');
  }
  #lift(l, type) {
    const { out } = this, gond = type === 'gondola', dx = (l.x1 - l.x0) / l.len, dz = (l.z1 - l.z0) / l.len, yaw = Math.atan2(dx, dz), at = (d, v) => [l.x0 + dx * d - dz * v, l.z0 + dz * d + dx * v], gauge = gond ? 3 : 2.3, n = Math.max(3, Math.round(l.len / (gond ? 190 : 115)));
    // pylônes : hauteur ajustée pour garder la garde au sol sous la flèche du câble
    const P = []; for (let i = 0; i <= n; i++) { const d = lerp(14, l.len - 14, i / n), [x, z] = at(d, 0); P.push({ d, x, z, g: this.h(x, z), hh: i === 0 || i === n ? 6 : gond ? 13 : 9 }); }
    const sag = (i) => (P[i + 1].d - P[i].d) * 0.022, minGap = gond ? 8 : 5; for (let it = 0; it < 14; it++) for (let i = 0; i < n; i++) { let lack = 0, at0 = 0.5; for (let k = 1; k < 10; k++) { const t = k / 10, [x, z] = at(lerp(P[i].d, P[i + 1].d, t), 0), y = lerp(P[i].g + P[i].hh, P[i + 1].g + P[i + 1].hh, t) - 4 * sag(i) * t * (1 - t), q = minGap - (y - this.h(x, z)); if (q > lack) { lack = q; at0 = t; } } if (lack > 0) { if (i > 0) P[i].hh = Math.min(38, P[i].hh + lack * (1.1 - at0)); if (i + 1 < n) P[i + 1].hh = Math.min(38, P[i + 1].hh + lack * (0.1 + at0)); } }
    for (let i = 1; i < n; i++) { const p = P[i], f = new Frame(p.x, p.g, p.z, yaw), k = this.kit(f), g = k.g, r = 0.34 + p.hh * 0.012; g.use(L.PLAIN, GALVA); g.cone(0, 0, -1.5, p.hh + 0.6, r * 1.35, r * 0.8, 8); g.use(L.CONCRETE, T(1)); g.box(0, 0, 0, r * 2.4, 0.4, r * 2.4); g.use(L.PLAIN, GALVA); g.box(0, p.hh + 0.45, 0, gauge + 0.5, 0.2, 0.22, { bottom: true }); for (const s of [1, -1]) g.box(s * gauge, p.hh + 0.12, 0, 0.12, 0.16, 1.7, { bottom: true }); k.solid(0, p.hh / 2, 0, r * 1.2, p.hh / 2 + 0.8, r * 1.2, 'pole'); k.solid(0, p.hh + 0.4, 0, gauge + 0.5, 0.3, 0.4, 'pole'); if (p.hh > 24) out.lights.add(p.x, p.g + p.hh + 1.2, p.z, C.red, 1, 1, K.OBSTACLE, i * 0.3); }
    const path = (v) => { const o = []; for (let i = 0; i < n; i++) { const a = P[i], b = P[i + 1]; for (let k = i ? 1 : 0; k <= 8; k++) { const t = k / 8, [x, z] = at(lerp(a.d, b.d, t), v); o.push([x, lerp(a.g + a.hh, b.g + b.hh, t) - 4 * sag(i) * t * (1 - t), z]); } } return o; };
    for (const v of [gauge, -gauge]) { const o = path(v); for (let i = 1; i < o.length; i++) { out.wires.add(...o[i - 1], ...o[i], gond ? 0.032 : 0.026, 0.07, 4200); if (i % 2 === 0) out.colliders?.addCapsule({ a: o[i - 2], b: o[i], r: 0.12, kind: 'cable' }); } const p = out.ropePaths.add(v > 0 ? o : o.slice().reverse()); if (p) { const every = gond ? 72 : 24, m = Math.floor(p.len / every); for (let i = 0; i < m; i++) (gond ? out.cabins : out.chairs).push({ path: p, phase: i * every, speed: gond ? 5 : 2.4, tint: gond ? [[0.62, 0.06, 0.04], [0.7, 0.7, 0.68], [0.08, 0.2, 0.42]][i % 3] : [0.1, 0.11, 0.12] }); } }
    // gares : quai ouvert, poulie, toit
    for (const [e, i] of [[0, 0], [1, n]]) { const p = P[i], f = new Frame(p.x, p.g, p.z, e ? yaw + Math.PI : yaw), k = this.kit(f), g = k.g, lo = Math.min(this.h(...at(p.d - 12, 6)), this.h(...at(p.d + 12, -6)), this.h(...at(p.d - 12, -6)), this.h(...at(p.d + 12, 6)), p.g) - p.g - 1.5; g.use(L.CONCRETE, T(0.95)); g.box(0, (lo + 0.2) / 2, -4, 6.4, (0.2 - lo) / 2, 11); g.use(L.WOOD, T(0.9)); g.box(0, 2.2, -12, 6, 2, 3, {}); g.use(L.F_GLASS, T(1), 3); g.box(0, 4.6, -12, 5.6, 0.7, 2.7, {}); g.use(L.PLAIN, GALVA); g.cone(0, -4, 5.6, 6.1, gauge, gauge, 14, { top: true }); g.box(0, 3, -4, 0.7, 3, 0.7); g.use(L.METAL, gond ? hexTint(0xa8322a) : hexTint(0x4b5a50)); g.gable(0, -5, 4.6, 9.5, 7.4, 1.8, 1.4, 1.2, 0.3, { under: [L.WOOD, T(0.9)] }); g.use(L.PLAIN, GALVA); for (const x of [5, -5]) for (const z of [2, -8]) g.box(x, 3.7, z, 0.18, 3.7, 0.18); k.solid(0, 4, -9, 5.6, 4.6, 6, 'building'); out.lights.add(f.wx(0, 3), p.g + 7, f.wz(0, 3), C.warm, 1.6, 1, K.LAMP); }
    this.liftList.push({ ...l, type, y0: P[0].g, y1: P[n].g, pylons: n - 1 });
  }

  // ---- ligne haute tension ----
  powerLine() {
    const road = this.w.meta.roads.filter((r) => r.type === 'motorway'), main = road.length ? road : this.w.meta.roads.filter((r) => r.type === 'road'), r = rng(5), pts = [];
    for (const q of main.slice().sort((a, b) => a.points[0][0] - b.points[0][0])) { const p = q.points[0][0] <= q.points[q.points.length - 1][0] ? q.points : q.points.slice().reverse(); pts.push(...p); }
    const stops = []; let acc = 0, last = null; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l > 400) { acc = 0; continue; } acc += l; if (acc < 310) continue; acc = 0; const dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l; const x = b[0] + dz * 330 + r.range(-8, 8), z = b[2] - dx * 330 + r.range(-8, 8); if (last && Math.hypot(x - last[0], z - last[1]) < 200) continue; last = [x, z]; stops.push(last); }
    const ok = (x, z, top) => !this.avoid.onFlat(x, z, 260) && !this.avoid.wet(x, z) && this.w.roadEdgeAt(x, z) > 12 && !this.avoid.nearBridge(x, z, 60) && !this.avoid.nearCanyon(x, z, 40) && this.avoid.ceiling(x, z) > this.h(x, z) + top && !this.w.meta.towns.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius * 1.05 + 60) && Math.max(Math.abs(x), Math.abs(z)) < this.w.half - 150;
    const runs = []; let run = []; for (const s of stops) { const p = run[run.length - 1]; let good = ok(...s, 46); if (good && p) { const d = Math.hypot(s[0] - p[0], s[1] - p[1]); if (d > 520) good = null; else for (let k = 1; k < 6 && good; k++) { const x = lerp(p[0], s[0], k / 6), z = lerp(p[1], s[1], k / 6); if (this.avoid.ceiling(x, z) < this.h(x, z) + 46 || this.avoid.nearCanyon(x, z, 20) || this.avoid.nearBridge(x, z, 40)) good = null; } } if (good) run.push(s); else { runs.push(run); run = good === null && ok(...s, 46) ? [s] : []; } } runs.push(run); this.pylons = 0;
    for (const q of runs) if (q.length >= 4) this.#pylonRun(q);
  }
  #pylonRun(q) {
    const { out } = this, H0 = 37, ARMS = [[24, 5.4], [29.5, 6.6], [35, 4.6]], F = q.map(([x, z], i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)]; return new Frame(x, this.h(x, z), z, Math.atan2(b[0] - a[0], b[1] - a[1])); });
    F.forEach((f, i) => {
      this.pylons++; const k = this.kit(f), g = k.g, e = (y) => (y < 22 ? lerp(3.1, 0.95, y / 22) : lerp(0.95, 0.35, (y - 22) / (H0 - 22))), ys = [-0.8, 7, 13.5, 18.5, 22, 26, 30, H0]; g.use(L.PLAIN, GALVA);
      for (const sx of [1, -1]) for (const sz of [1, -1]) { g.beam(sx * e(0), -0.8, sz * e(0), sx * e(22), 22, sz * e(22), 0.2); g.beam(sx * e(22), 22, sz * e(22), sx * e(H0), H0, sz * e(H0), 0.16); }
      for (let j = 0; j + 1 < ys.length; j++) { const a = ys[j], b = ys[j + 1], p = e(a), r = e(b), s = j % 2 ? 1 : -1; g.beam(s * p, a, p, -s * r, b, r, 0.09); g.beam(-s * p, a, -p, s * r, b, -r, 0.09); g.beam(p, a, s * p, r, b, -s * r, 0.09); g.beam(-p, a, -s * p, -r, b, s * r, 0.09); }
      for (const [y, w] of ARMS) { for (const s of [1, -1]) { g.beam(0, y + 1.5, 0, s * w, y, 0, 0.16); g.beam(0, y, 0.4, s * w, y, 0, 0.16); g.beam(s * w, y, 0, s * w, y - 1.7, 0, 0.12); } k.solid(0, y + 0.5, 0, w, 0.6, 0.6, 'pole'); } g.beam(0, H0, 0, 0, H0 + 3, 0, 0.09); k.solid(0, 11, 0, 1.9, 11.5, 1.9, 'pole'); k.solid(0, 30, 0, 0.8, 8.5, 0.8, 'pole');
      if (i % 3 === 0) out.lights.add(f.x, f.y + H0 + 3.2, f.z, C.red, 0.9, 0.8, K.OBSTACLE, i * 0.37);
      const n = F[i + 1]; if (!n) return; const d = Math.hypot(n.x - f.x, n.z - f.z), sag = Math.min(9, d * d * 0.00009); const top = (cb) => out.wires.span(f.x, f.y + H0 + 3, f.z, n.x, n.y + H0 + 3, n.z, sag * 0.8, 6, 0.018, 0.09, 2600, cb); top((...s) => out.colliders?.addCapsule({ a: s.slice(0, 3), b: s.slice(3), r: 0.12, kind: 'cable' }));
      for (const [y, w] of ARMS) for (const s of [1, -1]) out.wires.span(f.wx(s * w, 0), f.y + y - 1.7, f.wz(s * w, 0), n.wx(s * w, 0), n.y + y - 1.7, n.wz(s * w, 0), sag, 6, 0.03, 0.06, 3600, (...c) => out.colliders?.addCapsule({ a: c.slice(0, 3), b: c.slice(3), r: 0.12, kind: 'cable' }));
      if (i % 2 === 0) for (let j = 1; j < 6; j++) { const t = j / 6, x = lerp(f.x, n.x, t), z = lerp(f.z, n.z, t), y = lerp(f.y, n.y, t) + H0 + 3 - 3.2 * sag * t * (1 - t), b = this.kit(new Frame(x, y, z, 0)).g; b.use(L.PLAIN, j % 2 ? RED : T(1.7)); b.cone(0, 0, -0.42, 0, 0.12, 0.45, 6); b.cone(0, 0, 0, 0.42, 0.45, 0.1, 6, { top: true }); }
    });
  }

  // ---- barrage ----
  /** Le Lac des Nants s'appuie à l'ouest sur un seuil : un barrage-poids courbe le couronne. */
  dam() {
    const lake = this.w.meta.lakes.find((l) => l.id === 'lac-nant'); if (!lake) return; const y1 = lake.level + 6, x0 = Math.min(...lake.polygon.map((p) => p[0])), c = lake.polygon.find((p) => p[0] === x0);
    const N = 26, at = (t) => [x0 - 14 + 150 * (2 * t - 1) ** 2, c[1] - 20 + (t - 0.5) * 380], P = []; for (let i = 0; i <= N; i++) P.push(at(i / N)); const f = new Frame(x0, y1, c[1], 0), k = this.kit(f), g = k.g, loc = (x, z) => [x - x0, z - c[1]];
    const sec = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, toe = (dir, sl) => { let e = 3.4; for (; e < 60; e += 1) if (this.h(p[0] + nx * dir * e, p[1] + nz * dir * e) > y1 - 0.8 - (e - 3.4) / sl) break; return [p[0] + nx * dir * (e + 1.5), y1 - 0.8 - (e + 1.5 - 3.4) / sl, p[1] + nz * dir * (e + 1.5)]; }; return { p, nx, nz, down: toe(1, 0.78), up: toe(-1, 0.25) }; });
    for (let i = 0; i < N; i++) {
      const a = sec[i], b = sec[i + 1], e = (s, o) => loc(s.p[0] + s.nx * o, s.p[1] + s.nz * o), [ax, az] = e(a, 3.4), [bx, bz] = e(b, 3.4), [cx, cz] = e(b, -3.4), [dx, dz] = e(a, -3.4), spill = i >= 11 && i <= 14; g.use(L.CONCRETE, spill ? T(0.82, 0.84, 0.86) : T(1.05));
      const dn = (s) => [...loc(s.down[0], s.down[2])], [px, pz] = dn(a), [qx, qz] = dn(b), [rx, rz] = loc(a.up[0], a.up[2]), [sx, sz] = loc(b.up[0], b.up[2]);
      g.face(px, a.down[1] - y1, pz, qx, b.down[1] - y1, qz, bx, -0.8, bz, ax, -0.8, az); g.face(sx, b.up[1] - y1, sz, rx, a.up[1] - y1, rz, dx, -0.8, dz, cx, -0.8, cz); g.use(L.CONCRETE, T(0.9)); g.face(ax, 0, az, bx, 0, bz, cx, 0, cz, dx, 0, dz);
      for (const o of [3.4, -3.4]) { const [mx, mz] = e(a, o), [nx, nz] = e(b, o); g.use(L.CONCRETE, T(1.15)); g.beam(mx, 0.1, mz, nx, 0.1, nz, 0.25, 0.95, true); } const mx = (ax + cx) / 2, mz = (az + cz) / 2, L0 = Math.hypot(bx - ax, bz - az), lo = Math.min(a.down[1], b.down[1]) - y1; k.colliders?.addBox({ x: x0 + mx, y: y1 + (lo + 1) / 2, z: c[1] + mz, hx: 3.6, hy: (1 - lo) / 2, hz: L0 / 2 + 0.3, yaw: Math.atan2(bx - ax, bz - az), kind: 'building' });
      if (i % 3 === 1) { const [lx, lz] = e(a, -3); g.use(L.PLAIN, T(0.6)); g.cone(lx, lz, 0, 6, 0.09, 0.06, 4); this.out.lights.add(x0 + lx, y1 + 6, c[1] + lz, C.warm, 1.6, 1, K.LAMP); }
    }
    for (const i of [10, 16]) { const s = sec[i], h = this.kit(new Frame(s.p[0], y1, s.p[1], Math.atan2(s.nx, s.nz))); h.g.use(L.CONCRETE, T(1.1)); h.g.box(0, 2.5, 0, 3, 2.7, 3.6); h.g.use(L.F_GLASS, T(1), i); h.g.box(0, 5.9, 0, 2.7, 0.75, 3.3, { top: false }); h.g.use(L.CONCRETE, T(0.9)); h.g.box(0, 6.85, 0, 3.4, 0.22, 4, { bottom: true }); h.solid(0, 3.5, 0, 3.2, 3.6, 3.8, 'building'); }
    this.damAt = [x0, y1, c[1]];
  }

  // ---- montagne ----
  refuges() {
    const peaks = this.w.meta.peaks; this.huts = []; for (const p of peaks) {
      if (this.huts.length >= 9) break; let best = null; for (let a = 0; a < 40; a++) for (const d of [350, 600, 900, 1300]) { const x = p.x + Math.sin(a * 0.157) * d, z = p.z + Math.cos(a * 0.157) * d; if (Math.max(Math.abs(x), Math.abs(z)) > this.w.half - 400) continue; const y = this.h(x, z); if (y < 1900 || y > 3050 || this.w.slopeAt(x, z) > 0.2 || this.avoid.wet(x, z) || this.avoid.ceiling(x, z) < y + 20) continue; let spread = 0; for (const [i, j] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) spread = Math.max(spread, Math.abs(this.h(x + i, z + j) - y)); const drop = y - Math.min(this.h(x + 150, z), this.h(x - 150, z), this.h(x, z + 150), this.h(x, z - 150)), q = drop - spread * 22; if (spread < 4 && (!best || q > best.q)) best = { q, x, y, z, spread }; }
      if (!best || this.huts.some((h) => Math.hypot(h.x - best.x, h.z - best.z) < 2500)) continue; this.huts.push(best); const n = this.w.normalAt(best.x, best.z, { x: 0, y: 0, z: 0 }), seed = this.huts.length * 5 + 1, f = new Frame(best.x, best.y + best.spread * 0.4 + 0.2, best.z, Math.atan2(n.x, n.z)), k = this.kit(f), g = k.g, dn = best.spread + 1.5; const o = { w: 6, l: 8, floors: 3, seed, dn, far: false }; H.chalet(g, o); k.solid(0, 4, 0, 6, 5.5, 8, 'building'); g.use(L.PLAIN, hexTint(0xf0f0f0)); g.cone(9, 5, -1, 7, 0.07, 0.05, 5); g.use(L.PLAIN, RED); g.quad(9, 5.6, 5, 9, 5.6, 7, 9, 6.9, 7, 9, 6.9, 5, 0, 0, 0.2, 0.2); g.quad(9, 5.6, 7, 9, 5.6, 5, 9, 6.9, 5, 9, 6.9, 7, 0, 0, 0.2, 0.2); this.out.lights.add(f.wx(0, 9), f.y + 3, f.wz(0, 9), C.warm, 2, 1.6, K.LAMP);
    }
  }
  crosses() { for (const p of this.w.meta.peaks) { let x = p.x, z = p.z, y = this.h(x, z); for (let s = 16; s > 0.4; s /= 2) for (let i = 0; i < 4; i++) for (const [a, b] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const h = this.h(x + a, z + b); if (h > y) { y = h; x += a; z += b; } } const k = this.kit(new Frame(x, y, z, p.x * 0.01)), g = k.g; g.use(L.PLAIN, hexTint(0x5a4a3c)); g.box(0, 2.6, 0, 0.16, 3.4, 0.16); g.box(0, 4.6, 0, 1.25, 0.16, 0.14, { bottom: true }); g.use(L.STONE, T(1)); g.taper(0, 0, -1.5, 0.9, 1.6, 1.5, 0.5, 0.5, { top: true }); k.solid(0, 2.2, 0, 0.3, 3.8, 0.3, 'pole'); } }

  // ---- lacs ----
  lakes() {
    const r = rng(77), big = this.w.meta.lakes.filter((l) => l.radius > 1000);
    big.forEach((l, li) => {
      const near = this.w.meta.towns.map((t) => { let b = null, d = 1e9; for (const p of l.polygon) { const e = Math.hypot(p[0] - t.x, p[1] - t.z); if (e < d) { d = e; b = p; } } return { t, d, p: b }; }).sort((a, b) => a.d - b.d)[0], cx = l.x, cz = l.z, y = l.level, wat = (x, z, m) => this.w.lakeAt(x, z) && this.h(x, z) < y - m && this.w.lakeAt(x + 25, z) && this.w.lakeAt(x - 25, z) && this.w.lakeAt(x, z + 25) && this.w.lakeAt(x, z - 25); let [sx, sz] = near.p, dl = Math.hypot(cx - sx, cz - sz), ix = (cx - sx) / dl, iz = (cz - sz) / dl;
      let e = 10; while (e < 200 && !wat(sx + ix * e, sz + iz * e, 1)) e += 5; if (l.id !== 'lac-nant') { const px = sx + ix * (e + 8), pz = sz + iz * (e + 8), f = new Frame(px, y, pz, Math.atan2(ix, iz)), k = this.kit(f), g = k.g; // port : ponton, bateaux au mouillage, phare en bout de jetée
        g.use(L.WOOD, T(0.9, 0.85, 0.8)); g.box(0, 0.55, 10, 1.4, 0.18, 34, { bottom: true }); for (const z of [-4, 12, 28, 42]) { g.box(0, 0.5, z, 9, 0.14, 0.7, { bottom: true }); for (const x of [-8.6, 8.6]) g.box(x, 0, z, 0.14, 1.6, 0.14); } for (const z of [-1, 9, 15, 25, 31, 39]) for (const s of [1, -1]) if (r() < 0.85) this.boat(new Frame(f.wx(s * 5.6, z), y, f.wz(s * 5.6, z), f.yaw + (r() < 0.5 ? 0 : Math.PI)), r() < 0.55 ? 'sail' : 'motor', r, false);
        const lf = new Frame(f.wx(-26, 30), y, f.wz(-26, 30), f.yaw), q = this.kit(lf), lo = Math.min(-3, this.h(lf.x, lf.z) - y - 1); q.g.use(L.STONE, T(1)); q.g.cone(0, 0, lo, 1.6, 6.5, 5, 10, { top: true }); q.g.use(L.CREPI, T(1.2)); q.g.cone(0, 0, 1.6, 12.5, 2.2, 1.5, 12); q.g.use(L.PLAIN, RED); q.g.cone(0, 0, 6, 8.6, 1.93, 1.74, 12); q.g.cone(0, 0, 12.5, 13, 2.2, 2.2, 12, { top: true }); q.g.use(L.F_GLASS, T(1), 1, 200); q.g.cone(0, 0, 13, 14.9, 1.1, 1.1, 8); q.g.use(L.PLAIN, RED); q.g.cone(0, 0, 14.9, 16.4, 1.5, 0.1, 10); q.solid(0, 8, 0, 1.9, 8.4, 1.9, 'building'); q.solid(0, 0, 0, 5, 1.6, 5, 'building'); this.out.lights.add(lf.x, y + 14, lf.z, C.white, 3, 6, K.STROBE, 0.4 * li, ix, iz); this.out.lights.add(lf.x, y + 14, lf.z, C.white, 2.2, 1.4, K.LAMP); }
      const n = l.radius > 4000 ? 26 : 9; for (let i = 0, t = 0; i < n && t < 400; t++) { const p = l.polygon[(r() * l.polygon.length) | 0], q = Math.sqrt(r()) * 0.9, x = lerp(cx, p[0], q), z = lerp(cz, p[1], q); if (!wat(x, z, 3) || this.avoid.nearBridge(x, z, 25) || this.avoid.ceiling(x, z) < y + 14) continue; i++; this.boat(new Frame(x, y, z, 0.9 + r.range(-0.5, 0.5)), i === 1 && l.radius > 1500 ? 'ferry' : r() < 0.72 ? 'sail' : 'motor', r, true); }
    });
  }
  boat(f, type, r, sailing) {
    const k = this.kit(f), g = k.g, s = type === 'ferry' ? 4.6 : r.range(0.85, 1.25), W = type === 'motor' ? 1.15 : 1.25, C0 = r.pick([0xf4f4f0, 0xf4f4f0, 0x1f3a5c, 0x7c1f1c]); g.use(L.PLAIN, hexTint(C0)); // coque : 5 sections
    const S = [[-4, 0.05, 1.1], [-2.4, 0.75, 0.98], [0, 1.1, 0.88], [2.2, 1.02, 0.86], [3.6, 0.8, 0.9]].map(([z, w, h]) => [z * s, w * W * s, h * s]); for (let i = 0; i + 1 < S.length; i++) { const a = S[i], b = S[i + 1]; g.quad(b[1] * 0.7, -0.35 * s, b[0], a[1] * 0.7, -0.35 * s, a[0], a[1], a[2], a[0], b[1], b[2], b[0], 0, 0, 0.3, 0.2); g.quad(-a[1] * 0.7, -0.35 * s, a[0], -b[1] * 0.7, -0.35 * s, b[0], -b[1], b[2], b[0], -a[1], a[2], a[0], 0, 0, 0.3, 0.2); }
    const e = S[4]; g.quad(-e[1] * 0.7, -0.35 * s, e[0], e[1] * 0.7, -0.35 * s, e[0], e[1], e[2], e[0], -e[1], e[2], e[0], 0, 0, 0.3, 0.2); g.use(L.WOOD, T(1.3, 1.2, 1.1)); for (let i = 0; i + 1 < S.length; i++) { const a = S[i], b = S[i + 1], d = 0.1 * s; g.quad(-b[1], b[2] - d, b[0], b[1], b[2] - d, b[0], a[1], a[2] - d, a[0], -a[1], a[2] - d, a[0], 0, 0, 1, 1); } g.use(L.PLAIN, T(1.7));
    if (type === 'ferry') { g.box(0, 1.35 * s, 0.3 * s, 0.95 * s, 0.4 * s, 2.7 * s); g.use(L.F_GLASS, T(1), 5); g.box(0, 1.4 * s, 0.3 * s, 0.98 * s, 0.17 * s, 2.72 * s, { top: false }); g.use(L.PLAIN, T(1.6)); g.box(0, 2.0 * s, -0.8 * s, 0.6 * s, 0.25 * s, 0.7 * s); g.use(L.PLAIN, RED); g.cone(0, 0.9 * s, 1.75 * s, 2.7 * s, 0.24 * s, 0.22 * s, 10, { top: true }); k.solid(0, 1.2 * s, 0, 1.2 * s, 1.4 * s, 4 * s, 'building'); return; }
    g.taper(0, type === 'motor' ? -0.4 * s : -0.7 * s, 0.75 * s, (type === 'motor' ? 1.6 : 1.25) * s, 0.72 * s, 1.3 * s, 0.55 * s, 0.8 * s, { top: true }); g.use(L.F_GLASS, T(1), 2); g.taper(0, type === 'motor' ? -0.4 * s : -0.7 * s, 0.98 * s, 1.22 * s, 0.73 * s, 1.2 * s, 0.67 * s, 1.08 * s, {});
    k.solid(0, 0.6 * s, 0, 1.1 * s, 0.9 * s, 3.8 * s, 'building'); if (type !== 'sail') return; const h = 11 * s; g.use(L.PLAIN, T(1.4)); g.beam(0, 0.6 * s, -0.6 * s, 0, h, -0.6 * s, 0.07 * s); g.beam(0, 1.7 * s, -0.6 * s, 0.35 * s, 1.65 * s, 3 * s, 0.06 * s); k.solid(0, h / 2, -0.6 * s, 0.15, h / 2, 0.15, 'pole'); if (!sailing) return;
    g.use(L.PLAIN, T(1.8, 1.78, 1.7)); const sail = (a, b, c) => { g.tri(...a, ...b, ...c, 0, 0, 1, 0, 0, 1); g.tri(...b, ...a, ...c, 0, 0, 1, 0, 0, 1); }; sail([0, 1.9 * s, -0.5 * s], [0.75 * s, 1.85 * s, 2.9 * s], [0, h * 0.97, -0.5 * s]); sail([0, 1.2 * s, -3.8 * s], [0.6 * s, 1.5 * s, -0.4 * s], [0, h * 0.82, -0.7 * s]);
  }

  // ---- habitat dispersé ----
  farms() {
    const r = rng(4242), { w, avoid } = this, half = w.half - 500, m = {}, n = { x: 0, y: 0, z: 0 }, near = this.w.meta.towns, done = []; this.farmList = done;
    for (let t = 0; t < 5200 && done.length < 170; t++) {
      const x = r.range(-half, half), z = r.range(-half, half), y = this.h(x, z); if (y > 2050 || w.slopeAt(x, z) > 0.17) continue; w.maskAt(x, z, m); if (m.forest > 0.12 || m.snow > 0.15 || m.rock > 0.2 || m.scree > 0.2) continue; const e = w.roadEdgeAt(x, z); if (e < 14) continue;
      if (avoid.wet(x, z) || avoid.onFlat(x, z, 120) || avoid.ceiling(x, z) < y + 16 || avoid.nearBridge(x, z, 45) || avoid.nearCanyon(x, z, 60) || near.some((q) => Math.hypot(q.x - x, q.z - z) < q.radius * 1.3 + 60) || done.some((q) => Math.hypot(q[0] - x, q[1] - z) < 380)) continue; done.push([x, z]);
      w.normalAt(x, z, n); const yaw = Math.atan2(n.x, n.z) + r.range(-0.2, 0.2), c = 1 + ((r() * (y < 1300 ? 3 : 2)) | 0); let off = 0; for (let i = 0; i < c; i++) { const W = i ? r.range(3.6, 4.8) : r.range(4.8, 6.4), l = W * r.range(1.15, 1.5), a = yaw + i * 1.57, X = x + Math.cos(yaw) * off, Z = z - Math.sin(yaw) * off, f0 = new Frame(X, 0, Z, a); let lo = 1e9, hi = -1e9; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const h = this.h(f0.wx(p * W, q * l), f0.wz(p * W, q * l)); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > 5) continue; f0.y = lerp(lo, hi, 0.6) + 0.15; const k = this.kit(f0), s = (r() * 256) | 0, o = { w: W, l, floors: 2, seed: s, dn: f0.y - lo + 0.8, far: false }; if (i || y > 1500) H.barn(k.g, o); else H.chalet(k.g, o); k.solid(0, 3 - o.dn / 2, 0, W, 3 + o.dn / 2, l, 'building'); off += 17; } if (y < 1500) this.out.lights.add(x + 5, y + 4, z + 5, C.warm, 1.8, 0.9, K.LAMP); if (r() < 0.4 && y < 1400) vehicle(this.kit(new Frame(x + Math.sin(yaw) * 13, this.h(x + Math.sin(yaw) * 13, z + Math.cos(yaw) * 13), z + Math.cos(yaw) * 13, yaw + 1)), 0, r.pick([0xd8d8d6, 0x8a1f1c, 0x2b4a72, 0x5d6b52]));
    }
  }
}

/** Géométries mobiles : voiture, cabine, siège. aCol = rgb + lueur. */
export function moverGeometry(kind) {
  const P = [], N = [], A = [], I = []; const quad = (a, b, c, d, col, e = 0) => { const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n), i = P.length / 3; for (const p of [a, b, c, d]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); A.push(...col, e); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const frustum = (x0, x1, y0, y1, z0, z1, Z0, Z1, col, e = 0, top = true) => { const a = [[-x0, y0, z1], [x0, y0, z1], [x0, y0, z0], [-x0, y0, z0]], b = [[-x1, y1, Z1], [x1, y1, Z1], [x1, y1, Z0], [-x1, y1, Z0]]; for (let i = 0; i < 4; i++) quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], col, e); if (top) quad(b[0], b[1], b[2], b[3], col, e); quad(a[3], a[2], a[1], a[0], col, e); };
  const W = [1, 1, 1], D = [0.03, 0.035, 0.04];
  if (kind === 'car') { frustum(0.9, 0.88, 0.32, 0.92, -2.15, 2.1, -2.05, 2.05, W); frustum(0.84, 0.68, 0.92, 1.46, -0.95, 1.75, -0.35, 1.3, [0.05, 0.06, 0.07]); frustum(0.7, 0.68, 1.45, 1.49, -0.35, 1.3, -0.35, 1.3, W); frustum(0.93, 0.93, 0.0, 0.62, -1.65, -0.95, -1.6, -1.0, D, 0, false); frustum(0.93, 0.93, 0.0, 0.62, 0.95, 1.65, 1.0, 1.6, D, 0, false); }
  else if (kind === 'cabin') { frustum(0.05, 0.05, -2.2, 0.05, -0.08, 0.08, -0.08, 0.08, [0.3, 0.3, 0.3]); frustum(0.85, 1.05, -4.4, -3.5, -0.95, 0.95, -1.15, 1.15, W); frustum(1.05, 0.9, -3.5, -2.45, -1.15, 1.15, -0.95, 0.95, [0.07, 0.09, 0.11]); frustum(0.92, 0.7, -2.45, -2.2, -0.97, 0.97, -0.7, 0.7, W); }
  else { frustum(0.03, 0.03, -2.6, 0.05, -0.04, 0.04, -0.04, 0.04, W); frustum(1.1, 1.1, -2.75, -2.6, -0.25, 0.3, -0.25, 0.3, W); frustum(1.1, 1.1, -2.6, -1.95, 0.24, 0.34, 0.34, 0.44, [0.35, 0.05, 0.03]); }
  return { position: P, normal: N, aCol: A, index: I };
}
