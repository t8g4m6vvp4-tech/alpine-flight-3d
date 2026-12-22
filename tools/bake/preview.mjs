/** Image PNG et ombrage de contrôle. */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const T = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4, 'latin1'); Buffer.from(d).copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
export function writePNG(path, rgb, w, h) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2;
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
export function hillshade(h, N, dx, M = 1024, paint) {
  const s = N / M, o = new Uint8Array(M * M * 3);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const X = Math.min(N - 2, Math.max(1, (x * s) | 0)), Y = Math.min(N - 2, Math.max(1, (y * s) | 0)), i = Y * N + X;
    const gx = (h[i + 1] - h[i - 1]) / (2 * dx), gy = (h[i + N] - h[i - N]) / (2 * dx), l = Math.hypot(gx, gy, 1);
    const L = Math.max(0, (0.55 * gx + 0.55 * gy + 0.63) / l), e = h[i], k = (y * M + x) * 3;
    let c = e < 700 ? [110, 150, 90] : e < 1500 ? [120, 140, 90] : e < 2300 ? [150, 140, 110] : e < 2900 ? [170, 160, 150] : [240, 245, 250];
    if (paint) c = paint(i, c) || c;
    for (let q = 0; q < 3; q++) o[k + q] = Math.min(255, c[q] * (0.25 + 1.05 * L));
  }
  return o;
}
