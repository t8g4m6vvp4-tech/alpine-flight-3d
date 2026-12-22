import { TAU, add, sub, mul, mad, norm, cross, lerp, smooth, range, spline, uniqueSorted, grid, fan, merge, mirrorX, lathe, tube, curve, blob, box, transform, rotation, Hull, quad } from './geom.js';

const PI2 = Math.PI / 2;

/** Verrière bombée posée sur l'ouverture `cut` d'une coque ; se raccorde exactement à ses quatre bords. */
export class Canopy {
  /** tops : [[z, yHaut]…] ; n : exposant de section ; blend : longueurs de raccord avant/arrière. */
  constructor(hull, cut, tops, { n = 2.3, blend = [0.3, 0.3], bulge = 0 } = {}) {
    Object.assign(this, { hull, cut, n, blend, bulge });
    const { z0, z1 } = cut;
    this.top = spline([[z0, hull.sec(z0).top], ...tops, [z1, hull.sec(z1).top]]);
  }
  point(z, u, off = 0) {
    const { hull, cut } = this;
    if (off) {
      const e = 0.004, p = this.point(z, u), a = sub(this.point(Math.min(z + e, cut.z1), u), this.point(Math.max(z - e, cut.z0), u)), b = sub(this.point(z, Math.min(1, u + e)), this.point(z, Math.max(0, u - e)));
      return mad(p, norm(cross(b, a)), off);
    }
    const base = hull.point(z, lerp(cut.p0, cut.p1, u)), S = hull.point(z, cut.p0), H = Math.max(0.001, this.top(z)[0] - S[1]);
    const a = u * Math.PI, c = Math.cos(a), s = Math.sin(a), r = Math.pow(Math.abs(c) ** this.n + s ** this.n, -1 / this.n);
    const x = S[0] * c * r * (1 + this.bulge * s * (1 - s) * 4 * smooth(cut.z0, cut.z0 + 0.5, z)), y = S[1] + H * s * r;
    const w = smooth(cut.z0, cut.z0 + this.blend[0], z) * (1 - smooth(cut.z1 - this.blend[1], cut.z1, z));
    return [lerp(base[0], x, w), lerp(base[1], y, w), z];
  }
  /** Demi-largeur intérieure disponible à (z, y), coque ou verrière. */
  halfWidth(z, y) {
    const { hull, cut } = this;
    if (z <= cut.z0 || y <= hull.point(z, cut.p0)[1]) return hull.point(z, hull.phiAt(z, y))[0];
    let a = 0, b = 0.5;
    for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (this.point(z, m)[1] < y) a = m; else b = m; }
    return a > 0.499 ? 0 : this.point(z, a)[0];
  }
  zs(a = this.cut.z0, b = this.cut.z1) { return uniqueSorted([a, ...this.hull.zs().filter((z) => z > a && z < b), ...range(a, b, 14), b], 0.012); }
  mesh(uv, a, b, { off = 0, n = 24 } = {}) {
    const Z = this.zs(a, b), U = range(0, 1, n);
    return grid(Z.map((z) => U.map((u) => this.point(z, u, off))), { uv: uv && ((i, j) => uv(Z[i], lerp(this.cut.p0, this.cut.p1, U[j]))) });
  }
  /** Montant épais le long de points (z,u). */
  frame(path, w, uv, h = 0.012) {
    const rows = path.map(([z, u], i) => {
      const p = this.point(z, u), a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
      const t = norm(sub(this.point(b[0], b[1]), this.point(a[0], a[1]))), n = norm(sub(this.point(z, Math.min(Math.max(u, 0.002), 0.998), 0.02), this.point(z, Math.min(Math.max(u, 0.002), 0.998)))), s = norm(cross(t, n));
      return [[-0.5, 0], [-0.42, 1], [0.42, 1], [0.5, 0], [0.42, -1.6], [-0.42, -1.6], [-0.5, 0]].map(([x, y]) => mad(mad(p, s, x * w), n, y * h));
    });
    return grid(rows, { closed: true, uv: uv && ((i) => uv(path[i][0], lerp(this.cut.p0, this.cut.p1, path[i][1]))) });
  }
  /** Arceau transversal incliné (lean : décalage z du sommet). */
  arch(z, w, uv, { lean = 0, h, n = 28 } = {}) { return this.frame(range(0, 1, n).map((u) => [z + lean * Math.sin(u * Math.PI), u]), w, uv, h); }
  rail(u, a, b, w, uv, h) { return this.frame(range(a, b, 20).map((z) => [z, u]), w, uv, h); }
}

/** Cuve d'habitacle : parois intérieures, plancher, cloisons. */
export function tub(hull, cut, floorY, { inset = 0.035, back = true } = {}) {
  const Z = uniqueSorted([cut.z0 + 0.004, ...hull.zs().filter((z) => z > cut.z0 && z < cut.z1), cut.z1 - 0.004]);
  const P = range(cut.p1, cut.p0 + TAU, 26);
  const inn = (z, p) => { const s = hull.sec(z), q = hull.point(z, p), k = 1 - inset / s.w; return [s.xc + (q[0] - s.xc) * k, Math.max(q[1], floorY), z]; };
  const wall = grid(Z.map((z) => P.map((p) => inn(z, p))), { invert: true, center: (i) => [hull.sec(Z[i]).xc, Math.max(hull.sec(Z[i]).yc, floorY + 0.1), Z[i]] });
  const ring = (z) => hull.phis().slice(0, -1).map((p) => { const q = hull.point(z, p), s = hull.sec(z); return [s.xc + (q[0] - s.xc) * 0.985, s.yc + (q[1] - s.yc) * 0.985, z]; });
  const parts = [wall, fan(ring(cut.z0 + 0.006), [0, 0, 1])];
  if (back) parts.push(fan(ring(cut.z1 - 0.006), [0, 0, -1]));
  return merge(parts);
}
/** Jonc de bordure du cockpit. */
export function sill(hull, cut, r = 0.014) {
  const side = (p) => tube(range(cut.z0 + 0.01, cut.z1 - 0.01, 22).map((z) => hull.point(z, p)), r, { seg: 6, caps: false });
  return merge(side(cut.p0), side(cut.p1));
}

/** Pneu + jante, axe X, centré en c. */
export function wheel(kit, part, c, r, w, { hub = 'steel' } = {}) {
  const h = w / 2, o = { origin: c, axis: [1, 0, 0], seg: 24 };
  part.add('detail:rubber', lathe([[r * 0.56, -h * 0.72], [r * 0.64, -h * 0.95], [r * 0.8, -h], [r * 0.93, -h * 0.8], [r * 0.985, -h * 0.45], [r, 0], [r * 0.985, h * 0.45], [r * 0.93, h * 0.8], [r * 0.8, h], [r * 0.64, h * 0.95], [r * 0.56, h * 0.72]], o));
  for (const s of [-1, 1]) {
    part.add(`detail:${hub}`, lathe([[r * 0.57, s * h * 0.72], [r * 0.5, s * h * 0.5], [r * 0.3, s * h * 0.42], [r * 0.22, s * h * 0.75], [r * 0.12, s * h * 0.85], [0.0001, s * h * 0.85]], { ...o, seg: 16 }));
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU, p = add(c, [s * h * 0.46, Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4]); part.add('detail:black', lathe([[r * 0.065, 0], [0.0001, 0.003]], { origin: p, axis: [s, 0, 0], seg: 8 })); }
  }
}

/** Carénage de roue en goutte. y = axe de roue. */
export function wheelPant(c, r, w, { front = 1.35, back = 2.5, up = 1.15, down = 0.62 } = {}) {
  const [x, y, z] = c, k = (q, a, b, d) => [z + q * r, w * a, y + r * up * b, y - r * down * d, y, 2.3, 2.6, x];
  return new Hull([
    k(-front, 0.02, 0.02, 0.03), k(-front + 0.05, 0.24, 0.22, 0.3), k(-front + 0.22, 0.52, 0.5, 0.62), k(-front + 0.6, 0.84, 0.84, 0.9), k(-0.25, 1, 1, 1), k(0.35, 0.98, 0.99, 0.98), k(1.1, 0.74, 0.78, 0.7), k(1.8, 0.4, 0.48, 0.32), k(back - 0.12, 0.09, 0.16, 0.03), k(back, 0.01, 0.1, -0.06),
  ], { perSeg: 2, cols: 22 }).mesh((a, b) => [a, b]);
}

/** Pale vrillée ; hub/rayon, corde max, pas géométrique (m). */
export function blade(R, r0, chord, pitch, { tip = 0.09, shape = 'paddle' } = {}) {
  const rows = [], n = 22, P = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = lerp(r0, R, t), root = smooth(0, 0.3, t);
    const plan = shape === 'scimitar' ? 0.75 + 0.25 * Math.sin(t * 2.6) : 1 - 0.35 * t;
    const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 1 + tip) / tip) ** 2));
    const c = Math.max(0.0004, lerp(0.055, chord * plan, root) * end), th = lerp(0.055, c * lerp(0.16, 0.07, t), root);
    const b = Math.atan2(pitch, TAU * r) * lerp(0.85, 1, root), cv = [-Math.cos(b), 0, Math.sin(b)], nv = [-Math.sin(b), 0, -Math.cos(b)];
    const sweep = shape === 'scimitar' ? 0.05 * Math.sin(t * 3.1) - 0.05 * t * t : 0;
    rows.push(range(0, TAU, P).map((a) => { const q = Math.cos(a), u = c * (q * 0.5 - 0.08 + sweep / c), s = Math.sin(a), v = th * 0.5 * s * (s > 0 ? 1.25 : 0.7) * (1 - 0.35 * q * root); return add([0, r, 0], add(mul(cv, u), mul(nv, v))); }));
  }
  return grid(rows, { closed: true });
}

/** Hélice complète + cône. mats de pointe et de cône paramétrables. */
export function propeller(part, blades3d, z, y, R, blades, { chord = 0.16, pitch = 1.4, cone = 0.17, coneL = 0.35, coneTint = 'whitePaint', tipTint = 'yellowPaint', bladeTint = 'black', shape } = {}) {
  const c = [0, y, z];
  const b0 = blade(R, 0.06, chord, pitch, { shape });
  const cut = R * 0.9;
  for (let k = 0; k < blades; k++) {
    const m = rotation([0, 0, 1], (k / blades) * TAU), g = { pos: b0.pos.slice(), nor: b0.nor.slice(), uv: b0.uv.slice(), idx: [] }, tipG = { ...g, pos: g.pos.slice(), nor: g.nor.slice(), uv: g.uv.slice(), idx: [] };
    for (let i = 0; i < b0.idx.length; i += 3) { const T = b0.idx.slice(i, i + 3); (T.every((q) => b0.pos[q * 3 + 1] > cut) ? tipG : g).idx.push(...T); }
    blades3d.add(`detail:${bladeTint}`, transform(g, { m, t: c })); blades3d.add(`detail:${tipTint}`, transform(tipG, { m, t: c }));
  }
  const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push([Math.max(1e-4, cone * Math.sqrt(1 - (1 - t) ** 1.9)), -coneL + t * (coneL + 0.03)]); }
  part.add(`detail:${coneTint}`, lathe(prof, { origin: [0, y, z + 0.09], seg: 28 }));
  part.add('detail:darkMetal', lathe([[cone * 0.985, 0], [cone * 0.6, 0.02], [0.0001, 0.02]], { origin: [0, y, z + 0.12], seg: 24 }));
}

/** Entrée d'air ou bouche : lèvre arrondie elliptique + fond noir en cuvette. dir = sens de l'ouverture. */
export function inlet(part, c, a, b, dir, { lip = 0.02, depth = 0.04, uv, tintName = 'whitePaint', back = 0.05, sides = 28 } = {}) {
  const ax = norm(dir), k = [a, b];
  const ring = (d, h) => ({ d, h });
  const rows = [ring(lip * 1.2, -back), ring(lip, 0), ring(lip * 0.7, lip * 0.6), ring(0, lip * 0.8), ring(-lip * 0.6, lip * 0.4), ring(-lip * 0.75, -depth * 0.5)].map(({ d, h }) => ellipse(c, ax, k[0] + d, k[1] + d, h, sides));
  const lipG = grid(rows, { closed: true, center: (i) => mad(c, ax, [-back, 0, 0, 0, -lip, -depth][i]) });
  orient(lipG, c, ax);
  if (uv) { for (let i = 0, j = 0; i < lipG.pos.length; i += 3, j += 2) { const q = uv(lipG.pos[i], lipG.pos[i + 1], lipG.pos[i + 2]); lipG.uv[j] = q[0]; lipG.uv[j + 1] = q[1]; } part.add('paint', lipG); } else part.add(`detail:${tintName}`, lipG);
  part.add('detail:void', fan(ellipse(c, ax, a - lip * 0.6, b - lip * 0.6, -depth * 0.4, sides).slice(0, -1), ax));
}
function ellipse(c, ax, a, b, h, n) {
  const up = Math.abs(ax[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0], x = norm(cross(up, ax)), y = cross(ax, x), o = mad(c, ax, h);
  return range(0, TAU, n).map((t) => mad(mad(o, x, Math.cos(t) * a), y, Math.sin(t) * b));
}
function orient(g, c, ax) {
  // La couronne avant doit regarder vers ax.
  let s = 0;
  for (let i = 0; i < g.pos.length; i += 3) { const d = (g.pos[i] - c[0]) * ax[0] + (g.pos[i + 1] - c[1]) * ax[1] + (g.pos[i + 2] - c[2]) * ax[2]; if (d > 0.008) s += g.nor[i] * ax[0] + g.nor[i + 1] * ax[1] + g.nor[i + 2] * ax[2]; }
  if (s < 0) { for (let i = 0; i < g.nor.length; i++) g.nor[i] = -g.nor[i]; for (let i = 0; i < g.idx.length; i += 3) { const t = g.idx[i]; g.idx[i] = g.idx[i + 1]; g.idx[i + 1] = t; } }
}

/** Pilote assis casqué. e = œil ; hand = main droite (manche), thr = main gauche. */
export function pilot(body, head, e, { suit = 'suitBlue', helmet = 'helmetWhite', stripe = 'redPaint', mask = false, hand, thr, foot = [0.13, -0.92, -0.62], stripes = true, elbow = 0.07 } = {}) {
  const P = (x, y, z) => [e[0] + x, e[1] + y, e[2] + z], S = `detail:${suit}`;
  body.add(S, blob(P(0, -0.42, 0.15), [0.195, 0.2, 0.125], { n: 2.5 }), blob(P(0, -0.62, 0.17), [0.175, 0.17, 0.125], { n: 2.4 }), blob(P(0, -0.275, 0.13), [0.24, 0.078, 0.098], { n: 2.1 }));
  body.add('detail:skin', tube([P(0, -0.25, 0.11), P(0, -0.12, 0.09)], 0.055));
  body.add(S, lathe([[0.075, -0.02], [0.08, 0.015], [0.065, 0.03]], { origin: P(0, -0.2, 0.105), axis: [0, 1, 0], seg: 16 }));
  const arm = (s, h) => {
    const sh = P(s * 0.2, -0.25, 0.13), el = [lerp(sh[0], h[0], 0.45) + s * elbow, Math.min(sh[1] - 0.24, h[1] + 0.02), lerp(sh[2], h[2], 0.38)], w = mix(el, h, 0.88);
    body.add(S, tube(curve([sh, mix(sh, el, 0.5), el, mix(el, w, 0.5), w], 4), [0.03, 0.058, 0.064, 0.062, 0.06, 0.058, 0.056, 0.055, 0.053, 0.052, 0.05, 0.048, 0.045, 0.043, 0.041, 0.04, 0.038], { seg: 10 }));
    body.add('detail:glove', blob(h, [0.042, 0.05, 0.055], { n: 2.6, seg: 10, rings: 7 }));
  };
  arm(1, hand || P(0.05, -0.52, -0.27)); arm(-1, thr || P(-0.24, -0.5, -0.25));
  for (const s of [-1, 1]) {
    const kn = P(s * 0.15, foot[1] * 0.68, lerp(0.05, foot[2], 0.55));
    body.add(S, tube(curve([P(s * 0.09, -0.7, 0.13), mix(P(s * 0.09, -0.7, 0.13), kn, 0.55), kn, mix(kn, P(s * foot[0], foot[1], foot[2]), 0.5), P(s * foot[0], foot[1] + 0.05, foot[2] + 0.03)], 4), [0.09, 0.09, 0.088, 0.085, 0.082, 0.08, 0.077, 0.075, 0.074, 0.07, 0.066, 0.062, 0.06, 0.056, 0.053, 0.05, 0.05], { seg: 10 }));
    body.add('detail:black', blob(P(s * foot[0], foot[1] + 0.01, foot[2] - 0.05), [0.045, 0.045, 0.12], { n: 2.8, seg: 10, rings: 7 }));
    body.add('detail:redPaint', tube(curve([P(s * 0.1, -0.2, 0.2), P(s * 0.105, -0.25, 0.05), P(s * 0.09, -0.42, 0.008), P(s * 0.03, -0.62, 0.03)], 4), 0.02, { seg: 6, flat: [1, 0.35], side: [1, 0, 0] }));
  }
  const H = P(0, 0.02, 0.09), at = (x, y, z) => add(H, [x, y, z]);
  head.add(`detail:${helmet}`, blob(at(0, 0.03, 0.02), [0.128, 0.142, 0.155], { n: 2.15, seg: 22, rings: 13 }), blob(at(0, -0.045, 0.055), [0.118, 0.085, 0.112], { n: 2.3, seg: 18, rings: 8 }));
  head.add('detail:visor', blob(at(0, 0.012, -0.012), [0.123, 0.068, 0.14], { n: 2.3, seg: 20, rings: 9 }));
  head.add(`detail:${helmet}`, blob(at(0, 0.075, -0.012), [0.129, 0.04, 0.143], { n: 2.2, seg: 20, rings: 8 }));
  if (stripes) head.add(`detail:${stripe}`, tube(range(-0.55, 1.35, 14).map((a) => at(0, 0.03 + Math.cos(a) * 0.1425, 0.02 + Math.sin(a) * 0.1555)), 0.022, { seg: 6, flat: [1, 0.2], side: [1, 0, 0] }));
  head.add('detail:skin', blob(at(0, -0.075, -0.045), [0.07, 0.065, 0.075], { seg: 14 }));
  if (mask) {
    head.add('detail:black', blob(at(0, -0.075, -0.085), [0.062, 0.062, 0.062], { n: 2.6, seg: 14 }), lathe([[0.024, 0], [0.024, 0.035], [0.0001, 0.035]], { origin: at(0, -0.095, -0.135), axis: [0, -0.4, -1], seg: 12 }));
    head.add('detail:interiorLight', tube(curve([at(0, -0.12, -0.14), at(-0.05, -0.22, -0.13), at(-0.12, -0.33, -0.03), at(-0.17, -0.42, 0.03)], 5), 0.017, { seg: 8 }));
  } else head.add('detail:black', tube(curve([at(0.11, -0.05, -0.02), at(0.09, -0.09, -0.1), at(0.02, -0.095, -0.125)], 4), 0.006, { seg: 6 }));
  for (const s of [-1, 1]) head.add('detail:black', blob(at(s * 0.12, -0.02, 0.03), [0.025, 0.05, 0.042], { n: 2.8, seg: 12, rings: 6 }));
}
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Siège baquet : assise en (x, y, z arrière). */
export function seat(part, [x, y, z], { w = 0.24, h = 0.62, tintName = 'leather', shell = 'interior', head = true, recline = 0.18 } = {}) {
  const T = `detail:${tintName}`, m = rotation([1, 0, 0], recline);
  part.add(T, blob([x, y - 0.045, z - 0.23], [w, 0.065, 0.26], { n: 4, m: 3, seg: 16, rings: 8 }), blob([x, y + h * 0.48, z + 0.06], [w * 0.95, h * 0.5, 0.06], { n: 4, m: 4, seg: 16, rings: 8, rot: m }));
  part.add(`detail:${shell}`, blob([x, y + h * 0.46, z + 0.105], [w * 1.02, h * 0.54, 0.05], { n: 4, m: 5, seg: 14, rings: 8, rot: m }), blob([x, y - 0.12, z - 0.2], [w * 0.9, 0.05, 0.27], { n: 5, seg: 12, rings: 6 }));
  for (const s of [-1, 1]) part.add(T, blob([x + s * w * 0.92, y + 0.0, z - 0.22], [0.04, 0.06, 0.23], { n: 3, seg: 10, rings: 7 }), blob([x + s * w * 0.86, y + h * 0.45, z + 0.03], [0.04, h * 0.42, 0.065], { n: 3, seg: 10, rings: 7, rot: m }));
  if (head) part.add(T, blob([x, y + h * 1.12, z + 0.17], [w * 0.55, 0.09, 0.045], { n: 3.5, seg: 16, rot: m }));
}

/** Manche à balai articulé. */
export function stick(part, base, top, { grip = 'black' } = {}) {
  part.add('detail:steel', tube([base, mix(base, top, 0.4), mix(base, top, 0.72)], 0.011, { seg: 8 }));
  part.add(`detail:${grip}`, tube(curve([mix(base, top, 0.68), mix(base, top, 0.85), top], 4), [0.015, 0.018, 0.02, 0.02, 0.018, 0.017, 0.019, 0.022, 0.02], { seg: 10 }), lathe([[0.03, 0], [0.026, 0.02], [0.013, 0.05]], { origin: base, axis: [0, 1, 0], seg: 12 }));
  part.add('detail:redPaint', blob(mad(top, [0, 1, 0], 0.012), [0.007, 0.006, 0.007], { seg: 8, rings: 5 }));
}

/** Planche de bord : panneau texturé + casquette galbée. */
export function dashboard(kit, body, canopy, { x = 0, z, w, y0, y1, zFront, yFront, hood = 0.06, tilt = 0.06, arch = 0.03 }) {
  const lim = (zz, yy) => Math.max(0.04, canopy.halfWidth(zz, yy) - 0.03), wMax = w, wFront = Math.min(wMax, lim(zFront, yFront));
  w = Math.min(w, lim(z, y1 + 0.012), lim(z - tilt, y0));
  const yt = y1 - 0.03, H = Math.hypot(yt - y0, tilt), ang = Math.atan2(tilt, yt - y0);
  body.add('panel', quad([x - w, y0, z - tilt], [x + w, y0, z - tilt], [x + w, yt, z], [x - w, yt, z]));
  body.add('detail:black', transform(box([0, 0, 0], [w + 0.01, H / 2 + 0.008, 0.012]), { m: rotation([1, 0, 0], ang), t: [x, (y0 + yt) / 2 + 0.016 * Math.sin(ang), z - tilt / 2 - 0.016 * Math.cos(ang)] }));
  const n = 18, rows = [];
  const line = (zz, yy, ww, ar) => range(-1, 1, n).map((u) => [x * (zz === zFront ? 0.4 : 1) + u * ww, yy + ar * (1 - u * u) - 0.012 * Math.abs(u) ** 4, zz]);
  for (const t of range(0, 1, 6)) rows.push(line(lerp(zFront, z + hood, t), lerp(yFront, y1 + 0.012, smooth(0, 1, t)), Math.min(lerp(wFront, w + 0.03, t), lim(lerp(zFront, z + hood, t), lerp(yFront, y1 + 0.012, smooth(0, 1, t)))), lerp(arch * 1.6, arch, t)));
  rows.push(line(z + hood + 0.012, y1 + 0.002, w + 0.03, arch), line(z + hood + 0.004, y1 - 0.008, w + 0.026, arch), line(z - 0.005, y1 - 0.006, w + 0.02, arch));
  body.add('detail:interior', grid(rows, { center: (i) => [x, y1 - 0.012 - (i < 7 ? 1 : 0) * 0.4, i < 7 ? rows[i][0][2] : z + hood * 0.4] }));
}

/** Feu profilé (lentille). */
export const lens = (c, r, stretch = 1.6) => blob(c, [r * 0.75, r * 0.75, r * stretch], { seg: 10, rings: 8 });
/** Antenne lame profilée. */
export function bladeAntenna([x, y, z], h, l, down = false) {
  const s = down ? -1 : 1;
  return grid([0, 0.5, 0.92, 1].map((t) => range(0, TAU, 10).map((a) => [x + Math.sin(a) * 0.009 * (1 - t * 0.6), y + s * h * t, z + t * h * 0.55 + (Math.cos(a) * 0.5 * l) * (1 - t * 0.45)])), { closed: true });
}
export const both = (g, uv) => merge(g, mirrorX(g, uv));
