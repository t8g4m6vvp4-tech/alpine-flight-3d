/** Conversion flottant → demi-flottant par tables, sans allocation ni fonction mathématique (plafonnée à ±65504). */
const f = new Float32Array(1), u = new Uint32Array(f.buffer), BASE = new Uint16Array(512), SHIFT = new Uint8Array(512);
for (let i = 0; i < 256; i++) {
  const e = i - 127, s = 0x8000;
  if (e < -24) { BASE[i] = 0; SHIFT[i] = 24; }
  else if (e < -14) { BASE[i] = 0x0400 >> (-e - 14); SHIFT[i] = -e - 1; }
  else if (e <= 15) { BASE[i] = (e + 15) << 10; SHIFT[i] = 13; }
  else { BASE[i] = 0x7bff; SHIFT[i] = 24; }
  BASE[i | 256] = BASE[i] | s; SHIFT[i | 256] = SHIFT[i];
}
export function toHalf(v) { f[0] = v; const x = u[0], e = x >>> 23; return BASE[e] + ((x & 0x7fffff) >> SHIFT[e]); }
/** Conversion d'un tableau entier, lu par ses bits (Uint32Array sur le même tampon) : aucun flottant mis en boîte. */
export function halfArray(bits, dst, n) { for (let i = 0; i < n; i++) { const x = bits[i], e = x >>> 23; dst[i] = BASE[e] + ((x & 0x7fffff) >> SHIFT[e]); } }
