/**
 * Outils de modélisation : maillages en grille, coques superelliptiques loftées, voilures NACA,
 * révolutions, tubes. Toutes les fonctions renvoient une « géométrie brute »
 * { pos, nor, uv, idx } en repère avion, fusionnée ensuite par Kit (kit.js).
 */
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const mad = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Valeurs de a à b en n intervalles, resserrées aux extrémités si ease. */
export function range(a, b, n, ease = false) {
  const r = [];
  for (let i = 0; i <= n; i++) { const t = i / n; r.push(lerp(a, b, ease ? (1 - Math.cos(t * Math.PI)) / 2 : t)); }
  return r;
}
/** Fusion triée sans doublons. */
export function uniqueSorted(list, eps = 1e-4) {
  const s = [...list].sort((a, b) => a - b), r = [];
  for (const v of s) if (!r.length || v - r[r.length - 1] > eps) r.push(v);
  return r;
}

/** Interpolation Catmull-Rom non uniforme, tangentes limitées (aucun dépassement). keys : [[x, v0, v1…]…]. */
export function spline(keys) {
  const n = keys.length, m = keys[0].length - 1;
  const tan = [];
  for (let k = 0; k < m; k++) {
    const T = new Array(n).fill(0), d = [];
    for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][k + 1] - keys[i][k + 1]) / (keys[i + 1][0] - keys[i][0]));
    T[0] = d[0]; T[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0];
      let t = (d[i - 1] * h1 + d[i] * h0) / (h0 + h1);
      if (d[i - 1] * d[i] <= 0) t = 0;
      else { const lim = 3 * Math.min(Math.abs(d[i - 1]), Math.abs(d[i])); t = clamp(t, -lim, lim); }
      T[i] = t;
    }
    tan.push(T);
  }
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], t = clamp((x - a[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
    const out = new Array(m);
    for (let k = 0; k < m; k++) out[k] = (2 * t3 - 3 * t2 + 1) * a[k + 1] + (t3 - 2 * t2 + t) * h * tan[k][i] + (3 * t2 - 2 * t3) * b[k + 1] + (t3 - t2) * h * tan[k][i + 1];
    return out;
  };
}

/** Texel sombre réservé dans le coin des atlas de livrée (puits de charnière). */
const DARK_UV = [2046.5 / 2048, 2046.5 / 2048];

export const emptyGeo = () => ({ pos: [], nor: [], uv: [], idx: [] });

export function append(g, o) {
  const b = g.pos.length / 3;
  for (const v of o.pos) g.pos.push(v);
  for (const v of o.nor) g.nor.push(v);
  for (const v of o.uv) g.uv.push(v);
  for (const v of o.idx) g.idx.push(v + b);
  return g;
}
export const merge = (...list) => list.flat().reduce(append, emptyGeo());

/** Symétrie droite/gauche (uvFn recalcule éventuellement les UV depuis la position). */
export function mirrorX(g, uvFn) {
  const r = { pos: g.pos.slice(), nor: g.nor.slice(), uv: g.uv.slice(), idx: g.idx.slice() };
  for (let i = 0; i < r.pos.length; i += 3) { r.pos[i] = -r.pos[i]; r.nor[i] = -r.nor[i]; }
  for (let i = 0; i < r.idx.length; i += 3) { const t = r.idx[i]; r.idx[i] = r.idx[i + 1]; r.idx[i + 1] = t; }
  if (uvFn) for (let i = 0, j = 0; i < r.pos.length; i += 3, j += 2) { const q = uvFn(r.pos[i], r.pos[i + 1], r.pos[i + 2], r.nor[i], r.nor[i + 1]); r.uv[j] = q[0]; r.uv[j + 1] = q[1]; }
  return r;
}
export function flipSides(g) {
  for (let i = 0; i < g.nor.length; i++) g.nor[i] = -g.nor[i];
  for (let i = 0; i < g.idx.length; i += 3) { const t = g.idx[i]; g.idx[i] = g.idx[i + 1]; g.idx[i + 1] = t; }
  return g;
}
export function setUV(g, fn) {
  for (let i = 0, j = 0; i < g.pos.length; i += 3, j += 2) { const q = fn(g.pos[i], g.pos[i + 1], g.pos[i + 2], g.nor[i], g.nor[i + 1]); g.uv[j] = q[0]; g.uv[j + 1] = q[1]; }
  return g;
}
/** Applique une rotation (matrice 3x3 en lignes) puis une translation. */
export function transform(g, { m, t = [0, 0, 0], s = 1 }) {
  const S = Array.isArray(s) ? s : [s, s, s];
  for (let i = 0; i < g.pos.length; i += 3) {
    let p = [g.pos[i] * S[0], g.pos[i + 1] * S[1], g.pos[i + 2] * S[2]], n = [g.nor[i] / S[0], g.nor[i + 1] / S[1], g.nor[i + 2] / S[2]];
    if (m) { p = [dot(m[0], p), dot(m[1], p), dot(m[2], p)]; n = [dot(m[0], n), dot(m[1], n), dot(m[2], n)]; }
    n = norm(n);
    for (let k = 0; k < 3; k++) { g.pos[i + k] = p[k] + t[k]; g.nor[i + k] = n[k]; }
  }
  return g;
}
export function rotation(axis, a) {
  const [x, y, z] = norm(axis), c = Math.cos(a), s = Math.sin(a), q = 1 - c;
  return [[c + x * x * q, x * y * q - z * s, x * z * q + y * s], [y * x * q + z * s, c + y * y * q, y * z * q - x * s], [z * x * q - y * s, z * y * q + x * s, c + z * z * q]];
}

/**
 * Maillage en grille. rows[i][j] = point. Normales lisses par différences centrées sur la grille entière,
 * orientées à l'opposé du centre de chaque rangée. skip(i,j) omet un quad.
 */
export function grid(rows, { closed = false, skip, uv, invert = false, center } = {}) {
  const ni = rows.length, nj = rows[0].length;
  const N = [];
  let sign = 0;
  for (let i = 0; i < ni; i++) {
    const c = center ? center(i) : rows[i].reduce((a, p) => add(a, p), [0, 0, 0]).map((v) => v / nj);
    const R = [];
    for (let j = 0; j < nj; j++) {
      const a = rows[Math.max(0, i - 1)][j], b = rows[Math.min(ni - 1, i + 1)][j];
      const L = nj - 1;
      const p = closed ? rows[i][j === 0 ? L - 1 : j - 1] : rows[i][Math.max(0, j - 1)];
      const q = closed ? rows[i][j === L ? 1 : j + 1] : rows[i][Math.min(L, j + 1)];
      const n = cross(sub(b, a), sub(q, p)), l = Math.hypot(...n);
      R.push(l > 1e-12 ? mul(n, 1 / l) : null);
      if (l > 1e-12) sign += Math.sign(dot(R[j], sub(rows[i][j], c))) || 0;
    }
    N.push(R);
  }
  // Rangées dégénérées (pôles) : normale moyenne de la rangée voisine valide.
  for (const order of [range(0, ni - 1, ni - 1), range(ni - 1, 0, ni - 1)]) for (const f of order) {
    const i = Math.round(f);
    if (N[i].every((n) => n)) continue;
    const near = N[i + 1]?.every((n) => n) ? N[i + 1] : N[i - 1]?.every((n) => n) ? N[i - 1] : null;
    if (!near) continue;
    const pole = Math.hypot(...sub(rows[i][0], rows[i][nj >> 1])) < 1e-5;
    const avg = norm(near.reduce((a, n) => add(a, n), [0, 0, 0]));
    N[i] = N[i].map((n, j) => n || (pole ? avg : near[j]));
  }
  const s = sign < 0 ? -1 : 1, o = invert ? -s : s;
  const g = emptyGeo();
  for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
    const p = rows[i][j], n = N[i][j] || [0, 1, 0];
    g.pos.push(...p); g.nor.push(n[0] * o, n[1] * o, n[2] * o);
    const t = uv ? uv(i, j, p) : [j / (nj - 1), i / (ni - 1)];
    g.uv.push(t[0], t[1]);
  }
  for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
    if (skip && skip(i, j)) continue;
    const a = i * nj + j, b = a + 1, c = a + nj, d = c + 1;
    const T = o > 0 ? [[a, c, b], [b, c, d]] : [[a, b, c], [b, d, c]];
    for (const [x, y, z] of T) {
      const p = [x, y, z].map((k) => [g.pos[k * 3], g.pos[k * 3 + 1], g.pos[k * 3 + 2]]);
      if (Math.hypot(...cross(sub(p[1], p[0]), sub(p[2], p[0]))) > 1e-9) g.idx.push(x, y, z);
    }
  }
  return g;
}

/** Polygone plan (éventail depuis le centre), normale imposée. */
export function fan(pts, n, uv) {
  const g = emptyGeo(), c = mul(pts.reduce((a, p) => add(a, p), [0, 0, 0]), 1 / pts.length);
  for (const p of [c, ...pts]) { g.pos.push(...p); g.nor.push(...n); g.uv.push(...(uv ? uv(p[0], p[1], p[2]) : [0, 0])); }
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], j = 1 + ((i + 1) % pts.length);
    if (dot(cross(sub(a, c), sub(b, c)), n) > 0) g.idx.push(0, i + 1, j); else g.idx.push(0, j, i + 1);
  }
  return g;
}

/* ------------------------------------------------------------------ coque */

const PI2 = Math.PI / 2;
/**
 * Coque à sections superelliptiques. keys : [z, demi-largeur, yHaut, yBas, yCentre, nHaut, nBas, xCentre?].
 * φ : 0 = flanc droit, π/2 = dessus, π = flanc gauche, -π/2 = 3π/2 = dessous (couture).
 */
export class Hull {
  constructor(keys, { perSeg = 4, cols = 48 } = {}) {
    this.keys = keys.map((k) => (k.length === 7 ? [...k, 0] : k));
    this.f = spline(this.keys);
    this.z0 = keys[0][0]; this.z1 = keys[keys.length - 1][0];
    this.perSeg = perSeg; this.cols = cols;
    this.zCuts = []; this.phiCuts = [];
  }
  sec(z) { const [w, top, bot, yc, nt, nb, xc] = this.f(z); return { w, top, bot, yc, nt, nb, xc }; }
  point(z, phi, off = 0) {
    const s = this.sec(z);
    if (off) {
      const p = this.point(z, phi), e = 0.004;
      const a = sub(this.point(clamp(z + e, this.z0, this.z1), phi), this.point(clamp(z - e, this.z0, this.z1), phi)), b = sub(this.point(z, phi + e), this.point(z, phi - e));
      return mad(p, norm(cross(b, a)), off);
    }
    const c = Math.cos(phi), v = Math.sin(phi), n = v >= 0 ? s.nt : s.nb, h = v >= 0 ? s.top - s.yc : s.yc - s.bot;
    const r = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(v), n), -1 / n);
    return [s.xc + s.w * c * r, s.yc + h * v * r, z];
  }
  /** φ du point du flanc (side = +1 droit, -1 gauche) à l'altitude y. */
  phiAt(z, y, side = 1) {
    let a = -PI2, b = PI2;
    for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (this.point(z, m)[1] < y) a = m; else b = m; }
    const p = (a + b) / 2;
    return side > 0 ? p : Math.PI - p;
  }
  /** φ approché d'un point quelconque de l'espace (carénages accolés). */
  phiOf(x, y, z) {
    const s = this.sec(clamp(z, this.z0, this.z1)), dy = y - s.yc, h = dy >= 0 ? s.top - s.yc : s.yc - s.bot;
    let p = Math.atan2(dy / Math.max(h, 0.02), (x - s.xc) / Math.max(s.w, 0.02));
    if (p < -PI2) p += TAU;
    return p;
  }
  cut(z0, z1, p0, p1) { this.zCuts.push(z0, z1); this.phiCuts.push(p0, p1); return { z0, z1, p0, p1 }; }
  zs() {
    if (this._zs) return this._zs;
    const l = [];
    for (let i = 0; i < this.keys.length - 1; i++) l.push(...range(this.keys[i][0], this.keys[i + 1][0], this.keys[i][8] || this.perSeg));
    const cuts = uniqueSorted(this.zCuts);
    return (this._zs = uniqueSorted([...l.filter((z) => !cuts.some((c) => Math.abs(c - z) < 0.012)), ...cuts]));
  }
  phis() {
    if (this._ph) return this._ph;
    const cuts = uniqueSorted(this.phiCuts), u = range(-PI2, 3 * PI2, this.cols);
    return (this._ph = uniqueSorted([...u.filter((p, i) => i === 0 || i === this.cols || !cuts.some((c) => Math.abs(c - p) < 0.035)), ...cuts]));
  }
  /** Maillage ; holes = zones issues de cut(). only = une seule zone (trappe, capot). */
  mesh(uv, { holes = [], only = null, off = 0 } = {}) {
    const Z = this.zs(), P = this.phis();
    const rows = Z.map((z) => P.map((p) => this.point(z, p, off)));
    const inside = (h, i, j) => { const z = (Z[i] + Z[i + 1]) / 2, p = (P[j] + P[j + 1]) / 2; return z > h.z0 && z < h.z1 && p > h.p0 && p < h.p1; };
    const g = grid(rows, {
      closed: true, uv: (i, j) => uv(Z[i], P[j]),
      center: (i) => { const s = this.sec(Z[i]); return [s.xc, s.yc, Z[i]]; },
      skip: (i, j) => (only ? !inside(only, i, j) : holes.some((h) => inside(h, i, j))),
    });
    return only ? compact(g) : g;
  }
  cap(z, dir, uv) { return fan(this.phis().slice(0, -1).map((p) => this.point(z, p)), [0, 0, dir], uv && ((x, y) => uv(z, this.phiOf(x, y, z)))); }
  /** Logement en creux derrière une ouverture : parois + fond à la profondeur d. */
  bay(h, d) {
    const Z = uniqueSorted(range(h.z0, h.z1, 6)), P = range(h.p0, h.p1, 8);
    const rim = [...P.map((p) => [h.z0, p]), ...Z.slice(1).map((z) => [z, h.p1]), ...P.slice(0, -1).reverse().map((p) => [h.z1, p]), ...Z.slice(0, -1).reverse().map((z) => [z, h.p0])];
    const inner = (z, p) => { const q = this.point(z, p), s = this.sec(z), c = [s.xc, s.yc, z], v = sub(c, q), l = Math.hypot(...v); return mad(q, v, Math.min(d, l * 0.9) / l); };
    const wall = grid([rim.map(([z, p]) => this.point(z, p)), rim.map(([z, p]) => mix3(this.point(z, p), inner(z, p), 0.5)), rim.map(([z, p]) => inner(z, p))], { invert: true });
    const s = this.sec((h.z0 + h.z1) / 2), floor = grid(Z.map((z) => P.map((p) => inner(z, p))), { center: () => [s.xc, s.yc, 0], invert: false });
    return merge(wall, floor);
  }
  /** Bande suivant la surface entre des points (z, φ), légèrement en relief. */
  ribbon(path, width, off, uv) {
    const pts = path.map(([z, p]) => this.point(z, p, off)), rows = [];
    for (let i = 0; i < pts.length; i++) {
      const t = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(0, i - 1)]));
      const n = norm(sub(this.point(path[i][0], path[i][1], 0.02), this.point(path[i][0], path[i][1])));
      const b = norm(cross(t, n));
      rows.push([mad(mad(pts[i], b, -width / 2), n, -off * 1.2), mad(pts[i], b, -width * 0.42), mad(pts[i], b, width * 0.42), mad(mad(pts[i], b, width / 2), n, -off * 1.2)]);
    }
    return grid(rows, { center: (i) => { const s = this.sec(path[i][0]); return [s.xc, s.yc, path[i][0]]; }, uv: uv && ((i) => uv(path[i][0], path[i][1])) });
  }
}

/** Supprime les sommets inutilisés. */
export function compact(g) {
  const map = new Map(), r = emptyGeo();
  for (const i of g.idx) {
    if (!map.has(i)) {
      map.set(i, r.pos.length / 3);
      r.pos.push(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]); r.nor.push(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]); r.uv.push(g.uv[i * 2], g.uv[i * 2 + 1]);
    }
    r.idx.push(map.get(i));
  }
  return r;
}
/** Double paroi mince : la surface et son envers décalé de d. */
export function thicken(g, d) {
  const inner = flipSides({ pos: g.pos.map((v, i) => v - g.nor[i] * d), nor: g.nor.slice(), uv: g.uv.slice(), idx: g.idx.slice() });
  const edges = new Map();
  for (let i = 0; i < g.idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = g.idx[i + k], b = g.idx[i + ((k + 1) % 3)], key = a < b ? a + '_' + b : b + '_' + a;
    if (edges.has(key)) edges.set(key, null); else edges.set(key, [a, b]);
  }
  const rim = emptyGeo(), P = (h, i) => [h.pos[i * 3], h.pos[i * 3 + 1], h.pos[i * 3 + 2]];
  for (const e of edges.values()) if (e) {
    const [a, b] = e, q = [P(g, a), P(g, b), P(inner, b), P(inner, a)], n = norm(cross(sub(q[3], q[0]), sub(q[1], q[0]))), k = rim.pos.length / 3;
    for (let i = 0; i < 4; i++) { rim.pos.push(...q[i]); rim.nor.push(...n); const s = i === 0 || i === 3 ? a : b; rim.uv.push(g.uv[s * 2], g.uv[s * 2 + 1]); }
    rim.idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  return merge(g, inner, rim);
}

/* ---------------------------------------------------------------- voilure */

/** Demi-épaisseur NACA 4 chiffres à bord de fuite fermé, pour une épaisseur relative de 1. */
const naca = (c) => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
const camberLine = (c, m, p = 0.4) => (m ? (c < p ? (m / (p * p)) * (2 * p * c - c * c) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * c - c * c)) : 0);

/**
 * Surface portante. plan(s) → { le, te, n, t, m? } (bord d'attaque, bord de fuite, décalage normal, épaisseur, cambrure).
 * Repère : P = origin + span·s + up·n, z le long de la corde.
 * tip : rayon d'arrondi du saumon ; fillet : rayon du raccord d'emplanture (Karman).
 */
export class Wing {
  constructor({ origin = [0, 0, 0], span = [1, 0, 0], up = [0, 1, 0], s0, s1, plan, tip = 0.12, tipShape = [0.5, 0.12], fillet = 0, filletLow = 0.45, filletAt = s0, uv, nc = 15, te = 0.0025 }) {
    Object.assign(this, { origin, span: norm(span), up: norm(up), s0, s1, plan, tip, tipShape, fillet, filletLow, filletAt, uv, nc, teHalf: te });
  }
  at(s) {
    const q = { m: 0, ...this.plan(s) };
    let f = 1;
    if (this.tip && s > this.s1 - this.tip) { const k = clamp((s - this.s1 + this.tip) / this.tip, 0, 1); f = Math.sqrt(Math.max(0, 1 - k * k)); }
    const ch0 = q.te - q.le;
    q.f = f; q.le += (1 - f) * ch0 * this.tipShape[0]; q.te -= (1 - f) * ch0 * this.tipShape[1];
    q.ch = q.te - q.le; q.th = q.t * ch0 * f;
    const w = clamp((s - this.filletAt) / (this.fillet || 1), 0, 1);
    q.off = this.fillet && s > this.filletAt - 1e-4 ? this.fillet * (1 - Math.sqrt(Math.max(0, 1 - (1 - w) ** 2))) : 0;
    return q;
  }
  /** Point 2D (z, n) du profil : side = +1 extrados, -1 intrados ; e = 0..1 arrondi derrière le bord de fuite. */
  profile(q, c, side) {
    const h = naca(clamp(c, 0, 1)) * q.th + this.teHalf * q.f * c;
    return [q.le + c * q.ch, q.n + camberLine(c, q.m) * q.ch + side * h];
  }
  to3(s, z, n) { const p = mad(mad(this.origin, this.span, s), this.up, n); return [p[0], p[1], p[2] + z]; }
  point(s, c, side, off = 0) { const q = this.at(s), p = this.profile(q, c, side); return this.to3(s, p[0], p[1] + side * off); }
  /** Point milieu (axe de charnière). */
  mid(s, c) { const q = this.at(s); return this.to3(s, q.le + c * q.ch, q.n + camberLine(c, q.m) * q.ch); }
  /**
   * Tronçon s∈[a,b], corde [c0,c1] (nombres ou fonctions de s). nose : bord d'attaque de gouverne arrondi.
   */
  segment(a, b, { c0 = 0, c1 = 1, rows = 6, capA = true, capB = true, nose = false } = {}) {
    const F = (v, s) => (typeof v === 'function' ? v(s) : v);
    let S = range(a, b, rows);
    if (this.fillet && a < this.filletAt + this.fillet) S.push(this.filletAt - 0.01, ...[0, 0.06, 0.16, 0.32, 0.6, 1].map((k) => this.filletAt + k * this.fillet));
    if (this.tip && b > this.s1 - this.tip) S.push(...(this.tip < 0.08 ? [0, 0.6, 0.9, 1] : [0, 0.25, 0.45, 0.62, 0.77, 0.88, 0.95, 0.985, 1]).map((k) => this.s1 - this.tip + k * this.tip));
    S = uniqueSorted(S.filter((s) => s >= a - 1e-6 && s <= b + 1e-6), 1e-3);
    const nc = this.nc, topN = nc + 1;
    const rowsP = S.map((s) => {
      const q = this.at(s), k0 = F(c0, s), k1 = F(c1, s), P = [];
      for (let i = 0; i <= nc; i++) { const t = i / nc, c = nose ? lerp(k1, k0, t) : lerp(k0, k1, k1 < 0.999 ? 1 - Math.sin(t * PI2) : (1 + Math.cos(t * Math.PI)) / 2); P.push([...this.profile(q, c, 1), c]); }
      if (nose) {
        const t = this.profile(q, k0, 1), u = this.profile(q, k0, -1), r = (t[1] - u[1]) / 2, m = (t[1] + u[1]) / 2;
        for (let i = 1; i < 6; i++) { const e = (i / 6) * Math.PI; P.push([t[0] - Math.sin(e) * r, m + Math.cos(e) * r, k0]); }
      }
      const L = P.length;
      for (let i = nose ? 0 : 1; i <= nc; i++) { const c = P[nc - i][2]; P.push([...this.profile(q, c, -1), c]); }
      if (q.off > 1e-5) {
        const N = P.map((p, i) => { const l = P[Math.max(0, i - 1)], r = P[Math.min(P.length - 1, i + 1)], dz = r[0] - l[0], dn = r[1] - l[1], h = Math.hypot(dz, dn) || 1; return [dn / h, -dz / h]; });
        const sg = N[2][1] > 0 ? 1 : -1;
        const mid = (P.length - 1) / 2;
        P.forEach((p, i) => {
          const c = p[2], e = smooth(0.72, 1, c), k = q.off * (0.5 + 0.5 * smooth(0, 0.18, c)) * (1 - 0.72 * e) * (i > mid ? this.filletLow : 1);
          p[0] += sg * N[i][0] * k + e * q.off * 0.3; p[1] += sg * N[i][1] * k;
        });
      }
      return { q, s, P: P.map((p) => this.to3(s, p[0], p[1])), L };
    });
    const grid3 = rowsP.map((r) => r.P);
    const full = grid(grid3);
    const nj = grid3[0].length, split = nose ? nc + 3 : nc;
    const half = (j0, j1, side) => {
      const g = emptyGeo(), w = j1 - j0 + 1;
      for (let i = 0; i < grid3.length; i++) for (let j = j0; j <= j1; j++) {
        const k = i * nj + j, p = grid3[i][j];
        g.pos.push(...p); g.nor.push(full.nor[k * 3], full.nor[k * 3 + 1], full.nor[k * 3 + 2]); g.uv.push(...this.uv(p[0], p[1], p[2], side));
      }
      for (let t = 0; t < full.idx.length; t += 3) {
        const T = [full.idx[t], full.idx[t + 1], full.idx[t + 2]];
        if (T.every((k) => k % nj >= j0 && k % nj <= j1)) g.idx.push(...T.map((k) => Math.floor(k / nj) * w + (k % nj) - j0));
      }
      return g;
    };
    const out = [half(0, split, 1), half(split, nj - 1, -1)];
    // Fermeture arrière (bord de fuite ou puits de charnière).
    const rear = grid(rowsP.map((r) => [r.P[nj - 1], r.P[0]]), { center: (i) => mix3(r3(rowsP[i].P), rowsP[i].P[split], 0.5), uv: (i, j, p) => (F(c1, S[i]) < 0.999 ? DARK_UV : this.uv(p[0], p[1], p[2], j ? 1 : -1)) });
    out.push(rear);
    const capAt = (r, dir) => {
      const g = emptyGeo(), n = mul(this.span, dir), H = nj >> 1;
      for (let j = 0; j < H; j++) for (const p of [r.P[j], r.P[nj - 1 - j]]) { g.pos.push(...p); g.nor.push(...n); g.uv.push(...this.uv(p[0], p[1], p[2], 1)); }
      for (let j = 0; j < H - 1; j++) for (const T of [[j * 2, j * 2 + 1, j * 2 + 2], [j * 2 + 1, j * 2 + 3, j * 2 + 2]]) {
        const P = T.map((k) => [g.pos[k * 3], g.pos[k * 3 + 1], g.pos[k * 3 + 2]]);
        if (dot(cross(sub(P[1], P[0]), sub(P[2], P[0])), n) > 0) g.idx.push(...T); else g.idx.push(T[0], T[2], T[1]);
      }
      return g;
    };
    if (capA) out.push(capAt(rowsP[0], -1));
    if (capB && !(this.tip && b > this.s1 - 1e-4)) out.push(capAt(rowsP[rowsP.length - 1], 1));
    return merge(out);
  }
  /**
   * Aile complète avec gouvernes. cuts : [{ a, b, hinge(s)→c | nombre }] triés.
   * → { body, controls:[{ geo, a:[xyz], b:[xyz] }] } (a→b = axe de charnière).
   */
  build(cuts = [], { gap = 0.006, rows = 0.35, minRows = 3 } = {}) {
    const body = [], controls = [];
    const R = (a, b) => Math.max(minRows, Math.round((b - a) / rows));
    let s = this.s0;
    for (const k of cuts) {
      const H = typeof k.hinge === 'function' ? k.hinge : () => k.hinge;
      if (k.a > s + 1e-3) body.push(this.segment(s, k.a, { rows: R(s, k.a), capA: false }));
      const q = this.at((k.a + k.b) / 2), gc = gap / q.ch;
      body.push(this.segment(k.a, k.b, { c1: (t) => H(t) - gc, rows: R(k.a, k.b), capA: false, capB: false }));
      const r = (t) => (naca(H(t)) * this.at(t).th) / this.at(t).ch;
      controls.push({
        geo: this.segment(k.a + gap, k.b - gap, { c0: (t) => H(t) + r(t), rows: R(k.a, k.b), nose: true }),
        a: this.mid(k.a, H(k.a) + r(k.a)), b: this.mid(k.b, H(k.b) + r(k.b)),
      });
      s = k.b;
    }
    if (s < this.s1 - 1e-3) body.push(this.segment(s, this.s1, { rows: R(s, this.s1), capA: cuts.length > 0 }));
    return { body: merge(body), controls };
  }
}
const r3 = (P) => mix3(P[0], P[P.length - 1], 0.5);

/** Plan trapézoïdal : interpolation linéaire par morceaux. pts : [s, le, te, n, t, m?]. */
export function planform(pts) {
  return (s) => {
    let i = 0;
    while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
    const a = pts[i], b = pts[i + 1], t = (s - a[0]) / (b[0] - a[0]), L = (k) => lerp(a[k] || 0, b[k] || 0, t);
    return { le: L(1), te: L(2), n: L(3), t: L(4), m: L(5) };
  };
}

/* ------------------------------------------------- révolutions, tubes, etc. */

function basis(axis) {
  const z = norm(axis), h = Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], x = norm(cross(h, z));
  return [x, cross(z, x), z];
}
/** Révolution : profile [[r, h]…] autour de axis passant par origin. */
export function lathe(profile, { origin = [0, 0, 0], axis = [0, 0, 1], seg = 24, inside = false, scale = [1, 1], uv } = {}) {
  const [x, y, z] = basis(axis);
  const rows = profile.map(([r, h]) => range(0, TAU, seg).map((a) => mad(mad(mad(origin, x, Math.cos(a) * r * scale[0]), y, Math.sin(a) * r * scale[1]), z, h)));
  const g = grid(rows, { closed: true, uv, center: (i) => mad(origin, z, profile[i][1]) });
  // L'orientation par le centre est ambiguë pour les disques : on tranche par l'aire signée du profil.
  let area = 0;
  for (let i = 0; i < profile.length - 1; i++) area += (profile[i + 1][1] - profile[i][1]) * (profile[i][0] + profile[i + 1][0]);
  let out = 0;
  for (let i = 0; i < g.pos.length; i += 3) { const p = [g.pos[i], g.pos[i + 1], g.pos[i + 2]], d = sub(p, origin), r = mad(d, z, -dot(d, z)); out += dot(r, [g.nor[i], g.nor[i + 1], g.nor[i + 2]]); }
  if (Math.abs(area) > 1e-9 && (out < 0) !== inside) flipSides(g);
  return g;
}
/** Tube le long d'une polyligne (déjà lissée), rayons constants ou par point ; flat = aplatissement [a,b]. */
export function tube(path, radius, { seg = 10, caps = true, flat = [1, 1], side = null } = {}) {
  const rows = [];
  let x = null;
  path.forEach((p, i) => {
    const t = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(0, i - 1)]));
    if (!x) x = side ? norm(side) : basis(t)[0];
    x = norm(mad(x, t, -dot(x, t)));
    const y = cross(t, x), r = Array.isArray(radius) ? radius[i] : radius;
    rows.push(range(0, TAU, seg).map((a) => mad(mad(p, x, Math.cos(a) * r * flat[0]), y, Math.sin(a) * r * flat[1])));
  });
  const g = grid(rows, { closed: true });
  if (caps) {
    const L = path.length - 1;
    append(g, fan(rows[0].slice(0, -1), norm(sub(path[0], path[1]))));
    append(g, fan(rows[L].slice(0, -1), norm(sub(path[L], path[L - 1]))));
  }
  return g;
}
/** Courbe Catmull-Rom échantillonnée. */
export function curve(pts, n = 6) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/** Solide superellipsoïdal (coussins, casque, boîtiers adoucis) : n=2 ellipsoïde, n→8 bloc arrondi. */
export function blob(c, r, { n = 2, m = n, seg = 14, rings = 8, rot = null } = {}) {
  const e = (v, k) => Math.sign(v) * Math.abs(v) ** (2 / k), rows = [];
  for (let i = 0; i <= rings; i++) {
    const v = -PI2 + (Math.PI * i) / rings;
    rows.push(range(0, TAU, seg).map((a) => [r[0] * e(Math.cos(v), m) * e(Math.cos(a), n), r[1] * e(Math.sin(v), m), r[2] * e(Math.cos(v), m) * e(Math.sin(a), n)]));
  }
  const g = grid(rows, { closed: true, center: () => [0, 0, 0] });
  return transform(g, { m: rot, t: c });
}
/** Pavé à arêtes vives (pièces mécaniques cachées, panneaux). */
export function box(c, h, rot = null) {
  const g = emptyGeo();
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const n = [0, 0, 0]; n[ax] = s;
    const u = (ax + 1) % 3, v = (ax + 2) % 3, k = g.pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0]; p[ax] = s * h[ax]; p[u] = a * h[u]; p[v] = b * h[v]; g.pos.push(...p); g.nor.push(...n); g.uv.push(0, 0); }
    if (s > 0) g.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); else g.idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  return transform(g, { m: rot, t: c });
}
/** Quadrilatère a,b,c,d (sens direct vu de face), UV 0..1. */
export function quad(a, b, c, d) {
  const n = norm(cross(sub(b, a), sub(d, a)));
  return { pos: [...a, ...b, ...c, ...d], nor: [...n, ...n, ...n, ...n], uv: [0, 0, 1, 0, 1, 1, 0, 1], idx: [0, 1, 2, 0, 2, 3] };
}
