/**
 * Matières peintes sur canvas puis réunies dans un unique DataArrayTexture (répétition et mips sans bavure).
 * rgb = couleur sRGB, a = vitrage (255) : reflets le jour, fenêtres éclairées la nuit.
 */
import * as THREE from 'three';
import { L, LAYERS } from './layers.js';
import { rng } from './util.js';

const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const gray = (v, a = 1) => rgb(v, v, v, a);

/** Toile double : couleur + masque de vitrage, dessinées en fraction de tuile. */
class Pad {
  constructor(n) { this.n = n; this.c = this.#cv(n); this.m = this.#cv(n); }
  #cv(n) { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(n, 0, 0, n, 0, 0); return x; }
  clear(col) { this.c.fillStyle = col; this.c.fillRect(0, 0, 1, 1); this.m.fillStyle = '#000'; this.m.fillRect(0, 0, 1, 1); }
  rect(col, x, y, w, h) { this.c.fillStyle = col; this.c.fillRect(x, y, w, h); }
  /** Rectangle dupliqué aux bords pour une tuile sans couture. */
  tile(col, x, y, w, h) { this.c.fillStyle = col; for (const i of x + w > 1 ? [0, -1] : [0]) for (const j of y + h > 1 ? [0, -1] : [0]) this.c.fillRect(x + i, y + j, w, h); }
  glass(x, y, w, h, tone = 1) {
    const g = this.c.createLinearGradient(x, y, x + w * 0.5, y + h); g.addColorStop(0, rgb(74 * tone, 90 * tone, 104 * tone)); g.addColorStop(1, rgb(30 * tone, 38 * tone, 46 * tone));
    this.c.fillStyle = g; this.c.fillRect(x, y, w, h); this.m.fillStyle = '#fff'; this.m.fillRect(x, y, w, h);
  }
  solid(x, y, w, h) { this.m.fillStyle = '#000'; this.m.fillRect(x, y, w, h); }
  /** Grain et salissures multiplicatifs. */
  grain(noise, amount) {
    const { n } = this, d = this.c.getImageData(0, 0, n, n), p = d.data;
    for (let i = 0; i < n * n; i++) { const k = 1 + (noise[i] - 0.5) * amount; p[i * 4] *= k; p[i * 4 + 1] *= k; p[i * 4 + 2] *= k; }
    this.c.putImageData(d, 0, 0);
  }
}

/** Bruit périodique multi-échelle 0..1. */
function tileNoise(n, seed, oct) {
  const out = new Float32Array(n * n); let sum = 0;
  for (const [f, a, fy = f] of oct) {
    const r = rng(seed + f * 31), g = Float32Array.from({ length: f * fy }, r); sum += a;
    for (let y = 0; y < n; y++) { const v = (y / n) * fy, y0 = v | 0, ty = v - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % fy; for (let x = 0; x < n; x++) { const u = (x / n) * f, x0 = u | 0, tx = u - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % f; out[y * n + x] += a * ((g[y0 * f + x0] * (1 - sx) + g[y0 * f + x1] * sx) * (1 - sy) + (g[y1 * f + x0] * (1 - sx) + g[y1 * f + x1] * sx) * sy); } }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}

const woodTone = (r, k = 1) => { const v = r.range(0.72, 1.1) * k; return rgb(128 * v, 97 * v, 70 * v); };
function planks(p, r, n, x0 = 0, y0 = 0, w = 1, h = 1) { // lames horizontales
  for (let i = 0; i < n; i++) { const y = y0 + (i / n) * h, H = h / n; p.rect(woodTone(r), x0, y, w, H); p.rect(rgb(30, 18, 10, 0.55), x0, y + H * 0.86, w, H * 0.14); for (let k = 0; k < 3; k++) p.rect(rgb(40, 24, 12, r() * 0.16), x0 + r() * w * 0.7, y + H * r() * 0.8, w * 0.3, H * 0.08); }
}

const PAINT = {
  [L.CREPI](p) { p.clear(gray(214)); p.grain(p.N.mid, 0.16); p.grain(p.N.fine, 0.14); },
  [L.WOOD](p, r) { p.clear('#6c5440'); planks(p, r, 16); p.grain(p.N.streak, 0.4); },
  [L.STONE](p, r) {
    p.clear(rgb(112, 106, 96)); let y = 0; const rows = 13;
    for (let j = 0; j < rows; j++) { const h = 1 / rows; let x = r() * 0.1; const x0 = x; while (x < 1 + x0 - 0.03) { const w = Math.min(r.range(0.07, 0.19), 1 + x0 - x), v = r.range(0.78, 1.12), t = r.range(-8, 9); p.tile(rgb((158 + t) * v, 152 * v, (141 - t) * v), x % 1, y + 0.006, w - 0.008, h - 0.012); p.tile(rgb(255, 250, 235, 0.12), x % 1, y + 0.006, w - 0.008, 0.009); x += w; } y += h; }
    p.grain(p.N.fine, 0.3); p.grain(p.N.mid, 0.25);
  },
  [L.LAUZE](p, r) {
    p.clear(rgb(52, 52, 54)); const rows = 14; for (let j = rows; j >= 0; j--) { let x = r() * 0.1; const x0 = x; while (x < 1 + x0 - 0.02) { const w = Math.min(r.range(0.05, 0.12), 1 + x0 - x), v = r.range(0.72, 1.12), h = 1 / rows, b = r.range(-4, 8); p.tile(rgb(112 * v, (112 + b * 0.3) * v, (113 + b) * v), x % 1, Math.max(0, j * h - r() * 0.012), w - 0.005, h * r.range(0.84, 0.96)); x += w; } }
    p.grain(p.N.mid, 0.35); p.grain(p.N.fine, 0.25);
  },
  [L.TILE](p, r) {
    p.clear(rgb(80, 44, 32)); const rows = 12, cols = 14; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const v = r.range(0.76, 1.1), x = ((i + (j % 2) * 0.5) / cols) % 1, h = 1 / rows; p.tile(rgb(148 * v, 97 * v, 78 * v), x, j * h, 0.94 / cols, h * 0.9); p.tile(rgb(255, 210, 180, 0.14), x + 0.012, j * h, 0.02, h * 0.9); }
    p.grain(p.N.mid, 0.4); p.grain(p.N.fine, 0.15);
  },
  [L.METAL](p) { p.clear(gray(196)); for (let i = 0; i < 16; i++) { p.rect(gray(120, 0.75), i / 16, 0, 0.012, 1); p.rect(gray(245, 0.6), i / 16 + 0.014, 0, 0.014, 1); } p.grain(p.N.mid, 0.14); },
  [L.CONCRETE](p, r) { p.clear(rgb(170, 167, 160)); for (let i = 0; i < 4; i++) { p.rect(gray(90, 0.35), 0, i / 4, 1, 0.005); p.rect(gray(90, 0.28), i / 4, 0, 0.004, 1); } for (let i = 0; i < 26; i++) p.rect(gray(80, 0.05 + 0.05 * r()), r(), 0, 0.01 + r() * 0.03, 1); p.grain(p.N.fine, 0.14); p.grain(p.N.mid, 0.22); },
  [L.F_CHALET](p, r) {
    p.clear('#6c5440'); planks(p, r, 48); p.grain(p.N.streak, 0.35);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      if ((i * 3 + j * 5) % 7 === 5) continue; const x = i / 4, y = j / 4, w = 0.092, h = 0.108, X = x + 0.125 - w / 2, Y = y + 0.075, sh = ['#7e2b22', '#38513a', '#5a3c22', '#8a3a28'][(i + j * 3) % 4];
      p.rect('#e6dcc8', X - 0.008, Y - 0.008, w + 0.016, h + 0.016); p.glass(X, Y, w, h); for (const k of [0.48]) { p.rect('#e6dcc8', X + w * k, Y, 0.006, h); p.solid(X + w * k, Y, 0.006, h); } p.rect('#e6dcc8', X, Y + h * 0.45, w, 0.005); p.solid(X, Y + h * 0.45, w, 0.005);
      p.rect(sh, X - 0.052, Y - 0.004, 0.042, h + 0.008); p.rect(sh, X + w + 0.01, Y - 0.004, 0.042, h + 0.008);
      if (r() < 0.6) { p.rect('#4a3220', X - 0.01, Y + h + 0.006, w + 0.02, 0.014); for (let k = 0; k < 9; k++) p.rect(r() < 0.6 ? '#c8322e' : '#5c8a3c', X - 0.008 + k * 0.0115, Y + h - 0.004 + r() * 0.006, 0.01, 0.012); }
    }
  },
  [L.F_PLASTER](p, r) {
    p.clear(rgb(224, 218, 206)); p.grain(p.N.mid, 0.12); p.rect(gray(120, 0.25), 0, 0.985, 1, 0.015);
    for (let j = 0; j < 4; j++) { p.rect(gray(255, 0.25), 0, j / 4, 1, 0.012); p.rect(gray(110, 0.22), 0, j / 4 + 0.012, 1, 0.004);
      for (let i = 0; i < 4; i++) { const w = 0.082, h = 0.134, X = i / 4 + 0.125 - w / 2, Y = j / 4 + 0.06, sh = ['#6d7f86', '#7a5a44', '#4d6650', '#8b8f8c'][j]; p.rect('#f4efe4', X - 0.012, Y - 0.012, w + 0.024, h + 0.026); p.glass(X, Y, w, h); p.rect('#efe9dc', X + w / 2 - 0.004, Y, 0.008, h); p.solid(X + w / 2 - 0.004, Y, 0.008, h); if (r() < 0.8) { p.rect(sh, X - 0.052, Y - 0.004, 0.041, h + 0.008); p.rect(sh, X + w + 0.011, Y - 0.004, 0.041, h + 0.008); for (let k = 0; k < 8; k++) { p.rect('rgba(0,0,0,.18)', X - 0.05, Y + k * h / 8, 0.037, 0.004); p.rect('rgba(0,0,0,.18)', X + w + 0.013, Y + k * h / 8, 0.037, 0.004); } } } }
    p.grain(p.N.fine, 0.08);
  },
  [L.F_BLOCK](p, r) {
    p.clear(rgb(206, 202, 194)); p.grain(p.N.mid, 0.12);
    for (let j = 0; j < 4; j++) { const y = j / 4; p.rect(gray(120, 0.5), 0, y + 0.238, 1, 0.012);
      for (let i = 0; i < 4; i++) { const x = i / 4; if (i % 2) { p.rect(gray(70), x + 0.02, y + 0.02, 0.21, 0.215); p.glass(x + 0.03, y + 0.03, 0.19, 0.13); p.rect(gray(215), x + 0.12, y + 0.03, 0.008, 0.13); p.solid(x + 0.12, y + 0.03, 0.008, 0.13); p.rect(rgb(176, 184, 188), x + 0.012, y + 0.158, 0.226, 0.078); p.rect(gray(235), x + 0.012, y + 0.152, 0.226, 0.008); }
        else { p.rect(gray(240), x + 0.062, y + 0.05, 0.126, 0.126); p.glass(x + 0.07, y + 0.058, 0.11, 0.11); p.rect(gray(235), x + 0.122, y + 0.058, 0.007, 0.11); p.solid(x + 0.122, y + 0.058, 0.007, 0.11); if (r() < 0.5) { p.rect(gray(225), x + 0.07, y + 0.058, 0.11, 0.04 * r() + 0.02); } } } }
    p.grain(p.N.fine, 0.08);
  },
  [L.F_GLASS](p, r) { p.clear(rgb(150, 156, 160)); for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) p.glass(i / 8 + 0.006, j / 4 + 0.012, 0.113, 0.21, 1.05 + 0.35 * r()); },
  [L.F_SHOP](p, r) {
    p.clear(rgb(196, 188, 174)); p.grain(p.N.mid, 0.15); const C = ['#7a2a26', '#2e4c5c', '#3f5a3a', '#94713a', '#51405e', '#2f3a3a', '#a0522d', '#35506e'];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i / 4, y = j / 4, c = C[(i * 3 + j * 5) % 8]; p.rect(c, x + 0.012, y + 0.03, 0.226, 0.034); p.rect('rgba(255,245,220,.75)', x + 0.05, y + 0.041, 0.1 + 0.05 * r(), 0.012); p.glass(x + 0.02, y + 0.07, 0.13, 0.14, 1.3); p.glass(x + 0.165, y + 0.07, 0.06, 0.175, 1.1); if (r() < 0.55) { p.rect(c, x + 0.012, y + 0.064, 0.15, 0.03); p.solid(x + 0.012, y + 0.064, 0.15, 0.03); for (let k = 0; k < 4; k++) p.rect('rgba(255,255,255,.7)', x + 0.03 + k * 0.036, y + 0.064, 0.018, 0.03); } p.rect(gray(90), x, y + 0.24, 0.25, 0.01); }
  },
  [L.ROAD](p) { p.clear(gray(84)); p.grain(p.N.fine, 0.3); p.grain(p.N.streakV, 0.22); for (const x of [0.045, 0.94]) p.rect(gray(225, 0.9), x, 0, 0.016, 1); p.rect(gray(225, 0.9), 0.493, 0.1, 0.014, 0.36); },
  [L.ASPHALT](p) { p.clear(gray(188)); p.grain(p.N.fine, 0.5); p.grain(p.N.mid, 0.34); },
  [L.PLAIN](p) { p.clear(gray(188)); p.grain(p.N.mid, 0.06); },
  /** Chiffres 0-9, L, R, C en grille 4 × 4, graisse aéronautique. */
  [L.DIGITS](p) {
    p.clear('#000'); const c = p.c; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    [...'0123456789LRC'].forEach((s, i) => { c.save(); c.translate((i % 4) / 4 + 0.125, Math.floor(i / 4) / 4 + 0.225); c.scale(0.001, 0.001); c.font = 'bold 280px Arial, Helvetica, sans-serif'; const w = c.measureText(s).width; c.scale(190 / Math.max(w, s === '1' ? 210 : w), 1); c.fillText(s, 0, 0); c.restore(); });
  },
};

/** Pixels des couches, peints par tranches. */
export async function paintLayers(n, onProgress = () => {}) {
  const data = new Uint8Array(n * n * 4 * LAYERS), p = new Pad(n);
  p.N = { fine: tileNoise(n, 7, [[n / 4, 1], [n / 8, 0.6]]), mid: tileNoise(n, 9, [[4, 1], [9, 0.8], [23, 0.5], [51, 0.3]]), streak: tileNoise(n, 11, [[6, 1, 128], [16, 0.6, 64]]), streakV: tileNoise(n, 13, [[24, 1, 2], [48, 0.5, 4]]) };
  let t = performance.now();
  for (let l = 0; l < LAYERS; l++) {
    PAINT[l](p, rng(100 + l)); const a = p.c.getImageData(0, 0, n, n).data, m = p.m.getImageData(0, 0, n, n).data, o = l * n * n * 4;
    for (let y = 0; y < n; y++) { const d = o + (n - 1 - y) * n * 4; data.set(a.subarray(y * n * 4, (y + 1) * n * 4), d); for (let x = 0; x < n; x++) data[d + x * 4 + 3] = m[(y * n + x) * 4]; }
    if (performance.now() - t > 24) { onProgress(l / LAYERS); await new Promise((r) => setTimeout(r, 0)); t = performance.now(); }
  }
  return data;
}

export async function createTextureArray(renderer, size, anisotropy, onProgress = () => {}) {
  const n = size, data = await paintLayers(n, onProgress);
  const tex = new THREE.DataArrayTexture(data, n, n, LAYERS);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy()); tex.needsUpdate = true; tex.name = 'structures';
  return tex;
}
