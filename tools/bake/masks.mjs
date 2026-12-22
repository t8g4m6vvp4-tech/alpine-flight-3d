/** Masques de matériaux, occlusion ambiante et amplitude du micro-relief. Sorties 0..255. */
import { clamp, lerp, smooth, makeNoise, fbm, blur } from './util.mjs';
import { RES as N, CELL, HALF } from './layout.mjs';
import { px, pz, local } from './field.mjs';
import { rectDist } from './sites.mjs';
const a1 = makeNoise(401), a2 = makeNoise(409), a3 = makeNoise(419);
export const SNOW_LINE = 2350, TREE_LINE = 1900;

/** Occlusion : horizon moyen sur 12 directions (grille 1024²). */
export function ambientOcclusion(h, stride = 2) {
  const M = N / stride, d = CELL * stride, H = new Float32Array(M * M), o = new Uint8Array(M * M);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) H[y * M + x] = h[y * stride * N + x * stride];
  const ST = [1, 2, 3, 5, 8, 13, 21, 34], dirs = Array.from({ length: 12 }, (_, k) => [Math.cos((k * Math.PI) / 6 + 0.2), Math.sin((k * Math.PI) / 6 + 0.2)]);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    let s = 0; const e = H[y * M + x];
    for (const [dx, dy] of dirs) { let t = 0; for (const k of ST) { const X = clamp(Math.round(x + dx * k), 0, M - 1), Y = clamp(Math.round(y + dy * k), 0, M - 1), v = (H[Y * M + X] - e) / (k * d); if (v > t) t = v; } s += 1 - t / Math.sqrt(1 + t * t); }
    o[y * M + x] = Math.round(255 * clamp(s / 12));
  }
  return o;
}

export function buildMasks(h, c) {
  const { lakeId, riverDist, roadDist, scree, canyonMask, flats, towns, runways, floor, area } = c, n = N * N;
  const A = () => new Uint8Array(n), m = { forest: A(), snow: A(), rock: A(), field: A(), urban: A(), scree: A(), shore: A(), amp: A() };
  const far = blur(h, N, 7, 2), lakeB = blur(Float32Array.from(lakeId, (v) => (v ? 1 : 0)), N, 1, 2);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const X = -HALF + x * CELL, Z = -HALF + y * CELL, H = h[i], xl = x ? i - 1 : i, xr = x < N - 1 ? i + 1 : i, yu = y ? i - N : i, yd = y < N - 1 ? i + N : i;
    const gx = (h[xr] - h[xl]) / (2 * CELL), gz = (h[yd] - h[yu]) / (2 * CELL), s = Math.hypot(gx, gz), conc = clamp((far[i] - H) / 40, -1, 1), north = s > 0.05 ? gz / Math.max(0.3, s) : 0;
    const b = fbm(a1, X / 900, Z / 900, 4), f = a2(X / 95, Z / 95), g = a3(X / 260, Z / 260);
    let flat = 1e9, axis = 0; for (const r of flats) { const [d] = rectDist(r, X, Z); if (d < flat) flat = d; }
    for (const r of runways) { const [u, v] = local(X, Z, r.x, r.z, r.heading), e = Math.abs(u) - r.length / 2; if (e > -50 && e < 1100 && Math.abs(v) < 90 + e * 0.09) axis = Math.max(axis, 1 - smooth(500, 1100, e)); }
    let town = 0; for (const t of towns) { const d = Math.hypot(X - t.x, Z - t.z) / t.radius; if (d < 1.5) town = Math.max(town, 1 - smooth(0.72, 1.08, d * (1 + 0.28 * g + 0.12 * f))); }
    const river = riverDist[i], road = roadDist[i], lake = lakeB[i];
    // neige : altitude, exposition, pente, creux
    const sl = SNOW_LINE + 190 * b - 230 * north + 90 * f - 260 * conc, snow = smooth(sl - 90, sl + 260, H) * (1 - smooth(1.0 + 0.35 * smooth(2700, 3500, H), 1.75 + 0.5 * smooth(2700, 3500, H), s + 0.12 * f)) ;
    // roche
    const hard = 0.3 * (1 - smooth(1600, 2300, H)); let rock = smooth(0.8 + hard, 1.15 + hard, s + 0.16 * f + 0.1 * g); rock = Math.max(rock, smooth(2150, 2650, H + 150 * b) * smooth(0.28, 0.75, s + 0.15 * f), canyonMask[i] * smooth(0.6, 1.1, s));
    let sc = clamp(scree[i] / 3.2) * smooth(1250, 1900, H) * smooth(0.35, 0.6, s) + smooth(2150, 2500, H + 120 * f) * 0.75 * (1 - snow); sc = clamp(sc) * (1 - rock);
    const fl = 1 - smooth(0.85, 1.12, floor.ratio[i]), low = 1 - smooth(1000, 1350, H + 100 * b), gentle = 1 - smooth(0.1, 0.24, s);
    let field = fl * low * gentle + (1 - fl) * low * gentle * smooth(0.05, 0.3, b); field *= (1 - canyonMask[i]) * smooth(-0.45, -0.2, g + 0.3 * b);
    // forêt
    const tl = TREE_LINE + 150 * b + 70 * f - 60 * north;
    let forest = (1 - smooth(tl - 130, tl + 90, H)) * (1 - smooth(1.05, 1.42, s + 0.12 * f)) * smooth(0.14, 0.3, s + 0.45 * b + 0.12 * f + (H > 1400 ? -0.04 : 0));
    forest *= 1 - smooth(0.35, 0.62, a3(X / 420 + 9, Z / 420) + 0.5 * a2(X / 170, Z / 170) + (H > 1300 ? 0.12 : 0)); // clairières et alpages
    const grove = smooth(0.42, 0.6, a2(X / 330 + 5, Z / 330) + 0.4 * f) * 0.95, rip = (1 - smooth(20, 75, river)) * smooth(-0.25, 0.1, g) * 0.85;
    forest = Math.max(forest * (1 - 0.92 * field), fl * grove, H < 1500 && s < 0.5 ? rip : 0);
    if (area) forest *= 1 - 0.8 * smooth(0.25, 1.2, area[i]) * smooth(0.45, 0.7, s); // couloirs d'avalanche
    const open = smooth(0, 45, flat) * (1 - axis) * (1 - 0.94 * town) * smooth(4, 13, road) * smooth(8, 20, river) * (1 - smooth(0.02, 0.2, lake)) * (1 - 0.85 * rock) * (1 - sc) * (1 - snow);
    forest = clamp(forest * open); field = clamp(field * (1 - town) * smooth(0, 30, flat) * smooth(4, 24, river) * (1 - smooth(0, 0.25, lake)) * (1 - forest)); 
    const shore = Math.max(1 - smooth(2, 26, river + 6 * f), smooth(0.12, 0.5, lake) * 0.9) * (1 - 0.5 * rock);
    const calm = smooth(0, 140, flat) * (1 - 0.95 * town) * smooth(10, 42, road) * smooth(18, 70, river) * (1 - smooth(0, 0.1, lake));
    const amp = calm * lerp(0.05 + 0.2 * smooth(0.05, 0.3, s) + 0.35 * forest, 1, Math.max(rock, 0.45 * sc)) * (1 - 0.6 * snow * (1 - rock)) * (0.75 + 0.35 * g);
    m.forest[i] = forest * 255; m.snow[i] = snow * 255; m.rock[i] = clamp(rock * smooth(0, 60, flat)) * 255; m.field[i] = field * 255; m.urban[i] = town * 255; m.scree[i] = sc * 255; m.shore[i] = clamp(shore) * 255; m.amp[i] = clamp(amp) * 255;
  }
  return m;
}
