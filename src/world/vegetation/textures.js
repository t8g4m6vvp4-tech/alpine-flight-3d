/** Feuillages, écorce, roche et herbes dessinés au chargement ; mipmaps à couverture alpha constante. */
import * as THREE from 'three';

const rng = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const pause = () => new Promise((r) => setTimeout(r, 0));
const rgb = (c, k = 1) => `rgb(${c.map((v) => Math.max(0, Math.min(255, v * k | 0))).join(',')})`;

function stroke(g, x0, y0, x1, y1, w, c) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
/** Rameau : tige bordée d'aiguilles des deux côtés. */
function twig(g, r, x, y, a, len, needle, step, col, dens = 1) {
  const cx = Math.cos(a), sy = Math.sin(a); stroke(g, x, y, x + cx * len, y + sy * len, 1.8, 'rgb(70,56,40)');
  for (let t = 0; t < len; t += step) for (const s of [-1, 1]) { if (r() > dens) continue; const b = a + s * (0.75 + 0.45 * r()), l = needle * (0.7 + 0.5 * r()) * (1 - 0.45 * t / len), px = x + cx * t, py = y + sy * t; stroke(g, px, py, px + Math.cos(b) * l, py + Math.sin(b) * l, 2.1, rgb(col, 0.62 + 0.75 * r())); }
}
/** Branche plate, base en bas de carreau, pointe en haut. */
function bough(g, W, H, r, { col, needle, ratio, twigs, angle, sag, dens, blunt }) {
  stroke(g, W / 2, H, W / 2, H * 0.06, 4, 'rgb(74,58,42)');
  for (let i = 0; i < twigs; i++) for (const s of [-1, 1]) {
    const t = (i + r() * 0.8) / twigs, y = H * (0.985 - 0.93 * t), env = Math.min(1, 0.45 + t * 3) * (1 - t) ** blunt, len = W * ratio * env * (0.75 + 0.3 * r()) + 8;
    twig(g, r, W / 2, y, -Math.PI / 2 + s * (angle + 0.2 * r()) + sag * s, len, needle, 3.1, col, dens);
  }
  twig(g, r, W / 2, H * 0.3, -Math.PI / 2, H * 0.27, needle, 3, col, dens);
}
function leaves(g, W, H, r, n, size, col, spread, round) {
  const cx = W / 2, cy = H / 2;
  for (let i = 0; i < 26; i++) { const a = r() * 6.28; stroke(g, cx, cy, cx + Math.cos(a) * W * 0.36, cy + Math.sin(a) * H * 0.36, 1.6, 'rgb(66,54,40)'); }
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * spread * (0.82 + 0.18 * Math.sin(a * 5 + 1)), x = cx + Math.cos(a) * d * W * 0.5, y = cy + Math.sin(a) * d * H * 0.5, s = size * (0.7 + 0.6 * r());
    g.save(); g.translate(x, y); g.scale(W / H, 1); g.rotate(r() * 6.28);  g.fillStyle = rgb(col, 0.55 + 0.4 * (i / n) + 0.4 * r()); g.beginPath(); g.ellipse(0, 0, s, s * round, 0, 0, 6.29); g.fill(); g.restore();
  }
}
function pineTufts(g, W, H, r, col) {
  for (let i = 0; i < 62; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.36, x = W / 2 + Math.cos(a) * d * W, y = H / 2 + Math.sin(a) * d * H, k = 0.55 + 0.35 * i / 62; stroke(g, W / 2, H / 2, x, y, 2, 'rgb(84,66,48)');
    for (let j = 0; j < 46; j++) { const b = r() * 6.28, l = 13 + 13 * r(); stroke(g, x, y, x + Math.cos(b) * l, y + Math.sin(b) * l * 2, 2.2, rgb(col, k + 0.5 * r())); }
  }
}
function blotches(g, W, H, r, base, n, sx, sy, amp) {
  g.fillStyle = rgb(base); g.fillRect(0, 0, W, H);
  for (let i = 0; i < n; i++) { g.globalAlpha = 0.35; g.fillStyle = rgb(base, 1 + (r() - 0.5) * amp); g.beginPath(); g.ellipse(r() * W, r() * H, sx * (0.3 + r()), sy * (0.3 + r()), 0, 0, 6.29); g.fill(); } g.globalAlpha = 1;
}

/** Texture avec chaîne de mipmaps dont la part de pixels opaques reste celle du niveau 0, carreau par carreau. */
function coverageTexture(canvas, tx, ty, aniso, cut = 0.5) {
  let W = canvas.width, H = canvas.height, d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data; const mips = [];
  // fond : couleur moyenne du carreau (évite les liserés)
  const cw = W / tx, ch = H / ty;
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) { let s = [0, 0, 0], n = 1e-3; for (let y = j * ch; y < (j + 1) * ch; y++) for (let x = i * cw; x < (i + 1) * cw; x++) { const o = (y * W + x) * 4, a = d[o + 3]; if (a > 128) { s[0] += d[o]; s[1] += d[o + 1]; s[2] += d[o + 2]; n++; } }
    for (let y = j * ch; y < (j + 1) * ch; y++) for (let x = i * cw; x < (i + 1) * cw; x++) { const o = (y * W + x) * 4, a = d[o + 3] / 255; if (a < 0.6) for (let k = 0; k < 3; k++) d[o + k] = s[k] / n; } }
  d = new Uint8Array(d.buffer); // canvas : première ligne en haut → on retourne
  { const f = new Uint8Array(d.length), R = W * 4; for (let y = 0; y < H; y++) f.set(d.subarray(y * R, y * R + R), (H - 1 - y) * R); d = f; }
  const cover = (D, w, h, i, j) => { const a = w / tx, b = h / ty; let n = 0; for (let y = j * b | 0; y < (j + 1) * b; y++) for (let x = i * a | 0; x < (i + 1) * a; x++) if (D[(y * w + x) * 4 + 3] > cut * 255) n++; return n / (a * b); };
  const want = []; for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) want.push(cover(d, W, H, i, j));
  mips.push({ data: d, width: W, height: H });
  while (W > 1 || H > 1) {
    const w = Math.max(1, W >> 1), h = Math.max(1, H >> 1), o = new Uint8Array(w * h * 4), X = W > 1 ? 4 : 0, Y = H > 1 ? W * 4 : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((y * (H > 1 ? 2 : 1)) * W + x * (W > 1 ? 2 : 1)) * 4, q = (y * w + x) * 4; for (let k = 0; k < 4; k++) o[q + k] = (d[s + k] + d[s + X + k] + d[s + Y + k] + d[s + X + Y + k] + 2) >> 2; }
    if (w >= tx * 4 && h >= ty * 4) for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
      const a = w / tx, b = h / ty, hist = new Uint32Array(256); for (let y = j * b; y < (j + 1) * b; y++) for (let x = i * a; x < (i + 1) * a; x++) hist[o[(y * w + x) * 4 + 3]]++;
      let need = want[j * tx + i] * a * b, t = 255; while (t > 8 && need > 0) need -= hist[t--]; const k = Math.min(3, (cut * 255) / Math.max(20, t));
      for (let y = j * b; y < (j + 1) * b; y++) for (let x = i * a; x < (i + 1) * a; x++) { const q = (y * w + x) * 4 + 3; o[q] = Math.min(255, o[q] * k); }
    }
    mips.push({ data: o, width: w, height: h }); d = o; W = w; H = h;
  }
  const t = new THREE.DataTexture(mips[0].data, mips[0].width, mips[0].height); t.mipmaps = mips; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; t.generateMipmaps = false; t.needsUpdate = true; return t;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export async function foliageTexture(aniso) {
  const W = 256, H = 512, c = canvas(W * 4, H * 2), g = c.getContext('2d', { willReadFrequently: true }), r = rng(7); g.lineCap = 'round';
  const draw = [
    () => bough(g, W, H, r, { col: [68, 80, 56], needle: 17, ratio: 0.5, twigs: 21, angle: 0.62, sag: 0.1, dens: 1, blunt: 0.75 }),
    () => bough(g, W, H, r, { col: [66, 80, 61], needle: 14, ratio: 0.5, twigs: 25, angle: 0.95, sag: 0, dens: 1, blunt: 0.6 }),
    () => bough(g, W, H, r, { col: [98, 112, 70], needle: 15, ratio: 0.5, twigs: 19, angle: 0.7, sag: 0.15, dens: 0.82, blunt: 0.7 }),
    () => leaves(g, W, H, r, 560, 15, [82, 100, 56], 0.94, 0.62),
    () => pineTufts(g, W, H, r, [74, 86, 60]),
    () => leaves(g, W, H, r, 620, 12, [88, 97, 62], 0.95, 0.55),
    () => blotches(g, W, H, r, [92, 82, 74], 900, 5, 26, 0.9),
    () => blotches(g, W, H, r, [142, 138, 130], 700, 16, 26, 0.7),
  ];
  for (let i = 0; i < 8; i++) { // carreau 0 en bas à gauche après retournement
    g.save(); g.beginPath(); g.rect((i % 4) * W, (1 - (i >> 2)) * H, W, H); g.clip(); g.translate((i % 4) * W, (1 - (i >> 2)) * H); draw[i](); g.restore(); await pause();
  }
  return coverageTexture(c, 4, 2, aniso);
}
/** 4 touffes : herbe rase, graminées, fleurs jaunes et blanches, fleurs violettes. */
export function grassTexture(aniso) {
  const W = 256, H = 256, c = canvas(W * 4, H), g = c.getContext('2d', { willReadFrequently: true }), r = rng(21); g.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    g.save(); g.beginPath(); g.rect(k * W, 0, W, H); g.clip(); g.translate(k * W, 0); const col = k === 1 ? [146, 143, 90] : [128, 140, 80];
    for (let i = 0; i < 120; i++) { const x = W * (0.12 + 0.76 * r()), h = H * (0.35 + 0.6 * r()) * (1 - Math.abs(x / W - 0.5) * 0.9), b = (r() - 0.5) * 70; g.strokeStyle = rgb(col, 0.65 + 0.5 * r()); g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, H + 4); g.quadraticCurveTo(x, H - h * 0.6, x + b, H - h); g.stroke(); if (k === 1 && i % 3 === 0) { g.fillStyle = 'rgb(164,150,104)'; g.beginPath(); g.ellipse(x + b, H - h, 3.4, 13, 0.2, 0, 6.3); g.fill(); } }
    if (k > 1) for (let i = 0; i < 9; i++) { const x = W * (0.15 + 0.7 * r()), y = H * (0.12 + 0.4 * r()); stroke(g, x, H, x, y, 2, rgb(col)); g.fillStyle = k === 3 ? 'rgb(142,98,190)' : i % 2 ? 'rgb(238,206,60)' : 'rgb(236,236,226)'; for (let p = 0; p < 6; p++) { g.beginPath(); g.ellipse(x + Math.cos(p * 1.05) * 6, y + Math.sin(p * 1.05) * 6, 5, 5, 0, 0, 6.3); g.fill(); } }
    g.restore();
  }
  return coverageTexture(c, 4, 1, aniso);
}
