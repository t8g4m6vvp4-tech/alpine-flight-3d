/**
 * Fabrique de géométrie fusionnée. Attributs entrelaçables, 32 octets par sommet :
 *   position f32×3 (relative à l'origine du lot), normal i8×4, uv f32×2, aCol u8×4 (teinte codée √(t/2)), aMat u8×4
 *   aMat = couche de texture, graine des fenêtres, lueur de nuit, libre.
 * Tout se construit dans un repère local (`frame`) ; faces vues de l'extérieur en sens direct.
 */
import { SCALE } from './layers.js';

const enc = (t) => Math.max(0, Math.min(255, Math.round(Math.sqrt(t / 2) * 255)));
export const hexTint = (h, k = 1) => [h >> 16, (h >> 8) & 255, h & 255].map((v) => (v / 255) ** 2.2 * 2 * k);
const NO = {};

export class Geo {
  constructor(ox = 0, oz = 0, oy = 0, cap = 2048) {
    this.ox = ox; this.oy = oy; this.oz = oz; this.n = 0; this.m = 0; this.cap = cap; this.icap = cap * 2;
    this.pos = new Float32Array(cap * 3); this.nor = new Int8Array(cap * 4); this.uv = new Float32Array(cap * 2);
    this.col = new Uint8Array(cap * 4); this.mat = new Uint8Array(cap * 4); this.idx = new Uint32Array(this.icap);
    this.fx = 0; this.fy = 0; this.fz = 0; this.c = 1; this.s = 0;
    this.use(0);
  }
  get empty() { return this.m === 0; }
  #grow() {
    this.cap *= 2; const g = (a, k) => { const b = new a.constructor(this.cap * k); b.set(a); return b; };
    this.pos = g(this.pos, 3); this.nor = g(this.nor, 4); this.uv = g(this.uv, 2); this.col = g(this.col, 4); this.mat = g(this.mat, 4);
  }
  #igrow() { this.icap *= 2; const b = new Uint32Array(this.icap); b.set(this.idx); this.idx = b; }

  /** Repère courant : objet Frame (ou x, y, z, yaw monde). */
  frame(f) { this.fx = f.x - this.ox; this.fy = f.y - this.oy; this.fz = f.z - this.oz; this.c = f.c; this.s = f.s; return this; }
  /** Matière courante. tint : [r,g,b] multiplicateur linéaire 0..2. */
  use(layer, tint, seed = 0, glow = 0) {
    this.layer = layer; this.sc = 1 / SCALE[layer]; this.seed = seed; this.glow = glow;
    if (tint) { this.r = enc(tint[0]); this.g = enc(tint[1]); this.b = enc(tint[2]); } else this.r = this.g = this.b = 180;
    return this;
  }

  v(x, y, z, nx, ny, nz, u, v, k = 1) {
    if (this.n >= this.cap) this.#grow();
    const i = this.n++, p = i * 3, q = i * 4, { c, s } = this;
    this.pos[p] = this.fx + x * c + z * s; this.pos[p + 1] = this.fy + y; this.pos[p + 2] = this.fz - x * s + z * c;
    this.nor[q] = (nx * c + nz * s) * 127; this.nor[q + 1] = ny * 127; this.nor[q + 2] = (-nx * s + nz * c) * 127;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    this.col[q] = this.r * k; this.col[q + 1] = this.g * k; this.col[q + 2] = this.b * k; this.col[q + 3] = 255;
    this.mat[q] = this.layer; this.mat[q + 1] = this.seed; this.mat[q + 2] = this.glow; return i;
  }
  t(a, b, c) { if (this.m + 3 > this.icap) this.#igrow(); this.idx[this.m++] = a; this.idx[this.m++] = b; this.idx[this.m++] = c; }

  /** Quadrilatère a(bas g) b(bas d) c(haut d) d(haut g) ; kb assombrit le bas (occlusion). */
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, u0, v0, u1, v1, kb = 1) {
    const ex = cx - ax, ey = cy - ay, ez = cz - az, fx = dx - bx, fy = dy - by, fz = dz - bz;
    let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.v(ax, ay, az, nx, ny, nz, u0, v0, kb); this.v(bx, by, bz, nx, ny, nz, u1, v0, kb); this.v(cx, cy, cz, nx, ny, nz, u1, v1); this.v(dx, dy, dz, nx, ny, nz, u0, v1);
    this.t(i, i + 1, i + 2); this.t(i, i + 2, i + 3);
  }
  /** Quadrilatère à l'échelle de la texture. */
  face(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, kb = 1) {
    const w = Math.hypot(bx - ax, by - ay, bz - az) * this.sc, h = Math.hypot(dx - ax, dy - ay, dz - az) * this.sc;
    this.quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, 0, 0, w, h, kb);
  }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, u0, v0, u1, v1, u2, v2) {
    const ex = bx - ax, ey = by - ay, ez = bz - az, fx = cx - ax, fy = cy - ay, fz = cz - az;
    let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.v(ax, ay, az, nx, ny, nz, u0, v0); this.v(bx, by, bz, nx, ny, nz, u1, v1); this.v(cx, cy, cz, nx, ny, nz, u2, v2); this.t(i, i + 1, i + 2);
  }
  /** Mur vertical de (x0,z0) à (x1,z1), normale à droite de la marche inversée (vu de face : gauche → droite). */
  wall(x0, z0, x1, z1, y0, y1, u0, u1, v0, v1, kb = 0.86) { this.quad(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0, u0, v0, u1, v1, kb); }

  /** Boîte alignée au repère. o : { top, bottom, sides, kb }. */
  box(cx, cy, cz, hx, hy, hz, o = NO) {
    const k = this.sc, x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz, a = y0 * k, b = y1 * k, kb = o.kb ?? 0.88;
    if (o.sides !== false) {
      this.wall(x0, z1, x1, z1, y0, y1, 0, 2 * hx * k, a, b, kb); this.wall(x1, z1, x1, z0, y0, y1, 0, 2 * hz * k, a, b, kb);
      this.wall(x1, z0, x0, z0, y0, y1, 0, 2 * hx * k, a, b, kb); this.wall(x0, z0, x0, z1, y0, y1, 0, 2 * hz * k, a, b, kb);
    }
    if (o.top !== false) this.quad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 0, 2 * hx * k, 2 * hz * k);
    if (o.bottom) this.quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, 0, 2 * hx * k, 2 * hz * k);
  }
  /** Tronc de pyramide rectangulaire : base (hx0,hz0) en y0, sommet (hx1,hz1) en y1. */
  taper(cx, cz, y0, y1, hx0, hz0, hx1, hz1, o = NO) {
    const k = this.sc, h = (y1 - y0) * k, kb = o.kb ?? 0.88, X = [cx - hx0, cx + hx0, cx + hx1, cx - hx1], Z = [cz - hz0, cz + hz0, cz + hz1, cz - hz1];
    this.quad(X[0], y0, Z[1], X[1], y0, Z[1], X[2], y1, Z[2], X[3], y1, Z[2], 0, 0, 2 * hx0 * k, h, kb); this.quad(X[1], y0, Z[0], X[0], y0, Z[0], X[3], y1, Z[3], X[2], y1, Z[3], 0, 0, 2 * hx0 * k, h, kb);
    this.quad(X[1], y0, Z[1], X[1], y0, Z[0], X[2], y1, Z[3], X[2], y1, Z[2], 0, 0, 2 * hz0 * k, h, kb); this.quad(X[0], y0, Z[0], X[0], y0, Z[1], X[3], y1, Z[2], X[3], y1, Z[3], 0, 0, 2 * hz0 * k, h, kb);
    if (o.top && hx1 > 0.01) this.quad(X[3], y1, Z[2], X[2], y1, Z[2], X[2], y1, Z[3], X[3], y1, Z[3], 0, 0, 2 * hx1 * k, 2 * hz1 * k);
  }
  /** Tronc de cône vertical à n pans, normales lissées. */
  cone(cx, cz, y0, y1, r0, r1, n, o = NO) {
    const k = this.sc, sl = (r0 - r1) / (y1 - y0 || 1), l = 1 / Math.hypot(1, sl), per = Math.max(1, Math.round(6.283 * Math.max(r0, r1) * k)), i0 = this.n;
    for (let i = 0; i <= n; i++) { const a = (i / n) * 6.28318, c = Math.cos(a), s = Math.sin(a), u = (i / n) * per; this.v(cx + c * r0, y0, cz + s * r0, c * l, sl * l, s * l, u, y0 * k, 0.9); this.v(cx + c * r1, y1, cz + s * r1, c * l, sl * l, s * l, u, y1 * k); }
    for (let i = 0; i < n; i++) { const p = i0 + i * 2; this.t(p, p + 1, p + 3); this.t(p, p + 3, p + 2); }
    if (o.top) { const c = this.v(cx, y1, cz, 0, 1, 0, 0, 0); for (let i = 0; i <= n; i++) { const a = (i / n) * 6.28318; this.v(cx + Math.cos(a) * r1, y1, cz + Math.sin(a) * r1, 0, 1, 0, Math.cos(a) * r1 * k, Math.sin(a) * r1 * k); } for (let i = 0; i < n; i++) this.t(c, c + 2 + i, c + 1 + i); }
  }
  /** Poutre à section rectangulaire (demi-largeur w, demi-hauteur h) entre deux points quelconques. */
  beam(ax, ay, az, bx, by, bz, w, h = w, caps = false) {
    let dx = bx - ax, dy = by - ay, dz = bz - az; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    let rx = -dz, rz = dx; const q = Math.hypot(rx, rz); if (q < 1e-3) { rx = 1; rz = 0; } else { rx /= q; rz /= q; }
    const ux = -rz * dy, uy = rz * dx - rx * dz, uz = rx * dy, U = L * this.sc, V = 2 * this.sc; rx *= w; rz *= w;
    const x = ux * h, y = uy * h, z = uz * h;
    const f = (p1x, p1y, p1z, p2x, p2y, p2z, k) => this.quad(ax + p1x, ay + p1y, az + p1z, bx + p1x, by + p1y, bz + p1z, bx + p2x, by + p2y, bz + p2z, ax + p2x, ay + p2y, az + p2z, 0, 0, U, k * V);
    f(rx - x, -y, rz - z, rx + x, y, rz + z, h); f(-rx + x, y, -rz + z, -rx - x, -y, -rz - z, h);
    f(rx + x, y, rz + z, -rx + x, y, -rz + z, w); f(-rx - x, -y, -rz - z, rx - x, -y, rz - z, w);
    if (caps) { this.quad(bx + rx - x, by - y, bz + rz - z, bx - rx - x, by - y, bz - rz - z, bx - rx + x, by + y, bz - rz + z, bx + rx + x, by + y, bz + rz + z, 0, 0, w * V, h * V); this.quad(ax - rx - x, ay - y, az - rz - z, ax + rx - x, ay - y, az + rz - z, ax + rx + x, ay + y, az + rz + z, ax - rx + x, ay + y, az - rz + z, 0, 0, w * V, h * V); }
  }
  /** Toit à deux pans, faîtage le long de z. e : demi-largeur du mur, l : demi-longueur, ye : égout, h : hauteur du faîte. */
  gable(cx, cz, e, l, ye, h, ov, og, th, o = NO) {
    const sl = h / e, X = e + ov, yo = ye - ov * sl, yr = ye + h, L = l + og, z0 = cz - L, z1 = cz + L, k = this.sc, S = Math.hypot(X, yr - yo) * k, W = 2 * L * k;
    this.quad(cx + X, yo + th, z1, cx + X, yo + th, z0, cx, yr + th, z0, cx, yr + th, z1, 0, 0, W, S); this.quad(cx - X, yo + th, z0, cx - X, yo + th, z1, cx, yr + th, z1, cx, yr + th, z0, 0, 0, W, S);
    if (!th) return;
    const { r, g, b, layer, seed } = this; if (o.under) this.use(o.under[0], o.under[1]);
    this.quad(cx + X, yo, z0, cx + X, yo, z1, cx, yr, z1, cx, yr, z0, 0, 0, W, S, 0.72); this.quad(cx - X, yo, z1, cx - X, yo, z0, cx, yr, z0, cx, yr, z1, 0, 0, W, S, 0.72);
    this.wall(cx + X, z1, cx + X, z0, yo, yo + th, 0, W, 0, th * k, 1); this.wall(cx - X, z0, cx - X, z1, yo, yo + th, 0, W, 0, th * k, 1);
    for (const q of [1, -1]) { const z = q > 0 ? z1 : z0; for (const p of [1, -1]) { const A = [cx + p * X, yo], B = [cx, yr], f = p * q > 0; const [a, c] = f ? [B, A] : [A, B]; this.quad(a[0], a[1], z, c[0], c[1], z, c[0], c[1] + th, z, a[0], a[1] + th, z, 0, 0, S, th * k); } }
    this.r = r; this.g = g; this.b = b; this.layer = layer; this.seed = seed; this.sc = 1 / SCALE[layer];
  }
  /** Toit à quatre pans (faîtage le long de z, réduit à une pointe si l ≤ e). */
  hip(cx, cz, e, l, ye, h, ov) {
    const X = e + ov, L = l + ov, yo = ye - (ov * h) / e, yr = ye + h, R = Math.max(0, l - e), k = this.sc, S = Math.hypot(X, yr - yo) * k, W = 2 * L * k, r0 = ((L - R) * k), r1 = ((L + R) * k);
    const q = (ax, az, bx, bz, cx2, cz2, dx2, dz2, u2, u3, w) => this.#uvq(ax, yo, az, bx, yo, bz, cx2, yr, cz2, dx2, yr, dz2, w, S, u2, u3);
    q(cx + X, cz + L, cx + X, cz - L, cx, cz - R, cx, cz + R, r1, r0, W); q(cx - X, cz - L, cx - X, cz + L, cx, cz + R, cx, cz - R, r1, r0, W);
    this.tri(cx - X, yo, cz + L, cx + X, yo, cz + L, cx, yr, cz + R, 0, 0, 2 * X * k, 0, X * k, S); this.tri(cx + X, yo, cz - L, cx - X, yo, cz - L, cx, yr, cz - R, 0, 0, 2 * X * k, 0, X * k, S);
  }
  #uvq(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, w, S, u2, u3) {
    this.quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, 0, 0, w, S); const i = (this.n - 2) * 2; this.uv[i] = u2; this.uv[i + 2] = u3;
  }

  /** Copie dans un seul tampon aux tailles exactes (+ sphère englobante). */
  finish() {
    const n = this.n; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const P = this.pos;
    for (let i = 0; i < n * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return {
      origin: [this.ox, this.oy, this.oz], vertices: n, triangles: this.m / 3, center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], radius: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2,
      position: P.slice(0, n * 3), normal: this.nor.slice(0, n * 4), uv: this.uv.slice(0, n * 2), aCol: this.col.slice(0, n * 4), aMat: this.mat.slice(0, n * 4), index: n < 65536 ? new Uint16Array(this.idx.subarray(0, this.m)) : this.idx.slice(0, this.m),
    };
  }
}

/** Géométrie + obstacles posés dans le même repère. */
export class Kit {
  constructor(geo, colliders) { this.g = geo; this.colliders = colliders; }
  at(frame) { this.f = frame; this.g.frame(frame); return this; }
  solid(cx, cy, cz, hx, hy, hz, kind) { const f = this.f; this.colliders?.addBox({ x: f.wx(cx, cz), y: f.y + cy, z: f.wz(cx, cz), hx, hy, hz, yaw: f.yaw, kind }); }
  rod(ax, ay, az, bx, by, bz, r, kind) { const f = this.f; this.colliders?.addCapsule({ a: [f.wx(ax, az), f.y + ay, f.wz(ax, az)], b: [f.wx(bx, bz), f.y + by, f.wz(bx, bz)], r, kind }); }
  /** Boîte visible ET solide. */
  block(cx, cy, cz, hx, hy, hz, kind, o) { this.g.box(cx, cy, cz, hx, hy, hz, o); this.solid(cx, cy, cz, hx, hy, hz, kind); }
}
