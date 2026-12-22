/**
 * Implantation déterministe de la végétation (node et navigateur, aucune allocation après construction).
 * Le monde est un treillis de pas STEP ; chaque nœud (gi, gj) porte au plus un sujet, entièrement défini par
 * sa graine et les masques du relief. L'affichage et les collisions passent par la même fonction `slot`.
 */
import { DETAIL_ROT } from '../terrain/detail.js';

export const STEP = 6.4;                  // m entre nœuds
export const SIDE = 40;                   // nœuds par côté de cellule
export const CELL = STEP * SIDE;          // 256 m
export const SLOTS = SIDE * SIDE;
export const EMPTY = 0xffffffff;
export const SPECIES = { spruce: 0, fir: 1, larch: 2, beech: 3, pine: 4, bush: 5, rock: 6 };
export const TREE_SPECIES = 5;            // au-delà : arbustes et rochers, sans collision
/** Rayon de houppier / hauteur. */
export const CROWN = [0.195, 0.175, 0.19, 0.36, 0.55, 0.75, 0.62];
export const H_UNIT = 0.15;               // quantification des hauteurs (m)
const HMIN = [15, 15, 13, 12, 3.4, 0.9, 0.5], HVAR = [14, 13, 11, 10, 4.6, 1.5, 1.9];
const DEG = Math.PI / 180, F_FLAT = 1, F_BRIDGE = 2, F_CLEAR = 4, FN = 512;

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
function hash(a, b) {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return (h ^ (h >>> 15)) >>> 0;
}
const next = (h) => { h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return (h ^ (h >>> 15)) >>> 0; };
const U = 1 / 4294967296;
const fr = Math.fround, fract = (v) => v - Math.floor(v);
/** Même hachage que le parcellaire du shader de terrain, en simple précision. */
function hash12(px, py) {
  let x = fract(fr(px * 0.1031)), y = fract(fr(py * 0.1031)), z = x; const d = fr(x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33));
  x = fr(x + d); y = fr(y + d); z = fr(z + d); return fract(fr(fr(x + y) * z));
}

/** Étagement par pas de 8 m depuis 400 m : poids hêtre, mélèze, pin, sapin, épicéa, puis taille des arbres. */
const MIX = new Float32Array(254 * 6);
for (let i = 0; i < 254; i++) {
  const a = 404 + i * 8;
  MIX.set([0.64 * smooth(1240, 620, a), 0.8 * smooth(1200, 1750, a), 0.9 * smooth(1640, 1840, a), 0.3 * (1 - smooth(1350, 1650, a)), 0.5 * (1 - 0.8 * smooth(1500, 1850, a)), 1 - 0.55 * smooth(1350, 1880, a)], i * 6);
}

/** Ordre des nœuds d'une cellule : 1/16 bien réparti, puis 1/4, puis le reste. Éclaircir = tronquer. */
function buildOrder() {
  const order = new Uint16Array(SLOTS), rank = new Uint16Array(SLOTS), B = SIDE / 4, nb = B * B, blocks = [];
  for (let b = 0; b < nb; b++) blocks.push([hash(b, 77), b]);
  blocks.sort((p, q) => p[0] - q[0]);
  const perm4 = (h) => { const p = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = h % (i + 1); h = next(h); [p[i], p[j]] = [p[j], p[i]]; } return p; };
  blocks.forEach(([, b], r) => {
    const sub = perm4(hash(b, 5)), at = (k, e) => { const s = sub[k], q = perm4(hash(b * 4 + s, 9))[e]; return ((Math.floor(b / B) * 4 + (s >> 1) * 2 + (q >> 1)) * SIDE) + (b % B) * 4 + (s & 1) * 2 + (q & 1); };
    let n = 0; for (let e = 0; e < 4; e++) for (let k = 0; k < 4; k++, n++) { const i = at(k, e), o = n * nb + r; order[o] = i; rank[i] = o; }
  });
  return { order, rank };
}

export class Placement {
  constructor(world) {
    this.world = world; const o = buildOrder(); this.order = o.order; this.rank = o.rank;
    this.density = 1; this.parcels = null;
    // résultat du dernier slot() accepté
    this.x = 0; this.y = 0; this.z = 0; this.h = 0; this.species = 0; this.bits = 0;
    this._q = { edge: 0, k: 0, t: 0 }; this._m = new Float32Array(8); this._e = new Float32Array(3);
    // zones déclarées, chaînées par case de la grille des drapeaux : la requête ne lit que sa case
    this.clearings = []; this.clearHead = new Int32Array(FN * FN).fill(-1); this.clearNext = []; this.clearItem = []; this.flags = new Uint8Array(FN * FN); this.fcell = world.size / FN;
    this.#runways(); this.#bridges(); this.#barren();
    for (const f of world.meta.waterfalls || []) this.clear(f.x, f.z, 22 + f.width);
    // mémo des nœuds pour les collisions
    this.M = 4096; this.mi = new Int32Array(this.M).fill(0x7fffffff); this.mj = new Int32Array(this.M); this.mt = new Float32Array(this.M * 5); this.ms = new Uint8Array(this.M);
  }

  #flag(x0, z0, x1, z1, bit) {
    const { half } = this.world, c = this.fcell, a = (v) => Math.max(0, Math.min(FN - 1, Math.floor((v + half) / c)));
    for (let z = a(z0 - 8); z <= a(z1 + 8); z++) for (let x = a(x0 - 8); x <= a(x1 + 8); x++) this.flags[z * FN + x] |= bit;
  }
  #runways() {
    const { meta } = this.world;
    this.flats = meta.flats.map((f) => ({ x: f.x, z: f.z, s: Math.sin(f.heading * DEG), c: Math.cos(f.heading * DEG), half: f.half + 20, left: f.left + 12, right: f.right + 12 }));
    this.ways = meta.airports.flatMap((a) => a.runways.map((r) => ({ x: r.x, y: r.y, z: r.z, s: Math.sin(r.heading * DEG), c: Math.cos(r.heading * DEG), L: r.length / 2, w: r.width / 2 + 25, slope: r.slope || 0 })));
    for (const r of this.ways) for (let u = -r.L - 2600; u <= r.L + 2600; u += 60) { const w = r.w + 0.12 * Math.max(0, Math.abs(u) - r.L) + 60, x = r.x + r.s * u, z = r.z - r.c * u; this.#flag(x - w, z - w, x + w, z + w, F_FLAT); }
    for (const f of this.flats) { const R = Math.hypot(f.half, Math.max(f.left, f.right)); this.#flag(f.x - R, f.z - R, f.x + R, f.z + R, F_FLAT); }
  }
  #bridges() {
    this.bridges = this.world.meta.bridges.map((b) => ({ ax: b.a[0], ay: b.a[1], az: b.a[2], ex: b.b[0] - b.a[0], ey: b.b[1] - b.a[1], ez: b.b[2] - b.a[2], w: b.width / 2 + 6 }));
    for (const b of this.bridges) for (let i = 0; i <= 40; i++) { const x = b.ax + b.ex * i / 40, z = b.az + b.ez * i / 40, w = b.w + 40; this.#flag(x - w, z - w, x + w, z + w, F_BRIDGE); }
  }
  /** Cellules de haute montagne ou de pleine eau : jamais parcourues. */
  #barren() {
    const { world: w } = this, n = this.bn = w.size / CELL, k = CELL / w.cell; this.empty = new Uint8Array(n * n);
    for (let cz = 0; cz < n; cz++) for (let cx = 0; cx < n; cx++) {
      let e = 1; const x1 = Math.min(w.N - 1, Math.ceil((cx + 1) * k) + 1), z1 = Math.min(w.N - 1, Math.ceil((cz + 1) * k) + 1);
      for (let z = Math.max(0, Math.floor(cz * k) - 1); z <= z1 && e; z++) for (let x = Math.max(0, Math.floor(cx * k) - 1); x <= x1; x++) { const i = z * w.N + x; if (w.lakeId[i]) continue; if (w.splat[i * 4] > 4 || (w.H[i] < 2350 && w.splat[i * 4 + 2] < 225 && w.splat[i * 4 + 1] < 128)) { e = 0; break; } }
      this.empty[cz * n + cx] = e;
    }
  }
  /** Zone sans végétation (bâtiment, pylône…). À déclarer avant l'apparition du joueur. */
  clear(x, z, r) {
    const id = this.clearings.length, { half } = this.world, c = this.fcell, a = (v) => Math.max(0, Math.min(FN - 1, Math.floor((v + half) / c))), m = r + 8; this.clearings.push(x, z, r);
    for (let j = a(z - m); j <= a(z + m); j++) for (let i = a(x - m); i <= a(x + m); i++) { const k = j * FN + i; this.flags[k] |= F_CLEAR; this.clearNext.push(this.clearHead[k]); this.clearItem.push(id); this.clearHead[k] = this.clearNext.length - 1; }
    this.staleHits = true;
  }
  forget() { this.mi.fill(0x7fffffff); this.staleHits = false; }

  cellEmpty(cx, cz) { const n = this.bn, x = cx + n / 2, z = cz + n / 2; return x >= 0 && z >= 0 && x < n && z < n && this.empty[z * n + x] === 1; }

  /** Rang 0..SLOTS-1 d'un nœud dans sa cellule (décalé par cellule : le motif ne se répète pas). */
  rankOf(gi, gj) {
    const cx = Math.floor(gi / SIDE), cz = Math.floor(gj / SIDE), h = hash(cx, cz ^ 0x5bd1);
    return this.rank[((gj - cz * SIDE + (h % 10) * 4) % SIDE) * SIDE + (gi - cx * SIDE + ((h >>> 8) % 10) * 4) % SIDE];
  }
  /** Nœud de rang n de la cellule (cx, cz). */
  slotOfCell(cx, cz, n) {
    const h = hash(cx, cz ^ 0x5bd1), o = this.order[n], j = ((o / SIDE | 0) - (h % 10) * 4 + SIDE) % SIDE, i = (o % SIDE - ((h >>> 8) % 10) * 4 + SIDE) % SIDE;
    return this.slot(cx * SIDE + i, cz * SIDE + j, n);
  }

  /** Masques interpolés en une passe : forêt, neige, roche, cultures, urbain, éboulis, grève. */
  #masks(x, z) {
    const w = this.world, m = this._m, N = w.N, u = (x + w.half) / w.cell, v = (z + w.half) / w.cell;
    if (!(u >= 0 && v >= 0 && u < N - 1 && v < N - 1)) return this.#outside(x, z);
    let X = u | 0, Y = v | 0, fx = u - X, fy = v - Y, i = (Y * N + X) * 4, s = w.splat;
    let a = (1 - fx) * (1 - fy) / 255, b = fx * (1 - fy) / 255, c = (1 - fx) * fy / 255, d = fx * fy / 255, j = i + N * 4;
    for (let k = 0; k < 4; k++) m[k] = s[i + k] * a + s[i + 4 + k] * b + s[j + k] * c + s[j + 4 + k] * d;
    const M = N / 2, u2 = Math.max(0, Math.min(M - 1.001, u / 2 - 0.25)), v2 = Math.max(0, Math.min(M - 1.001, v / 2 - 0.25)); X = u2 | 0; Y = v2 | 0; fx = u2 - X; fy = v2 - Y; i = (Y * M + X) * 4; j = i + M * 4; s = w.splat2;
    a = (1 - fx) * (1 - fy) / 255; b = fx * (1 - fy) / 255; c = (1 - fx) * fy / 255; d = fx * fy / 255;
    for (let k = 0; k < 3; k++) m[4 + k] = s[i + k] * a + s[i + 4 + k] * b + s[j + k] * c + s[j + 4 + k] * d;
    return m;
  }
  /** Hors carte : mêmes règles que le shader du terrain (altitude et pente). */
  #outside(x, z) {
    const w = this.world, m = this._m, O = w.O, N = w.ON, u = Math.max(1, Math.min(N - 3, (x + w.ohalf) / w.ocell)), v = Math.max(1, Math.min(N - 3, (z + w.ohalf) / w.ocell)), i = Math.round(v) * N + Math.round(u), k = 1 / (2 * w.ocell);
    const gx = (O[i - 1] - O[i + 1]) * k, gz = (O[i - N] - O[i + N]) * k, s = Math.sqrt((gx * gx + gz * gz) / (1 + gx * gx + gz * gz)), mid = 0.412 * detailAt2(w.detail, x, z), y = O[i] + mid * 500;
    m[1] = smooth(2250, 2700, y); m[2] = Math.max(smooth(0.6, 0.76, s), smooth(2100, 2600, y) * smooth(0.25, 0.55, s));
    m[0] = (1 - smooth(w.meta.treeLine - 150, w.meta.treeLine + 100, y)) * (1 - m[2]) * smooth(0.08, 0.22, s + mid * 0.3); m[3] = (1 - smooth(0.06, 0.16, s)) * (1 - smooth(700, 1000, y)); m[4] = m[5] = m[6] = 0; return m;
  }
  /** Haie la plus proche : { distance, vecteur vers la limite } dans _e ; réplique de fieldColor (material.js). */
  #hedge(x, z) {
    let px = x + 26 * Math.sin(z * 0.0041 + Math.sin(x * 0.0023)), py = z + 26 * Math.sin(x * 0.0037 + 1.3); const qx0 = px * 0.985 + py * 0.17, qy0 = py * 0.985 - px * 0.17;
    const ix = Math.floor(qx0 / 430), iy = Math.floor(qy0 / 300), qx = qx0 - ix * 430, qy = qy0 - iy * 300; let lx = 0, ly = 0, hx = 430, hy = 300, s = fr(hash12(ix, iy));
    const T = this.parcels, tx = ix + 58, ty = iy + 84, o = T && tx >= 0 && ty >= 0 && tx < 116 && ty < 168 ? (ty * 116 + tx) * 32 : -1; let k = 1; // table relevée sur le GPU (parcels.js)
    for (let i = 0; i < 4; i++) {
      const c = 0.34 + 0.32 * (o >= 0 ? T[o + k] : hash12(fr(ix * 7.13 + s * 91.7 + i * 3.1), fr(iy * 7.13 + s * 91.7 + i * 3.1))), ex = hx - lx, ey = hy - ly;
      if (ex > ey * 0.8) { const m = lx + ex * c; k *= 2; if (qx < m) { hx = m; s = fr(fract(s * 3.7 + 0.13)); } else { lx = m; k++; s = fr(fract(s * 5.3 + 0.41)); } } else { const m = ly + ey * c; k *= 2; if (qy < m) { hy = m; s = fr(fract(s * 4.1 + 0.27)); } else { ly = m; k++; s = fr(fract(s * 6.7 + 0.59)); } }
    }
    const r = o >= 0 ? T[o + k] : hash12(fr(s * 517), ix + iy * 3), a = qx - lx, b = hx - qx, c = qy - ly, d = hy - qy, e = Math.min(a, b, c, d), E = this._e;
    let vx = 0, vy = 0; if (e === a) vx = -a; else if (e === b) vx = b; else if (e === c) vy = -c; else vy = d;
    E[0] = e; E[1] = vx * 0.985 - vy * 0.17; E[2] = vy * 0.985 + vx * 0.17; return r > 0.45;
  }

  /** Sujet du nœud (gi, gj) ; n = rang. Rend false si vide, sinon remplit x, y, z, h, species, bits. */
  slot(gi, gj, n) {
    const w = this.world; let r = hash(gi, gj); const j1 = r * U; r = next(r); const j2 = r * U;
    let x = (gi + 0.08 + 0.84 * j1) * STEP, z = (gj + 0.08 + 0.84 * j2) * STEP;
    const m = this.#masks(x, z), forest = m[0], rockM = m[2];
    if (m[1] > 0.55 && forest < 0.02) return false;
    r = next(r); const pick = r * U; if (forest < 0.02 && m[3] < 0.2 && pick > 0.42 && pick < 0.87) return false;
    const fine = 0.412 * tile(w.detail, x / 4, z / 4), mid = 0.412 * detailAt2(w.detail, x, z);
    r = next(r); const u1 = r * U; r = next(r); const u2 = r * U; r = next(r); const u3 = r * U;
    const patch = tile(w.detail, x / 23 + 91, z / 23 + 17);          // taches de ~150 m
    const rk = sat((rockM - 0.46 + 0.3 * fine + 0.25 * mid) * 3.6 + 0.5), f = sat((forest - 0.5 + 0.55 * fine + 0.3 * mid) * 5 + 0.5) * sat((forest - 0.02) * 10) * (1 - rk);
    const alt = this.#coarse(x, z); let sp = -1, scale = 1;
    if (pick < f * (0.97 - 0.2 * sat(-patch)) && m[4] < 0.2) {
      const a = alt + 160 * mid + 90 * (u3 - 0.5);
      const L = MIX, k = (a < 400 ? 0 : a > 2430 ? 253 : (a - 400) / 8 | 0) * 6, pb = patch < -1 ? 0 : 1 + 0.9 * patch, pf = patch > 1 ? 0 : 1 - 0.8 * patch, wb = L[k] * pb, wl = 0.03 + L[k + 1] * (1 - 0.5 * patch), wp = L[k + 2], wf = L[k + 3] * pf;
      let t = u1 * (wb + wl + wp + wf + L[k + 4]);
      sp = (t -= wb) < 0 ? 3 : (t -= wl) < 0 ? 2 : (t -= wp) < 0 ? 4 : (t -= wf) < 0 ? 1 : 0;
      scale = L[(alt < 400 ? 0 : alt > 2430 ? 253 : (alt - 400) / 8 | 0) * 6 + 5] * (0.72 + 0.28 * f) * (1 + 0.12 * patch);
    } else {
      const open = (1 - rk) * (1 - f), cult = sat(m[3] * 1.6 - 0.3);
      if (cult > 0.3 && alt < 1100) {
        if (this.#hedge(x, z) && this._e[0] < 3.3) { x += this._e[1] * 0.85; z += this._e[2] * 0.85; if (pick < 0.96) { sp = u1 < 0.17 ? 3 : 5; scale = sp === 5 ? 1.35 : 0.72; } }
        else if (pick < 0.0011 * cult) { sp = 3; scale = 0.95; }
      } else if (open > 0.3) {
        const near = sat(forest * 4), clump = smooth(0.35, 0.95, patch + 0.5 * mid), alpine = smooth(1350, 1650, alt) * (1 - smooth(1950, 2200, alt));
        if (pick / open > 0.44 && pick < 0.87) return false;
        const pt = (0.003 + 0.05 * near + 0.09 * clump * smooth(1900, 1500, alt)) * smooth(1950, 1750, alt), pb = 0.006 + 0.06 * near + 0.2 * alpine * smooth(0.1, 0.8, patch + mid), v = pick / open;
        if (v < pt) { sp = alt < 900 ? (u1 < 0.7 ? 3 : 0) : alt < 1450 ? (u1 < 0.5 ? 0 : u1 < 0.7 ? 3 : 2) : u1 < 0.55 ? 2 : 4; scale = (0.8 + 0.15 * u3) * (1 - 0.5 * smooth(1350, 1880, alt)); }
        else if (v < pt + pb && alt < 2250) { sp = alt > 1550 && u1 < 0.4 ? 4 : 5; scale = sp === 4 ? 0.55 : 1; }
      }
      // berges : aulnes et buissons serrés, par bouquets, au-dessus de la grève
      if (sp < 0 && m[6] > 0.1 && m[6] < 0.5 && m[4] < 0.25 && alt < 1700 && rk < 0.5) { const v = pick / smooth(-0.55, 0.35, patch); if (v < 0.3) { sp = v < 0.1 ? (alt > 1100 ? 0 : 3) : 5; scale = sp === 5 ? 1.4 : 0.5 + 0.2 * u3; } }
      // jardins et arbres de rue : les emprises bâties sont déclarées à part (clear)
      if (m[4] > 0.22) { sp = pick < 0.075 ? (u1 < 0.72 ? 3 : u1 < 0.86 ? 0 : 5) : -1; scale = sp === 5 ? 1.2 : 0.42 + 0.24 * u3; }
      if (sp < 0) { const pr = 0.0012 + 0.07 * m[5] + 0.035 * smooth(0.15, 0.4, rockM) * (1 - smooth(0.6, 0.8, rockM)) + 0.012 * smooth(1500, 2000, alt); if (pick > 1 - pr && m[3] < 0.3 && m[4] < 0.1) { sp = 6; scale = 0.5 + 1.1 * u3 * u3; } else return false; }
    }
    const hq = Math.max(3, Math.min(255, Math.round((HMIN[sp] + HVAR[sp] * (0.5 * u2 + 0.5 * u3)) * scale / H_UNIT))), h = hq * H_UNIT, R = h * CROWN[sp];
    // exclusions : routes, eau, pistes et approches, ouvrages, zones déclarées
    const q = this._q; if (w.roads.query(x, z, q).edge < 2.2 + R * 0.55) return false;
    if (w.rivers.query(x, z, q).edge < 3.1 + Math.min(2, R * 0.3)) return false;
    const y = Math.fround(w.heightAt(x, z) - (sp === 6 ? h * 0.22 : 0.15 + 0.008 * h)), lake = w.lakeAt(x, z); if (lake && y < w.meta.lakes[lake - 1].level + 0.4) return false;
    const c = this.fcell, fx = Math.floor((x + w.half) / c), fz = Math.floor((z + w.half) / c);
    const fl = fx >= 0 && fz >= 0 && fx < FN && fz < FN ? this.flags[fz * FN + fx] : F_FLAT | F_BRIDGE; if (fl !== 0 && this.#blocked(fl, x, z, y + h, R, fz * FN + fx)) return false; // hors carte : toujours vérifier
    this.x = Math.fround(x); this.y = y; this.z = Math.fround(z); this.h = h; this.species = sp;
    const tint = Math.max(0, Math.min(127, Math.round(127 * (0.5 + 0.55 * mid + 0.25 * fine + 0.62 * (u1 * 7 % 1 - 0.5)))));
    this.bits = (sp | (hq << 3) | (tint << 11) | (((r >>> 20) & 63) << 18) | ((n * 256 / SLOTS | 0) << 24)) >>> 0;
    if (this.bits === EMPTY) this.bits--;
    return true;
  }
  #coarse(x, z) {
    const w = this.world, u = Math.round((x + w.half) / w.cell), v = Math.round((z + w.half) / w.cell);
    if (u >= 0 && v >= 0 && u < w.N && v < w.N) return w.H[v * w.N + u];
    const a = Math.max(0, Math.min(w.ON - 1, Math.round((x + w.ohalf) / w.ocell))), b = Math.max(0, Math.min(w.ON - 1, Math.round((z + w.ohalf) / w.ocell))); return w.O[b * w.ON + a];
  }
  #blocked(fl, x, z, top, R, cell) {
    if (fl & F_FLAT) {
      for (let i = 0; i < this.flats.length; i++) { const f = this.flats[i], dx = x - f.x, dz = z - f.z, u = dx * f.s - dz * f.c, v = dx * f.c + dz * f.s; if (Math.abs(u) < f.half && v > -f.left && v < f.right) return true; }
      for (let i = 0; i < this.ways.length; i++) {
        const r = this.ways[i], dx = x - r.x, dz = z - r.z, u = dx * r.s - dz * r.c, v = Math.abs(dx * r.c + dz * r.s), d = Math.abs(u) - r.L; if (d > 2500 || v > r.w + 0.12 * Math.max(d, 0)) continue;
        if (d < 220 || top > r.y + r.slope * Math.sign(u) * r.L + 0.03 * d) return true;
      }
    }
    if (fl & F_BRIDGE) for (let i = 0; i < this.bridges.length; i++) { const b = this.bridges[i], t = sat(((x - b.ax) * b.ex + (z - b.az) * b.ez) / (b.ex * b.ex + b.ez * b.ez)), dx = b.ax + b.ex * t - x, dz = b.az + b.ez * t - z, D = b.w + R; if (dx * dx + dz * dz < D * D && top > b.ay + b.ey * t - 5) return true; }
    if (fl & F_CLEAR) for (let k = this.clearHead[cell]; k >= 0; k = this.clearNext[k]) { const i = this.clearItem[k], dx = x - this.clearings[i], dz = z - this.clearings[i + 1], D = this.clearings[i + 2] + R * 0.6; if (dx * dx + dz * dz < D * D) return true; }
    return false;
  }

  /** Sphère (p, r) contre les houppiers et troncs affichables à la densité courante. */
  hit(px, py, pz, r) {
    if (this.staleHits) this.forget();
    const gi = Math.floor(px / STEP), gj = Math.floor(pz / STEP), { mi, mj, ms, mt } = this, lim = this.density * SLOTS;
    for (let j = gj - 1; j <= gj + 1; j++) for (let i = gi - 1; i <= gi + 1; i++) {
      const k = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & (this.M - 1), o = k * 5;
      if (mi[k] !== i || mj[k] !== j) {
        const n = this.rankOf(i, j); mi[k] = i; mj[k] = j;
        if (this.slot(i, j, n) && this.species < TREE_SPECIES) { ms[k] = this.species; mt[o] = this.x; mt[o + 1] = this.y; mt[o + 2] = this.z; mt[o + 3] = this.h; mt[o + 4] = n; } else ms[k] = 255;
      }
      const s = ms[k]; if (s === 255 || mt[o + 4] >= lim) continue;
      const h = mt[o + 3], t = (py - mt[o + 1]) / h; if (t < -0.1 || t > 1 + r / h) continue;
      const dx = px - mt[o], dz = pz - mt[o + 2], R = crownRadius(s, t) * h + r; if (dx * dx + dz * dz < R * R) return true;
    }
    return false;
  }
}
/** Profil du houppier (fraction de la hauteur) à la hauteur relative t : enveloppe des maillages affichés. */
export function crownRadius(s, t) {
  const c = CROWN[s] * 0.86; if (t < 0) t = 0; if (t > 1) return 0;
  if (s === 3) { const e = (t - 0.6) / 0.4; return t < 0.2 ? 0.02 : c * Math.sqrt(Math.max(0, 1 - e * e)); }
  if (s === 4) { const e = (t - 0.4) / 0.6; return c * Math.sqrt(Math.max(0, 1 - e * e)); }
  return t < (s === 2 ? 0.14 : 0.07) ? 0.018 : c * (1 - t) ** 0.85;
}
function tile(t, u, v) {
  const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, X = x & 255, Y = (y & 255) << 8, X1 = (x + 1) & 255, Y1 = ((y + 1) & 255) << 8;
  return (t[Y + X] * (1 - fx) + t[Y + X1] * fx) * (1 - fy) + (t[Y1 + X] * (1 - fx) + t[Y1 + X1] * fx) * fy;
}
function detailAt2(t, x, z) { return tile(t, x * DETAIL_ROT[0] - z * DETAIL_ROT[1] + 0.37, x * DETAIL_ROT[1] + z * DETAIL_ROT[0] + 0.61); }
