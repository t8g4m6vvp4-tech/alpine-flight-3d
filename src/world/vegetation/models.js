/**
 * Géométries procédurales des sujets, hauteur 1, en cartes de feuillage. Toutes les espèces d'un même niveau
 * ont le même nombre de quads et sont rangées dans une texture : un seul appel de dessin par niveau.
 * Par sommet, 2 texels RGBA32F : (x, y, z, occlusion 0..255 + 256 × souplesse 0..255), (normale octaédrique, u, v).
 */
import { CROWN } from './Placement.js';

export const N_SPECIES = 7;
export const QUADS = [336, 58];
export const MODEL_W = 1024;
/** Carreaux de l'atlas de feuillage (4 × 2). */
export const TILE = { spruce: 0, fir: 1, larch: 2, beech: 3, pine: 4, bush: 5, bark: 6, rock: 7 };

const rng = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  rot: (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c), x = V.cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; },
};
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

class Builder {
  constructor(max) { this.max = max; this.v = []; }
  get full() { return this.v.length >= this.max * 4; }
  /** p : 4 coins (bas gauche, bas droite, haut gauche, haut droite) ; at(p, i) → [normale, occlusion, souplesse]. */
  quad(tile, p, at, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    if (this.full) return; const tx = tile % 4, ty = tile >> 2, m = 0.012;
    for (let i = 0; i < 4; i++) {
      const [n, ao, fl] = at(p[i], i), u = i & 1 ? u1 : u0, v = i > 1 ? v1 : v0, N = V.norm(n), l = Math.abs(N[0]) + Math.abs(N[1]) + Math.abs(N[2]);
      let ox = N[0] / l, oy = N[2] / l; if (N[1] < 0) { const a = (1 - Math.abs(oy)) * (ox < 0 ? -1 : 1), b = (1 - Math.abs(ox)) * (oy < 0 ? -1 : 1); ox = a; oy = b; }
      this.v.push([p[i][0], p[i][1], p[i][2], Math.round(clamp(ao) * 255) + 256 * Math.round(clamp(fl) * 255), ox, oy, (tx + m + u * (1 - 2 * m)) / 4, (ty + m + v * (1 - 2 * m)) / 2]);
    }
  }
  trunk(sides, segs, r0, h, lean = [0, 0], taper = 0.12, y0 = -0.03) {
    for (let s = 0; s < segs; s++) for (let k = 0; k < sides; k++) {
      const c = (kk, t) => { const a = (kk / sides) * 6.2832, r = r0 * (1 - (1 - taper) * t) * (t < 0.03 ? 1.35 : 1); return [Math.cos(a) * r + lean[0] * t * t, y0 + (h - y0) * t, Math.sin(a) * r + lean[1] * t * t]; }, a = s / segs, b = (s + 1) / segs;
      const am = ((k + 0.5) / sides) * 6.2832; this.quad(TILE.bark, [c(k, a), c(k + 1, a), c(k, b), c(k + 1, b)], (p) => [[p[0] - lean[0] * a * a + Math.cos(am) * 0.002, 0, p[2] - lean[1] * a * a + Math.sin(am) * 0.002], p[1] > 0.3 ? 0.3 : 0.6, 0], k / sides, a, (k + 1) / sides, b);
    }
  }
  /** Branche en nseg cartes : part de o vers dir, s'incurve de bend (rad/segment) vers le haut. */
  branch(tile, o, dir, up, len, w, bend, nseg, at) {
    const side = V.norm(V.cross(dir, up)); let p = o, d = dir;
    for (let i = 0; i < nseg; i++) {
      const q = V.add(p, d, len / nseg), a = i / nseg, b = (i + 1) / nseg;
      this.quad(tile, [V.add(p, side, -w), V.add(p, side, w), V.add(q, side, -w), V.add(q, side, w)], at, 0, a, 1, b); p = q; d = V.rot(d, side, bend);
    }
  }
}

/** Conifère à verticilles. o : bas du houppier, rayon, cartes par étage, retombée, roulis. */
function conifer(B, r, o) {
  const { tile, R, base, levels, per, droop, bend, segs, wide, roll, power, trunk } = o;
  B.trunk(trunk[0], trunk[1], trunk[2], 0.97);
  const shade = (p) => { const rr = Math.hypot(p[0], p[2]), env = R * (1 - p[1]) ** power + 0.004, k = clamp(rr / env); return [[p[0] / env * 0.9, 0.42 + 0.35 * p[1], p[2] / env * 0.9], (0.4 + 0.6 * k ** 1.2) * (0.7 + 0.3 * p[1]), 0.25 * k + 0.75 * p[1] * p[1]]; };
  const n = levels * per; let twist = r() * 6;
  for (let i = 0; i < n; i++) {
    // angle d'or : répartition serrée sans verticilles visibles
    const f = (i + 0.5) / n, y = base + (0.965 - base) * (1 - (1 - f) ** 1.25) + (r() - 0.5) * 0.012, a = twist + i * 2.39996 + (r() - 0.5) * 0.5, env = R * (1 - y) ** power;
    const len = env * (0.86 + 0.3 * r()) * (r() < 0.06 ? 0.65 : 1) + 0.012, dr = droop + (r() - 0.5) * 0.22 - (0.75 + droop) * clamp((y - 0.72) / 0.28) * -1;
    const dir = [Math.cos(a) * Math.cos(dr), Math.sin(dr), Math.sin(a) * Math.cos(dr)], up = V.rot([0, 1, 0], V.norm(dir), (r() - 0.5) * 2 * roll);
    B.branch(tile, [Math.cos(a) * 0.004, y - dir[1] * len * 0.35, Math.sin(a) * 0.004], dir, up, len, len * wide * (0.85 + 0.3 * r()) + 0.006, bend, segs, shade);
  }
  for (let k = 0; k < 3; k++) { const a = k * 1.05, w = 0.016; B.quad(tile, [[-w * Math.cos(a), 0.9, -w * Math.sin(a)], [w * Math.cos(a), 0.9, w * Math.sin(a)], [-w * Math.cos(a), 1.0, -w * Math.sin(a)], [w * Math.cos(a), 1.0, w * Math.sin(a)]], (p) => [[p[0] * 20, 0.8, p[2] * 20], 0.95, 0.95]); }
}
/** Houppier de feuillu ou de pin : touffes réparties sur plusieurs masses, pour une silhouette irrégulière et ajourée. */
function crown(B, r, { tile, n, seed, lobes, R, cy, hy, size, fill, floor = 0.05, wide = 1 }) {
  const q = rng(seed), L = [];
  for (let i = 0; i < lobes; i++) {
    const t = (i + 0.5) / lobes, y = 1 - 1.75 * t, s = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + q() * 0.9, k = i === 0 ? 0.55 : 0.42 + 0.24 * q(), rad = fill * (0.75 + 0.55 * q());
    L.push([Math.cos(a) * s * k * R, cy + y * k * hy, Math.sin(a) * s * k * R, rad * R]);
  }
  const area = L.reduce((s, l) => s + l[3] ** 2, 0); let acc = 0, li = 0;
  for (let i = 0; i < n; i++) {
    const want = ((i + 0.5) / n) * area; while (li < lobes - 1 && acc + L[li][3] ** 2 < want) acc += L[li++][3] ** 2;
    const l = L[li], y = 1 - 1.8 * r(), s = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + r(), d = [Math.cos(a) * s * wide, y * 0.85, Math.sin(a) * s * wide], k = l[3] * (0.72 + 0.4 * r());
    const c = [l[0] + d[0] * k, Math.max(floor, l[1] + d[1] * k), l[2] + d[2] * k];
    const nn = V.norm([d[0] + (r() - 0.5) * 1.5, d[1] * 0.8 + (r() - 0.25), d[2] + (r() - 0.5) * 1.5]), z = V.norm(V.cross(nn, Math.abs(nn[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), ax = V.rot(z, nn, r() * 6.28), ay = V.cross(nn, ax), w = size * (0.75 + 0.5 * r());
    const at = (p) => { const e = Math.hypot(p[0] / R, (p[1] - cy) / hy, p[2] / R), u = [(p[0] - l[0]) / l[3], (p[1] - l[1]) / l[3], (p[2] - l[2]) / l[3]];
      return [[p[0] / R + 0.75 * u[0], (p[1] - cy) / hy * 0.8 + 0.6 * u[1] + 0.4, p[2] / R + 0.75 * u[2]], (0.4 + 0.6 * clamp(e) ** 1.5) * (0.62 + 0.38 * clamp(0.5 + 0.55 * u[1])) * (0.7 + 0.3 * clamp((p[1] - cy + hy) / (1.7 * hy))), 0.2 + 0.6 * p[1]]; };
    B.quad(tile, [V.add(V.add(c, ax, -w), ay, -w), V.add(V.add(c, ax, w), ay, -w), V.add(V.add(c, ax, -w), ay, w), V.add(V.add(c, ax, w), ay, w)], at);
  }
}
function rock(B, r) {
  const g = 3, R = 0.62, lump = []; for (let i = 0; i < 9; i++) lump.push([V.norm([r() - 0.5, r() - 0.3, r() - 0.5]), 0.62 + 0.4 * r()]);
  const P = (d) => { d = V.norm(d); let k = 1.15; for (const [n, o] of lump) { const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c > 0.05) k = Math.min(k, o / c); } return [d[0] * R * k, 0.42 + d[1] * 0.58 * k, d[2] * R * k]; };
  for (let f = 0; f < 6; f++) for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) {
    const c = (i, j) => { const a = (i / g) * 2 - 1, b = (j / g) * 2 - 1; return P([[1, b, -a], [-1, b, a], [a, 1, -b], [a, -1, b], [a, b, 1], [-a, b, -1]][f]); }, q = [c(x, y), c(x + 1, y), c(x, y + 1), c(x + 1, y + 1)];
    const n = V.norm(V.cross(V.add(q[1], q[2], -1), V.add(q[3], q[0], -1))), m = V.add(V.add(q[0], q[3]), [0, 0.84, 0], -1), s = n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0 ? -1 : 1;
    B.quad(TILE.rock, q, (p) => [[n[0] * s, n[1] * s, n[2] * s], 0.35 + 0.75 * clamp(p[1]), 0], x / g, y / g, (x + 1) / g, (y + 1) / g);
  }
}

const CONIFERS = [
  { tile: TILE.spruce, R: CROWN[0], base: 0.05, droop: -0.42, bend: 0.3, wide: 0.42, roll: 0.75, power: 0.82 },
  { tile: TILE.fir, R: CROWN[1], base: 0.08, droop: -0.08, bend: 0.12, wide: 0.46, roll: 0.7, power: 0.66 },
  { tile: TILE.larch, R: CROWN[2], base: 0.13, droop: -0.2, bend: 0.34, wide: 0.42, roll: 0.9, power: 0.78 },
];
function build(species, level) {
  const B = new Builder(QUADS[level]), r = rng(1234 + species * 97 + level * 7), lo = level === 1;
  if (species < 3) conifer(B, r, { ...CONIFERS[species], levels: lo ? 13 : 27, per: lo ? 4 : 6, segs: lo ? 1 : 2, trunk: lo ? [3, 1, 0.012] : [5, 1, 0.012], wide: CONIFERS[species].wide * (lo ? 1.45 : 1) });
  else if (species === 3) { B.trunk(lo ? 3 : 6, lo ? 1 : 2, 0.019, 0.62, [0.02, -0.015], 0.4); crown(B, r, { tile: TILE.beech, n: lo ? 55 : 324, seed: 5, lobes: 13, fill: 0.44, R: CROWN[3], cy: 0.59, hy: 0.4, size: lo ? 0.15 : 0.078, floor: 0.17 }); }
  else if (species === 4) {
    for (let i = 0; i < (lo ? 1 : 3); i++) { const a = i * 2.1; B.trunk(lo ? 3 : 4, lo ? 1 : 2, 0.028, 0.72, [Math.cos(a) * 0.22, Math.sin(a) * 0.2], 0.3); }
    crown(B, r, { tile: TILE.pine, n: lo ? 55 : 300, seed: 11, lobes: 9, fill: 0.42, R: CROWN[4], cy: 0.5, hy: 0.44, size: lo ? 0.2 : 0.11, floor: 0.1 });
  } else if (species === 5) crown(B, r, { tile: TILE.bush, n: QUADS[1], seed: 23, lobes: 6, fill: 0.5, R: CROWN[5] * 0.9, cy: 0.42, hy: 0.5, size: 0.24, floor: 0.12 });
  else rock(B, r);
  return B;
}
/** Données de la texture des modèles : espèces × niveaux ; décalage du niveau 1 = N_SPECIES × QUADS[0] × 4 sommets. */
export function buildModels() {
  const total = N_SPECIES * (QUADS[0] + QUADS[1]) * 4, H = Math.ceil((total * 2) / MODEL_W), data = new Float32Array(MODEL_W * H * 4), bounds = [];
  for (let l = 0, base = 0; l < 2; base += N_SPECIES * QUADS[l] * 4, l++) for (let s = 0; s < N_SPECIES; s++) {
    if (l === 0 && s >= 5) continue; const B = build(s, l), o = (base + s * QUADS[l] * 4) * 8; let R = 0, y0 = 0, y1 = 0;
    B.v.forEach((v, i) => { data.set(v, o + i * 8); R = Math.max(R, Math.hypot(v[0], v[2])); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); });
    if (l === 0 || s >= 5) bounds[s] = { R, y0, y1, quads: B.v.length / 4 };
  }
  return { data, width: MODEL_W, height: H, bounds };
}
