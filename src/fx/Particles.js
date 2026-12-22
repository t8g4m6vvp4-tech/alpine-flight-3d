import { InstanceBuffer, quadGeometry } from './InstanceBuffer.js';
import { PARTICLE_FRAG, PARTICLE_VERT } from './shaders/particles.js';
import { puffAtlas } from './textures.js';

const MAX = 2600;
export const KIND = { smoke: 0, fire: 1, spray: 2, chunk: 3, foam: 4, spark: 5 };

/** Descripteur réutilisé : un émetteur le remplit puis appelle emit(). Vitesse limite = (tx, ty, tz). */
class Seed {
  constructor() { this.x = this.y = this.z = 0; this.clear(); }
  clear() {
    this.kind = 0; this.vx = this.vy = this.vz = 0; this.tx = this.ty = this.tz = 0; this.drag = 1;
    this.s0 = 0.3; this.s1 = 2; this.life = 1; this.age = 0; this.r = this.g = this.b = 0.8; this.a = 0.5;
    this.glow = 0; this.ground = -1e5; this.spin = 0; this.stretch = 0;
  }
}

/**
 * Système de particules unique : trajectoire balistique amortie calculée par le GPU à partir de l'instant de
 * naissance ; le processeur n'écrit qu'à l'émission. Un seul appel de dessin pour tous les effets de tous les avions.
 */
export class Particles {
  constructor(kernel) {
    this.k = kernel; this.p = new Seed(); this.next = 0; this.until = 0; this.limit = MAX; this.high = 0;
    this.data = new InstanceBuffer(MAX, 6);
    this.geometry = quadGeometry(true); this.data.bind(this.geometry);
    this.puff = puffAtlas();
    this.material = kernel.material('fx-particules', PARTICLE_VERT, PARTICLE_FRAG, { uniforms: { uPuff: { value: this.puff } } });
    this.mesh = kernel.mesh('particules', this.geometry, this.material, 20);
  }

  setAmount(q) { this.limit = Math.min(MAX, Math.round(2000 * q)); this.reset(); }

  /** Prépare le descripteur d'un genre donné. */
  seed(kind) { const p = this.p; p.clear(); p.kind = kind; return p; }

  /** Teinte grise ou colorée (albédo linéaire). */
  emit() {
    const { p, k } = this, a = this.data.array, slot = this.next, o = slot * 24, t = k.time - p.age, rnd = k.random;
    a[o] = p.x; a[o + 1] = p.y; a[o + 2] = p.z; a[o + 3] = p.kind;
    a[o + 4] = p.vx; a[o + 5] = p.vy; a[o + 6] = p.vz; a[o + 7] = rnd();
    a[o + 8] = p.tx; a[o + 9] = p.ty; a[o + 10] = p.tz; a[o + 11] = p.drag;
    a[o + 12] = t; a[o + 13] = p.life; a[o + 14] = p.s0; a[o + 15] = p.s1;
    a[o + 16] = p.r; a[o + 17] = p.g; a[o + 18] = p.b; a[o + 19] = p.a;
    a[o + 20] = p.glow; a[o + 21] = p.ground; a[o + 22] = p.spin; a[o + 23] = p.stretch;
    this.data.touch(slot);
    this.next = (slot + 1) % this.limit;
    if (slot >= this.high) this.high = slot + 1;
    if (t + p.life > this.until) this.until = t + p.life;
  }

  update() {
    const on = this.k.time < this.until;
    this.mesh.visible = on;
    if (!on) { this.next = 0; this.high = 0; }        // tout est mort : on repart d'un tampon court
    this.geometry.instanceCount = this.high;
  }

  reset() { this.data.clear(); this.next = this.high = 0; this.until = 0; this.mesh.visible = false; this.geometry.instanceCount = 0; }
  dispose() { this.geometry.dispose(); this.material.dispose(); this.puff.dispose(); }
}
