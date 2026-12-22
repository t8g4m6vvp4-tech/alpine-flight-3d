/** Mini-carte 1024² : relief ombré, végétation, eau, routes, pistes (nord en haut). */
import { RES as N, CELL, HALF, SIZE } from './layout.mjs';
import { clamp, smooth } from './util.mjs';
import { toWorld } from './field.mjs';
export function drawMinimap({ h, masks, lakeId, riverDist, ao, meta }) {
  const W = 2048, M = 1024, b = new Float32Array(W * W * 3);
  const L = [-0.52, 0.66, -0.54], ln = Math.hypot(...L).valueOf();
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * N + x, xl = x ? i - 1 : i, xr = x < N - 1 ? i + 1 : i, yu = y ? i - N : i, yd = y < N - 1 ? i + N : i, gx = (h[xl] - h[xr]) / (2 * CELL), gz = (h[yu] - h[yd]) / (2 * CELL), l = Math.hypot(gx, 1, gz);
    const s = Math.max(0, (gx * L[0] + L[1] + gz * L[2]) / (l * ln)), e = clamp((h[i] - 400) / 2600), k = (y * W + x) * 3, o = ao[(y >> 1) * M + (x >> 1)] / 255;
    let c = [128 + 60 * e, 158 + 10 * e, 98 + 50 * e]; const m = (q, t) => { c = c.map((v, j) => v + (q[j] - v) * t); };
    m([186, 187, 122], masks.field[i] / 300); m([158, 152, 146], Math.max(masks.rock[i], masks.scree[i]) / 270); m([66, 104, 66], masks.forest[i] / 280); m([244, 249, 255], masks.snow[i] / 255); m([196, 170, 160], masks.urban[i] / 300);
    const f = (0.42 + 0.82 * s) * (0.55 + 0.5 * o); for (let j = 0; j < 3; j++) b[k + j] = c[j] * f + [6, 10, 22][j] * (1 - s);
    const w = lakeId[i] ? 1 : 1 - smooth(4, 16, riverDist[i]); if (w > 0) { const q = [70, 142, 190]; for (let j = 0; j < 3; j++) b[k + j] += (q[j] - b[k + j]) * w; }
  }
  const stroke = (P, r, col) => { for (let i = 0; i + 1 < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2) + 1; for (let t = 0; t <= n; t++) { const x = ax + ((bx - ax) * t) / n, y = ay + ((by - ay) * t) / n; for (let v = Math.floor(y - r - 1); v <= y + r + 1; v++) for (let u = Math.floor(x - r - 1); u <= x + r + 1; u++) { if (u < 0 || v < 0 || u >= W || v >= W) continue; const a = clamp(r + 0.5 - Math.hypot(u - x, v - y)); if (a <= 0) continue; const k = (v * W + u) * 3; for (let j = 0; j < 3; j++) b[k + j] += (col[j] - b[k + j]) * a; } } } };
  const S = (x, z) => [((x + HALF) / SIZE) * W, ((z + HALF) / SIZE) * W];
  for (const [w, c] of [[1.5, [84, 74, 66]], [0.9, [250, 236, 196]]]) for (const r of meta.roads) stroke(r.points.map((p) => S(p[0], p[2])), r.type === 'motorway' ? w * 1.7 : w, r.type === 'motorway' && c[0] > 200 ? [255, 196, 92] : c);
  for (const g of meta.bridges) stroke([S(g.a[0], g.a[2]), S(g.b[0], g.b[2])], 1.3, [255, 248, 230]);
  for (const a of meta.airports) for (const r of a.runways) { const q = [toWorld(-r.length / 2, 0, r.x, r.z, r.heading), toWorld(r.length / 2, 0, r.x, r.z, r.heading)].map((p) => S(...p)); stroke(q, 4.6, [250, 250, 250]); stroke(q, 2.8, [48, 52, 62]); }
  const o = new Uint8Array(M * M * 3); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) for (let j = 0; j < 3; j++) { const k = (y * 2 * W + x * 2) * 3 + j; o[(y * M + x) * 3 + j] = clamp((b[k] + b[k + 3] + b[k + W * 3] + b[k + W * 3 + 3]) / 4, 0, 255); }
  return o;
}
