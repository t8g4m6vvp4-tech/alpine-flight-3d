/**
 * Aérodromes : nappes peintes (piste, voies, aire), bâtiments, avions garés, clôtures, balisage lumineux, PAPI.
 * Repère piste : u le long du cap, v à droite. Rien de solide n'approche de la piste ni de ses axes.
 */
import { Frame, RunwayFrame, clamp, hash, rng } from './util.js';
import { Kit, hexTint } from './Geo.js';
import { L } from './layers.js';
import { G } from './materials.js';
import { Paint } from './Paint.js';
import { COLORS as C, K } from './lights.js';
import { airliner, lightPlane, vehicle } from './planes.js';
import * as H from './houses.js';

const T = (r, g = r, b = r) => [r, g, b];
const YELLOW = [0.68, 0.42, 0.035], WHITE = [0.68, 0.68, 0.65], RED = [0.5, 0.05, 0.03];

class Field {
  constructor(world, a, out) {
    this.world = world; this.a = a; this.r = a.runways[0]; this.R = new RunwayFrame(this.r); this.out = out; this.rnd = rng(hash(a.id));
    this.paint = new Paint(this.r.x, this.r.y, this.r.z); this.h = (x, z) => world.heightAt(x, z); this.k = new Kit(out.geo, out.colliders);
    this.au = this.R.u(a.apron.x, a.apron.z); this.av = this.R.v(a.apron.x, a.apron.z); this.taxi = [];
  }
  p(u, v) { return [this.R.x(u, v), this.R.z(u, v)]; }
  y(u, v) { return this.h(this.R.x(u, v), this.R.z(u, v)); }
  /** Repère d'objet posé en (u,v), façade (+Z) tournée vers (du,dv). */
  frame(u, v, du = 0, dv = -1, dy = 0) { const { s, c } = this.R; return new Frame(this.R.x(u, v), this.y(u, v) + dy, this.R.z(u, v), Math.atan2(du * s + dv * c, -du * c + dv * s)); }
  /** Avion ou véhicule dont le nez (-Z) pointe vers (du,dv). */
  nose(u, v, du, dv) { return this.k.at(this.frame(u, v, -du, -dv, 0.02)); }
  /** Ruban [u,v]… subdivisé. */
  ribbon(pts, W, K0, lift, step = 40) { const o = []; for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = i ? 1 : 0; j <= n; j++) o.push(this.p(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n)); } this.paint.strip(o, W, K0, this.h, lift, 2); }
  taxiway(pts, W, marked = 1) { this.ribbon(pts, W, [G.TAXI, marked], 0.02); for (let i = 1; i < pts.length; i++) this.taxi.push([...this.p(...pts[i - 1]), ...this.p(...pts[i]), W]); }
  /** Raccord arrondi entre deux directions. */
  curve(a, b, c, n = 6) { const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push([(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]]); } return o; }
  line(a, b, w, col) { this.ribbon([a, b], w, [G.LINE, ...col], 0.035, 60); }
  light(u, v, h, col, size, pow, kind, param, du = 0, dv = 0) { const { s, c } = this.R; this.out.lights.add(this.R.x(u, v), this.y(u, v) + h, this.R.z(u, v), col, size, pow, kind, param, du * s + dv * c, -du * c + dv * s); }
  fence(pts) { const w = this.out.wires; for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14)); let q = null; for (let j = 0; j <= n; j++) { const u = a[0] + ((b[0] - a[0]) * j) / n, v = a[1] + ((b[1] - a[1]) * j) / n, [x, z] = this.p(u, v), y = this.y(u, v); w.add(x, y, z, x, y + 1.9, z, 0.04, 0.16, 1100); if (q) for (const e of [0.7, 1.25, 1.85]) w.add(q[0], q[1] + e, q[2], x, y + e, z, 0.014, 0.16, 900); q = [x, y, z]; } } }
}

/** Voûte légère : toit cintré de profondeur 2hx (x) et de longueur 2l (z). */
function vault(g, cx, cz, hx, l, y, rise, n = 8, th = 0.35, ends = true) {
  const k = g.sc, P = (i, o) => { const t = (i / n) * 2 - 1; return [cx + t * hx, y + rise * (1 - t * t) + o]; };
  for (let i = 0; i < n; i++) { const a = P(i, th), b = P(i + 1, th), u0 = (i / n) * 2 * hx * k, u1 = ((i + 1) / n) * 2 * hx * k; g.quad(a[0], a[1], cz + l, b[0], b[1], cz + l, b[0], b[1], cz - l, a[0], a[1], cz - l, u0, 0, u1, 2 * l * k); const c = P(i, 0), d = P(i + 1, 0); g.quad(c[0], c[1], cz - l, d[0], d[1], cz - l, d[0], d[1], cz + l, c[0], c[1], cz + l, u0, 0, u1, 2 * l * k, 0.6); for (const s of [1, -1]) { const z = cz + s * l, lo = ends ? y - 0.05 : 0; const [p, q] = s > 0 ? [i, i + 1] : [i + 1, i], A = P(p, th), B = P(q, th); g.quad(A[0], ends ? lo : P(p, 0)[1], z, B[0], ends ? lo : P(q, 0)[1], z, B[0], B[1], z, A[0], A[1], z, 0, 0, 0.3, 0.3); } }
  for (const s of [1, -1]) { const x = cx + s * hx; if (s > 0) g.wall(x, cz + l, x, cz - l, y, y + th, 0, 2 * l * k, 0, 0.1, 1); else g.wall(x, cz - l, x, cz + l, y, y + th, 0, 2 * l * k, 0, 0.1, 1); }
}
/** Hangar : bardage, toit cintré, portes coulissantes vers +Z. */
function hangar(k, w, l, h, color, dn = 0.6, open = false) {
  const g = k.g; g.use(L.METAL, hexTint(color, 0.95)); const u = g.sc; g.wall(w, l, w, -l, -dn, h, 0, 2 * l * u, 0, h * u); g.wall(w, -l, -w, -l, -dn, h, 0, 2 * w * u, 0, h * u); g.wall(-w, -l, -w, l, -dn, h, 0, 2 * l * u, 0, h * u);
  const dw = w * 0.86; g.wall(-w, l, -dw, l, -dn, h, 0, 0.4, 0, h * u); g.wall(dw, l, w, l, -dn, h, 0, 0.4, 0, h * u); g.use(L.METAL, T(0.62, 0.65, 0.68)); g.wall(-dw, l, dw, l, h * 0.8, h, 0, 2 * dw * u, 0, 0.2);
  if (open) { g.use(L.CONCRETE, T(0.55)); g.wall(-dw, -l + 0.2, dw, -l + 0.2, -dn, h * 0.8, 0, 1, 0, 1, 0.5); g.wall(-dw, l, -dw, -l, -dn, h * 0.8, 0, 1, 0, 1, 0.5); g.wall(dw, -l, dw, l, -dn, h * 0.8, 0, 1, 0, 1, 0.5); g.quad(-dw, 0.05, l, dw, 0.05, l, dw, 0.05, -l, -dw, 0.05, -l, 0, 0, 1, 1, 0.7); g.quad(-dw, h * 0.8, -l, dw, h * 0.8, -l, dw, h * 0.8, l, -dw, h * 0.8, l, 0, 0, 1, 1, 0.5); }
  else { const n = 6; for (let i = 0; i < n; i++) { const a = -dw + (2 * dw * i) / n, b = a + (2 * dw) / n, z = l - 0.15 - (i % 2) * 0.2; g.use(L.METAL, T(0.8 + (i % 2) * 0.06)); g.wall(a, z, b, z, -dn, h * 0.8, 0, (b - a) * u, 0, h * 0.8 * u); g.use(L.F_GLASS, T(1), i * 7); g.wall(a + 0.4, z + 0.04, b - 0.4, z + 0.04, h * 0.55, h * 0.72, 0, 0.25, 0.02, 0.23, 1); } }
  g.use(L.METAL, T(0.72, 0.74, 0.76)); vault(g, 0, 0, w + 0.4, l + 0.5, h, w * 0.24, 8, 0.25); k.solid(0, (h - dn) / 2, 0, w, (h + dn) / 2, l, 'building'); k.solid(0, h + w * 0.08, 0, w * 0.75, w * 0.08, l, 'building');
}
/** Tour de contrôle : fût, vigie vitrée évasée, passerelle, antennes. */
function tower(k, H0, s = 1) {
  const g = k.g; g.use(L.CONCRETE, T(1.2, 1.19, 1.16)); g.cone(0, 0, -1, H0, 3.4 * s, 2.7 * s, 12); g.box(0, 2, 0, 7 * s, 2.6, 5 * s); g.use(L.F_BLOCK, T(1.05), 9); g.wall(-7 * s, 5.05 * s, 7 * s, 5.05 * s, 0, 4.4, 0, 1, 0, 0.38, 1);
  g.use(L.CONCRETE, T(1.1)); g.cone(0, 0, H0 - 2.6 * s, H0, 2.7 * s, 4.9 * s, 12, { top: true }); g.use(L.PLAIN, hexTint(0xd8dcdc)); g.cone(0, 0, H0, H0 + 0.9, 4.9 * s, 4.9 * s, 12, { top: true }); g.use(L.F_GLASS, T(1), 3, 40); g.cone(0, 0, H0 + 0.9, H0 + 4 * s, 3.9 * s, 4.7 * s, 12); g.use(L.PLAIN, hexTint(0x3c4448)); g.cone(0, 0, H0 + 4 * s, H0 + 4.6 * s, 5.2 * s, 5.0 * s, 12, { top: true });
  g.beam(0.8, H0 + 4.6 * s, 0, 0.8, H0 + 10 * s, 0, 0.07); g.beam(-1, H0 + 4.6 * s, 0.6, -1, H0 + 8 * s, 0.6, 0.05); g.cone(0, 0, H0 + 4.6 * s, H0 + 5.6 * s, 0.9 * s, 0.7 * s, 8, { top: true }); k.solid(0, H0 / 2, 0, 3 * s, H0 / 2 + 1, 3 * s, 'building'); k.solid(0, H0 + 1.5 * s, 0, 4.6 * s, 3.4 * s, 4.6 * s, 'building'); k.solid(0, 2, 0, 7 * s, 2.6, 5 * s, 'building'); return H0 + 10.2 * s;
}

function runwayPaint(F) {
  const { r } = F, W = r.width / 2, Lh = r.length / 2, [n0, n1] = r.id.split('/').map((s) => parseInt(s, 10)), aim = r.length > 2400 ? 400 : r.length > 1000 ? 260 : r.length > 600 ? 150 : 90;
  if (r.surface === 'grass') { F.ribbon([[-Lh, 0], [Lh, 0]], W, [G.GRASS, n0, n1, aim], 0.03, 40); return aim; }
  if (r.length > 1000) for (const s of [-1, 1]) { const d = r.length > 2400 ? 58 : 34; F.ribbon([[s * (Lh + d / 2) - d / 2, 0], [s * (Lh + d / 2) + d / 2, 0]], W, [G.STOP, s], 0.02, 30); }
  if (r.length > 600) F.ribbon([[-Lh, 0], [Lh, 0]], W + (r.width > 40 ? 5 : 1.5), [G.TAXI, 0], 0.02, 50);
  F.ribbon([[-Lh, 0], [Lh, 0]], W, [G.RUNWAY, n0, n1, aim], 0.03, 40); return aim;
}

function runwayLights(F, aim) {
  const { r } = F, W = r.width / 2 + 1.5, Lh = r.length / 2, big = r.length > 2400, alti = F.a.type === 'altiport', g = F.k.g, step = big ? 60 : 50, n = Math.round(r.length / step);
  for (let i = 1; i < n; i++) { const u = -Lh + (r.length * i) / n; for (const s of [1, -1]) F.light(u, s * W, 0.35, Math.abs(u) > Lh - 600 && big && u > 0 ? C.yellow : C.white, 0.55, 1.5, K.OMNI, 0); }
  if (big) for (let i = 1; i < r.length / 30; i++) F.light(-Lh + i * 30, 0, 0.06, C.white, 0.3, 0.8, K.OMNI, 0);
  for (const s of [-1, 1]) { const m = big ? 16 : 8; for (let i = 0; i < m; i++) F.light(s * (Lh + 1.5), -W + (2 * W * i) / (m - 1), 0.3, C.green, 0.6, 2.2, K.BICOLOR, 0, s, 0); }
  // zone de toucher
  if (big) for (const s of [-1, 1]) for (let d = 30; d <= 900; d += 60) for (const q of [1, -1]) for (let i = 0; i < 3; i++) F.light(s * (Lh - d), q * (9 + i * 1.5), 0.06, C.white, 0.25, 0.9, K.BEAM, 0, s, 0);
  // PAPI à gauche de la piste : l'unité intérieure a l'angle le plus fort
  for (const s of alti ? [-1] : [-1, 1]) { const base = alti ? 4.5 : 3; for (let i = 0; i < 4; i++) { const u = s * (Lh - aim), v = s * (W + 11 + i * (big ? 9 : 6)); F.light(u, v, 0.55, [i * (big ? 9 : 6), big ? 9 : 6, 0], 1.0, 5.5, K.PAPI, ((base + [0.5, 0.17, -0.17, -0.5][i]) * Math.PI) / 180, s, 0); g.frame(F.frame(u, v, s, 0)); g.use(L.PLAIN, hexTint(0xd86a20)); g.box(0, 0.4, 0, 0.55, 0.2, 0.7); g.use(L.PLAIN, T(0.3)); g.box(0, 0.12, 0, 0.4, 0.12, 0.5, { top: false }); } }
  if (alti) { for (let i = 0; i < 4; i++) for (const q of [1, -1]) F.light(-Lh - 25 - i * 22, q * 9, 0.6, C.white, 0.8, 2.4, K.BEAM, 0, -1, 0); return; }
  // rampe d'approche : axe, barres transversales, éclats séquentiels
  const len = big ? 900 : 420, st = big ? 30 : 60, seen = (u, v, col, size, pow, kind, param, s) => {
    const y0 = r.y + r.slope * s * Lh, gd = F.y(u, v), top = clamp(y0 + 0.4, gd + 0.5, gd + 6), h = top - gd; if (F.world.waterHeightAt(...F.p(u, v)) > gd) return; F.light(u, v, h, col, size, pow, kind, param, s, 0); if (h > 0.9 && kind !== K.STROBE) { g.frame(F.frame(u, v)); g.use(L.PLAIN, hexTint(0x9a9486)); g.beam(0, -0.3, 0, 0, h, 0, 0.045); }
  };
  for (const s of [-1, 1]) for (let d = st; d <= len; d += st) { const u = s * (Lh + d); for (const v of big ? [-1.4, 0, 1.4] : [0]) seen(u, v, C.white, 0.8, 2.6, K.BEAM, 0, s); if (big ? d % 150 === 0 : d === 300) { const w = big ? 9 + d * 0.02 : 10; for (let v = 4.5; v <= w; v += 2.7) for (const q of [1, -1]) seen(u, q * v, C.white, 0.8, 2.2, K.BEAM, 0, s); } if (d >= (big ? 300 : 180)) seen(u, 0, [0.85, 0.92, 1], 1.4, 5, K.STROBE, (d / len) * 0.8, s); }
}

function airport(F) {
  const { r, k, out, rnd } = F, g = k.g, Lh = r.length / 2, tx = 98, W = 11.5, { au, av } = F, ap = F.a.apron, v0 = av - ap.w / 2, v1 = av + ap.w / 2, half = ap.d / 2;
  // réseau de circulation
  F.taxiway([[-Lh + 14, tx], [Lh - 14, tx]], W); for (const s of [-1, 1]) F.taxiway([[s * (Lh - 14), 0], [s * (Lh - 14), tx]], W);
  for (const s of [-1, 1]) F.taxiway([[s * 260, 0], ...F.curve([s * 330, 12], [s * 400, tx - 30], [s * 480, tx])], W); for (const u of [-820, 820]) F.taxiway([[u, 0], [u, tx]], W);
  for (const u of [au - half + 45, au, au + half - 45]) F.taxiway([[u, tx], [u, v0 + 4]], W); F.ribbon([[au - half, av], [au + half, av]], ap.w / 2, [G.APRON, 1], 0.025);
  F.line([au - half + 20, v0 + 30], [au + half - 20, v0 + 30], 0.14, YELLOW); for (const u of [au - half + 45, au, au + half - 45]) F.line([u, v0], [u, v0 + 30], 0.14, YELLOW);
  for (const u of [-820, 820, -Lh + 14, Lh - 14]) for (const e of [0, 0.9]) F.line([u - W + 1, 52 + e], [u + W - 1, 52 + e], 0.18, YELLOW); // points d'arrêt
  for (let d = -Lh + 60; d < Lh; d += 60) for (const q of [1, -1]) F.light(d, tx + q * (W + 1), 0.3, C.blue, 0.4, 1.1, K.OMNI, 0);
  // aérogare
  const tv = v1 + 20, tu = au - 70, tl = 98; k.at(F.frame(tu, tv)); g.use(L.CONCRETE, T(1)); g.box(0, -0.4, 0, tl + 1, 0.7, 17.5); g.use(L.F_GLASS, T(1), 17); for (const [x0, z0, x1, z1, n] of [[-tl, 16, tl, 16, 16], [tl, 16, tl, -16, 3], [tl, -16, -tl, -16, 16], [-tl, -16, -tl, 16, 3]]) g.wall(x0, z0, x1, z1, 0.3, 9, 0, n, 0, 0.75, 1);
  g.use(L.PLAIN, hexTint(0xe9ecec)); for (let i = 0; i <= 14; i++) { const x = -tl + (2 * tl * i) / 14; g.beam(x, 0, 18.5, x, 9.6, 18.5, 0.22); g.beam(x, 0, 18.5, x, 9.6, 16, 0.12); } g.use(L.METAL, T(1.05, 1.08, 1.1)); vault(g, 0, 0, tl + 3, 20, 9, 2.2, 14, 0.5, false); g.use(L.PLAIN, hexTint(0xdfe3e3)); g.box(0, 9.4, 0, tl + 0.2, 0.5, 16.1); g.use(L.F_GLASS, T(1), 41); g.box(0, 12.2, 0, 26, 3, 13, { top: false }); g.use(L.METAL, T(0.95, 1.0, 1.05)); vault(g, 0, 0, 29, 16.5, 15, 3, 10, 0.45, false); k.solid(0, 5, 0, tl, 6, 17, 'building'); k.solid(0, 13, 0, 28, 4, 15, 'building');
  // passerelles et avions au contact
  [-78, -26, 26, 78].forEach((x, i) => { const u = tu + x; k.at(F.frame(tu, tv)); const X = -x; g.use(L.PLAIN, hexTint(0xc9d0d2)); g.box(X + 5, 5.1, 22, 1.5, 1.5, 7); g.beam(X + 5, 5.1, 28, X + 3.2, 4.6, 36, 1.4, 1.4, true); g.use(L.PLAIN, T(0.45)); g.beam(X + 5, 0, 27.5, X + 5, 3.7, 27.5, 0.5); k.solid(X + 5, 4.6, 24, 1.8, 2.2, 9, 'building'); F.line([u, v0 + 30], [u, v1 - 6], 0.14, YELLOW); if (i !== 2) airliner(F.nose(u, v1 - 24, 0, 1), [0xb8322a, 0x1e4f86, 0, 0x2a7a5a][i], [1, 0.82, 1, 0.92][i]); F.line([u - 4, v1 - 5], [u + 4, v1 - 5], 0.25, WHITE); });
  // hangars, tour, pompiers, fret
  k.at(F.frame(au + 100, v1 + 26, 0, -1)); const tip = tower(k, 34); F.light(au + 100, v1 + 26, tip, C.red, 1.4, 1.6, K.OBSTACLE, 0.2); F.light(au + 100, v1 + 26, 38, C.white, 1.5, 0.6, K.LAMP, 0);
  k.at(F.frame(au + 170, v1 + 28)); hangar(k, 27, 23, 14, 0xc4cbd0); k.at(F.frame(au + 238, v1 + 28)); hangar(k, 27, 23, 14, 0xa9b8c4, 0.6, true); lightPlane(F.nose(au + 230, v1 + 18, 0, -1), 0x274b86, false); lightPlane(F.nose(au + 246, v1 + 24, 0, -1), 0xb03a2e, true);
  k.at(F.frame(au + 292, v1 + 18)); hangar(k, 14, 11, 7, 0xa83028); vehicle(F.nose(au + 285, v1 + 1, 0, -1), 3, 0xc22a1e); vehicle(F.nose(au + 293, v1 + 1, 0, -1), 3, 0xc22a1e); k.at(F.frame(au - 215, v1 + 22)); H.shed(g, { w: 24, l: 18, seed: 0, dn: 0.6, height: 10 }); k.solid(0, 6, 0, 24, 7, 18, 'building'); airliner(F.nose(au - 225, v1 - 42, 0.35, 1), 0xd0a030, 0.95);
  for (let i = 0; i < 9; i++) if (rnd() < 0.85) lightPlane(F.nose(au + 85 + i * 19, v1 - 22, rnd.range(-0.1, 0.1), 1), rnd.pick([0xb03a2e, 0x274b86, 0x2f7d5b, 0xd08a20, 0x444c55]), rnd() < 0.5); for (const [u, v, t, c] of [[tu - 55, v1 - 12, 1, 0xf0c030], [tu + 8, v1 - 14, 2, 0xe8e4d8], [tu + 45, v1 - 9, 1, 0xf0f0ee], [au + 60, v1 - 40, 2, 0xe8e4d8], [tu - 5, v1 - 8, 1, 0xf0c030]]) vehicle(F.nose(u, v, rnd.range(-1, 1), rnd.range(-1, 1)), t, c);
  // parking public
  F.ribbon([[tu - 95, v1 + 66], [tu + 150, v1 + 66]], 20, [G.STREET, 0, 0], 0.03, 20); for (let i = 0; i < 74; i++) if (rnd() < 0.68) vehicle(F.nose(tu - 86 + (i % 37) * 6.2, v1 + 57 + (i > 36 ? 17 : 0), 0, i > 36 ? 1 : -1), rnd() < 0.86 ? 0 : 1, rnd.pick([0xd8d8d6, 0x30343a, 0x8a1f1c, 0x2b4a72, 0x9aa0a4, 0x5d6b52]));
  for (let u = au - half + 30; u < au + half; u += 62) { k.at(F.frame(u, v1 + 1)); g.use(L.PLAIN, T(0.75)); g.cone(0, 0, 0, 17, 0.28, 0.14, 5); g.box(0, 17, 0.4, 1.6, 0.3, 0.5, { bottom: true }); k.rod(0, 0, 0, 0, 17, 0, 0.25, 'pole'); F.light(u, v1, 16.8, [1, 0.86, 0.66], 3.2, 1.3, K.LAMP, 0); } for (let u = tu - 90; u < tu + 150; u += 48) F.light(u, v1 + 66, 7, C.warm, 1.8, 1, K.LAMP, 0);
  F.fence([[au - half - 20, 128], [au - half - 20, v1 + 92], [au + half + 20, v1 + 92], [au + half + 20, 128]]); F.fence([[-Lh - 60, -112], [Lh + 60, -112]]); F.fence([[-Lh - 60, 126], [au - half - 20, 128]]); F.fence([[au + half + 20, 128], [Lh + 60, 126]]); return 75;
}

function airfield(F) {
  const { r, k, rnd, au, av } = F, g = k.g, ap = F.a.apron, alti = F.a.type === 'altiport', grass = r.surface === 'grass', W = grass ? 4 : 6, v0 = av - ap.w / 2, v1 = av + ap.w / 2, half = ap.d / 2, Lh = r.length / 2, seed = hash(F.a.id) & 255, dn = 1 + Math.abs(r.slope) * 14;
  for (const s of [-1, 1]) F.taxiway([[au + s * (half - 14), grass ? r.width / 2 - 1 : 0], [au + s * (half - 14), v0 + 2]], W, grass ? 0 : 1); F.ribbon([[au - half, av], [au + half, av]], ap.w / 2, [G.APRON, 0], 0.025, 30);
  if (!grass) { for (const s of [-1, 1]) { F.line([au + s * (half - 14), v0], [au + s * (half - 14), av - 4], 0.12, YELLOW); F.line([au + s * (half - 14) - W, r.width / 2 + 16], [au + s * (half - 14) + W, r.width / 2 + 16], 0.2, YELLOW); } F.line([au - half + 14, av - 4], [au + half - 14, av - 4], 0.12, YELLOW); }
  if (r.length > 1000) { F.taxiway([[-Lh + 9, 0], [-Lh + 9, 48], [au - half + 14, 48]], W); F.taxiway([[Lh - 9, 0], [Lh - 9, 48], [au + half - 14, 48]], W); }
  if (alti) { const e = Lh + 32; F.ribbon([[Lh - 1, 0], [e + 14, 0]], 21, [G.APRON, 0], 0.028, 12); F.line([Lh + 4, 0], [e, 0], 0.12, YELLOW); k.at(F.frame(e + 17, 0, -1, 0)); g.use(L.STONE, T(1.05)); g.box(0, 0.4, 0, 22, 0.9, 0.5); // murets de la plateforme
    F.paint.disc(...F.p(au - half - 22, av), 9.5, [G.PAVE], F.h, 0.03); F.line([au - half - 26, av - 2.6], [au - half - 18, av - 2.6], 0.4, WHITE); F.line([au - half - 26, av + 2.6], [au - half - 18, av + 2.6], 0.4, WHITE); F.line([au - half - 22, av - 2.6], [au - half - 22, av + 2.6], 0.4, WHITE); }
  // bâtiments au bord extérieur de l'aire, face à la piste
  const y = (u) => ({ dn, f: F.frame(u, v1 + 11) }), solid = (w, l, h) => k.solid(0, h / 2, 0, w, h / 2, l, 'building'); const hs = alti ? [[half - 13, 9, 9, 5.5]] : ap.d > 140 ? [[half - 15, 12, 11, 6.5], [half - 42, 12, 11, 6.5], [half - 69, 12, 11, 6.5]] : [[half - 13, 10, 10, 6], [half - 36, 10, 10, 6]];
  hs.forEach(([u, w, l, h], i) => { k.at(F.frame(au + u, v1 + l + 1)); hangar(k, w, l, h, [0xb7bfc2, 0x8fa39a, 0xb0a48c, 0x9c5a48][(seed + i) % 4], dn, i === 1); if (i === 1) lightPlane(F.nose(au + u, v1 + l - 1, 0, -1), 0x2f7d5b, false); });
  { const q = y(au - half + 16), p = { w: 7, l: 8.5, floors: alti ? 3 : 2, seed: seed | 1, dn, far: false }; k.at(q.f); H.chalet(g, p); solid(7.5, 9, alti ? 9 : 7); }
  if (!alti && !grass) { const u = au - half + 38; k.at(F.frame(u, v1 + 9)); const tip = tower(k, r.length > 1000 ? 13 : 9, 0.68); F.light(u, v1 + 9, tip, C.red, 1, 1.2, K.OBSTACLE, rnd()); }
  if (alti) { k.at(F.frame(au + 2, v1 + 13)); H.hotel(g, { w: 8, l: 11, floors: 2, seed: 12, dn: dn + 1 }); solid(8, 11, 10); }
  // station d'avitaillement
  { const u = au - half + (alti ? 30 : 56), v = v1 - 3; k.at(F.frame(u, v)); g.use(L.PLAIN, hexTint(0xd23a2a)); g.box(0, 0.9, 0, 0.45, 0.9, 0.35); g.use(L.PLAIN, hexTint(0xf0eee6)); g.cone(3, 0, 0, 2.3, 1.1, 1.1, 10, { top: true }); k.solid(1.5, 1, 0, 2.8, 1.2, 1.1, 'building'); }
  const n = Math.floor((ap.d - 30) / 14); for (let i = 0; i < n; i++) { const u = au - half + 20 + i * 14; if (rnd() < 0.72) lightPlane(F.nose(u, v1 - 11, rnd.range(-0.12, 0.12), rnd() < 0.5 ? 1 : -1), rnd.pick([0xb03a2e, 0x274b86, 0x2f7d5b, 0xd08a20, 0x6a4a8a, 0x444c55]), rnd() < 0.55); if (!grass) F.line([u, v1 - 17], [u, v1 - 5], 0.1, YELLOW); }
  for (let i = 0; i < 5; i++) if (rnd() < 0.8) vehicle(F.nose(au - half + 6 + i * 3.4, v1 + 26, 0, 1), rnd() < 0.8 ? 0 : 1, rnd.pick([0xd8d8d6, 0x30343a, 0x8a1f1c, 0x2b4a72])); if (r.length > 600) vehicle(F.nose(au + 6, v1 - 24, 1, 0.4), 2, 0xe8e4d8); for (const u of [au - half + 8, au, au + half - 8]) { F.light(u, v1 + 0.5, 6.5, C.warm, 1.8, 1, K.LAMP, 0); k.at(F.frame(u, v1 + 0.5)); g.use(L.PLAIN, T(0.6)); g.cone(0, 0, 0, 6.5, 0.1, 0.07, 4); }
  if (grass) { // balises coniques et panneaux de seuil
    const m = Math.round(r.length / 40); for (let i = 0; i <= m; i++) for (const s of [1, -1]) { const u = -Lh + (r.length * i) / m, end = i === 0 || i === m; for (const du of end ? [0, 2.2, 4.4] : [0]) { k.at(F.frame(u - Math.sign(u) * du, s * (r.width / 2 + 0.6))); g.use(L.PLAIN, (i % 2 === 0) !== end ? hexTint(0xf0641e) : T(1.7)); g.cone(0, 0, 0, 0.3, 0.52, 0.32, 8); g.use(L.PLAIN, (i % 2 === 0) !== end ? T(1.7) : hexTint(0xf0641e)); g.cone(0, 0, 0.3, 0.72, 0.32, 0.04, 8); } if (!end && i % 2) F.line([u - 3, s * (r.width / 2 - 1.4)], [u + 3, s * (r.width / 2 - 1.4)], 0.35, WHITE); }
    for (const s of [1, -1]) for (const q of [1, -1]) F.line([s * (Lh - 4), q * (r.width / 2 - 2)], [s * (Lh - 4), q * (r.width / 2 - 9)], 0.6, RED);
  }
  F.fence([[au - half - 12, v0 + 4], [au - half - 12, v1 + 32], [au + half + 12, v1 + 32], [au + half + 12, v0 + 4]]); return alti ? 40 : 36;
}

/** Construit un aérodrome ; out : { geo, colliders, lights, wires, socks[] }. Renvoie { paint, taxi }. */
export function buildAirport(world, a, out) {
  const F = new Field(world, a, out), r = F.r, big = a.type === 'airport', grass = r.surface === 'grass', off = big ? airport(F) : airfield(F), aim = runwayPaint(F); if (!grass) runwayLights(F, aim);
  const Lh = r.length / 2; for (const s of a.type === 'altiport' ? [-1] : big ? [-1, 1] : [F.au > 0 ? -1 : 1]) { // manches à air
    const u = s * (Lh - Math.min(260, Lh * 0.35)), v = -(r.width / 2 + off * 0.8), hh = big ? 8 : 6.2; const f = F.frame(u, v); F.k.at(f); const g = F.k.g; g.use(L.PLAIN, T(1.6)); g.cone(0, 0, -0.5, hh * 0.5, 0.11, 0.1, 6); g.use(L.PLAIN, hexTint(0xe05a1c)); g.cone(0, 0, hh * 0.5, hh, 0.1, 0.08, 6); F.k.rod(0, 0, 0, 0, hh, 0, 0.12, 'pole'); F.paint.disc(f.x, f.z, 3.2, [G.PAVE], F.h, 0.03, 16); out.socks.push([f.x, f.y + hh, f.z, big ? 1.35 : 1]);
  }
  return { paint: F.paint, taxi: F.taxi };
}

