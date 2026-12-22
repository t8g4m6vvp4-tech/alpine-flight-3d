/**
 * Bruits tuilables générés au chargement (JS pur, déterministe, utilisable sous node).
 * Les mêmes tableaux servent aux textures GPU et au champ de densité côté CPU.
 */

/** Générateur pseudo-aléatoire mulberry32. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** Bruit de gradient 3D périodique ; renvoie une fonction (x,y,z en périodes 0..1) → ~[-1,1]. */
function perlin3(freq, rng) {
  const n = freq * freq * freq;
  const gx = new Float32Array(n), gy = new Float32Array(n), gz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = rng() * 2 - 1, a = rng() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    gx[i] = s * Math.cos(a); gy[i] = u; gz[i] = s * Math.sin(a);
  }
  return (x, y, z) => {
    x *= freq; y *= freq; z *= freq;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = x - xi, fy = y - yi, fz = z - zi;
    const u = fade(fx), v = fade(fy), w = fade(fz);
    let r = 0;
    for (let c = 0; c < 8; c++) {
      const dx = c & 1, dy = (c >> 1) & 1, dz = c >> 2;
      const i = ((xi + dx) % freq) + ((yi + dy) % freq) * freq + ((zi + dz) % freq) * freq * freq;
      const g = gx[i] * (fx - dx) + gy[i] * (fy - dy) + gz[i] * (fz - dz);
      r += g * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
    }
    return r * 1.5;
  };
}

/** Bruit de Worley 3D périodique inversé : 1 au centre des cellules, 0 aux jointures. */
function worley3(freq, rng) {
  const n = freq * freq * freq;
  const px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n);
  for (let i = 0; i < n; i++) { px[i] = rng(); py[i] = rng(); pz[i] = rng(); }
  return (x, y, z) => {
    x *= freq; y *= freq; z *= freq;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = x - xi, fy = y - yi, fz = z - zi;
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) {
      const kz = ((zi + dz + freq) % freq) * freq * freq;
      for (let dy = -1; dy <= 1; dy++) {
        const ky = ((yi + dy + freq) % freq) * freq + kz;
        for (let dx = -1; dx <= 1; dx++) {
          const i = ((xi + dx + freq) % freq) + ky;
          const ax = dx + px[i] - fx, ay = dy + py[i] - fy, az = dz + pz[i] - fz;
          const d = ax * ax + ay * ay + az * az;
          if (d < best) best = d;
        }
      }
    }
    return 1 - Math.min(1, Math.sqrt(best));
  };
}

/** Égalise l'histogramme : la sortie est uniforme sur 0..255 (un seuil devient une vraie fraction). */
export function equalize(src, dst, stride, offset) {
  const B = 4096, hist = new Uint32Array(B);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < src.length; i++) { const v = src[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const k = (B - 1) / (hi - lo || 1);
  for (let i = 0; i < src.length; i++) hist[((src[i] - lo) * k) | 0]++;
  const cdf = new Float32Array(B + 1);
  for (let i = 0; i < B; i++) cdf[i + 1] = cdf[i] + hist[i] / src.length;
  for (let i = 0; i < src.length; i++) {
    const x = (src[i] - lo) * k, b = x | 0;
    dst[i * stride + offset] = Math.round(255 * (cdf[b] + (cdf[b + 1] - cdf[b]) * (x - b)));
  }
}

/**
 * Volume RG8 tuilable. R : Perlin-Worley (masses bourgeonnantes), G : Worley fractal (érosion fine).
 * Générateur : rend la main après chaque tranche, renvoie le Uint8Array.
 */
export function* cloudVolume(size, seed = 1337) {
  const rng = makeRng(seed);
  const p4 = perlin3(4, rng), p8 = perlin3(8, rng), p16 = perlin3(16, rng);
  const w4 = worley3(4, rng), w8 = worley3(8, rng), w16 = worley3(16, rng), e5 = worley3(5, rng);
  const n = size * size * size, R = new Float32Array(n), G = new Float32Array(n);
  let i = 0;
  for (let z = 0; z < size; z++) {
    const c = (z + 0.5) / size;
    for (let y = 0; y < size; y++) {
      const b = (y + 0.5) / size;
      for (let x = 0; x < size; x++, i++) {
        const a = (x + 0.5) / size;
        const perlin = 0.5 + 0.5 * (p4(a, b, c) * 0.6 + p8(a, b, c) * 0.28 + p16(a, b, c) * 0.12);
        const f8 = w8(a, b, c), f16 = w16(a, b, c);
        const billow = w4(a, b, c) * 0.58 + f8 * 0.28 + f16 * 0.14;
        R[i] = perlin * 0.45 + billow * 0.8;
        G[i] = e5(a, b, c) * 0.45 + f8 * 0.33 + f16 * 0.22;
      }
    }
    yield (z + 1) / size;
  }
  const out = new Uint8Array(n * 2);
  equalize(R, out, 2, 0);
  equalize(G, out, 2, 1);
  return out;
}

/** Bruit de gradient 2D périodique. */
function perlin2(freq, rng) {
  const p = new Float32Array(freq * freq * 2);
  for (let i = 0; i < freq * freq; i++) { const a = rng() * Math.PI * 2; p[i * 2] = Math.cos(a); p[i * 2 + 1] = Math.sin(a); }
  return (x, y) => {
    x *= freq; y *= freq;
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fade(fx), v = fade(fy);
    let r = 0;
    for (let c = 0; c < 4; c++) {
      const dx = c & 1, dy = c >> 1, i = (((xi + dx) % freq) + ((yi + dy) % freq) * freq) * 2;
      r += (p[i] * (fx - dx) + p[i + 1] * (fy - dy)) * (dx ? u : 1 - u) * (dy ? v : 1 - v);
    }
    return r * 1.4;
  };
}

/** Cellules arrondies 2D (Worley inversé) périodiques. */
function worley2(freq, rng) {
  const p = new Float32Array(freq * freq * 2);
  for (let i = 0; i < p.length; i++) p[i] = rng();
  return (x, y) => {
    x *= freq; y *= freq;
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    let best = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const i = (((xi + dx + freq) % freq) + ((yi + dy + freq) % freq) * freq) * 2;
      const ax = dx + p[i] - fx, ay = dy + p[i + 1] - fy, d = ax * ax + ay * ay;
      if (d < best) best = d;
    }
    return 1 - Math.min(1, Math.sqrt(best));
  };
}

/** Carte météo RG8 tuilable. R : couverture (distribution uniforme), G : variation de développement vertical. */
export function* weatherMap(size, seed = 77) {
  const rng = makeRng(seed);
  const p3 = perlin2(3, rng), p7 = perlin2(7, rng), p15 = perlin2(15, rng), p31 = perlin2(31, rng), p64 = perlin2(64, rng);
  const c11 = worley2(11, rng), c23 = worley2(23, rng), q9 = perlin2(9, rng), q21 = perlin2(21, rng);
  const R = new Float32Array(size * size), G = new Float32Array(size * size);
  for (let y = 0, i = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++, i++) {
      const u = (x + 0.5) / size;
      const wx = (u + p15(u, v) * 0.012 + 1) % 1, wy = (v + p15(v, u) * 0.012 + 1) % 1;
      R[i] = p3(u, v) * 0.35 + p7(u, v) * 0.4 + c11(wx, wy) * 0.55 + c23(wx, wy) * 0.34 + p31(u, v) * 0.16 + p64(u, v) * 0.07;
      G[i] = q9(u, v) + q21(u, v) * 0.6;
    }
    if ((y & 31) === 31) yield (y + 1) / size;
  }
  const out = new Uint8Array(size * size * 2);
  equalize(R, out, 2, 0);
  equalize(G, out, 2, 1);
  return out;
}

/** Bruit bleu tuilable (vide et amas simplifié) : rangs 0..255. */
export function blueNoise(size = 64, seed = 5) {
  const n = size * size, energy = new Float32Array(n), out = new Uint8Array(n), rng = makeRng(seed);
  const R = 7, W = 2 * R + 1, k = new Float32Array(W * W);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) k[(y + R) * W + x + R] = Math.exp(-(x * x + y * y) / 4.2);
  for (let i = 0; i < n; i++) energy[i] = rng() * 1e-3;
  for (let r = 0; r < n; r++) {
    let b = 0, e = Infinity;
    for (let i = 0; i < n; i++) if (energy[i] < e) { e = energy[i]; b = i; }
    out[b] = Math.floor((r * 256) / n);
    const bx = b % size, by = (b / size) | 0;
    for (let y = -R; y <= R; y++) {
      const yy = ((by + y + size) % size) * size;
      for (let x = -R; x <= R; x++) energy[yy + ((bx + x + size) % size)] += k[(y + R) * W + x + R];
    }
    energy[b] = Infinity;
  }
  return out;
}

/** Exécute un générateur en rendant la main au navigateur toutes les ~12 ms. */
export async function runSliced(gen, onProgress) {
  let t = performance.now();
  for (;;) {
    const r = gen.next();
    if (r.done) return r.value;
    if (performance.now() - t > 12) {
      onProgress?.(r.value);
      await new Promise((ok) => setTimeout(ok, 0));
      t = performance.now();
    }
  }
}
