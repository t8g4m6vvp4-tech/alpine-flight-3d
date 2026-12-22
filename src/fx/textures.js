import * as THREE from 'three';
import { makeRandom } from './fxMath.js';

/** Bruit de valeur périodique, plusieurs octaves, normalisé 0..1. */
function fbm(size, cells, octaves, seed) {
  const out = new Float32Array(size * size), rnd = makeRandom(seed);
  let amp = 1, lo = 1e9, hi = -1e9;
  for (let o = 0; o < octaves; o++, cells *= 2, amp *= 0.52) {
    const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = (x / size) * cells, v = (y / size) * cells, i = Math.floor(u), j = Math.floor(v);
      let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      out[y * size + x] += amp * ((g[j * cells + i] * (1 - a) + g[j * cells + i1] * a) * (1 - b) + (g[j1 * cells + i] * (1 - a) + g[j1 * cells + i1] * a) * b);
    }
  }
  for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

const texture = (data, size, wrap) => {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = wrap; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
};

/** Bruit répétable 128² : quatre champs indépendants (large, moyen, fin, filamenteux). */
export function noiseTexture() {
  const S = 128, a = fbm(S, 4, 5, 1), b = fbm(S, 8, 4, 2), c = fbm(S, 16, 3, 3), d = fbm(S, 5, 5, 4), px = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { px[i * 4] = a[i] * 255; px[i * 4 + 1] = b[i] * 255; px[i * 4 + 2] = c[i] * 255; px[i * 4 + 3] = (1 - Math.abs(d[i] * 2 - 1)) * 255; }
  return texture(px, S, THREE.RepeatWrapping);
}

/** Atlas 2×2 de volutes : r = épaisseur, g = détail d'érosion, ba = pente (relief pour l'éclairage). */
export function puffAtlas() {
  const T = 128, S = T * 2, px = new Uint8Array(S * S * 4), h = new Float32Array(T * T);
  for (let k = 0; k < 4; k++) {
    const n = fbm(T, 4, 5, 20 + k), f = fbm(T, 9, 3, 40 + k), rnd = makeRandom(60 + k), blobs = [];
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.46; blobs.push([Math.cos(a) * r, Math.sin(a) * r, 0.26 + rnd() * 0.24]); }
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const i = y * T + x, wob = (n[i] - 0.5) * 0.24, u = (x + 0.5) / T * 2 - 1 + wob, v = (y + 0.5) / T * 2 - 1 + (f[i] - 0.5) * 0.2;
      let s = 0;
      for (const [bx, by, br] of blobs) { const q = 1 - ((u - bx) ** 2 + (v - by) ** 2) / (br * br); if (q > 0) s += q * q; }
      const ex = (x + 0.5) / T * 2 - 1, ey = (y + 0.5) / T * 2 - 1, edge = Math.max(0, 1 - (ex * ex + ey * ey));
      h[i] = Math.min(1, s * 0.75) * (0.55 + 0.6 * n[i]) * Math.min(1, edge * 3.2);
    }
    const ox = (k & 1) * T, oy = (k >> 1) * T, H = (x, y) => h[Math.max(0, Math.min(T - 1, y)) * T + Math.max(0, Math.min(T - 1, x))];
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const i = y * T + x, o = ((y + oy) * S + x + ox) * 4;
      px[o] = Math.min(255, h[i] * 255); px[o + 1] = f[i] * 255;
      px[o + 2] = Math.max(0, Math.min(255, 128 - (H(x + 3, y) - H(x - 3, y)) * 200)); px[o + 3] = Math.max(0, Math.min(255, 128 - (H(x, y + 3) - H(x, y - 3)) * 200));
    }
  }
  return texture(px, S, THREE.ClampToEdgeWrapping);
}
