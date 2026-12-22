/** Outils communs du bake : aléatoire déterministe, bruit, tas binaire, filtres de grille. */
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const DEG = Math.PI / 180;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bruit de gradient 2D (Perlin, interpolation quintique), sortie ~[-1,1]. */
export function makeNoise(seed) {
  const r = rng(seed), P = new Uint16Array(2048), GX = new Float64Array(1024), GY = new Float64Array(1024);
  for (let i = 0; i < 1024; i++) { P[i] = i; const a = r() * Math.PI * 2; GX[i] = Math.cos(a) * 1.5; GY[i] = Math.sin(a) * 1.5; }
  for (let i = 1023; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 1024; i++) P[i + 1024] = P[i];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const X = xi & 1023, Y = yi & 1023, X1 = (X + 1) & 1023, Y1 = (Y + 1) & 1023;
    const a = P[P[X] + Y], b = P[P[X1] + Y], c = P[P[X] + Y1], d = P[P[X1] + Y1];
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const n0 = GX[a] * fx + GY[a] * fy, n1 = GX[b] * (fx - 1) + GY[b] * fy;
    const n2 = GX[c] * fx + GY[c] * (fy - 1), n3 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
    const p = n0 + (n1 - n0) * u, q = n2 + (n3 - n2) * u;
    return p + (q - p) * v;
  };
}
/** Somme fractale ; chaque octave est tournée pour éviter tout alignement. */
export function fbm(n, x, y, oct, gain = 0.5, lac = 2.03) {
  let s = 0, a = 1, w = 0;
  for (let i = 0; i < oct; i++) {
    s += a * n(x + i * 17.3, y - i * 9.7); w += a; a *= gain;
    const t = (x * 0.8 - y * 0.6) * lac; y = (x * 0.6 + y * 0.8) * lac; x = t;
  }
  return s / w;
}
export function ridged(n, x, y, oct, gain = 0.5) {
  let s = 0, a = 1, w = 0, p = 1;
  for (let i = 0; i < oct; i++) {
    let v = 1 - Math.abs(n(x + i * 31.1, y + i * 11.9)) * 1.6; v = v < 0 ? 0 : v * v;
    s += a * v * p; p = clamp(v * 1.4); w += a; a *= gain;
    const t = (x * 0.8 - y * 0.6) * 2.07; y = (x * 0.6 + y * 0.8) * 2.07; x = t;
  }
  return s / w;
}

/** Tas binaire min (clé flottante, valeur entière). */
export class Heap {
  constructor(cap) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; }
  push(key, val) {
    if (this.n >= this.k.length) { const k = new Float64Array(this.n * 2); k.set(this.k); this.k = k; const v = new Int32Array(this.n * 2); v.set(this.v); this.v = v; }
    const { k, v } = this; let i = this.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this, top = v[0]; this.topKey = k[0];
    const n = --this.n, key = k[n], val = v[n]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; }
    if (n > 0) { k[i] = key; v[i] = val; }
    return top;
  }
}

export function cubic(a, b, c, d, t) { return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }
/** Échantillonnage Catmull-Rom d'une grille N² (u,v en texels). */
export function bicubic(g, N, u, v) {
  const xi = Math.floor(u), yi = Math.floor(v), fx = u - xi, fy = v - yi, r = [0, 0, 0, 0];
  for (let j = 0; j < 4; j++) {
    const o = clamp(yi + j - 1, 0, N - 1) * N;
    r[j] = cubic(g[o + clamp(xi - 1, 0, N - 1)], g[o + clamp(xi, 0, N - 1)], g[o + clamp(xi + 1, 0, N - 1)], g[o + clamp(xi + 2, 0, N - 1)], fx);
  }
  return cubic(r[0], r[1], r[2], r[3], fy);
}
export function bilinear(g, N, u, v) {
  u = clamp(u, 0, N - 1.001); v = clamp(v, 0, N - 1.001);
  const x = u | 0, y = v | 0, fx = u - x, fy = v - y, o = y * N + x;
  return (g[o] * (1 - fx) + g[o + 1] * fx) * (1 - fy) + (g[o + N] * (1 - fx) + g[o + N + 1] * fx) * fy;
}
/** Double la résolution d'une grille (points alignés sur les indices pairs). */
export function upsample2(g, N) {
  const M = N * 2, o = new Float32Array(M * M);
  const tmp = new Float32Array(M * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; tmp[y * M + 2 * x] = g[i];
    tmp[y * M + 2 * x + 1] = cubic(g[x ? i - 1 : i], g[i], g[x < N - 1 ? i + 1 : i], g[x < N - 2 ? i + 2 : x < N - 1 ? i + 1 : i], 0.5);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < M; x++) {
    const i = y * M + x; o[2 * y * M + x] = tmp[i];
    const a = tmp[y ? i - M : i], c = tmp[y < N - 1 ? i + M : i], d = tmp[y < N - 2 ? i + 2 * M : y < N - 1 ? i + M : i];
    o[(2 * y + 1) * M + x] = cubic(a, tmp[i], c, d, 0.5);
  }
  return o;
}
/** Flou boîte séparable répété (≈ gaussien). */
export function blur(src, N, r, passes = 2) {
  let a = Float32Array.from(src), b = new Float32Array(N * N); const w = 1 / (2 * r + 1);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < N; y++) { const o = y * N; let s = 0; for (let k = -r; k <= r; k++) s += a[o + clamp(k, 0, N - 1)];
      for (let x = 0; x < N; x++) { b[o + x] = s * w; s += a[o + Math.min(N - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < N; x++) { let s = 0; for (let k = -r; k <= r; k++) s += b[clamp(k, 0, N - 1) * N + x];
      for (let y = 0; y < N; y++) { a[y * N + x] = s * w; s += b[Math.min(N - 1, y + r + 1) * N + x] - b[Math.max(0, y - r) * N + x]; } }
  }
  return a;
}

/** Point le plus proche sur une polyligne [[x,z,...]] : { d, s, i, t }. */
export function nearestOnPath(P, x, z) {
  let bd = Infinity, bi = 0, bt = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, l = dx * dx + dz * dz;
    const t = l ? clamp(((x - ax) * dx + (z - az) * dz) / l) : 0, ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez;
    if (d < bd) { bd = d; bi = i; bt = t; }
  }
  return { d: Math.sqrt(bd), i: bi, t: bt };
}
/** Lisse une polyligne par Catmull-Rom centripète simplifiée, pas ~step ; interpole toutes les composantes. */
export function densify(P, step) {
  const o = [];
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) { const t = k / n; o.push(b.map((_, j) => (j < 2 ? cubic(a[j], b[j], c[j], d[j], t) : lerp(b[j], c[j], t)))); }
  }
  o.push(P[P.length - 1].slice()); return o;
}
export function chaikin(P, n = 1) {
  for (let k = 0; k < n; k++) {
    const o = [P[0]];
    for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1]; o.push(a.map((v, j) => v * 0.75 + b[j] * 0.25), a.map((v, j) => v * 0.25 + b[j] * 0.75)); }
    o.push(P[P.length - 1]); P = o;
  }
  return P;
}
/** Rééchantillonne à pas constant (2D xz = composantes 0,1). */
export function resample(P, step) {
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const T = L[L.length - 1], n = Math.max(1, Math.round(T / step)), o = []; let i = 0;
  for (let k = 0; k <= n; k++) { const s = (T * k) / n; while (i < P.length - 2 && L[i + 1] < s) i++; const t = clamp((s - L[i]) / (L[i + 1] - L[i] || 1)); o.push(P[i].map((v, j) => lerp(v, P[i + 1][j], t))); }
  return o;
}
