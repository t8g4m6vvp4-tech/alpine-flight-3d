/**
 * Peuplement autour de la caméra, sans dépendance au rendu. Deux couches de cellules de 256 m en tores
 * préalloués : le quart le mieux réparti des sujets jusqu'à l'horizon forestier, les trois autres quarts près
 * de la caméra. Génération par tranches comptées en nœuds ; aucune allocation après construction.
 */
import { CELL, EMPTY, SLOTS, TREE_SPECIES, CROWN, H_UNIT } from './Placement.js';

export const SEG = 416;                   // sujets par segment (13 paquets)
export const CHUNK = 32;                  // sujets par paquet dessiné
export const TEX_W = SEG * 4;
export const THIN = 1.2;                  // marge d'éclaircie (identique dans le shader)
const FAR_N = SLOTS / 4, KEEP_MIN = 1 / 16;

class Layer {
  constructor(first, last, segs, base, range) {
    this.first = first; this.last = last; this.segs = segs; this.base = base; this.range = range;
    const G = this.G = 2 * Math.ceil((range + CELL) / CELL) + 1, n = G * G; this.cap = segs * SEG; this.nChunk = this.cap / CHUNK;
    this.cx = new Int32Array(n).fill(0x7fffffff); this.cz = new Int32Array(n); this.count = new Uint16Array(n); this.birth = new Float32Array(n);
    this.lo = new Float32Array(n); this.hi = new Float32Array(n); this.ranks = new Uint8Array(n * this.nChunk);
    const o = [], h = (G - 1) / 2; for (let z = -h; z <= h; z++) for (let x = -h; x <= h; x++) if (Math.hypot(x, z) * CELL < range + CELL * 0.5) o.push([x, z, x * x + z * z]);
    o.sort((a, b) => a[2] - b[2]); this.offsets = new Int16Array(o.flatMap((e) => [e[0], e[1]]));
    this.job = { i: -1, cx: 0, cz: 0, n: 0, c: 0, lo: 0, hi: 0 };
  }
  index(cx, cz) { const G = this.G; return (((cz % G) + G) % G) * G + (((cx % G) + G) % G); }
  clear() { this.cx.fill(0x7fffffff); this.job.i = -1; }
}

export class Forest {
  /** o = { distance, density, near0, near1 } : portée, densité 0..1, fins des maillages détaillé et simplifié. */
  constructor(placement, o) {
    this.P = placement; this.setup(o);
    this.near = new Float32Array(MAX_NEAR); this.mid = new Float32Array(MAX_MID); this.cast = new Float32Array(MAX_CAST);
    this.nNear = this.nMid = this.nCast = this.nChunks = 0; this.time = 0; this.pending = 0;
    this.cost = 0.0009;                   // ms par nœud, étalonné au préremplissage
  }
  setup({ distance, density, near0, near1 }) {
    this.distance = distance; this.density = density; this.near0 = near0; this.near1 = near1; this.d1 = distance * 0.125; this.P.density = density;
    const far = new Layer(0, Math.min(FAR_N, Math.round(SLOTS * density)), 1, 0, distance), nr = new Layer(FAR_N, Math.max(FAR_N, Math.round(SLOTS * density)), 3, far.G * far.G, this.d1 * Math.sqrt(4 * THIN) + 60);
    this.layers = [far, nr];
    const segs = nr.base + nr.G * nr.G * 3; this.rows = Math.ceil(segs / 4);
    this.u32 = new Uint32Array(TEX_W * this.rows * 4).fill(EMPTY); this.f32 = new Float32Array(this.u32.buffer);
    this.chunks = new Float32Array(MAX_CHUNKS * 2);
    this.dirty = new Int32Array(64); this.nDirty = 0; this.allDirty = true;
  }
  invalidate() { for (const l of this.layers) l.clear(); this.P.forget(); }
  keep(d) { const k = this.d1 / Math.max(d, 1); return Math.max(KEEP_MIN, Math.min(1, k * k)); }

  /** Avance la génération d'au plus `budget` nœuds, au plus près de (x, z) prolongé par la vitesse. */
  generate(x, z, vx, vz, budget) {
    let left = budget; this.pending = 0;
    // la couche proche d'abord : c'est elle qui serait visible en retard
    for (let k = 1; k >= 0 && left > 0; k--) {
      const L = this.layers[k]; if (L.last <= L.first) continue;
      const share = k ? left * 0.7 : left; let mine = share;
      while (mine > 0) {
        if (L.job.i < 0 && !this.#pick(L, x, z, vx, vz)) break;
        mine -= this.#advance(L, mine);
        if (this.nDirty > 40 && !this.bulk) break;
      }
      left -= share - mine; if (L.job.i >= 0) this.pending++;
    }
    return left;
  }
  #pick(L, x, z, vx, vz) {
    const ccx = Math.floor(x / CELL), ccz = Math.floor(z / CELL), O = L.offsets; let best = 1e18, bx = 0, bz = 0, found = false;
    for (let i = 0; i < O.length; i += 2) {
      const cx = ccx + O[i], cz = ccz + O[i + 1], s = L.index(cx, cz); if (L.cx[s] === cx && L.cz[s] === cz) continue;
      if (this.P.cellEmpty(cx, cz)) { L.cx[s] = cx; L.cz[s] = cz; L.count[s] = 0; continue; }
      const dx = (cx + 0.5) * CELL - x - vx * 1.5, dz = (cz + 0.5) * CELL - z - vz * 1.5, d = dx * dx + dz * dz; if (d < best) { best = d; bx = cx; bz = cz; found = true; }
    }
    if (!found) return false;
    const J = L.job; J.i = L.index(bx, bz); J.cx = bx; J.cz = bz; J.n = L.first; J.c = 0; J.lo = 1e9; J.hi = -1e9; L.cx[J.i] = 0x7fffffff; return true;
  }
  #advance(L, budget) {
    const J = L.job, P = this.P, { u32, f32 } = this, base = (L.base + J.i * L.segs) * SEG, end = Math.min(L.last, J.n + Math.max(8, budget | 0)), start = J.n;
    for (; J.n < end; J.n++) if (P.slotOfCell(J.cx, J.cz, J.n)) {
      const o = (base + J.c) * 4; f32[o] = P.x; f32[o + 1] = P.y; f32[o + 2] = P.z; u32[o + 3] = P.bits; if (P.y < J.lo) J.lo = P.y; if (P.y + P.h > J.hi) J.hi = P.y + P.h;
      if (J.c % CHUNK === 0) L.ranks[J.i * L.nChunk + J.c / CHUNK] = P.bits >>> 24;
      J.c++;
    }
    if (J.n >= L.last) {
      for (let c = J.c; c % CHUNK; c++) u32[(base + c) * 4 + 3] = EMPTY;
      const i = J.i; L.cx[i] = J.cx; L.cz[i] = J.cz; L.count[i] = J.c; L.lo[i] = J.lo; L.hi[i] = J.hi; L.birth[i] = this.time;
      for (let s = 0; s * SEG < J.c; s++) if (this.nDirty < 64) this.dirty[this.nDirty++] = base / SEG + s; else if (!this.bulk) this.allDirty = true;
      J.i = -1;
    }
    return J.n - start;
  }
  /** Remplit tout le voisinage d'un coup (chargement, apparition) ; rend le nombre de nœuds traités. */
  async prefill(x, z, onProgress, pause, limit = Infinity) {
    let n = 0; const t0 = performance.now(); let slept = 0;
    this.bulk = true;
    for (;;) {
      const left = this.generate(x, z, 0, 0, 60000); n += 60000 - left; this.nDirty = 0; this.allDirty = true; if (left > 0 || n >= limit) break;
      onProgress?.(Math.min(0.95, n / 9e5)); if (pause) { const a = performance.now(); await pause(); slept += performance.now() - a; }
    }
    this.bulk = false; const ms = performance.now() - t0 - slept; if (n > 20000) this.cost = Math.min(0.01, Math.max(0.0001, ms / n));
    for (const L of this.layers) L.birth.fill(-10);
    return n;
  }

  /** Listes d'affichage de l'image. planes : 6 plans (Float32Array 24), shadow : portée des ombres portées. */
  collect(x, y, z, planes, shadow, reach = this.distance) {
    this.nChunks = this.nNear = this.nMid = this.nCast = 0; const C = this.chunks, r1 = this.near1 * 1.1, hide = this.near1 * 0.85;
    for (let k = 0; k < 2; k++) {
      const L = this.layers[k], O = L.offsets, G = L.G, kx = L.cx, kz = L.cz, count = L.count, ccx = Math.floor(x / CELL), ccz = Math.floor(z / CELL), mx = ((ccx % G) + G) % G, mz = ((ccz % G) + G) % G;
      for (let i = 0; i < O.length; i += 2) {
        const ox = O[i], oz = O[i + 1]; let ix = mx + ox, iz = mz + oz; if (ix < 0) ix += G; else if (ix >= G) ix -= G; if (iz < 0) iz += G; else if (iz >= G) iz -= G;
        const s = iz * G + ix, n = count[s], cx = ccx + ox, cz = ccz + oz; if (n === 0 || kx[s] !== cx || kz[s] !== cz) continue;
        const x0 = cx * CELL - 3, z0 = cz * CELL - 3, x1 = x0 + CELL + 6, z1 = z0 + CELL + 6, lo = L.lo[s], hi = L.hi[s];
        const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dy = y < lo ? lo - y : y > hi ? y - hi : 0, dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > L.range || d > reach) continue;
        const base = (L.base + s * L.segs) * SEG;
        if (d < r1) this.#gather(base, n, x, y, z, planes, r1, shadow);
        let seen = true;
        for (let p = 0; p < 16 && seen; p += 4) { const a = planes[p], b = planes[p + 1], c = planes[p + 2]; if (a * (a > 0 ? x1 + 6 : x0 - 6) + b * (b > 0 ? hi : lo - 8) + c * (c > 0 ? z1 + 6 : z0 - 6) + planes[p + 3] < 0) seen = false; }
        if (!seen) continue;
        const fx = Math.max(Math.abs(x0 - x), Math.abs(x1 - x)), fz = Math.max(Math.abs(z0 - z), Math.abs(z1 - z)); if (fx * fx + fz * fz < hide * hide && Math.max(Math.abs(y - lo), Math.abs(y - hi)) < 40) continue;
        const lim = this.keep(d) * THIN * 256, m = Math.ceil(n / CHUNK), q = s * L.nChunk;
        for (let c = 0; c < m && L.ranks[q + c] <= lim && this.nChunks < MAX_CHUNKS; c++) { const o = this.nChunks++ * 2; C[o] = base + c * CHUNK; C[o + 1] = L.birth[s]; }
      }
    }
  }
  #gather(base, n, x, y, z, P, r1, shadow) {
    const { f32, u32, near, mid, cast } = this, R1 = r1 * r1, a = this.near0 * 1.1, A = a * a, b = this.near0 * 0.85, B = b * b, S = shadow * shadow;
    for (let i = base, e = base + n; i < e; i++) {
      const o = i * 4, dx = f32[o] - x, dz = f32[o + 2] - z, h2 = dx * dx + dz * dz; if (h2 > R1) continue;
      const dy = f32[o + 1] - y, d2 = h2 + dy * dy; if (d2 > R1) continue;
      const w = u32[o + 3], h = ((w >>> 3) & 255) * H_UNIT, sp = w & 7;
      if (d2 < S && this.nCast < MAX_CAST) cast[this.nCast++] = i;
      const r = h * Math.max(0.55, CROWN[sp] + 0.1), X = f32[o], Y = f32[o + 1] + h * 0.5, Z = f32[o + 2];
      if (P[0] * X + P[1] * Y + P[2] * Z + P[3] < -r || P[4] * X + P[5] * Y + P[6] * Z + P[7] < -r || P[8] * X + P[9] * Y + P[10] * Z + P[11] < -r || P[12] * X + P[13] * Y + P[14] * Z + P[15] < -r) continue;
      if (sp >= TREE_SPECIES) { if (this.nMid < MAX_MID) mid[this.nMid++] = i; continue; }
      if (d2 < A && this.nNear < MAX_NEAR) near[this.nNear++] = i;
      if (d2 > B && this.nMid < MAX_MID) mid[this.nMid++] = i;
    }
  }
}
export const MAX_NEAR = 1400, MAX_MID = 5200, MAX_CAST = 8000, MAX_CHUNKS = 9000;
