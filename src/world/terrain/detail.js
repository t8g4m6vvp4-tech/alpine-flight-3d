/**
 * Micro-relief procédural partagé CPU/GPU : une tuile périodique de hauteurs (bande passante limitée)
 * lue deux fois, à deux échelles et deux orientations incommensurables.
 */
export const DETAIL_N = 256;
export const DETAIL_CELL = 4;            // m par texel, première octave (période 1024 m)
export const DETAIL_AMP1 = 3.2;          // m
export const DETAIL_AMP2 = 14;          // m
export const DETAIL_ROT = [0.8 / 17.3, 0.6 / 17.3];  // rotation × 1/17,3 m par texel (seconde octave)
export const OUTER_AMP = 0.55;

const smoothT = (t) => t * t * t * (t * (t * 6 - 15) + 10);
/** Bruit de gradient périodique déterministe. */
function periodicNoise(period, seed) {
  const g = new Float32Array(period * period * 2);
  let a = seed >>> 0;
  for (let i = 0; i < period * period; i++) {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    const t = (a / 4294967296) * Math.PI * 2;
    g[2 * i] = Math.cos(t) * 1.45; g[2 * i + 1] = Math.sin(t) * 1.45;
  }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const X = xi % period, Y = yi % period, X1 = (X + 1) % period, Y1 = (Y + 1) % period;
    const d = (px, py, ex, ey) => { const k = 2 * (py * period + px); return g[k] * ex + g[k + 1] * ey; };
    const u = smoothT(fx), v = smoothT(fy);
    const p = d(X, Y, fx, fy) * (1 - u) + d(X1, Y, fx - 1, fy) * u, q = d(X, Y1, fx, fy - 1) * (1 - u) + d(X1, Y1, fx - 1, fy - 1) * u;
    return p * (1 - v) + q * v;
  };
}

let cached = null;
/** Tuile Float32Array DETAIL_N² centrée, amplitude ~[-1,1]. */
export function detailTile() {
  if (cached) return cached;
  const N = DETAIL_N, o = new Float32Array(N * N);
  const oct = [[7, 0.62, 11], [15, 0.4, 23], [31, 0.21, 37], [63, 0.09, 53]].map(([p, a, s]) => [periodicNoise(p, s * 7919), p / N, a]);
  const w1 = periodicNoise(9, 991), w2 = periodicNoise(9, 1993);
  let mean = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const qx = x + 5 * w1((x * 9) / N, (y * 9) / N) + N, qy = y + 5 * w2((x * 9) / N, (y * 9) / N) + N;
    let s = 0;
    for (let i = 0; i < 4; i++) { const n = oct[i][0](qx * oct[i][1], qy * oct[i][1]); s += oct[i][2] * (i < 3 ? 1 - 2.1 * Math.abs(n) : n * 1.5); }
    o[y * N + x] = s; mean += s;
  }
  mean /= N * N;
  for (let i = 0; i < o.length; i++) o[i] = Math.max(-1.2, Math.min(1.2, (o[i] - mean) * 1.25));
  return (cached = o);
}

const M = DETAIL_N - 1;
function tap(t, u, v) {
  const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y;
  const X = x & M, Y = (y & M) * DETAIL_N, X1 = (x + 1) & M, Y1 = ((y + 1) & M) * DETAIL_N;
  return (t[Y + X] * (1 - fx) + t[Y + X1] * fx) * (1 - fy) + (t[Y1 + X] * (1 - fx) + t[Y1 + X1] * fx) * fy;
}
/** Hauteur de détail pour une amplitude normalisée de 1. */
export function detailAt(t, x, z) {
  return DETAIL_AMP1 * tap(t, x / DETAIL_CELL, z / DETAIL_CELL)
    + DETAIL_AMP2 * tap(t, x * DETAIL_ROT[0] - z * DETAIL_ROT[1] + 0.37, x * DETAIL_ROT[1] + z * DETAIL_ROT[0] + 0.61);
}
