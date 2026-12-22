import * as THREE from 'three';
import { TAU, lerp } from './geom.js';

const N = 2048, PI2 = Math.PI / 2;

/** Générateur pseudo-aléatoire déterministe. */
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/**
 * Atlas de livrée (coordonnées nominales 2048×2048) : couleur + relief (tôles, rivets → normal map) + rugosité.
 */
export class Atlas {
  constructor(size, base, rough = 0.3) {
    this.size = size;
    const mk = (s, opt) => { const c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d', opt); g.scale(s / N, s / N); g.lineJoin = 'round'; return g; };
    this.g = mk(size); this.r = mk(1024, { willReadFrequently: true }); this.q = mk(1024);
    this.g.fillStyle = base; this.g.fillRect(0, 0, N, N);
    this.r.fillStyle = '#808080'; this.r.fillRect(0, 0, N, N);
    this.setRough(rough); this.q.fillRect(0, 0, N, N);
  }
  grey(v) { const k = Math.round(v * 255); return `rgb(${k},${k},${k})`; }
  setRough(v) { this.q.fillStyle = this.grey(v); }
  path(g, pts, close) { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); }
  fill(pts, color, rough) { this.g.fillStyle = color; this.path(this.g, pts, true); this.g.fill(); if (rough != null) { this.setRough(rough); this.path(this.q, pts, true); this.q.fill(); } }
  stroke(pts, color, w) { this.g.strokeStyle = color; this.g.lineWidth = w; this.path(this.g, pts); this.g.stroke(); }
  /** Joint de tôle. */
  groove(pts, k = 1) {
    this.stroke(pts.map((p) => [p[0] + 1, p[1] + 1]), `rgba(255,255,255,${0.16 * k})`, 1.4);
    this.stroke(pts, `rgba(14,18,28,${0.42 * k})`, 1.7);
    this.r.strokeStyle = `rgba(0,0,0,${0.8 * k})`; this.r.lineWidth = 2.6; this.path(this.r, pts); this.r.stroke();
  }
  /** Ligne de rivets, pas en pixels. */
  rivets(pts, step = 9, k = 1) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = 0; j < n; j++) {
        const x = lerp(a[0], b[0], j / n), y = lerp(a[1], b[1], j / n);
        this.g.fillStyle = `rgba(20,25,35,${0.2 * k})`; this.g.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
        this.r.fillStyle = `rgba(255,255,255,${0.35 * k})`; this.r.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
      }
    }
  }
  text(str, x, y, h, color, { fx = 1, fy = 1, rot = 0, font = '800', align = 'center', sx = 1, italic = false, family = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif', outline } = {}) {
    const g = this.g; g.save(); g.translate(x, y); g.scale(fx * sx, fy); g.rotate(rot);
    g.font = `${italic ? 'italic ' : ''}${font} ${h}px ${family}`; g.textAlign = align; g.textBaseline = 'middle';
    if (outline) { g.strokeStyle = outline; g.lineWidth = h * 0.12; g.strokeText(str, 0, 0); }
    g.fillStyle = color; g.fillText(str, 0, 0); g.restore();
  }
  /** Salissure : traînées douces dans le sens de l'écoulement (vertical = axe y du canvas si vertical). */
  grime(x, y, w, h, n, seed, { vertical = false, alpha = 0.05, color = '40,36,30' } = {}) {
    const R = rng(seed), g = this.g;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    this.q.save(); this.q.beginPath(); this.q.rect(x, y, w, h); this.q.clip();
    for (let i = 0; i < n; i++) {
      const cx = x + R() * w, cy = y + R() * h, l = 30 + R() * 130, t = 4 + R() * 22, a = alpha * (0.3 + R());
      for (const [c, col, k] of [[g, color, a], [this.q, '190,190,190', a * 2.5]]) {
        c.save(); c.translate(cx, cy); c.scale(vertical ? t : l, vertical ? l : t);
        const G = c.createRadialGradient(0, 0, 0, 0, 0, 1); G.addColorStop(0, `rgba(${col},${k})`); G.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = G; c.fillRect(-1, -1, 2, 2); c.restore();
      }
    }
    this.q.restore(); g.restore();
  }
  /** Tache elliptique douce (suie, ombre de contact). */
  smudge(x, y, rx, ry, color, a) {
    const g = this.g; g.save(); g.translate(x, y); g.scale(rx, ry);
    const G = g.createRadialGradient(0, 0, 0, 0, 0, 1); G.addColorStop(0, `rgba(${color},${a})`); G.addColorStop(0.5, `rgba(${color},${a * 0.45})`); G.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = G; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  textures(aniso, extra) {
    const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    this.g.fillStyle = '#1d2126'; this.g.fillRect(2044.5, 2044.5, 4, 4);
    const color = T(this.g.canvas, true);
    if (!extra) return { color };
    const S = 1024, src = this.r.getImageData(0, 0, S, S), d = src.data, out = new Uint8ClampedArray(d.length);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, l = x ? i - 4 : i, r = x < S - 1 ? i + 4 : i, u = y ? i - S * 4 : i, b = y < S - 1 ? i + S * 4 : i;
      const nx = (d[l] - d[r]) / 255 * 1.6, ny = (d[u] - d[b]) / 255 * 1.6, q = 127 / Math.sqrt(nx * nx + ny * ny + 1);
      out[i] = 128 + nx * q; out[i + 1] = 128 + ny * q; out[i + 2] = 128 + q; out[i + 3] = 255;
    }
    src.data.set(out); this.r.putImageData(src, 0, 0);
    return { color, normal: T(this.r.canvas), rough: T(this.q.canvas) };
  }
}

/** Zone d'atlas d'une coque déroulée (z → x ; φ → y). */
export class HullRegion {
  constructor(atlas, hull, x, y, w, h) {
    Object.assign(this, { a: atlas, hull, x, y, w, h });
    this.kz = w / (hull.z1 - hull.z0);
    this.uv = (z, phi) => { const p = this.px(z, phi); return [p[0] / N, p[1] / N]; };
    /** UV d'un point accolé (nacelles, raccords). */
    this.uvAt = (X, Y, Z) => this.uv(Math.min(Math.max(Z, hull.z0), hull.z1), hull.phiOf(X, Y, Z));
  }
  px(z, phi) { return [this.x + (z - this.hull.z0) * this.kz, this.y + this.h * (1 - (phi + PI2) / TAU)]; }
  pt(z, y, side) { return this.px(z, this.hull.phiAt(z, y, side)); }
  /** Polygone en vue de profil : pts [[z, y]…], côté +1 droit / -1 gauche / 0 les deux. */
  side(side, pts, color, rough) {
    for (const s of side ? [side] : [1, -1]) {
      const P = [];
      pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], (b[1] - a[1]) * 2) / 0.12)); for (let k = 0; k < n; k++) P.push(this.pt(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), s)); });
      this.a.fill(P, color, rough);
    }
  }
  /** Bande circonférentielle complète. */
  band(z0, z1, color, rough) { this.a.fill([this.px(z0, -PI2), this.px(z1, -PI2), this.px(z1, 3 * PI2), this.px(z0, 3 * PI2)], color, rough); }
  frame(z, p0 = -PI2, p1 = 3 * PI2, riv = true, k = 1) {
    const L = [this.px(z, p0), this.px(z, p1)]; this.a.groove(L, k);
    if (riv) for (const e of [-5, 5]) this.a.rivets(L.map((p) => [p[0] + e, p[1]]), 9, k);
  }
  /** Lisse longitudinale à φ constant. */
  stringer(phi, z0, z1, k = 1) { for (const f of [phi, Math.PI - phi]) this.a.groove([this.px(z0, f), this.px(z1, f)], k); }
  panel(z0, z1, p0, p1, both = true, k = 1) { for (const m of both ? [0, 1] : [0]) { const f = (p) => (m ? Math.PI - p : p), P = [this.px(z0, f(p0)), this.px(z1, f(p0)), this.px(z1, f(p1)), this.px(z0, f(p1)), this.px(z0, f(p0))]; this.a.groove(P, k); this.a.rivets(P.map((p) => p), 10, k); } }
  /** Texte lisible sur le flanc (hauteur h en mètres). */
  text(str, z, y, h, color, o = {}) {
    for (const s of o.side ? [o.side] : [1, -1]) {
      const c = this.pt(z, y, s), t = this.pt(z, y + h / 2, s), b = this.pt(z, y - h / 2, s), H = Math.abs(t[1] - b[1]);
      this.a.text(str, c[0], c[1], H, color, { ...o, fx: s > 0 ? -1 : 1, fy: s > 0 ? 1 : -1, sx: (this.kz * h) / H * (o.stretch || 1) });
    }
  }
}

/** Zone d'atlas en projection plane. map(x,y,z) → [a,b] mètres ; rect [a0,b0,a1,b1]. */
export class PlaneRegion {
  constructor(atlas, x, y, w, h, [a0, b0, a1, b1], map, { flip = 1, flipY = 1 } = {}) {
    Object.assign(this, { a: atlas, x, y, w, h, a0, b0, a1, b1, flip, flipY });
    this.ka = w / (a1 - a0); this.kb = h / (b1 - b0);
    this.uv = (X, Y, Z) => { const m = map(X, Y, Z), p = this.px(m[0], m[1]); return [p[0] / N, p[1] / N]; };
  }
  px(a, b) { return [this.x + (a - this.a0) * this.ka, this.y + (b - this.b0) * this.kb]; }
  clip(fn) { for (const g of [this.a.g, this.a.r, this.a.q]) { g.save(); g.beginPath(); g.rect(this.x, this.y, this.w, this.h); g.clip(); } fn(this); for (const g of [this.a.g, this.a.r, this.a.q]) g.restore(); }
  poly(pts, color, rough) { this.a.fill(pts.map((p) => this.px(p[0], p[1])), color, rough); }
  line(pts, k = 1, riv = false) { const P = pts.map((p) => this.px(p[0], p[1])); this.a.groove(P, k); if (riv) { this.a.rivets(P.map((p) => [p[0] - 5, p[1] - 5]), 9, k); this.a.rivets(P.map((p) => [p[0] + 5, p[1] + 5]), 9, k); } }
  text(str, a, b, h, color, o = {}) { const c = this.px(a, b); this.a.text(str, c[0], c[1], h * this.kb, color, { ...o, fx: this.flip, fy: this.flipY, sx: this.ka / this.kb * (o.stretch || 1) }); }
  circle(a, b, r, color) { const c = this.px(a, b), g = this.a.g; g.fillStyle = color; g.beginPath(); g.ellipse(c[0], c[1], r * this.ka, r * this.kb, 0, 0, TAU); g.fill(); }
}

/** Cocarde fictive : étoile des neiges sur disque bleu nuit cerclé d'or. */
export function roundel(reg, a, b, r, low = false) {
  const c = low ? ['#4a5663', '#99a4ae', '#4a5663', '#b9c2ca'] : ['#f2b81a', '#12265c', '#f4f6f8', '#d32030'];
  reg.circle(a, b, r, c[0]); reg.circle(a, b, r * 0.88, c[1]); reg.circle(a, b, r * 0.56, c[2]);
  const star = []; for (let i = 0; i < 12; i++) { const q = (i / 12) * TAU - PI2, l = i % 2 ? r * 0.17 : r * 0.47; star.push([a + Math.cos(q) * l, b + Math.sin(q) * l]); }
  reg.poly(star, c[3]);
}
