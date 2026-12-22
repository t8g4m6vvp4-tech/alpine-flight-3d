/** Textures dérivées du relief, calculées au chargement par tranches (aucun blocage long). */
import * as THREE from 'three';
import { DETAIL_AMP1, DETAIL_CELL, DETAIL_N } from './detail.js';

const pause = () => new Promise((r) => setTimeout(r, 0));
function rgba(data, N, aniso, repeat) {
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}
/** rg = normale xz, b = relief local (crêtes claires, ravines sombres), a = amplitude du micro-relief. */
async function normals(H, N, cell, amp, onProgress) {
  const o = new Uint8Array(N * N * 4), k = 1 / (2 * cell);
  for (let y = 0, i = 0; y < N; y++) {
    const u = y ? -N : 0, d = y < N - 1 ? N : 0, u3 = y > 3 ? -3 * N : 0, d3 = y < N - 4 ? 3 * N : 0;
    for (let x = 0; x < N; x++, i++) {
      const l = x ? -1 : 0, r = x < N - 1 ? 1 : 0, gx = (H[i + l] - H[i + r]) * k, gz = (H[i + u] - H[i + d]) * k, s = 127.5 / Math.sqrt(gx * gx + 1 + gz * gz);
      const c = H[i] - (H[i + (x > 3 ? -3 : 0)] + H[i + (x < N - 4 ? 3 : 0)] + H[i + u3] + H[i + d3]) * 0.25, j = i * 4;
      o[j] = gx * s + 128; o[j + 1] = gz * s + 128; o[j + 2] = Math.max(0, Math.min(255, 128 + c * (60 / cell))); o[j + 3] = amp ? amp[i] : 140;
    }
    if (y % 256 === 255) { onProgress(y / N); await pause(); }
  }
  return o;
}
/** Tuile de micro-relief : rg = gradient de l'octave fine, b = hauteur, a = bruit de teinte. */
function detailNormals(t) {
  const N = DETAIL_N, M = N - 1, o = new Uint8Array(N * N * 4), k = DETAIL_AMP1 / (2 * DETAIL_CELL);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const j = (y * N + x) * 4, q = (a, b) => t[((y + b) & M) * N + ((x + a) & M)];
    const c = (v) => Math.max(0, Math.min(255, v * 200 + 128));
    o[j] = c((q(-1, 0) - q(1, 0)) * k); o[j + 1] = c((q(0, -1) - q(0, 1)) * k); o[j + 2] = Math.max(0, Math.min(255, 128 + 105 * q(0, 0)));
    o[j + 3] = Math.max(0, Math.min(255, 128 + 60 * (q(37, 91) + q(-53, 17))));
  }
  return o;
}
/** Recalcul des cartes de normales (contexte WebGL restauré). */
export const rebuildNormals = (world, outer) => (outer ? normals(world.O, world.ON, world.ocell, null, () => {}) : normals(world.H, world.N, world.cell, world.amp, () => {}));
export async function buildMaps(world, aniso, onProgress = () => {}) {
  const N = world.N, n = await normals(world.H, N, world.cell, world.amp, (p) => onProgress(p * 0.8));
  const o = await normals(world.O, world.ON, world.ocell, null, (p) => onProgress(0.8 + p * 0.2));
  return {
    normal: rgba(n, N, aniso), outerNormal: rgba(o, world.ON, aniso), splat: rgba(world.splat, N, aniso), splat2: rgba(world.splat2, N / 2, aniso),
    detailNormal: rgba(detailNormals(world.detail), DETAIL_N, aniso, true),
  };
}
/** Index des routes pour le fragment : cellules (4 identifiants) + segments. */
export function buildRoadTextures(grid) {
  const cells = new THREE.DataTexture(grid.ids, grid.n, grid.n, THREE.RGBAIntegerFormat, THREE.UnsignedShortType);
  cells.internalFormat = 'RGBA16UI'; cells.minFilter = cells.magFilter = THREE.NearestFilter; cells.generateMipmaps = false; cells.needsUpdate = true;
  const W = 1024, count = grid.count + 1, H = Math.ceil((count * 2) / W), d = new Float32Array(W * H * 4);
  for (let k = 0; k < count; k++) { const s = k * 12, j = k * 8; for (let i = 0; i < 4; i++) d[j + i] = grid.data[s + i]; d[j + 4] = grid.data[s + 6]; d[j + 5] = grid.data[s + 9]; d[j + 6] = grid.data[s + 8]; }
  const segs = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); segs.internalFormat = 'RGBA32F'; segs.minFilter = segs.magFilter = THREE.NearestFilter; segs.generateMipmaps = false; segs.needsUpdate = true;
  return { cells, segs };
}
