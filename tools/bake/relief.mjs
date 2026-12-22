/** Relief : tectonique → érosion fluviale multi-résolution → modelé glaciaire → ravinement → éboulis. */
import { clamp, lerp, smooth, makeNoise, fbm, ridged, bicubic, bilinear, upsample2, blur, densify, resample, rng } from './util.mjs';
import { fluvial } from './fluvial.mjs';
import { SIZE, RES, CELL, HALF, OUT_RES, OUT_CELL, OUT_HALF, VALLEYS, MASSIFS, PLATEAUX, CANYONS } from './layout.mjs';

const nW = makeNoise(11), nA = makeNoise(23), nB = makeNoise(37), nK = makeNoise(41), nS = makeNoise(59), nT = makeNoise(73);
const grid = (N, dx, half, fn) => { const g = new Float32Array(N * N); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) g[i] = fn(-half + x * dx, -half + y * dx); return g; };

/** Altitude sommitale visée. */
function envelope(x, z) {
  const wx = x + 1500 * fbm(nW, x / 9000, z / 9000, 3), wz = z + 1500 * fbm(nW, x / 9000 + 50, z / 9000 - 20, 3);
  let e = 0, w = 0.02;
  e = w * 1900;
  for (const [mx, mz, H0, R] of MASSIFS) { const H = H0 < 3400 ? H0 * lerp(0.7, 1, smooth(2200, 3500, H0)) : H0; const dx = wx - mx * 1000, dz = wz - mz * 1000, r = R * 1000, k = Math.exp(-(dx * dx + dz * dz) / (r * r)); e += k * H; w += k; }
  return (e / w) * (0.86 + 0.3 * ridged(nA, x / 7000, z / 7000, 3));
}

/** Fonds de vallée : hauteur imposée et masque. */
function valleyFloor(N, dx, half) {
  const h = new Float32Array(N * N).fill(1e9), ratio = new Float32Array(N * N).fill(1e9);
  for (const v of VALLEYS) {
    const P = densify(v.pts, Math.max(120, dx));
    for (let i = 0; i + 1 < P.length; i++) {
      const [ax, az, ay, aw] = P[i], [bx, bz, by, bw] = P[i + 1], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez, R = Math.max(aw, bw) * 3 + 900;
      const x0 = clamp(Math.floor((Math.min(ax, bx) - R + half) / dx), 0, N), x1 = clamp(Math.ceil((Math.max(ax, bx) + R + half) / dx), 0, N - 1);
      const z0 = clamp(Math.floor((Math.min(az, bz) - R + half) / dx), 0, N), z1 = clamp(Math.ceil((Math.max(az, bz) + R + half) / dx), 0, N - 1);
      for (let y = z0; y <= z1; y++) for (let x = x0; x <= x1; x++) {
        const X = -half + x * dx, Z = -half + y * dx, k = y * N + x;
        const t = clamp(((X - ax) * ex + (Z - az) * ez) / L2), d = Math.hypot(ax + ex * t - X, az + ez * t - Z), w = lerp(aw, bw, t);
        const r = d / w; if (r < ratio[k]) { ratio[k] = r; h[k] = lerp(ay, by, t); }
      }
    }
  }
  const fixed = new Uint8Array(N * N);
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    if (ratio[k] > 3) continue;
    const X = -half + x * dx, Z = -half + y * dx;
    const wob = 1.05 + 0.75 * nB(X / 3900 + 8, Z / 3900) + 0.5 * fbm(nB, X / 1500, Z / 1500, 3) + 0.2 * nB(X / 380, Z / 380);
    ratio[k] /= clamp(wob, 0.5, 1.75); if (ratio[k] < 1) fixed[k] = 1;
  }
  return { h, ratio, fixed };
}

function params(N, dx, half, env) {
  const n = N * N, uplift = new Float32Array(n), K = new Float32Array(n), Sc = new Float32Array(n);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const X = -half + x * dx, Z = -half + y * dx;
    uplift[i] = env[i] * 0.0105 * (1 + 0.5 * fbm(nA, X / 2600 + 9, Z / 2600, 3));
    K[i] = 0.2 * Math.exp(0.75 * fbm(nK, X / 3800, Z / 3800, 4) + 0.35 * nK(X / 700, Z / 700));
    Sc[i] = clamp(0.74 + 0.42 * fbm(nS, X / 2300, Z / 2300, 4) + 0.22 * nS(X / 330, Z / 330 + 9) + 0.27 * (env[i] - 2100) / 1000, 0.42, 1.7);
  }
  return { uplift, K, Sc };
}

/** Déforme le domaine : crêtes et talwegs perdent la rectitude de la grille. */
function warp(h, N, dx, amp, wl, seed) {
  const n = makeNoise(seed), o = new Float32Array(h.length);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const X = (x * dx) / wl, Z = (y * dx) / wl;
    o[i] = bicubic(h, N, clamp(x + (amp / dx) * fbm(n, X, Z, 3, 0.45), 0, N - 1), clamp(y + (amp / dx) * fbm(n, X + 77, Z - 31, 3, 0.45), 0, N - 1));
  }
  return o;
}

/** Rapproche les sommets locaux de l'altitude visée par une mise à l'échelle lisse au-dessus des fonds. */
function matchEnvelope(h, N, dx, env, floorRatio, strength = 1) {
  const R = Math.round(2200 / dx), top = new Float32Array(h), tmp = new Float32Array(h.length), low = new Float32Array(h);
  const slide = (src, dst, step, stride, cmp) => { for (let l = 0; l < N; l++) for (let i = 0; i < N; i++) { let m = src[l * stride + i * step]; for (let k = -R; k <= R; k += 2) { const j = i + k; if (j < 0 || j >= N) continue; const v = src[l * stride + j * step]; if (cmp ? v > m : v < m) m = v; } dst[l * stride + i * step] = m; } };
  slide(h, tmp, 1, N, 1); slide(tmp, top, N, 1, 1); slide(h, tmp, 1, N, 0); slide(tmp, low, N, 1, 0);
  const T = blur(top, N, R, 2), L = blur(low, N, R, 2);
  for (let i = 0; i < h.length; i++) {
    const s = clamp((env[i] - L[i]) / Math.max(200, T[i] - L[i]), 0.35, 2.2), a = strength * smooth(1, 2.6, floorRatio[i]);
    if (h[i] > L[i]) h[i] += (h[i] - L[i]) * (s - 1) * a;
  }
}

/** Hauteur de la vallée la plus proche propagée : évasement en U selon l'aire drainée. */
function glacial(h, N, dx, flow, fixed, minArea) {
  const { area, order, rec, count } = flow, n = N * N;
  const dist = new Float32Array(n).fill(1e9), src = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (area[i] > minArea && !fixed[i]) { dist[i] = 0; src[i] = i; }
  // transformée de distance vectorielle (8SSED, deux passes)
  const test = (i, j, x, y) => { const s = src[j]; if (s < 0) return; const ex = (s % N) - x, ey = ((s / N) | 0) - y, d = Math.sqrt(ex * ex + ey * ey); if (d < dist[i]) { dist[i] = d; src[i] = s; } };
  for (let p = 0; p < 2; p++) {
    for (let y = 1; y < N; y++) { for (let x = 1; x < N; x++) { const i = y * N + x; test(i, i - 1, x, y); test(i, i - N, x, y); test(i, i - N - 1, x, y); if (x < N - 1) test(i, i - N + 1, x, y); }
      for (let x = N - 2; x >= 0; x--) { const i = y * N + x; test(i, i + 1, x, y); } }
    for (let y = N - 2; y >= 0; y--) { for (let x = N - 2; x >= 0; x--) { const i = y * N + x; test(i, i + 1, x, y); test(i, i + N, x, y); test(i, i + N + 1, x, y); if (x) test(i, i + N - 1, x, y); }
      for (let x = 1; x < N; x++) { const i = y * N + x; test(i, i - 1, x, y); } }
  }
  const o = new Float32Array(h);
  for (let i = 0; i < n; i++) {
    const s = src[i]; if (s < 0 || fixed[i]) continue;
    const a = area[s] / 1e6, zs = h[s], ice = smooth(900, 1900, zs + 260 * Math.log2(1 + a));
    const w = clamp(95 * Math.pow(a, 0.42), 60, 420) * ice, d = dist[i] * dx; if (d > w * 4 + 100) continue;
    const u = d / (w + 1), prof = zs + 5 + (u < 1 ? 0.03 * d : 0.03 * w + (d - w) * 0.35 + ((d - w) * (d - w)) / (w * 1.15 + 40));
    if (prof < o[i]) o[i] = lerp(o[i], prof, 0.92 * ice);
  }
  h.set(o);
}

/** Cirques : cuvettes à fond plat et paroi raide creusées à la tête des talwegs élevés. */
function cirques(h, N, dx, flow, half, count = 90) {
  const { area, rec } = flow, r = rng(505), c = [];
  for (let i = 0; i < h.length; i++) if (area[i] > 0.42e6 && area[i] < 0.6e6 && h[i] > 1750 && h[rec[i]] < h[i]) c.push(i);
  for (let i = c.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [c[i], c[j]] = [c[j], c[i]]; }
  const kept = [];
  for (const i of c) {
    const x = i % N, y = (i / N) | 0; if (x < 30 || y < 30 || x > N - 30 || y > N - 30) continue;
    if (kept.some((k) => Math.hypot(k[0] - x, k[1] - y) * dx < 900)) continue;
    kept.push([x, y]); if (kept.length > count) break;
    const R = 300 + 260 * r(), zc = h[i] - 15 - 25 * r(), n = Math.ceil((R * 1.7) / dx), el = 0.75 + 0.5 * r(), th = r() * Math.PI, cs = Math.cos(th), sn = Math.sin(th);
    for (let yy = y - n; yy <= y + n; yy++) for (let xx = x - n; xx <= x + n; xx++) {
      if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
      const ex = (xx - x) * dx, ey = (yy - y) * dx, a = (ex * cs + ey * sn) * el, b = (-ex * sn + ey * cs) / el;
      const d = Math.hypot(a, b) * (1 + 0.22 * nB((xx * dx) / 260, (yy * dx) / 260)), u = d / R, j = yy * N + xx;
      const prof = zc + 10 * u + (u < 0.62 ? 0 : (u - 0.62) * (u - 0.62) * R * 3.4);
      if (prof < h[j]) h[j] = lerp(h[j], prof, 0.9);
    }
  }
}

/** Bancs calcaires : falaises horizontales là où la roche est litée. */
function strata(h, N, dx, half) {
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const X = -half + x * dx, Z = -half + y * dx, m = smooth(0.02, 0.4, fbm(nT, X / 6500, Z / 6500, 3)) * smooth(620, 900, h[i]); if (m <= 0) continue;
    const L = 175 + 60 * nT(X / 9000 + 7, Z / 9000), tilt = X * 0.035 - Z * 0.022 + 120 * fbm(nT, X / 3000, Z / 3000 + 40, 3);
    const u = (h[i] + tilt) / L, f = u - Math.floor(u), g = Math.floor(u) + smooth(0.28, 0.72, f) * 0.62 + f * 0.38;
    h[i] = lerp(h[i], g * L - tilt, 0.85 * m);
  }
}

/** Érosion par gouttes : ravines fines et cônes de dépôt. */
export function droplets(h, N, dx, n, seed, mask) {
  const r = rng(seed), W = 7, br = [];
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) br.push([y * N + x, (x || y) ? (x && y ? 0.07 : 0.12) : 0.24]);
  for (let k = 0; k < n; k++) {
    let px = 3 + r() * (N - 7), py = 3 + r() * (N - 7), vx = 0, vy = 0, sp = 1, wat = 1, sed = 0;
    for (let s = 0; s < 46; s++) {
      const xi = px | 0, yi = py | 0, i = yi * N + xi; if (mask && mask[i]) break;
      const fx = px - xi, fy = py - yi, a = h[i], b = h[i + 1], c = h[i + N], d = h[i + N + 1];
      const gx = (b - a) * (1 - fy) + (d - c) * fy, gy = (c - a) * (1 - fx) + (d - b) * fx, H = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
      vx = vx * 0.12 - gx; vy = vy * 0.12 - gy; const l = Math.hypot(vx, vy); if (l < 1e-6) break; vx /= l; vy /= l;
      px += vx; py += vy; if (px < 3 || py < 3 || px > N - 4 || py > N - 4) break;
      const X = px | 0, Y = py | 0, j = Y * N + X, u = px - X, v = py - Y;
      const H2 = (h[j] * (1 - u) + h[j + 1] * u) * (1 - v) + (h[j + N] * (1 - u) + h[j + N + 1] * u) * v, dh = H2 - H;
      const cap = Math.max(-dh / dx, 0.01) * sp * wat * W;
      if (sed > cap || dh > 0) {
        const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.25; sed -= dep;
        h[i] += dep * (1 - fx) * (1 - fy); h[i + 1] += dep * fx * (1 - fy); h[i + N] += dep * (1 - fx) * fy; h[i + N + 1] += dep * fx * fy;
      } else {
        const e = Math.min((cap - sed) * 0.35, -dh * 0.8); for (const [o, w] of br) h[i + o] -= e * w; sed += e;
      }
      sp = Math.sqrt(Math.max(0, sp * sp - dh * 0.1)); if (sp > 6) sp = 6; wat *= 0.975;
    }
  }
}

/** Érosion thermique : les pentes trop raides s'éboulent ; renvoie l'épaisseur déposée (éboulis). */
export function thermal(h, N, dx, iters, talus, scree) {
  const d = new Float32Array(N * N), O = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1], D = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];
  for (let it = 0; it < iters; it++) {
    d.fill(0);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x, H = h[i], T = talus[i] * dx; let bm = 0, bk = -1;
      for (let k = 0; k < 8; k++) { const e = H - h[i + O[k]] - T * D[k]; if (e > bm) { bm = e; bk = k; } }
      if (bk >= 0) { const m = bm * 0.32; d[i] -= m; d[i + O[bk]] += m; }
    }
    for (let i = 0; i < d.length; i++) { h[i] += d[i]; if (scree) scree[i] = Math.max(0, scree[i] + d[i]); }
  }
}

function plateaux(h, N, dx, half) {
  for (const [px, pz, H, R] of PLATEAUX) for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const X = -half + x * dx, Z = -half + y * dx, d = Math.hypot(X - px * 1000, Z - pz * 1000) / (R * 1000); if (d > 1.4) continue;
    const w = 1 - smooth(0.7, 1.08, d * (1 + 0.35 * fbm(nB, X / 2400 + 3, Z / 2400, 3))), t = H + 130 * fbm(nA, X / 1500, Z / 1500 + 5, 4) + (Z - pz * 1000) * 0.03;
    h[i] = lerp(h[i], h[i] > t ? t + (h[i] - t) * 0.14 : t - (t - h[i]) * 0.3, w);
  }
}

/** Taille des canyons : parois verticales à vires, bords garantis au-dessus du fond. */
export function carveCanyons(h, N, dx, half, ratio) {
  const mask = new Float32Array(N * N), paths = [];
  for (const c of CANYONS) {
    const P = resample(densify(c.pts, 40), 40), n = P.length; paths.push({ ...c, path: P });
    const best = new Float32Array(N * N).fill(1e9), idx = new Float32Array(N * N), R = 900;
    for (let i = 0; i + 1 < n; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez;
      for (let y = Math.max(0, Math.floor((Math.min(az, bz) - R + half) / dx)); y <= Math.min(N - 1, (Math.max(az, bz) + R + half) / dx); y++)
        for (let x = Math.max(0, Math.floor((Math.min(ax, bx) - R + half) / dx)); x <= Math.min(N - 1, (Math.max(ax, bx) + R + half) / dx); x++) {
          const X = -half + x * dx, Z = -half + y * dx, t = clamp(((X - ax) * ex + (Z - az) * ez) / L2), d = Math.hypot(ax + ex * t - X, az + ez * t - Z), k = y * N + x;
          if (d < best[k]) { best[k] = d; idx[k] = i + t; }
        }
    }
    for (let k = 0; k < N * N; k++) {
      if (best[k] > R) continue;
      const X = -half + (k % N) * dx, Z = -half + ((k / N) | 0) * dx, s = idx[k], i = Math.min(n - 2, s | 0), y0 = lerp(P[i][2], P[i + 1][2], s - i), u = s / (n - 1);
      const mid = smooth(0, 0.09, u) * (1 - smooth(0.9, 1, u));
      const w = (c.width / 2) * (1 + 0.22 * fbm(nT, X / 500, Z / 500, 3)), d = best[k] + 12 * nT(X / 130, Z / 130), f = w * 0.42;
      const rim = 235 + 90 * nT(X / 1300 + 3, Z / 1300);
      // remontée des épaules
      const want = y0 + rim * mid; if (h[k] < want && ratio[k] > 1) h[k] = lerp(h[k], want + (h[k] - want) * 0.15, mid * (1 - smooth(330, 880, best[k])));
      let wall;
      if (d < f) wall = 0; else { const v = (d - f) / (w - f); wall = v < 1 ? rim * (0.62 * smooth(0, 0.42, v) + 0.38 * smooth(0.58, 1, v)) : rim + (d - w) * 1.1 + (d - w) * (d - w) * 0.006; }
      if (y0 + wall < h[k]) { h[k] = y0 + wall; mask[k] = Math.max(mask[k], 1 - smooth(w, w * 1.5, d)); }
    }
  }
  return { mask, paths };
}

export function buildRelief(log) {
  // 1. monde étendu (163,84 km, 160 m) : donne le contexte et les raccords
  let N = OUT_RES, dx = OUT_CELL, half = OUT_HALF;
  const envO = grid(N, dx, half, envelope), vO = valleyFloor(N, dx, half), po = params(N, dx, half, envO);
  const outer = grid(N, dx, half, (x, z) => 500 + 500 * fbm(nA, x / 5000, z / 5000, 5));
  for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0; if (!x || !y || x === N - 1 || y === N - 1) { vO.fixed[i] = 1; outer[i] = 330 + 200 * nA(x / 40, y / 40); } else if (vO.fixed[i]) outer[i] = vO.h[i]; }
  let fl = fluvial({ h: outer, N, dx, ...po, K: po.K.map((q) => q * 2), fixed: vO.fixed, iters: 40, seed: 1 });
  matchEnvelope(outer, N, dx, envO, vO.ratio);
  fl = fluvial({ h: outer, N, dx, ...po, uplift: po.uplift.map((v) => v * 0.5), fixed: vO.fixed, iters: 4, seed: 2 });
  log('relief étendu');
  // 2. carte : 512² → 1024² → 2048²
  half = HALF; N = 512; dx = SIZE / N;
  const sampleO = (x, z) => bicubic(outer, OUT_RES, (x + OUT_HALF) / OUT_CELL, (z + OUT_HALF) / OUT_CELL);
  let h = grid(N, dx, half, sampleO), v, p, env;
  const setup = () => {
    env = grid(N, dx, half, envelope); v = valleyFloor(N, dx, half); p = params(N, dx, half, env);
    for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0; if (v.fixed[i]) h[i] = v.h[i]; else if (!x || !y || x >= N - 2 || y >= N - 2) v.fixed[i] = 1; }
  };
  setup(); fluvial({ h, N, dx, ...p, fixed: v.fixed, iters: 60, seed: 3 });
  matchEnvelope(h, N, dx, env, v.ratio);
  fluvial({ h, N, dx, ...p, uplift: p.uplift.map((q) => q * 0.5), fixed: v.fixed, iters: 8, seed: 4 });
  log('fluvial 512');
  h = upsample2(h, N); N *= 2; dx /= 2; { const q = makeNoise(91); for (let i = 0; i < h.length; i++) h[i] += 9 * q((i % N) / 5.3, ((i / N) | 0) / 5.3); }
  h = warp(h, N, dx, 210, 1700, 94);
  setup(); plateaux(h, N, dx, half);
  let f = fluvial({ h, N, dx, ...p, uplift: p.uplift.map((q) => q * 0.5), fixed: v.fixed, iters: 14, seed: 5 });
  matchEnvelope(h, N, dx, env, v.ratio, 0.85);
  f = fluvial({ h, N, dx, ...p, uplift: p.uplift.map((q) => q * 0.3), fixed: v.fixed, iters: 3, seed: 6 });
  glacial(h, N, dx, f, v.fixed, 1.3e6); cirques(h, N, dx, f, half);
  log('fluvial 1024, glaciaire');
  h = upsample2(h, N); N *= 2; dx /= 2;
  { const q = makeNoise(92); for (let i = 0; i < h.length; i++) h[i] += 5 * q((i % N) / 4.1, ((i / N) | 0) / 4.1) + 14 * q((i % N) / 13.7, ((i / N) | 0) / 13.7); }
  setup();
  h = warp(h, N, dx, 95, 620, 93);
  f = fluvial({ h, N, dx, ...p, uplift: p.uplift.map((q) => q * 0.16), K: p.K.map((q) => q * 0.35), Sc: p.Sc.map((q) => q * 1.25), fixed: v.fixed, iters: 5, seed: 7 });
  log('fluvial 2048');
  // aiguilles et gendarmes des hautes crêtes, ressauts rocheux
  { const q = makeNoise(95); for (let i = 0; i < h.length; i++) { const X = (i % N) * dx, Z = ((i / N) | 0) * dx, k = smooth(1.35, 2.4, v.ratio[i]);
    h[i] += k * ((ridged(q, X / 520, Z / 520, 4) - 0.38) * (26 + 110 * smooth(2300, 3700, h[i])) + 12 * fbm(q, X / 170, Z / 170 + 9, 3)); }
}
  plateaux(h, N, dx, half);
  matchEnvelope(h, N, dx, env.map((e) => e * 1.03), v.ratio, 0.8);
  { let m = 0; for (const e of h) if (e > m) m = e; const k = Math.min(1, (4320 - 2900) / (m - 2900)); for (let i = 0; i < h.length; i++) if (h[i] > 2900) h[i] = 2900 + (h[i] - 2900) * k; }
  strata(h, N, dx, half);
  droplets(h, N, dx, 2600000, 8, null);
  const scree = new Float32Array(N * N), talus = p.Sc.map((q, i) => clamp(q * 1.05, 0.72, 1.9) + 0.35 * smooth(2600, 3800, h[i]));
  // couloirs et éperons des versants raides, taillés entre deux passes d'éboulement
  { const q = makeNoise(96), o = Float32Array.from(h); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x, s = Math.hypot(o[i + 1] - o[i - 1], o[i + N] - o[i - N]) / (2 * dx), k = smooth(0.5, 1.05, s) * smooth(1.2, 1.9, v.ratio[i]); if (k <= 0) continue;
    const X = x * dx + 60 * q(x / 19, y / 19), Z = y * dx + 60 * q(x / 19 + 50, y / 19);
    h[i] += k * (20 + 34 * smooth(1200, 2500, o[i])) * (ridged(q, X / 300 + 31, Z / 300, 3, 0.55) - 0.42) * 1.9;
  } }
  thermal(h, N, dx, 14, talus.map((t) => t * 1.25), scree); droplets(h, N, dx, 900000, 9, null); thermal(h, N, dx, 4, talus.map((t) => t * 1.35), scree);
  log('ravinement et éboulis');
  // fonds plats : micro-relief alluvial très doux, raccord lissé
  const soft = blur(h, N, 5, 2);
  for (let i = 0; i < h.length; i++) {
    const r = v.ratio[i]; if (r > 1.5) continue;
    const X = -half + (i % N) * dx, Z = -half + ((i / N) | 0) * dx, y0 = v.h[i] + 2.2 * fbm(nB, X / 1300, Z / 1300, 3) + 0.6 * nB(X / 210, Z / 210);
    const a = 1 - smooth(0.78, 1.12, r); h[i] = lerp(h[i], lerp(soft[i], y0, a), 1 - smooth(0.95, 1.5, r));
  }
  const can = carveCanyons(h, N, dx, half, v.ratio);
  log('canyons');
  // raccord exact avec le monde étendu sur les bords
  for (let i = 0; i < h.length; i++) {
    const x = i % N, y = (i / N) | 0, e = Math.min(x, y, N - 1 - x, N - 1 - y) * dx; if (e > 900) continue;
    h[i] = lerp(sampleO(-half + x * dx, -half + y * dx), h[i], smooth(60, 900, e));
  }
  return { h, outer, scree, floor: v, canyonMask: can.mask, canyons: can.paths };
}
