import { DEG, clamp, ease } from './math.js';

const SENS = 0.3 * DEG, HOLD = 1.5, TAU = Math.PI * 2;

/** Regard au doigt : angles ajoutés à la vue, inertie au lâcher puis recentrage après un court délai. */
export class FreeLook {
  constructor() { this.clear(); }
  clear() { this.yaw = this.pitch = this.vy = this.vp = this.px = this.py = 0; this.held = false; this.idle = 99; this.back = 0; this.weight = 0; }
  drag(e) { this.px += e.dx || 0; this.py += e.dy || 0; this.held = true; this.idle = 0; this.back = 0; }
  release() { if (this.held) { this.held = false; this.idle = 0; } }
  get active() { return this.held || this.yaw !== 0 || this.pitch !== 0; }

  /** Bornes en radians ; maxYaw = Infinity : tour complet. */
  update(dt, maxYaw, minPitch, maxPitch, recenter = true) {
    if (dt <= 0) return;
    this.idle += dt;
    if (this.held && this.idle > 10) this.release();
    if (this.held) {
      const dy = -this.px * SENS, dp = this.py * SENS, k = ease(dt, 0.05);
      this.yaw += dy; this.pitch += dp; this.px = this.py = 0;
      this.vy += (dy / dt - this.vy) * k; this.vp += (dp / dt - this.vp) * k;
    } else {
      const f = Math.exp(-dt / 0.28), g = 0.28 * (1 - f);
      this.yaw += clamp(this.vy, -7, 7) * g; this.pitch += clamp(this.vp, -5, 5) * g; this.vy *= f; this.vp *= f;
      if (recenter && this.idle > HOLD && (this.yaw || this.pitch)) {
        if (maxYaw === Infinity) this.yaw -= Math.round(this.yaw / TAU) * TAU;      // par le plus court
        this.back = Math.min(1, this.back + dt / 0.9);
        const k = ease(dt, 0.38 / Math.max(0.02, this.back * this.back));
        this.yaw -= this.yaw * k; this.pitch -= this.pitch * k;
        if (Math.abs(this.yaw) + Math.abs(this.pitch) < 2e-4) this.yaw = this.pitch = this.vy = this.vp = 0;
      }
    }
    if (Math.abs(this.yaw) > maxYaw) { this.yaw = clamp(this.yaw, -maxYaw, maxYaw); this.vy = 0; }
    if (this.pitch > maxPitch || this.pitch < minPitch) { this.pitch = clamp(this.pitch, minPitch, maxPitch); this.vp = 0; }
    const w = Math.min(1, (Math.abs(this.yaw) + Math.abs(this.pitch)) / 0.5);
    this.weight = w * w * (3 - 2 * w);
  }
}
