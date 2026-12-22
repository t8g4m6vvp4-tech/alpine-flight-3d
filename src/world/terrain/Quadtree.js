/** Sélection CDLOD : quadtree de 163,84 km, nœuds de 80 m à la racine, sans allocation par image. */
import * as THREE from 'three';

export const GRID = 32;                  // quads par côté de carreau
export const LEAF = 80;                  // m
export const LEVELS = 12;
const MAX = 900, MARGIN = 21;            // marge verticale : micro-relief

export class Quadtree {
  constructor(world) {
    this.world = world; this.count = 0; this.data = new Float32Array(MAX * 4);
    this.ranges = new Float32Array(LEVELS); this.planes = new Float32Array(24); this._m = new THREE.Matrix4(); this._f = new THREE.Frustum();
    // pyramides min/max : carte depuis 160 m (8 texels), extérieur depuis 160 m
    this.inner = this.#pyramid(world.H, world.N, 8, 8); this.outer = this.#pyramid(world.O, world.ON, 1, 10);
    this.root = -world.ohalf; this.maxDist = 1e9; this.max = MAX; this.stack = new Int32Array(LEVELS * 16);
    this.mapLo = Math.min(...this.inner[7].lo); this.mapHi = Math.max(...this.inner[7].hi);
  }
  #pyramid(H, N, block, levels) {
    let n = N / block, lo = new Float32Array(n * n), hi = new Float32Array(n * n); const out = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let a = 1e9, b = -1e9; const y1 = Math.min(N - 1, (y + 1) * block + 1), x1 = Math.min(N - 1, (x + 1) * block + 1);
      for (let v = Math.max(0, y * block - 1); v <= y1; v++) for (let u = Math.max(0, x * block - 1); u <= x1; u++) { const h = H[v * N + u]; if (h < a) a = h; if (h > b) b = h; }
      lo[y * n + x] = a - MARGIN; hi[y * n + x] = b + MARGIN;
    }
    out.push({ n, lo, hi });
    while (n > 1 && out.length <= levels) {
      const m = n / 2, l2 = new Float32Array(m * m), h2 = new Float32Array(m * m);
      for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const i = 2 * y * n + 2 * x; l2[y * m + x] = Math.min(lo[i], lo[i + 1], lo[i + n], lo[i + n + 1]); h2[y * m + x] = Math.max(hi[i], hi[i + 1], hi[i + n], hi[i + n + 1]); }
      n = m; lo = l2; hi = h2; out.push({ n, lo, hi });
    }
    return out;
  }
  setDetail(k) { for (let l = 0; l < LEVELS; l++) this.ranges[l] = LEAF * 2 ** l * k; this.ranges[LEVELS - 1] = 1e9; }

  select(camera) {
    this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this._f.setFromProjectionMatrix(this._m, camera.coordinateSystem, camera.reversedDepth);
    for (let i = 0; i < 6; i++) { const p = this._f.planes[i]; this.planes[i * 4] = p.normal.x; this.planes[i * 4 + 1] = p.normal.y; this.planes[i * 4 + 2] = p.normal.z; this.planes[i * 4 + 3] = p.constant; }
    this.#walk(camera.position.x, camera.position.y, camera.position.z);
    return this.count;
  }
  /**
   * Parcours en profondeur sur pile d'entiers : une version récursive passait des flottants en argument et
   * allouait près de 400 Ko par image. Coordonnées entières (multiples de 80 m), enfants du plus proche au plus
   * lointain (rejet Z précoce).
   */
  #walk(cx, cy, cz) {
    const { inner, outer, ranges, planes: P, data, stack: S, max } = this, half = this.world.half | 0, ohalf = this.world.ohalf | 0, far2 = this.maxDist * this.maxDist;
    let sp = 0, n = 0; S[sp++] = LEVELS - 1; S[sp++] = this.root | 0; S[sp++] = this.root | 0; S[sp++] = 0;
    while (sp > 0) {
      let inside = S[--sp]; const z = S[--sp], x = S[--sp], l = S[--sp], s = LEAF << l, x1 = x + s, z1 = z + s, k = l > 0 ? l : 1, q = LEAF << k;
      const inMap = x >= -half && z >= -half && x1 <= half && z1 <= half, L = inMap ? inner[k - 1] : outer[k - 1], h0 = inMap ? half : ohalf, i = ((z + h0) / q | 0) * L.n + ((x + h0) / q | 0);
      let lo = L.lo[i], hi = L.hi[i];                                                             // bornes verticales
      if (!inMap && l > 8 && x < half && z < half && x1 > -half && z1 > -half) { if (this.mapLo < lo) lo = this.mapLo; if (this.mapHi > hi) hi = this.mapHi; }
      if (inside === 0) {
        inside = 1; let out = false;
        for (let p = 0; p < 24; p += 4) {
          const a = P[p], b = P[p + 1], c = P[p + 2], d = P[p + 3];
          if (a * (a > 0 ? x1 : x) + b * (b > 0 ? hi : lo) + c * (c > 0 ? z1 : z) + d < 0) { out = true; break; }
          if (a * (a > 0 ? x : x1) + b * (b > 0 ? lo : hi) + c * (c > 0 ? z : z1) + d < 0) inside = 0;
        }
        if (out) continue;
      }
      const dx = cx < x ? x - cx : cx > x1 ? cx - x1 : 0, dy = cy < lo ? lo - cy : cy > hi ? cy - hi : 0, dz = cz < z ? z - cz : cz > z1 ? cz - z1 : 0, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > far2) continue;
      if (l > 0) {
        const r = ranges[l - 1];
        if (d2 < r * r) {
          const h = s >> 1, qx = cx > x + h ? h : 0, qz = cz > z + h ? h : 0;
          for (let c = 3; c >= 0; c--) { S[sp++] = l - 1; S[sp++] = x + (c & 1 ? h - qx : qx); S[sp++] = z + (c & 2 ? h - qz : qz); S[sp++] = inside; }  // empilés à l'envers
          continue;
        }
      }
      if (n >= max) break;
      const o = n++ * 4; data[o] = x; data[o + 1] = z; data[o + 2] = s / GRID; data[o + 3] = l;
    }
    this.count = n;
  }
}
/** Carreau de base partagé : sommets entiers 0..GRID. */
export function patchGeometry(attr) {
  const g = new THREE.InstancedBufferGeometry(), n = GRID + 1, p = new Float32Array(n * n * 3), nn = new Float32Array(n * n * 3), ix = new Uint16Array(GRID * GRID * 6);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 3) { p[i] = x; p[i + 2] = y; nn[i + 1] = 1; }
  let k = 0; for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const a = y * n + x, b = a + 1, c = a + n, d = c + 1; if ((x ^ y) & 1) { ix.set([a, c, d, a, d, b], k); } else ix.set([a, c, b, b, c, d], k); k += 6; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setAttribute('aNode', attr); return g;
}
