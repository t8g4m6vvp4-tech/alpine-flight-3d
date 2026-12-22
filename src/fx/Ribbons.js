import { InstanceBuffer, quadGeometry } from './InstanceBuffer.js';
import { RIBBON_FRAG, RIBBON_VERT } from './shaders/ribbons.js';

const LONG = 1500, SHORT = 460;

/** Réglages : pas (m), durée (s), largeurs (m, demi), apparition (s), ondulation, texture, anneau court/long. */
export const TRAIL = {
  contrail: { step: 24, life: 75, w0: 0.35, w1: 8, fade: 0.16, wobble: 0.35, texture: 1, r: 0.93, g: 0.95, b: 0.98, ring: 0 },
  vortex: { step: 4, life: 0.8, w0: 0.03, w1: 0.13, fade: 0.0, wobble: 0.5, texture: 0.0, r: 0.93, g: 0.95, b: 0.98, ring: 1 },
  smoke: { step: 4.5, life: 26, w0: 0.28, w1: 5.4, fade: 0.0, wobble: 0.4, texture: 1, r: 0.9, g: 0.9, b: 0.9, ring: 0 },
  wake: { step: 5, life: 9, w0: 0.5, w1: 2.4, fade: 0.05, wobble: 0.12, texture: 2, r: 0.86, g: 0.9, b: 0.92, ring: 1, still: true },
};

/**
 * Longs rubans persistants, tous avions confondus, dans un tampon circulaire d'instances (un appel de dessin).
 * Deux anneaux : les tourbillons brefs n'effacent jamais les traînées durables.
 */
export class Ribbons {
  constructor(kernel) {
    this.k = kernel; this.data = new InstanceBuffer(LONG + SHORT, 7);
    this.heads = [0, 0]; this.base = [0, LONG]; this.size = [LONG, SHORT]; this.until = 0; this.serial = 0;
    this.geometry = quadGeometry(false); this.data.bind(this.geometry); this.geometry.instanceCount = LONG + SHORT;
    this.material = kernel.material('fx-rubans', RIBBON_VERT, RIBBON_FRAG, { side: 2, forceSinglePass: true });
    this.mesh = kernel.mesh('rubans', this.geometry, this.material, 18);
  }

  slot(ring) { const s = this.base[ring] + this.heads[ring]; this.heads[ring] = (this.heads[ring] + 1) % this.size[ring]; return s; }
  trail(style) { return new Trail(this, style); }
  update() { this.mesh.visible = this.k.time < this.until; }
  reset() { this.data.clear(); this.heads[0] = this.heads[1] = 0; this.until = 0; this.serial++; this.mesh.visible = false; }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}

/** Extrémité vivante d'un ruban : étire son dernier segment et en ouvre un nouveau selon distance et virage. */
export class Trail {
  constructor(ribbons, style) {
    this.rb = ribbons; this.st = style; this.slot = -1; this.serial = 0; this.u = 0; this.seed = ribbons.k.random();
    this.ax = this.ay = this.az = 0; this.at = 0; this.dx = 0; this.dy = 0; this.dz = 1;
    this.r = style.r; this.g = style.g; this.b = style.b;
  }

  setColor(c) { this.r = c.r; this.g = c.g; this.b = c.b; }

  /** Point courant (monde), tangente unitaire, intensité 0..1. Intensité nulle : le ruban se termine en fondu. */
  push(x, y, z, dx, dy, dz, strength) {
    const rb = this.rb, k = rb.k, D = k.drift, a = rb.data.array;
    if (this.serial !== rb.serial) { this.slot = -1; this.serial = rb.serial; }
    if (this.slot < 0 && strength <= 0.01) return;
    if (!this.st.still) { x -= D.x; y -= D.y; z -= D.z; }
    if (this.slot >= 0) {
      const ex = x - this.ax, ey = y - this.ay, ez = z - this.az, len = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (len > 600) { this.slot = -1; return; }     // téléportation
      const o = this.slot * 28, end = strength <= 0.01;
      a[o + 4] = x; a[o + 5] = y; a[o + 6] = z; a[o + 7] = k.time;
      a[o + 12] = dx; a[o + 13] = dy; a[o + 14] = dz; a[o + 15] = end ? 0 : strength;
      a[o + 21] = this.u + len;
      rb.data.touch(this.slot);
      if (end) { this.slot = -1; return; }
      const turn = dx * this.dx + dy * this.dy + dz * this.dz;
      if (len < this.st.step && (turn > 0.9985 || len < this.st.step * 0.2)) return;
      this.u += len;
    }
    this.#open(x, y, z, dx, dy, dz, strength, a);
  }

  #open(x, y, z, dx, dy, dz, strength, a) {
    const rb = this.rb, st = this.st, k = rb.k, s = this.slot = rb.slot(st.ring), o = s * 28;
    this.ax = x; this.ay = y; this.az = z; this.dx = dx; this.dy = dy; this.dz = dz;
    a[o] = a[o + 4] = x; a[o + 1] = a[o + 5] = y; a[o + 2] = a[o + 6] = z; a[o + 3] = a[o + 7] = k.time;
    a[o + 8] = a[o + 12] = dx; a[o + 9] = a[o + 13] = dy; a[o + 10] = a[o + 14] = dz; a[o + 11] = a[o + 15] = strength;
    a[o + 16] = this.r; a[o + 17] = this.g; a[o + 18] = this.b; a[o + 19] = st.life;
    a[o + 20] = a[o + 21] = this.u; a[o + 22] = st.w0; a[o + 23] = st.w1;
    a[o + 24] = st.fade; a[o + 25] = st.wobble; a[o + 26] = st.texture; a[o + 27] = this.seed;
    rb.data.touch(s);
    rb.until = Math.max(rb.until, k.time + st.life);
  }
}
