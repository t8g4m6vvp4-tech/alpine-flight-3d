/**
 * Modèles de bâtiments. Repère local : façade principale (pignon) vers +Z, faîtage le long de Z, y = 0 au
 * plancher ; `dn` = profondeur des fondations sous le plancher. Chaque modèle existe en version proche (near)
 * et lointaine (far : murs et toit seulement) avec les mêmes textures et le même gabarit.
 */
import { L, BAY, FLOOR } from './layers.js';
import { hexTint } from './Geo.js';

const T = (r, g = r, b = r) => [r, g, b];
export const WOODS = [T(1.0), T(0.78, 0.74, 0.72), T(1.25, 1.12, 0.98), T(0.62, 0.55, 0.5), T(1.05, 1.0, 1.0)];
export const PLASTERS = [T(1.02, 0.98, 0.9), T(1.0, 0.9, 0.72), T(1.05, 0.86, 0.7), T(0.98, 0.78, 0.66), T(0.92, 0.95, 0.96), T(1.05, 1.02, 0.98), T(0.88, 0.9, 0.78)];
export const SLATES = [T(1.0), T(0.82, 0.84, 0.9), T(1.12, 1.05, 0.98), T(0.7, 0.72, 0.76)];
export const TILES = [T(1.0), T(0.82, 0.78, 0.76), T(1.1, 0.95, 0.85), T(0.66, 0.6, 0.6)];

/** Ceinture de façade : 4 murs, travées entières, étage de départ aléatoire. */
function facade(g, w, l, y0, floors, seed, h = floors * FLOOR) {
  const u = Math.max(1, Math.round((2 * w) / BAY)) / 4, v = Math.max(1, Math.round((2 * l) / BAY)) / 4, a = (seed & 3) / 4, b = a + floors / 4, o = ((seed >> 2) & 3) / 4, y1 = y0 + h, kb = 0.94;
  g.wall(-w, l, w, l, y0, y1, o, o + u, a, b, kb); g.wall(w, l, w, -l, y0, y1, o, o + v, a, b, kb); g.wall(w, -l, -w, -l, y0, y1, o + 0.5, o + 0.5 + u, a, b, kb); g.wall(-w, -l, -w, l, y0, y1, o + 0.25, o + 0.25 + v, a, b, kb);
}
function belt(g, w, l, y0, y1, kb = 0.8) { const k = g.sc; g.wall(-w, l, w, l, y0, y1, 0, 2 * w * k, y0 * k, y1 * k, kb); g.wall(w, l, w, -l, y0, y1, 0, 2 * l * k, y0 * k, y1 * k, kb); g.wall(w, -l, -w, -l, y0, y1, 0, 2 * w * k, y0 * k, y1 * k, kb); g.wall(-w, -l, -w, l, y0, y1, 0, 2 * l * k, y0 * k, y1 * k, kb); }
function gables(g, w, l, y, h) { const k = g.sc; g.tri(-w, y, l, w, y, l, 0, y + h, l, 0, y * k, 2 * w * k, y * k, w * k, (y + h) * k); g.tri(w, y, -l, -w, y, -l, 0, y + h, -l, 0, y * k, 2 * w * k, y * k, w * k, (y + h) * k); }
function chimney(g, x, z, y0, y1, s = 0.42) { g.box(x, (y0 + y1) / 2, z, s, (y1 - y0) / 2, s * 1.2); }
function balcony(g, w, z, y, d, tint) { // plateau + garde-corps en planches
  g.use(L.WOOD, tint); const k = g.sc, z1 = z + d, a = y - 0.18, b = y + 0.95;
  g.wall(-w, z1, w, z1, a, b, 0, 2 * w * k, 0, 1.13 * k, 0.9); g.wall(w, z1, w, z, a, b, 0, d * k, 0, 1.13 * k, 0.9); g.wall(-w, z, -w, z1, a, b, 0, d * k, 0, 1.13 * k, 0.9);
  g.wall(w, z1 - 0.06, -w, z1 - 0.06, y, b, 0, 2 * w * k, 0, 0.95 * k, 0.6); g.quad(-w, y, z1, w, y, z1, w, y, z, -w, y, z, 0, 0, 2 * w * k, d * k); g.quad(-w, a, z, w, a, z, w, a, z1, -w, a, z1, 0, 0, 2 * w * k, d * k);
}

/** Chalet : soubassement de pierre ou crépi, étages de bois, toit large à faible pente. */
export function chalet(g, p) {
  const { w, l, floors, seed, dn, far } = p, wood = WOODS[seed % 5], roof = seed % 7 < 5 ? [L.LAUZE, SLATES[seed % 4]] : [L.TILE, TILES[(seed >> 3) % 4]], base = 2.5, top = base + (floors - 1) * FLOOR, h = w * (0.4 + (seed % 5) * 0.03);
  if (seed % 3) { g.use(L.STONE, T(1.0, 0.98, 0.94), seed); belt(g, w, l, -dn, base); } else { g.use(L.CREPI, T(1.0, 0.97, 0.9), seed); belt(g, w, l, -dn, base); }
  g.use(L.F_CHALET, wood, seed); facade(g, w, l, base, floors - 1, seed); g.use(L.WOOD, wood, seed); gables(g, w, l, top, h);
  if (far) { g.use(roof[0], roof[1]); g.gable(0, 0, w, l, top, h, 1.2, 1.4, 0); return top + h; }
  // rez-de-chaussée : porte et fenêtres du côté de la vallée
  g.use(L.F_PLASTER, T(0.95, 0.92, 0.85), seed + 1); g.wall(-w * 0.62, l + 0.06, w * 0.62, l + 0.06, 0.1, base - 0.05, 0, Math.max(1, Math.round((w * 1.24) / BAY)) / 4, 0.25, 0.5, 0.95);
  for (let i = 1; i < floors; i++) if (i === 1 || (seed >> i) & 1) balcony(g, w + 0.05, l, base + (i - 1) * FLOOR, 1.25, wood);
  if (h > 2.4) { g.use(L.F_CHALET, wood, seed + 2); g.wall(-1.5, l + 0.05, 1.5, l + 0.05, top + 0.02, top + Math.min(2.2, h * 0.62), 0, 0.25, 0.02, 0.24, 1); }
  g.use(roof[0], roof[1]); g.gable(0, 0, w, l, top, h, 1.2, 1.5, 0.24, { under: [L.WOOD, wood] });
  g.use(L.WOOD, wood); for (const x of [-w - 0.5, w + 0.5]) g.beam(x, top - 0.55, l, x, top - 0.55, l + 1.3, 0.09, 0.12);
  g.use(L.STONE, T(1)); chimney(g, w * 0.42 * (seed & 1 ? 1 : -1), -l * 0.3, top + h * 0.3, top + h + 0.9); return top + h;
}

/** Grange : bois brut, soubassement de pierre, grande porte. */
export function barn(g, p) {
  const { w, l, seed, dn, far } = p, wood = WOODS[3 - (seed % 2) * 2], h = w * 0.55, top = 4.4; g.use(L.STONE, T(0.95)); belt(g, w, l, -dn, 1.5); g.use(L.WOOD, wood); belt(g, w, l, 1.5, top, 0.9); gables(g, w, l, top, h);
  const roof = seed % 4 ? [L.LAUZE, SLATES[seed % 4]] : [L.METAL, T(0.5, 0.3, 0.22)]; g.use(roof[0], roof[1]); g.gable(0, 0, w, l, top, h, 0.9, 1, far ? 0 : 0.2, { under: [L.WOOD, wood] });
  if (!far) { g.use(L.WOOD, T(0.35, 0.3, 0.28)); g.wall(-1.7, l + 0.05, 1.7, l + 0.05, 0, 3.4, 0, 1, 0, 1); } return top + h;
}

/** Maison de bourg enduite : pignon ou croupe, tuiles ou ardoise, commerces éventuels. */
export function townhouse(g, p) {
  const { w, l, floors, seed, dn, far, shop } = p, tint = PLASTERS[seed % 7], top = floors * FLOOR + 0.3, h = Math.min(w, l) * 0.62, hip = seed % 5 < 2; g.use(shop ? L.CREPI : L.STONE, shop ? tint : T(1.05, 1.02, 0.96)); belt(g, w, l, -dn, 0.3);
  const s = shop ? 1 : 0; if (s) { g.use(L.F_SHOP, T(1.1), seed); facade(g, w, l, 0.3, 1, seed); }
  g.use(L.F_PLASTER, tint, seed); facade(g, w, l, 0.3 + s * FLOOR, floors - s, seed); const roof = seed % 3 ? [L.TILE, TILES[(seed >> 2) % 4]] : [L.LAUZE, SLATES[seed % 4]];
  if (hip) { g.use(roof[0], roof[1]); g.hip(0, 0, w, Math.max(l, w), top, h, 0.5); } else { g.use(L.CREPI, tint); gables(g, w, l, top, h); g.use(roof[0], roof[1]); g.gable(0, 0, w, l, top, h, 0.55, 0.45, far ? 0 : 0.18, { under: [L.WOOD, T(0.8)] }); }
  if (far) return top + h;
  if (hip) { g.use(L.WOOD, T(0.8)); g.quad(-w - 0.5, top - 0.3, -l, w + 0.5, top - 0.3, -l, w + 0.5, top - 0.3, l, -w - 0.5, top - 0.3, l, 0, 0, 1, 1); }
  g.use(L.CREPI, tint); for (let i = -1; i <= 1; i += 2) if (!hip && (seed >> (i + 2)) & 1) { const x = i * (w * 0.5), z = l * 0.25 * i; g.use(L.F_PLASTER, tint, seed + i); g.wall(x + (i > 0 ? 1.45 : -1.45), z + (i > 0 ? 0.8 : -0.8), x + (i > 0 ? 1.45 : -1.45), z - (i > 0 ? 0.8 : -0.8), top + h * 0.22, top + h * 0.22 + 1.7, 0.06, 0.19, 0.04, 0.22, 1); g.use(roof[0], roof[1]); const X0 = x - i * 1, X1 = x + i * 1.7, y0 = top + h * 0.22 + 2.1, y1 = y0 - 0.45; if (i > 0) g.face(X1, y1, z + 1.05, X1, y1, z - 1.05, X0, y0, z - 1.05, X0, y0, z + 1.05); else g.face(X1, y1, z - 1.05, X1, y1, z + 1.05, X0, y0, z + 1.05, X0, y0, z - 1.05); g.use(L.CREPI, tint); for (const q of [-0.8, 0.8]) { const zz = z + q; if (q > 0) g.quad(Math.min(X0, x + i * 1.45), top + h * 0.2, zz, Math.max(X0, x + i * 1.45), top + h * 0.2, zz, Math.max(X0, x + i * 1.45), y1, zz, Math.min(X0, x + i * 1.45), y1, zz, 0, 0, 0.4, 0.3); else g.quad(Math.max(X0, x + i * 1.45), top + h * 0.2, zz, Math.min(X0, x + i * 1.45), top + h * 0.2, zz, Math.min(X0, x + i * 1.45), y1, zz, Math.max(X0, x + i * 1.45), y1, zz, 0, 0, 0.4, 0.3); } }
  g.use(L.CREPI, tint); chimney(g, 0.8, -l * 0.45, top + h * 0.5, top + h + 1); return top + h;
}

/** Immeuble à toit terrasse (attique éventuel). */
export function block(g, p) {
  const { w, l, floors, seed, dn, far } = p, tint = PLASTERS[(seed >> 1) % 7], top = floors * FLOOR + 0.4; g.use(L.CONCRETE, T(0.9)); belt(g, w, l, -dn, 0.4); g.use(L.F_BLOCK, tint, seed); facade(g, w, l, 0.4, floors, seed);
  g.use(L.CONCRETE, T(0.7)); const k = g.sc; g.quad(-w, top, l, w, top, l, w, top, -l, -w, top, -l, 0, 0, 2 * w * k, 2 * l * k); if (far) return top;
  g.use(L.CREPI, tint); belt(g, w + 0.12, l + 0.12, top - 0.15, top + 0.65, 1); g.wall(w, l, -w, l, top, top + 0.65, 0, 1, 0, 0.1); g.wall(-w, -l, w, -l, top, top + 0.65, 0, 1, 0, 0.1); g.wall(w, -l, w, l, top, top + 0.65, 0, 1, 0, 0.1); g.wall(-w, l, -w, -l, top, top + 0.65, 0, 1, 0, 0.1);
  g.use(L.CONCRETE, T(0.95)); g.box(0, top + 1.4, l * 0.2, 1.8, 1.4, 2.4); g.use(L.METAL, T(0.8)); g.box(w * 0.4, top + 0.6, -l * 0.4, 1.1, 0.6, 0.9); return top + 2.8;
}

/** Grand hôtel / résidence de station : chalet long à plusieurs niveaux, pignons redoublés. */
export function hotel(g, p) {
  const { w, l, floors, seed, dn, far } = p, wood = WOODS[seed % 5], base = 3.2, top = base + floors * FLOOR, h = w * 0.5; g.use(L.STONE, T(1.02)); belt(g, w, l, -dn, base); g.use(L.F_CHALET, wood, seed); facade(g, w, l, base, floors, seed); g.use(L.WOOD, wood); gables(g, w, l, top, h);
  if (!far) { g.use(L.F_SHOP, T(1), seed); g.wall(-w * 0.8, l + 0.06, w * 0.8, l + 0.06, 0, base - 0.2, 0, Math.round((w * 1.6) / BAY) / 4, 0, 0.25); for (let i = 0; i < floors; i++) balcony(g, w + 0.05, l, base + i * FLOOR, 1.3, wood); }
  const roof = [L.LAUZE, SLATES[seed % 4]]; g.use(roof[0], roof[1]); g.gable(0, 0, w, l, top, h, 1.4, 1.6, far ? 0 : 0.3, { under: [L.WOOD, wood] });
  for (const z of l > 14 ? [-l * 0.45, l * 0.3] : [0]) { const q = 3.4, y = top - 0.4; for (const s of [1, -1]) { const X = s * (w + 0.7); g.use(L.F_CHALET, wood, seed + 3); if (s > 0) g.wall(X, z + q, X, z - q, y, y + 2.2, 0, 0.5, 0, 0.2, 1); else g.wall(X, z - q, X, z + q, y, y + 2.2, 0, 0.5, 0, 0.2, 1); g.use(roof[0], roof[1]); const yr = y + 4.2, ye = y + 1.9, Xi = s * w * 0.12, zz = [z + q + 0.6, z - q - 0.6]; if (s > 0) { g.face(X + 0.7, ye, zz[1], Xi, ye, zz[1], Xi, yr, z, X + 0.7, yr, z); g.face(Xi, ye, zz[0], X + 0.7, ye, zz[0], X + 0.7, yr, z, Xi, yr, z); } else { g.face(Xi, ye, zz[1], X - 0.7, ye, zz[1], X - 0.7, yr, z, Xi, yr, z); g.face(X - 0.7, ye, zz[0], Xi, ye, zz[0], Xi, yr, z, X - 0.7, yr, z); } g.use(L.WOOD, wood); if (s > 0) g.tri(X, y + 2.1, z + q, X, y + 2.1, z - q, X, yr, z, 0, 0, 1, 0, 0.5, 0.5); else g.tri(X, y + 2.1, z - q, X, y + 2.1, z + q, X, yr, z, 0, 0, 1, 0, 0.5, 0.5); } }
  if (!far) { g.use(L.STONE, T(1)); chimney(g, 1, -l * 0.7, top + h * 0.5, top + h + 1.6, 0.8); chimney(g, -1, l * 0.55, top + h * 0.5, top + h + 1.4, 0.6); } return top + h;
}

/** Église : nef, chœur, clocher à flèche ou à bulbe. */
export function church(g, p) {
  const { seed, dn, far, big = 1 } = p, w = 4.6 * big, l = 10 * big, top = 6.4 * big, h = w * 1.05, tw = 2.7 * big, tz = l + tw - 0.3, th = 17 * big, wall = [L.CREPI, T(1.08, 1.04, 0.95)], roof = [L.LAUZE, SLATES[seed % 4]];
  g.use(L.STONE, T(1)); belt(g, w + 0.1, l + 0.1, -dn, 0.9); g.use(wall[0], wall[1]); belt(g, w, l, 0.9, top); gables(g, w, l, top, h); g.use(roof[0], roof[1]); g.gable(0, 0, w, l, top, h, 0.6, 0.4, far ? 0 : 0.22, { under: [L.WOOD, T(0.7)] });
  g.use(wall[0], wall[1]); g.cone(0, -l, -dn, top * 0.86, w * 0.78, w * 0.78, far ? 6 : 10); g.use(roof[0], roof[1]); g.cone(0, -l, top * 0.86, top * 0.86 + 3 * big, w * 0.9, 0.05, far ? 6 : 10);
  g.use(L.STONE, T(1.05)); g.box(0, (th * 0.3 - dn) / 2, tz, tw + 0.12, (th * 0.3 + dn) / 2, tw + 0.12, { top: false }); g.use(wall[0], wall[1]); g.box(0, th * 0.65, tz, tw, th * 0.35, tw, { top: false });
  g.use(L.METAL, seed % 2 ? T(0.42, 0.62, 0.52) : T(0.34, 0.36, 0.4)); const n = far ? 4 : 8, s = th + 0.1;
  if (seed % 3 === 0) { g.cone(0, tz, s, s + 1.2, tw * 1.35, tw * 0.95, n); g.cone(0, tz, s + 1.2, s + 3.2, tw * 0.95, tw * 1.1, n); g.cone(0, tz, s + 3.2, s + 5.6, tw * 1.1, tw * 0.3, n); g.cone(0, tz, s + 5.6, s + 11 * big, tw * 0.3, 0.05, n); } else { g.cone(0, tz, s, s + 1.4, tw * 1.42, tw * 0.92, n); g.cone(0, tz, s + 1.4, s + 13 * big, tw * 0.92, 0.05, n); }
  const tip = s + (seed % 3 === 0 ? 11 : 13) * big; if (far) return tip;
  g.use(L.PLAIN, hexTint(0xc9a54a)); g.box(0, tip + 0.9, tz, 0.07, 1.0, 0.07); g.box(0, tip + 1.15, tz, 0.45, 0.07, 0.07);
  g.use(L.PLAIN, hexTint(0x24201c)); const e = tw + 0.04; for (const x of [-0.8 * big, 0.8 * big]) { g.box(x, th * 0.86, tz, 0.42 * big, 1.25 * big, e, { top: false }); g.box(0, th * 0.86, tz + x, e, 1.25 * big, 0.42 * big, { top: false }); }
  g.use(L.PLAIN, hexTint(0xf2ecd8), 0, 120); g.box(0, th * 0.66, tz, 1.05 * big, 1.05 * big, e + 0.02, { top: false }); g.box(0, th * 0.66, tz, e + 0.02, 1.05 * big, 1.05 * big, { top: false }); g.use(L.PLAIN, hexTint(0x1c1c1c)); g.box(0.15 * big, th * 0.66 + 0.3, tz, 0.06, 0.45 * big, e + 0.05, { top: false }); g.box(0.3 * big, th * 0.66, tz, 0.32 * big, 0.06, e + 0.05, { top: false });
  g.use(L.F_PLASTER, wall[1], seed); for (const s2 of [1, -1]) for (let i = -1; i <= 1; i++) { const z = i * l * 0.55, X = s2 * (w + 0.04); g.use(L.PLAIN, hexTint(0x2c3440), 0, 90); if (s2 > 0) g.wall(X, z + 0.55, X, z - 0.55, 2.2, 5, 0, 0.2, 0, 0.4, 1); else g.wall(X, z - 0.55, X, z + 0.55, 2.2, 5, 0, 0.2, 0, 0.4, 1); }
  g.use(L.WOOD, T(0.5)); g.wall(-1, tz + tw + 0.14, 1, tz + tw + 0.14, 0, 2.9, 0, 0.6, 0, 0.8); return tip + 1.9;
}

/** Bâtiment d'activité en bardage. */
export function shed(g, p) {
  const { w, l, seed, dn, far, height = 7 } = p, C = [0xb9c0c4, 0x7c8f9c, 0xc9c3b2, 0x5f6d62, 0xa8463a][seed % 5], h = w * 0.16; g.use(L.CONCRETE, T(0.9)); belt(g, w, l, -dn, 0.9); g.use(L.METAL, hexTint(C, 0.9)); belt(g, w, l, 0.9, height, 0.92); gables(g, w, l, height, h);
  g.use(L.METAL, T(0.55, 0.57, 0.6)); g.gable(0, 0, w, l, height, h, 0.3, 0.3, far ? 0 : 0.15, { under: [L.METAL, T(0.4)] }); if (!far) { g.use(L.METAL, T(0.32)); for (let i = -1; i <= 1; i++) g.wall(i * w * 0.6 - 1.8, l + 0.05, i * w * 0.6 + 1.8, l + 0.05, 0, 4.2, 0, 0.9, 0, 1); g.use(L.F_GLASS, T(1), seed); g.wall(w + 0.05, l * 0.9, w + 0.05, l * 0.2, 3, 5.6, 0, 1, 0, 0.25); } return height + h;
}
