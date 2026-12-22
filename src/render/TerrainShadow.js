import { halfTexture } from './atmosphere.js';
import { toHalf as half } from './half.js';

const YOFF = 2000, NONE = -30000;

/**
 * Carte d'ombre du relief. Pour chaque cellule, altitude du « plafond d'ombre » : tout point au-dessus est
 * éclairé, tout point au-dessous est à l'ombre d'une crête (vaut donc aussi dans l'air). Calcul CPU par
 * balayage O(N²) depuis le côté du soleil, étalé sur plusieurs images. La texture contient deux états
 * successifs (rg / ba) fondus dans le temps : les ombres glissent sans saut.
 */
export class TerrainShadow {
  constructor(world, n) {
    this.world = world; this.n = n; this.size = world.size; this.cell = world.size / n;
    this.h = new Float32Array(n * n);
    this.S = new Float32Array(n * n);   // max(relief, plafond)
    this.D = new Float32Array(n * n);   // distance à l'obstacle
    this.tex = halfTexture(n, n);
    const d = this.tex.image.data;
    for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 2] = half(NONE); d[i + 1] = d[i + 3] = half(1); }
    this.slot = 0; this.mix = 0; this.k = -1; this.pending = false;
    this.lx = 0; this.lz = 1; this.tan = 1; this.last = { x: 9, y: 9, z: 9 };
  }

  async init(progress) {
    const { n, cell, size, h, world } = this;
    for (let j = 0; j < n; j++) {
      const z = (j + 0.5) * cell - size / 2;
      for (let i = 0; i < n; i++) h[j * n + i] = world.heightAt((i + 0.5) * cell - size / 2, z);
      if (j % 32 === 31) await progress(j / n);
    }
  }

  /** Altitude basse représentative (15e centile) autour d'un point : niveau des brumes de vallée. */
  valleyLevel(x, z, radius = 5000) {
    const { n, cell, size, h } = this, step = radius / 5;
    let a = 1e9, b = 1e9, c = 1e9;
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const u = ((x + i * step + size / 2) / cell) | 0, v = ((z + j * step + size / 2) / cell) | 0;
      if (u < 0 || v < 0 || u >= n || v >= n) continue;
      const y = h[v * n + u];
      if (y < a) { c = b; b = a; a = y; } else if (y < b) { c = b; b = y; } else if (y < c) c = y;
    }
    return c < 1e9 ? c : this.world.meta.minHeight ?? 0;
  }

  _begin(dir) {
    const l = Math.hypot(dir.x, dir.z) || 1e-4;
    this.lx = dir.x / l; this.lz = dir.z / l; this.tan = Math.max(dir.y / l, 0.012);
    this.last.x = dir.x; this.last.y = dir.y; this.last.z = dir.z;
    this.k = 0;
  }

  _rows(count) {
    const { n, h, S, D, lx, lz, tan, cell } = this, data = this.tex.image.data;
    const alongX = Math.abs(lx) >= Math.abs(lz), M = alongX ? lx : lz, m = alongX ? lz : lx;
    const sgn = M > 0 ? 1 : -1, off = m / Math.abs(M), len = cell / Math.abs(M), drop = len * tan;
    const sM = alongX ? 1 : n, sN = alongX ? n : 1, ch = this.slot ? 0 : 2; // on écrit l'état non affiché
    const w0 = 7 + 0.5 * drop, end = Math.min(n, this.k + count);
    for (; this.k < end; this.k++) {
      const row = sgn > 0 ? n - 1 - this.k : this.k, base = row * sM, prev = base + sgn * sM, first = this.k === 0;
      for (let q = 0; q < n; q++) {
        const id = base + q * sN;
        let s = -1e5, t = 0;
        if (!first) {
          const f = q + off, q0 = Math.floor(f), fr = f - q0;
          const i0 = prev + (q0 < 0 ? 0 : q0 >= n ? n - 1 : q0) * sN, i1 = prev + (q0 + 1 < 0 ? 0 : q0 + 1 >= n ? n - 1 : q0 + 1) * sN;
          s = S[i0] * (1 - fr) + S[i1] * fr - drop;
          t = (fr < 0.5 ? D[i0] : D[i1]) + len;
        }
        const y = h[id], w = w0 + t * 0.0055, o = id * 4 + ch, c = s - w - YOFF;
        if (y >= s) { S[id] = y; D[id] = 0; } else { S[id] = s; D[id] = t; }
        data[o] = half(c > NONE ? c : NONE); data[o + 1] = half(w);
      }
    }
    if (this.k >= n) { this.k = -1; this.pending = true; this.tex.needsUpdate = true; }
  }

  /** Recalcul immédiat (changement d'heure brutal, départ). */
  force(dir) {
    this._begin(dir); this._rows(this.n);
    this.slot ^= 1; this.mix = this.slot; this.pending = false;
  }

  /** slots : ordonnanceur partagé (core/FrameSlots.js) ; sans lui, une tranche à chaque image. */
  update(dt, dir, fade = 1.2, slots = null) {
    const L = this.last, jump = Math.hypot(dir.x - L.x, dir.y - L.y, dir.z - L.z);
    if (jump > 0.06) { this.force(dir); return; }
    if (this.pending) {
      const to = this.slot ? 0 : 1, d = dt / fade;
      this.mix = to ? Math.min(1, this.mix + d) : Math.max(0, this.mix - d);
      if (this.mix === to) { this.slot = to; this.pending = false; }
    } else if (this.k >= 0) { if (!slots || slots.claim('ombres du relief')) this._rows(Math.ceil(this.n / 24)); }
    else if (jump > 0.0006) this._begin(dir);
  }
}
TerrainShadow.YOFF = YOFF;
