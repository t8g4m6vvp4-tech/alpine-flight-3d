/** Champ de hauteur de travail (2048²) : accès en mètres et balayage le long de polylignes. */
import { bicubic, clamp, lerp } from './util.mjs';
import { RES as N, CELL, HALF } from './layout.mjs';
export const at = (h, x, z) => bicubic(h, N, (x + HALF) / CELL, (z + HALF) / CELL);
export const idx = (x, z) => clamp(Math.round((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.round((x + HALF) / CELL), 0, N - 1);
export const px = (i) => -HALF + (i % N) * CELL, pz = (i) => -HALF + ((i / N) | 0) * CELL;
/** Pour chaque texel à moins de R(m) de la polyligne : fn(i, d, seg, t, x, z), une fois, avec le segment le plus proche. */
export function sweepPath(P, R, fn) {
  const best = new Map();
  for (let s = 0; s + 1 < P.length; s++) {
    const ax = P[s][0], az = P[s][1], ex = P[s + 1][0] - ax, ez = P[s + 1][1] - az, L2 = ex * ex + ez * ez || 1e-6;
    const x0 = clamp(Math.floor((Math.min(ax, ax + ex) - R + HALF) / CELL), 0, N - 1), x1 = clamp(Math.ceil((Math.max(ax, ax + ex) + R + HALF) / CELL), 0, N - 1);
    const z0 = clamp(Math.floor((Math.min(az, az + ez) - R + HALF) / CELL), 0, N - 1), z1 = clamp(Math.ceil((Math.max(az, az + ez) + R + HALF) / CELL), 0, N - 1);
    for (let y = z0; y <= z1; y++) for (let x = x0; x <= x1; x++) {
      const X = -HALF + x * CELL, Z = -HALF + y * CELL, t = clamp(((X - ax) * ex + (Z - az) * ez) / L2), d = Math.hypot(ax + ex * t - X, az + ez * t - Z);
      if (d > R) continue; const i = y * N + x, b = best.get(i); if (!b) best.set(i, [d, s, t]); else if (d < b[0]) { b[0] = d; b[1] = s; b[2] = t; }
    }
  }
  for (const [i, [d, s, t]] of best) fn(i, d, s, t, px(i), pz(i));
}
export const pathAt = (P, s, t, k) => lerp(P[s][k], P[s + 1][k], t);
/** Coordonnées locales (le long, à droite) d'un repère orienté au cap hdg (degrés). */
export function local(x, z, cx, cz, hdg) { const a = (hdg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a), dx = x - cx, dz = z - cz; return [dx * s - dz * c, dx * c + dz * s]; }
export function toWorld(u, v, cx, cz, hdg) { const a = (hdg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a); return [cx + u * s + v * c, cz - u * c + v * s]; }
