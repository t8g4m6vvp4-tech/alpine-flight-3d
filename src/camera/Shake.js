import { Quaternion } from 'three';
import { DEG, clamp, ease, smooth } from './math.js';

const _q = new Quaternion();
const hash = (i, s) => { let h = Math.imul(i ^ (s * 374761393), 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
/** Bruit continu -1..1, dérivée continue. */
export function noise(t, s) { const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10); return hash(i, s) * (1 - u) + hash(i + 1, s) * u; }

/**
 * Vibrations : un fond continu dont la force suit l'état de l'avion, et des secousses ponctuelles (`add`) qui
 * s'amortissent. Tout passe par un bruit continu : jamais de tirage aléatoire par image.
 */
export class Shake {
  constructor() { this.clear(); this.t = 0; }
  clear() { this.trauma = 0; this.fine = 0; this.slow = 0; this.surfT = 0; this.rough = 0.35; }
  add(a) { this.trauma = clamp(this.trauma + a, 0, 1); }

  /** Force du fond selon le vol. `flow` : défilement du sol (rad/s). */
  drive(dt, s, flow, world) {
    let fine = 0, slow = 0;
    if (!s.crashed) {
      if (s.onGround && (this.surfT -= dt) <= 0) {
        this.surfT = 0.25;
        const k = world.surfaceAt ? world.surfaceAt(s.position.x, s.position.z) : 'asphalt';
        this.rough = k === 'asphalt' ? 0.3 : k === 'snow' ? 0.6 : 1;
      }
      const roll = s.onGround ? this.rough * smooth(1.5, 35, s.airspeed) : 0;
      fine = s.buffet * 0.9 + roll * 0.8 + s.afterburner * 0.28 + 0.5 * smooth(0.8, 6, flow) * smooth(35, 160, s.airspeed) + 0.14 * smooth(45, 300, s.airspeed);
      slow = s.turbulence * 0.9 + s.buffet * 0.35;
    }
    this.fine += (Math.min(1.3, fine) - this.fine) * ease(dt, 0.12);
    this.slow += (Math.min(1.3, slow) - this.slow) * ease(dt, 0.25);
    this.trauma *= Math.exp(-dt / 0.42);
    if (this.trauma < 1e-3) this.trauma = 0;
  }

  /** Applique la vibration au plan. gain : réglage du joueur × sensibilité de la vue ; reach : décalage (m). */
  apply(pose, dt, gain, reach) {
    this.t = (this.t + dt) % 4096;
    if (gain <= 0) return;
    const hit = this.trauma * this.trauma, a = this.fine, b = this.slow;
    if (a + b + hit < 2e-3) return;
    // sous 45 images/s, la fréquence baisse pour que le mouvement reste échantillonné
    const t = this.t, f = dt > 0.022 ? 9 : 15, zoom = Math.min(1, pose.fov / 45);
    const amp = (k) => gain * zoom * DEG * (noise(t * f, k) * a * 0.13 + noise(t * 2.1, k + 9) * b * 0.42 + noise(t * 11, k + 17) * hit * 2.2);
    pose.q.multiply(_q.set(amp(1) / 2, amp(2) * 0.4, amp(3) * 0.6, 1).normalize());
    const m = gain * reach * (a * 0.12 + hit);
    pose.p.x += noise(t * f, 4) * m; pose.p.y += noise(t * f, 5) * m; pose.p.z += noise(t * f, 6) * m;
  }
}
