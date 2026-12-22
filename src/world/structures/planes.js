/** Avions garés et véhicules d'aérodrome, simples mais galbés. Repère : avant = -Z, y = 0 au sol. */
import { L } from './layers.js';
import { hexTint } from './Geo.js';

const W = hexTint(0xf2f2ee), DARK = hexTint(0x22262a), GREY = hexTint(0x9aa0a4);
/** Fuselage : sections [z, y, rx, ry] reliées, n pans. */
function loft(g, S, n) {
  for (let i = 0; i + 1 < S.length; i++) { const A = S[i], B = S[i + 1]; for (let j = 0; j < n; j++) { const a = (j / n) * 6.2832, b = ((j + 1) / n) * 6.2832, P = (s, t) => [Math.cos(t) * s[2], s[1] + Math.sin(t) * s[3], s[0]], p = P(A, a), q = P(A, b), r = P(B, b), s = P(B, a); g.quad(...s, ...p, ...q, ...r, 0, 0, 0.2, 0.2); } }
}
function wing(g, x0, x1, z0, c0, z1, c1, y0, y1, t) { for (const s of [1, -1]) { const a = [s * x0, y0, z0], b = [s * x1, y1, z1], c = [s * x1, y1, z1 + c1], d = [s * x0, y0, z0 + c0], up = (p, h) => [p[0], p[1] + h, p[2]]; if (s > 0) { g.quad(...up(d, t), ...up(c, t * 0.5), ...up(b, t * 0.5), ...up(a, t), 0, 0, 1, 1); g.quad(...up(a, -t), ...up(b, -t * 0.5), ...up(c, -t * 0.5), ...up(d, -t), 0, 0, 1, 1); } else { g.quad(...up(c, t * 0.5), ...up(d, t), ...up(a, t), ...up(b, t * 0.5), 0, 0, 1, 1); g.quad(...up(b, -t * 0.5), ...up(a, -t), ...up(d, -t), ...up(c, -t * 0.5), 0, 0, 1, 1); } g.beam(...a, ...b, 0.03 + t * 0.4, t); } }
function fin(g, z0, c0, z1, c1, y0, y1, t) { for (const s of [1, -1]) { const x = s * t; if (s > 0) g.quad(x, y0, z0 + c0, x, y0, z0, x * 0.4, y1, z1, x * 0.4, y1, z1 + c1, 0, 0, 1, 1); else g.quad(x, y0, z0, x, y0, z0 + c0, x * 0.4, y1, z1 + c1, x * 0.4, y1, z1, 0, 0, 1, 1); } }

/** Monomoteur léger à aile haute ou basse. */
export function lightPlane(k, color, high) {
  const g = k.g, C = hexTint(color); g.use(L.PLAIN, W); loft(g, [[-2.9, 1.25, 0.3, 0.3], [-2.4, 1.28, 0.5, 0.48], [-1.2, 1.35, 0.56, 0.56], [0.9, 1.4, 0.55, 0.62], [2.4, 1.45, 0.28, 0.34], [4.3, 1.55, 0.07, 0.14]], 8);
  g.use(L.F_GLASS, hexTint(0x506070)); loft(g, [[-1.3, 1.75, 0.45, 0.2], [-0.6, 1.85, 0.52, 0.42], [0.8, 1.85, 0.5, 0.4], [1.8, 1.65, 0.25, 0.18]], 8);
  g.use(L.PLAIN, C); wing(g, 0.3, 5.2, -0.8, 1.55, -0.65, 1.2, high ? 2.3 : 1.05, high ? 2.4 : 1.4, 0.09); wing(g, 0.05, 1.7, 3.5, 0.9, 3.7, 0.6, 1.6, 1.6, 0.05); fin(g, 3.2, 1.2, 4.0, 0.65, 1.6, 2.9, 0.06);
  g.use(L.PLAIN, DARK); g.box(0, 1.25, -3.02, 0.07, 0.95, 0.04); for (const [x, z] of [[1.15, 0.35], [-1.15, 0.35], [0, -2.1]]) { g.cone(x, z, 0, 0.42, 0.1, 0.1, 5); g.box(x, 0.2, z, 0.08, 0.2, 0.2); g.beam(x, 0.3, z, x * 0.35, 1.0, z, 0.05); } k.solid(0, 1.2, 0.5, 0.9, 1.2, 3.6, 'building'); k.solid(0, high ? 2.3 : 1.2, 0, 5.2, 0.25, 0.8, 'building');
}
/** Biréacteur régional / moyen-courrier. s = échelle (1 ≈ 34 m d'envergure). */
export function airliner(k, color, s = 1) {
  const g = k.g, C = hexTint(color), q = (a) => a.map((r) => r.map((v) => v * s)); g.use(L.PLAIN, W); loft(g, q([[-18.5, 2.9, 0.15, 0.15], [-17.6, 3.05, 1.1, 1.05], [-15.5, 3.4, 1.8, 1.85], [-13, 3.55, 1.98, 2.05], [9, 3.55, 1.98, 2.05], [14, 4.1, 1.2, 1.35], [18.6, 4.7, 0.2, 0.3]]), 12);
  g.use(L.F_GLASS, hexTint(0x3a4450)); for (const d of [1, -1]) { const X = d * 1.99 * s, y = 3.9 * s; for (let i = 0; i < 6; i++) { const z = (-11 + i * 3.4) * s, z1 = z + 2.7 * s; if (d > 0) g.wall(X, z1, X, z, y - 0.2 * s, y + 0.2 * s, 0, 1, 0.05, 0.2, 1); else g.wall(X, z, X, z1, y - 0.2 * s, y + 0.2 * s, 0, 1, 0.05, 0.2, 1); } } g.box(0, 4.1 * s, -16.3 * s, 1.2 * s, 0.28 * s, 0.75 * s);
  g.use(L.PLAIN, GREY); wing(g, 1.5 * s, 17 * s, -4.5 * s, 7 * s, 3.8 * s, 1.7 * s, 2.7 * s, 4.1 * s, 0.4 * s); wing(g, 0.4 * s, 6 * s, 13.4 * s, 3.6 * s, 16.4 * s, 1.5 * s, 4.5 * s, 4.9 * s, 0.18 * s); g.use(L.PLAIN, C); fin(g, 11.4 * s, 6 * s, 16.4 * s, 2.4 * s, 5 * s, 11.4 * s, 0.2 * s);
  for (const d of [1, -1]) { g.use(L.PLAIN, W); const N = q([[-5.8, 1.75, 1.05, 1.05], [-4.6, 1.75, 1.2, 1.2], [-2.6, 1.8, 1.05, 1.05], [-1.0, 1.85, 0.6, 0.6]]), g0 = g.fx, x = d * 5.6 * s, gz = g.fz; g.fx += x * g.c; g.fz -= x * g.s; loft(g, N, 9); g.use(L.PLAIN, DARK); g.box(0, 1.75 * s, -5.6 * s, 0.7 * s, 0.7 * s, 0.1); g.fx = g0; g.fz = gz; }
  g.use(L.PLAIN, DARK); for (const [x, z] of [[2.9, 1.5], [-2.9, 1.5], [0, -13.5]]) { g.box(x * s, 0.55 * s, z * s, 0.45 * s, 0.55 * s, 0.55 * s); g.beam(x * s, 0.6 * s, z * s, x * s, 2.6 * s, z * s, 0.12 * s); }
  k.solid(0, 3 * s, 0, 2.1 * s, 3 * s, 18.4 * s, 'building'); k.solid(0, 3 * s, 1.5 * s, 14 * s, 0.9 * s, 3 * s, 'building'); k.solid(0, 8 * s, 15.5 * s, 0.4 * s, 3.4 * s, 2.5 * s, 'building');
}
/** Véhicule utilitaire : châssis, cabine vitrée, roues ; type 0 voiture, 1 fourgon, 2 camion-citerne, 3 pompier. */
export function vehicle(k, type, color) {
  const g = k.g, C = hexTint(color), l = [2.1, 2.6, 3.8, 3.9][type], w = [0.88, 1, 1.2, 1.3][type], h = [0.62, 1.05, 0.7, 1.4][type]; g.use(L.PLAIN, C); g.box(0, 0.42 + h / 2, 0, w, h / 2, l);
  g.use(L.F_GLASS, hexTint(0x506070)); if (type === 0) g.taper(0, 0.25, 1.04, 1.5, w * 0.92, 1.25, w * 0.75, 0.8, {}); else g.taper(0, -l + 0.95, 0.42 + h, type === 1 ? 1.95 : 2.4, w * 0.98, 0.9, w * 0.88, 0.65, {});
  g.use(L.PLAIN, type === 0 ? C : W); if (type === 0) g.box(0, 1.51, 0.25, w * 0.75, 0.02, 0.8); else g.box(0, type === 1 ? 1.97 : 2.42, -l + 0.95, w * 0.88, 0.03, 0.65); if (type === 1) g.box(0, 1.35, 0.7, w, 0.7, l - 1.1); if (type === 2) { g.use(L.PLAIN, hexTint(0xe8e4d8)); g.box(0, 1.9, 0.9, w * 0.95, 0.85, l - 1.7); } if (type === 3) g.box(0, 2.1, 0.9, w * 0.95, 0.45, l - 1.5);
  g.use(L.PLAIN, DARK); for (const z of [-l * 0.62, l * 0.6]) g.box(0, 0.36, z, w + 0.04, 0.36, 0.38, { top: false }); k.solid(0, 1, 0, w, 1, l, 'building');
}
