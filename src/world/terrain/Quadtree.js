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
    this.root = -world.ohalf; this.maxDist = 1e9; this.max = MAX;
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
    const c = camera.position; this.cx = c.x; this.cy = c.y; this.cz = c.z; this.count = 0;
    this.#node(LEVELS - 1, this.root, this.root, false);
    return this.count;
  }
  #node(l, x, z, inside) {
    const s = LEAF * 2 ** l, w = this.world, inMap = x >= -w.half && z >= -w.half && x + s <= w.half && z + s <= w.half;
    // bornes verticales
    let lo, hi;
    if (inMap) { const L = this.inner[l > 0 ? l - 1 : 0], q = LEAF * 2 ** Math.max(1, l), i = ((z + w.half) / q | 0) * L.n + ((x + w.half) / q | 0); lo = L.lo[i]; hi = L.hi[i]; }
    else { const L = this.outer[l > 0 ? l - 1 : 0], q = LEAF * 2 ** Math.max(1, l), i = ((z + w.ohalf) / q | 0) * L.n + ((x + w.ohalf) / q | 0); lo = L.lo[i]; hi = L.hi[i];
      if (l > 8) { const T = this.inner[7]; if (x < w.half && z < w.half && x + s > -w.half && z + s > -w.half) { for (let k = 0; k < T.n * T.n; k++) { lo = Math.min(lo, T.lo[k]); hi = Math.max(hi, T.hi[k]); } } } }
    if (!inside) {
      inside = true; const P = this.planes;
      for (let i = 0; i < 24; i += 4) {
        const a = P[i], b = P[i + 1], c = P[i + 2], d = P[i + 3];
        if (a * (a > 0 ? x + s : x) + b * (b > 0 ? hi : lo) + c * (c > 0 ? z + s : z) + d < 0) return;
        if (a * (a > 0 ? x : x + s) + b * (b > 0 ? lo : hi) + c * (c > 0 ? z : z + s) + d < 0) inside = false;
      }
    }
    const { cx, cy, cz } = this, dx = Math.max(x - cx, 0, cx - x - s), dy = Math.max(lo - cy, 0, cy - hi), dz = Math.max(z - cz, 0, cz - z - s), d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > this.maxDist * this.maxDist) return;
    const r = l > 0 ? this.ranges[l - 1] : 0;
    if (l > 0 && d2 < r * r) { // enfants du plus proche au plus lointain (rejet Z précoce)
      const h = s / 2, qx = cx > x + h ? 1 : 0, qz = cz > z + h ? 1 : 0;
      this.#node(l - 1, x + qx * h, z + qz * h, inside); this.#node(l - 1, x + (1 - qx) * h, z + qz * h, inside);
      this.#node(l - 1, x + qx * h, z + (1 - qz) * h, inside); this.#node(l - 1, x + (1 - qx) * h, z + (1 - qz) * h, inside);
      return;
    }
    if (this.count >= this.max) return;
    const o = this.count++ * 4; this.data[o] = x; this.data[o + 1] = z; this.data[o + 2] = s / GRID; this.data[o + 3] = l;
  }
}
/** Carreau de base partagé : sommets entiers 0..GRID. */
export function patchGeometry(attr) {
  const g = new THREE.InstancedBufferGeometry(), n = GRID + 1, p = new Float32Array(n * n * 3), nn = new Float32Array(n * n * 3), ix = new Uint16Array(GRID * GRID * 6);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 3) { p[i] = x; p[i + 2] = y; nn[i + 1] = 1; }
  let k = 0; for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const a = y * n + x, b = a + 1, c = a + n, d = c + 1; if ((x ^ y) & 1) { ix.set([a, c, d, a, d, b], k); } else ix.set([a, c, b, b, c, d], k); k += 6; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setAttribute('aNode', attr); return g;
}
