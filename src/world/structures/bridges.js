/**
 * Ponts et viaducs. Repère local : +X de la culée a vers la culée b, y = 0 à la chaussée en a.
 * Les obstacles suivent exactement les volumes visibles ; rien n'occupe le vide des arches.
 */
import { Frame, clamp, lerp } from './util.js';
import { Geo, Kit, hexTint } from './Geo.js';
import { L } from './layers.js';
import { COLORS, K } from './lights.js';

const T = (r, g = r, b = r) => [r, g, b];
const STONE = T(1.0, 0.98, 0.93), STEEL = hexTint(0x86483a, 0.95), CABLE = 0.12;

class Span {
  constructor(world, b) {
    this.b = b; const dx = b.b[0] - b.a[0], dz = b.b[2] - b.a[2]; this.len = Math.hypot(dx, dz); this.hw = b.width / 2;
    this.f = new Frame(b.a[0], b.a[1], b.a[2], Math.atan2(-dz, dx)); this.rise = b.b[1] - b.a[1]; this.world = world;
  }
  y(x) { return (this.rise * x) / this.len; }
  /** Relief sous l'ouvrage, en repère local. */
  g(x, z = 0) { return this.world.heightAt(this.f.wx(x, z), this.f.wz(x, z)) - this.f.y; }
  low(x, hx, hz) { return Math.min(this.g(x - hx, -hz), this.g(x + hx, -hz), this.g(x - hx, hz), this.g(x + hx, hz), this.g(x)); }
  /** Première abscisse où le tablier domine le relief de `h` (dir 1 depuis a, -1 depuis b). */
  depthAt(h, dir) { for (let i = 0; i <= 200; i++) { const x = dir > 0 ? (i / 200) * this.len : this.len * (1 - i / 200); if (this.y(x) - this.g(x) >= h) return x; } return this.len / 2; }
}

/** Dalle inclinée de x0 à x1, dessus à top(x). */
function slab(g, s, x0, x1, off, th, hw) {
  const a = s.y(x0) + off, b = s.y(x1) + off, k = g.sc, w = (x1 - x0) * k, q = 2 * hw * k;
  g.quad(x0, a - th, hw, x1, b - th, hw, x1, b, hw, x0, a, hw, x0 * k, 0, x1 * k, th * k); g.quad(x1, b - th, -hw, x0, a - th, -hw, x0, a, -hw, x1, b, -hw, 0, 0, w, th * k);
  g.quad(x0, a, hw, x1, b, hw, x1, b, -hw, x0, a, -hw, 0, 0, w, q); g.quad(x0, a - th, -hw, x1, b - th, -hw, x1, b - th, hw, x0, a - th, hw, 0, 0, w, q, 0.8);
}
/** Chaussée peinte (une ou deux chaussées) et trottoirs. */
function roadway(g, s, off = 0.02) {
  const half = s.hw - 0.55, lanes = s.b.width > 18 ? [[-half, -0.8], [0.8, half]] : [[-half, half]], n = Math.max(1, Math.round(s.len / 60)); g.use(L.ROAD);
  for (let i = 0; i < n; i++) { const x0 = (s.len * i) / n, x1 = (s.len * (i + 1)) / n, a = s.y(x0) + off, b = s.y(x1) + off; for (const [z0, z1] of lanes) g.quad(x0, a, z0, x0, a, z1, x1, b, z1, x1, b, z0, 0, x0 / 9, 1, x1 / 9); }
}
function deckSolid(k, s, off, th, hw) { const n = Math.max(1, Math.ceil(s.len / 26)); for (let i = 0; i < n; i++) { const x0 = (s.len * i) / n, x1 = (s.len * (i + 1)) / n, a = Math.min(s.y(x0), s.y(x1)), b = Math.max(s.y(x0), s.y(x1)); k.solid((x0 + x1) / 2, (a + b) / 2 + off - th / 2, 0, (x1 - x0) / 2, th / 2, hw, 'bridge'); } }
function rail(g, s, z, h, layer, tint, th = 0.18) { g.use(layer, tint); const n = Math.max(1, Math.round(s.len / 80)), k = g.sc; for (let i = 0; i < n; i++) { const x0 = (s.len * i) / n, x1 = (s.len * (i + 1)) / n, a = s.y(x0), b = s.y(x1); g.quad(x0, a, z + th, x1, b, z + th, x1, b + h, z + th, x0, a + h, z + th, x0 * k, 0, x1 * k, h * k); g.quad(x1, b, z - th, x0, a, z - th, x0, a + h, z - th, x1, b + h, z - th, 0, 0, (x1 - x0) * k, h * k); g.quad(x0, a + h, z + th, x1, b + h, z + th, x1, b + h, z - th, x0, a + h, z - th, 0, 0, (x1 - x0) * k, 0.1); } }
/** Pile pleine effilée, du sol réel (fondation comprise) jusqu'à y1. */
function pier(k, s, x, y1, hx, hz, batter, solid, far, bands = false) {
  const g = k.g, H = y1 - s.low(x, hx, hz), bx = hx + H * batter, bz = hz + H * batter * 0.8, y0 = Math.min(s.low(x, bx, bz), y1 - 1) - 1.5; g.taper(x, 0, y0, y1, hx + (y1 - y0) * batter, hz + (y1 - y0) * batter * 0.8, hx, hz);
  if (bands && !far) for (let y = y1 - 16; y > y0 + 8; y -= 16) { const e = (y1 - y) * batter + 0.22; g.box(x, y, 0, hx + e, 0.35, hz + e * 0.85, { bottom: true }); }
  if (solid) { const n = Math.max(1, Math.ceil(H / 35)); for (let i = 0; i < n; i++) { const a = lerp(y0, y1, i / n), b = lerp(y0, y1, (i + 1) / n), e = (y1 - b) * batter; k.solid(x, (a + b) / 2, 0, hx + e, (b - a) / 2, hz + e * 0.8, 'bridge'); } }
}
function abutments(g, s, hw, layer, tint, depth = 5) { g.use(layer, tint); for (const [x, o] of [[1.2, 1], [s.len - 1.2, -1]]) { const y = s.y(x), lo = Math.min(s.low(x, 3, hw + 0.5), y - 1) - depth * 0.4; g.box(x - o * 2.2, (y - 0.15 + lo) / 2, 0, 3.4, (y - 0.15 - lo) / 2, hw + 0.45); } }

/** Bande de voûte vue d'en dessous, texture déroulée le long de l'arc. */
function intrados(g, a, ya, b, yb, hw, t0, t1, u) {
  g.quad(a, ya, -hw, b, yb, -hw, b, yb, hw, a, ya, hw, 0, 0, 1, 1, 0.8); const i = (g.n - 4) * 2, w = 2 * hw * u; [t0, 0, t1, 0, t1, w, t0, w].forEach((v, k) => { g.uv[i + k] = v; });
}
/** Viaduc de pierre à arches en plein cintre, piles à fruit (Landwasser). */
function stoneViaduct(k, s, far, solid) {
  const g = k.g, hw = s.hw, depth = s.b.clearance, S = depth > 45 ? 38 : 33, n = Math.max(2, Math.round(s.len / S)), W = s.len / n, pt = 1.9, crown = 1.7, R = W / 2 - pt, K0 = far ? 5 : 14;
  const arch = (c, x) => { const d = clamp(Math.abs(x - c) / R); return -crown - R * (1 - Math.sqrt(1 - d * d)); };
  for (let i = 0; i < n; i++) {
    const xc = (i + 0.5) * W, y0 = (x) => s.y(x), yt = (x) => s.y(x) - 0.1, X = [xc - W / 2];
    for (let j = 0; j <= K0; j++) X.push(xc - R * Math.cos((j / K0) * Math.PI)); X.push(xc + W / 2);
    const lowest = Math.min(s.low(xc - W / 2, 1, hw), s.low(xc + W / 2, 1, hw), s.low(xc, W / 3, hw));
    const solidWall = s.y(xc) - s.g(xc) < 7, yb = (x) => (solidWall ? lowest - 2 : x <= xc - R + 0.001 || x >= xc + R - 0.001 ? y0(xc) - crown - R : y0(xc) + arch(xc, x)); g.use(L.STONE, STONE); const u = g.sc;
    for (let j = 0; j + 1 < X.length; j++) {
      const a = X[j], b = X[j + 1]; if (b - a < 1e-3) continue; const ya = yb(a), yc = yb(b); if (solidWall && j) break;
      const A = solidWall ? xc - W / 2 : a, B = solidWall ? xc + W / 2 : b;
      g.quad(A, ya, hw, B, yc, hw, B, yt(B), hw, A, yt(A), hw, A * u, ya * u, B * u, yt(B) * u); g.quad(B, yc, -hw, A, ya, -hw, A, yt(A), -hw, B, yt(B), -hw, -B * u, yc * u, -A * u, yt(A) * u);
      if (!solidWall && a >= xc - R - 0.01 && b <= xc + R + 0.01) {
        const t0 = R * Math.acos(clamp((xc - a) / R, -1, 1)) * u, t1 = R * Math.acos(clamp((xc - b) / R, -1, 1)) * u; intrados(g, a, ya, b, yc, hw, t0, t1, u);
        if (!far) { // claveaux saillants
          const e = 0.9, q = (x, y) => { const dx = x - xc, dy = y - (y0(xc) - crown - R), l = Math.hypot(dx, dy) || 1; return [x + (dx / l) * e, y + (dy / l) * e]; }, [ax, ay] = q(a, ya), [bx, by] = q(b, yc), z = hw + 0.14; g.use(L.STONE, T(1.28, 1.24, 1.16));
          g.quad(a, ya, z, b, yc, z, bx, by, z, ax, ay, z, 0, a * u, 0.14, b * u); g.quad(b, yc, -z, a, ya, -z, ax, ay, -z, bx, by, -z, 0, a * u, 0.14, b * u); g.quad(ax, ay, z, bx, by, z, bx, by, hw, ax, ay, hw, 0, 0, 0.1, 0.1); g.quad(a, ya, hw, b, yc, hw, b, yc, z, a, ya, z, 0, 0, 0.1, 0.1); g.use(L.STONE, STONE);
        }
      }
      if (solid && !solidWall) { const q = Math.max(ya, yc), t = Math.min(yt(a), yt(b)); k.solid((a + b) / 2, (q + t) / 2, 0, (b - a) / 2, Math.max(0.1, (t - q) / 2), hw, 'bridge'); }
    }
    if (solidWall && solid) k.solid(xc, (yt(xc) + lowest - 2) / 2, 0, W / 2, (yt(xc) - lowest + 2) / 2, hw, 'bridge');
  }
  g.use(L.STONE, STONE);
  for (let i = 1; i < n; i++) { const x = i * W, base = (k2) => s.y((k2 + 0.5) * W) - crown - R, top = Math.max(base(i - 1), base(i)), cap = Math.min(base(i - 1), base(i)); if (top - s.low(x, 2, hw) > -4) { g.use(L.STONE, STONE); pier(k, s, x, top, pt + 0.02, hw + 0.03, 1 / 38, solid, far, true); if (!far) { g.use(L.STONE, T(1.25, 1.22, 1.15)); g.box(x, cap + 0.1, 0, pt + 0.3, 0.45, hw + 0.3, { bottom: true }); } } }
  g.use(L.STONE, T(1.2, 1.17, 1.1)); slab(g, s, 0, s.len, 0, 0.5, hw + 0.42); roadway(g, s); if (solid) deckSolid(k, s, 0, 0.6, hw + 0.42);
  for (const z of [hw + 0.12, -hw - 0.12]) rail(g, s, z, 1.05, L.STONE, STONE, 0.24); abutments(g, s, hw, L.STONE, STONE);
}

/** Poutre treillis verticale dans le plan z = cz. */
function truss(g, s, x0, x1, z, off, h, step) {
  const n = Math.max(2, Math.round((x1 - x0) / step)), d = (x1 - x0) / n; const Y = (x) => s.y(x) + off;
  g.beam(x0, Y(x0), z, x1, Y(x1), z, 0.28, 0.32); g.beam(x0, Y(x0) - h, z, x1, Y(x1) - h, z, 0.28, 0.32);
  for (let i = 0; i <= n; i++) { const x = x0 + i * d; g.beam(x, Y(x) - h, z, x, Y(x), z, 0.16); if (i < n) { g.beam(x, Y(x) - h, z, x + d, Y(x + d), z, 0.11, 0.16); g.beam(x, Y(x), z, x + d, Y(x + d) - h, z, 0.11, 0.16); } }
}
/** Pylône en treillis : quatre montants inclinés, croix de contreventement. */
function lattice(k, s, x, y1, hx, hz, batter, far, solid) {
  const g = k.g, y0 = s.low(x, hx + 4, hz + 4) + 1.2, H = y1 - y0; if (H < 2) return; const e = (y) => (y1 - y) * batter, P = (sx, sz, y) => [x + sx * (hx + e(y) * 0.6), y, sz * (hz + e(y))]; g.use(L.PLAIN, STEEL);
  for (const sx of [1, -1]) for (const sz of [1, -1]) { const a = P(sx, sz, y0), b = P(sx, sz, y1); g.beam(...a, ...b, 0.42); if (solid) k.rod(...a, ...b, 0.5, 'bridge'); }
  const n = Math.max(1, Math.round(H / (far ? 22 : 11)));
  for (let i = 0; i < n; i++) { const a = lerp(y0, y1, i / n), b = lerp(y0, y1, (i + 1) / n); for (const [p, q] of [[[1, 1], [1, -1]], [[-1, 1], [-1, -1]], [[1, 1], [-1, 1]], [[1, -1], [-1, -1]]]) { g.beam(...P(p[0], p[1], a), ...P(q[0], q[1], b), 0.15); if (!far) { g.beam(...P(q[0], q[1], a), ...P(p[0], p[1], b), 0.15); g.beam(...P(p[0], p[1], b), ...P(q[0], q[1], b), 0.18); } } }
  if (solid) for (let i = 1; i < n; i += 2) { const y = lerp(y0, y1, i / n); k.solid(x, y, 0, hx + e(y) * 0.6, 0.3, hz + e(y), 'bridge'); }
  g.use(L.STONE, STONE); g.box(x, y0 - 2.5, 0, hx + e(y0) * 0.6 + 1.6, 2.7, hz + e(y0) + 1.6); if (solid) k.solid(x, y0 - 2.5, 0, hx + e(y0) * 0.6 + 1.6, 2.7, hz + e(y0) + 1.6, 'bridge');
}
/** Retombées et géométrie d'une grande arche parabolique sous le tablier. */
function archShape(s, drop, under) { const x0 = s.depthAt(drop, 1), x1 = s.depthAt(drop, -1), xm = (x0 + x1) / 2, half = (x1 - x0) / 2, crown = s.y(xm) - under, foot = Math.min(s.y(x0), s.y(x1)) - drop + 1; return { x0, x1, xm, half, crown, foot, y: (x) => crown - (crown - foot) * ((x - xm) / half) ** 2 }; }

/** Viaduc métallique à arc en croissant (Garabit). */
function steelArchViaduct(k, s, far, solid) {
  const g = k.g, hw = s.hw, h = 4.6, z = hw * 0.72, A = archShape(s, clamp(s.len * 0.27, 46, 78), h + 9); g.use(L.PLAIN, STEEL);
  for (const q of [z, -z]) truss(g, s, 0, s.len, q, -0.7, h, far ? 16 : 7.5);
  if (!far) for (let x = 4; x < s.len; x += 7.5) { g.beam(x, s.y(x) - 0.7 - h, -z, x, s.y(x) - 0.7 - h, z, 0.16); g.beam(x, s.y(x) - 0.9, -hw, x, s.y(x) - 0.9, hw, 0.16); }
  if (solid) deckSolid(k, s, 0, h + 1, hw);
  // croissant : deux plans inclinés, extrados et intrados en treillis
  const n = far ? 12 : 26, ex = (x) => A.y(x), th = (x) => 1.2 + 6.8 * (1 - ((x - A.xm) / A.half) ** 2), zz = (x) => z * 0.8 + 5.5 * ((x - A.xm) / A.half) ** 2;
  for (const q of [1, -1]) for (let i = 0; i < n; i++) {
    const a = lerp(A.x0, A.x1, i / n), b = lerp(A.x0, A.x1, (i + 1) / n), ya = ex(a), yb = ex(b), la = ya - th(a), lb = yb - th(b), za = q * zz(a), zb = q * zz(b);
    g.beam(a, ya, za, b, yb, zb, 0.42, 0.5); g.beam(a, la, za, b, lb, zb, 0.42, 0.5); g.beam(a, la, za, a, ya, za, 0.2); g.beam(a, i % 2 ? ya : la, za, b, i % 2 ? lb : yb, zb, 0.18); if (solid) { k.rod(a, ya, za, b, yb, zb, 0.55, 'bridge'); k.rod(a, la, za, b, lb, zb, 0.55, 'bridge'); if (i % 2 === 0 && i) k.rod(a, la, za, a, ya, za, 0.3, 'bridge'); }
    if (q > 0) { g.beam(a, ya, za, a, ya, -za, 0.2); g.beam(a, la, za, a, la, -za, 0.2); if (!far) g.beam(a, ya, za, b, yb, -zb, 0.13); if (solid) k.rod(a, ya, za, a, ya, -za, 0.3, 'bridge'); }
  }
  g.use(L.STONE, STONE); for (const x of [A.x0, A.x1]) { const y = ex(x), lo = s.low(x, 5, zz(x) + 2) - 2; g.box(x, (y - 0.5 + lo) / 2, 0, 4.5, (y - 0.5 - lo) / 2 + 0.6, zz(x) + 2.4); if (solid) k.solid(x, (y - 0.5 + lo) / 2, 0, 4.5, Math.max(0.5, (y - 0.5 - lo) / 2 + 0.6), zz(x) + 2.4, 'bridge'); }
  // palées : sur les versants, aux retombées et sur les reins de l'arc
  const under = (x) => s.y(x) - 0.7 - h; for (const x of [A.x0 - 1, A.x1 + 1]) lattice(k, s, x, under(x), 1.9, z * 0.9, 0.05, far, solid);
  for (const x of [A.x0 * 0.45, s.len - (s.len - A.x1) * 0.45]) if (under(x) - s.g(x) > 9) lattice(k, s, x, under(x), 1.6, z * 0.85, 0.04, far, solid);
  g.use(L.PLAIN, STEEL); for (const q of [0.46, -0.46]) { const x = A.xm + q * A.half, y = ex(x), zq = zz(x); for (const sz of [1, -1]) { g.beam(x - 1.4, y, sz * zq, x - 1.4, under(x), sz * z * 0.9, 0.3); g.beam(x + 1.4, y, sz * zq, x + 1.4, under(x), sz * z * 0.9, 0.3); if (solid) k.rod(x, y, sz * zq, x, under(x), sz * z * 0.9, 1.6, 'bridge'); g.beam(x - 1.4, y, sz * zq, x + 1.4, (y + under(x)) / 2, sz * (zq + z * 0.9) / 2, 0.13); g.beam(x + 1.4, (y + under(x)) / 2, sz * (zq + z * 0.9) / 2, x - 1.4, under(x), sz * z * 0.9, 0.13); } g.beam(x, (y + under(x)) / 2, -(zq + z * 0.9) / 2, x, (y + under(x)) / 2, (zq + z * 0.9) / 2, 0.2); }
  g.use(L.CONCRETE, T(0.95)); slab(g, s, 0, s.len, 0, 0.55, hw + 0.2); roadway(g, s); for (const q of [hw, -hw]) rail(g, s, q, 1.05, L.PLAIN, STEEL, 0.07); abutments(g, s, hw, L.STONE, STONE, 12);
}

/** Pont en arc de béton : deux arcs jumeaux, pilettes, tablier-caisson. */
function concreteArch(k, s, far, solid) {
  const g = k.g, hw = s.hw, z = hw * 0.62, A = archShape(s, clamp(s.len * 0.25, 40, 70), 3.6), n = far ? 12 : 30, C = T(1.12, 1.11, 1.08), t = (x) => 1.0 + 0.9 * ((x - A.xm) / A.half) ** 2; g.use(L.CONCRETE, C);
  for (const q of [z, -z]) for (let i = 0; i < n; i++) { const a = lerp(A.x0, A.x1, i / n), b = lerp(A.x0, A.x1, (i + 1) / n); g.beam(a, A.y(a), q, b, A.y(b), q, 1.0, t((a + b) / 2)); if (solid) k.rod(a, A.y(a), q, b, A.y(b), q, 1.05, 'bridge'); if (i % 3 === 0 && q > 0 && i) { g.beam(a, A.y(a), -z, a, A.y(a), z, 0.55, 0.5); if (solid) k.rod(a, A.y(a), -z, a, A.y(a), z, 0.5, 'bridge'); } }
  for (const x of [A.x0, A.x1]) { const lo = s.low(x, 5, hw + 1) - 2, y = A.y(x) + 0.8; g.box(x, (y + lo) / 2, 0, 4, Math.max(1, (y - lo) / 2), hw + 1.2); if (solid) k.solid(x, (y + lo) / 2, 0, 4, Math.max(1, (y - lo) / 2), hw + 1.2, 'bridge'); }
  const step = 15, m = Math.round(s.len / step); for (let i = 1; i < m; i++) { const x = (s.len * i) / m, top = s.y(x) - 1.6, on = x > A.x0 && x < A.x1, y0 = on ? A.y(x) + 0.5 : s.low(x, 1, z + 1) - 1.2; if (top - y0 < 1.2) continue; for (const q of [z, -z]) { g.taper(x, q, y0, top, 0.62, 0.75, 0.5, 0.62); if (solid) k.solid(x, (y0 + top) / 2, q, 0.62, (top - y0) / 2, 0.75, 'bridge'); } if (!far) { g.box(x, top - 0.35, 0, 0.6, 0.45, z + 1.1, { bottom: true }); if (top - y0 > 24) g.box(x, (top + y0) / 2, 0, 0.45, 0.5, z, { bottom: true }); } }
  slab(g, s, 0, s.len, 0, 0.5, hw + 0.3); g.use(L.CONCRETE, T(0.98)); slab(g, s, 0, s.len, -0.5, 1.15, hw * 0.72); if (solid) { deckSolid(k, s, 0, 0.5, hw + 0.3); deckSolid(k, s, -0.5, 1.15, hw * 0.72); }
  roadway(g, s); for (const q of [hw, -hw]) rail(g, s, q, 0.95, L.CONCRETE, T(1.15), 0.12); abutments(g, s, hw, L.CONCRETE, C, 10);
}

/** Pont suspendu : pylônes en portique, câbles porteurs paraboliques, suspentes. */
function suspension(k, s, far, solid, wires, lights) {
  const g = k.g, hw = s.hw, side = clamp(s.len * 0.19, 60, 290), X = [side, s.len - side], main = X[1] - X[0], ht = clamp(main * 0.12, 24, 88), z = hw + 1.5, C = T(1.05, 1.03, 1.0), lh = 1 + ht / 60, th = 2.3; g.use(L.CONCRETE, C);
  for (const x of X) {
    const lo = s.low(x, 5, z + 4) - 2, top = s.y(x) + ht;
    for (const q of [z, -z]) { g.taper(x, q, lo, top, lh * 1.5 + (top - lo) * 0.008, lh + 0.3, lh, lh * 0.8, { top: true }); if (solid) { const n = Math.ceil((top - lo) / 40); for (let i = 0; i < n; i++) { const a = lerp(lo, top, i / n), b = lerp(lo, top, (i + 1) / n), e = 1 - (i + 1) / n; k.solid(x, (a + b) / 2, q, lh + (lh * 0.5 + (top - lo) * 0.008) * e, (b - a) / 2, lh * 0.8 + e * (0.2 * lh + 0.3), 'bridge'); } } }
    const cross = [-th - 1.6, ht * 0.55, ht - 1.6]; if (s.y(x) - lo > 60) for (let y = -45; s.y(x) + y > lo + 25; y -= 42) cross.push(y); for (const y of cross) { const h = y > 0 ? 1.5 : 1.3; g.box(x, s.y(x) + y, 0, lh * 0.8, h, z, { bottom: true }); if (solid) k.solid(x, s.y(x) + y, 0, lh * 0.8, h, z, 'bridge'); }
    if (lo < -s.b.clearance * 0.3) g.box(x, lo + 3, 0, lh * 1.5 + 5, 4, z + lh + 4); if (lights) for (const q of [z, -z]) lights.add(...world(s, x, top + 1.2, q), COLORS.red, 1.6, 1.5, K.OBSTACLE, x > side ? 0.5 : 0);
  }
  if (wires) for (const q of [z, -z]) {
    const dip = ht - 3, y1 = s.y(X[0]) + ht, y2 = s.y(X[1]) + ht, A = (x) => { const t = (x - X[0]) / main; return lerp(y1, y2, t) - 4 * dip * t * (1 - t); }, W = (x, y) => world(s, x, y, q), r = 0.32, reach = 14000;
    const line = (xa, ya, xb, yb, sag, n) => { const a = W(xa, ya), b = W(xb, yb); wires.span(...a, ...b, sag, n, r, CABLE, reach, solid ? (x0, y0, z0, x3, y3, z3) => k.colliders?.addCapsule({ a: [x0, y0, z0], b: [x3, y3, z3], r: r + 0.1, kind: 'cable' }) : null); };
    line(X[0], y1, X[1], y2, dip, Math.max(12, Math.round(main / 40))); line(0, s.y(0) + 1, X[0], y1, side * 0.028, 5); line(X[1], y2, s.len, s.y(s.len) + 1, side * 0.028, 5);
    const step = s.len > 700 ? 18 : 11; for (let x = step; x < s.len; x += step) { const t = x < X[0] ? x / side : x > X[1] ? (s.len - x) / side : 0, y = x < X[0] ? lerp(s.y(0) + 1, y1, t) - 4 * side * 0.028 * t * (1 - t) : x > X[1] ? lerp(s.y(s.len) + 1, y2, t) - 4 * side * 0.028 * t * (1 - t) : A(x); if (y - s.y(x) > 2) wires.add(...W(x, s.y(x) - 0.3), ...W(x, y), 0.055, CABLE, 3500); }
  }
  g.use(L.PLAIN, hexTint(0x9aa4a8)); slab(g, s, 0, s.len, 0, th, hw + 0.5); g.use(L.CONCRETE, T(0.8)); slab(g, s, 0, s.len, 0.01, 0.3, hw + 1.7); if (solid) { deckSolid(k, s, 0, th, hw + 0.5); deckSolid(k, s, 0, 0.3, hw + 1.7); }
  roadway(g, s, 0.05); for (const q of [hw, -hw]) rail(g, s, q, 1.0, L.PLAIN, hexTint(0xb9c0c2), 0.06); abutments(g, s, hw + 3, L.CONCRETE, T(1), 14);
  for (const x of [-4, s.len + 4]) { const lo = Math.min(s.low(clamp(x, 0, s.len), 3, z), s.y(x)) - 4; g.box(x, (s.y(x) + 2 + lo) / 2, z, 6, (s.y(x) + 2 - lo) / 2, 2.2); g.box(x, (s.y(x) + 2 + lo) / 2, -z, 6, (s.y(x) + 2 - lo) / 2, 2.2); }
}
const world = (s, x, y, z) => [s.f.wx(x, z), s.f.y + y, s.f.wz(x, z)];

/** Petit pont routier : poutres béton, piles-voiles, glissières. */
function roadBridge(k, s, far, solid) {
  const g = k.g, hw = s.hw, th = 1.1; g.use(L.CONCRETE, T(1.05)); slab(g, s, 0, s.len, 0, 0.35, hw + 0.35); g.use(L.CONCRETE, T(0.88)); slab(g, s, 0, s.len, -0.35, th, hw * 0.78); if (solid) deckSolid(k, s, 0, th + 0.35, hw + 0.35);
  const n = Math.max(1, Math.round(s.len / 26)); g.use(L.CONCRETE, T(1)); for (let i = 1; i < n; i++) { const x = (s.len * i) / n, top = s.y(x) - th - 0.35, lo = s.low(x, 1, hw * 0.6) - 1.5; if (top - lo < 1.6) continue; g.box(x, (top + lo) / 2, 0, 0.55, (top - lo) / 2, hw * 0.55); if (!far) g.box(x, top - 0.35, 0, 0.7, 0.35, hw * 0.76, { bottom: true }); if (solid) k.solid(x, (top + lo) / 2, 0, 0.55, (top - lo) / 2, hw * 0.55, 'bridge'); }
  roadway(g, s); abutments(g, s, hw, L.CONCRETE, T(1)); if (far) return; for (const q of [hw, -hw]) rail(g, s, q, 0.85, L.PLAIN, hexTint(0xa9afb0), 0.06);
}

export function bridgeKind(b) { return b.type === 'viaduct' && b.clearance > 120 ? 'steel' : b.type; }
/** Construit un ouvrage dans g ; far : version lointaine ; colliders/wires/lights facultatifs. */
export function buildBridge(worldData, b, g, { far = false, colliders = null, wires = null, lights = null } = {}) {
  const s = new Span(worldData, b), k = new Kit(g, colliders).at(s.f), solid = !!colliders;
  switch (bridgeKind(b)) {
    case 'viaduct': stoneViaduct(k, s, far, solid); break;
    case 'steel': steelArchViaduct(k, s, far, solid); break;
    case 'arch': concreteArch(k, s, far, solid); break;
    case 'suspension': suspension(k, s, far, solid, wires, lights); break;
    default: roadBridge(k, s, far, solid);
  }
  if (lights && b.type !== 'road') { const n = Math.round(s.len / 45); for (let i = 0; i <= n; i++) lights.add(...world(s, (s.len * i) / n, s.y((s.len * i) / n) + 5, (i % 2 ? 1 : -1) * s.hw), COLORS.warm, 1.4, 0.9, K.LAMP); }
  return s;
}
export { Span, Geo };
