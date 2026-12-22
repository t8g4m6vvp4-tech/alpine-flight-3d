/** Encodages : hauteurs 16 bits prédites (plan) + gzip, masques quantifiés, JPEG de la mini-carte. */
import { gzipSync } from 'node:zlib';
/** Prédicteur planaire, zigzag, plans d'octets séparés. */
export function encodeHeights(h, N, q, base = 0) {
  const v = new Int32Array(N * N), o = Buffer.alloc(N * N * 2); for (let i = 0; i < v.length; i++) v[i] = Math.max(0, Math.min(65535, Math.round((h[i] - base) / q)));
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const a = x ? v[i - 1] : 0, b = y ? v[i - N] : 0, c = x && y ? v[i - N - 1] : 0, p = x && y ? a + b - c : x ? a : b, d = ((v[i] - p) << 16) >> 16, z = ((d << 1) ^ (d >> 31)) & 0xffff;
    o[i] = z & 255; o[N * N + i] = z >> 8;
  }
  return gzipSync(o, { level: 9, memLevel: 9 });
}
/** Masques concaténés : chacun N×N octets quantifiés sur `levels`, delta horizontal. */
export function encodeMasks(list) {
  return gzipSync(Buffer.concat(list.map(({ data, N, levels, stride = 1 }) => {
    const M = N / stride, o = Buffer.alloc(M * M);
    for (let y = 0; y < M; y++) for (let x = 0, p = 0; x < M; x++) { let s = 0; for (let b = 0; b < stride; b++) for (let a = 0; a < stride; a++) s += data[(y * stride + b) * N + x * stride + a]; const v = Math.round((s / (stride * stride) / 255) * (levels - 1)); o[y * M + x] = (v - p) & 255; p = v; }
    return o;
  })), { level: 9, memLevel: 9 });
}

// ---- JPEG de base 4:4:4 ----
const ZZ = [0, 1, 5, 6, 14, 15, 27, 28, 2, 4, 7, 13, 16, 26, 29, 42, 3, 8, 12, 17, 25, 30, 41, 43, 9, 11, 18, 24, 31, 40, 44, 53, 10, 19, 23, 32, 39, 45, 52, 54, 20, 22, 33, 38, 46, 51, 55, 60, 21, 34, 37, 47, 50, 56, 59, 61, 35, 36, 48, 49, 57, 58, 62, 63];
const QL = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const DCB = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], DCV = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const ACB = [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d];
const ACV = Buffer.from('01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa', 'hex');
const huff = (B, V) => { const t = []; let c = 0, k = 0; for (let l = 1; l <= 16; l++) { for (let j = 0; j < B[l - 1]; j++) t[V[k++]] = [c++, l]; c <<= 1; } return t; };
export function encodeJPEG(rgb, w, h, quality = 86) {
  const s = quality < 50 ? 5000 / quality : 200 - quality * 2, Q = QL.map((v) => Math.max(1, Math.min(255, Math.floor((v * s + 50) / 100)))), D = huff(DCB, DCV), A = huff(ACB, ACV), out = [];
  const u16 = (v) => out.push(v >> 8, v & 255); out.push(255, 0xd8, 255, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0);
  const zq = []; ZZ.forEach((z, i) => { zq[z] = Q[i]; }); out.push(255, 0xdb, 0, 67, 0, ...zq); out.push(255, 0xc0, 0, 17, 8); u16(h); u16(w); out.push(3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0);
  out.push(255, 0xc4, 0, 31, 0, ...DCB, ...DCV, 255, 0xc4, 0, 181, 0x10, ...ACB, ...ACV, 255, 0xda, 0, 12, 3, 1, 0, 2, 0, 3, 0, 0, 63, 0);
  let bits = 0, nb = 0; const put = (v, n) => { for (let i = n - 1; i >= 0; i--) { bits = (bits << 1) | ((v >> i) & 1); if (++nb === 8) { out.push(bits); if (bits === 255) out.push(0); bits = 0; nb = 0; } } };
  const C = []; for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) C.push((u ? 0.5 : Math.SQRT1_2 / 2) * Math.cos(((2 * x + 1) * u * Math.PI) / 16));
  const cat = (v) => 32 - Math.clz32(Math.abs(v)), dc = [0, 0, 0], F = new Float64Array(64), T = new Float64Array(64), Z = new Int32Array(64);
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) for (let c = 0; c < 3; c++) {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const p = (Math.min(h - 1, y + j) * w + Math.min(w - 1, x + i)) * 3, r = rgb[p], g = rgb[p + 1], b = rgb[p + 2]; F[j * 8 + i] = c === 0 ? 0.299 * r + 0.587 * g + 0.114 * b - 128 : c === 1 ? -0.1687 * r - 0.3313 * g + 0.5 * b : 0.5 * r - 0.4187 * g - 0.0813 * b; }
    for (let j = 0; j < 8; j++) for (let u = 0; u < 8; u++) { let q = 0; for (let i = 0; i < 8; i++) q += F[j * 8 + i] * C[u * 8 + i]; T[j * 8 + u] = q; }
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { let q = 0; for (let j = 0; j < 8; j++) q += T[j * 8 + u] * C[v * 8 + j]; Z[ZZ[v * 8 + u]] = Math.round(q / Q[v * 8 + u]); }
    const e = (v) => { const n = cat(v); put(v < 0 ? v + (1 << n) - 1 : v, n); }, dd = Z[0] - dc[c]; dc[c] = Z[0]; put(...D[cat(dd)]); if (dd) e(dd);
    let last = 63; while (last && !Z[last]) last--; let run = 0;
    for (let i = 1; i <= last; i++) { if (!Z[i]) { run++; continue; } while (run > 15) { put(...A[0xf0]); run -= 16; } put(...A[(run << 4) | cat(Z[i])]); e(Z[i]); run = 0; }
    if (last < 63) put(...A[0]);
  }
  if (nb) put(127, 8 - nb); out.push(255, 0xd9); return Buffer.from(out);
}
