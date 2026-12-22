import { Quaternion, Vector3 } from 'three';
import { DEG, Spring, clamp, smooth } from './math.js';

const _e = new Vector3(), _u = new Vector3(), _r = new Vector3(), _q = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

/** Vue du pilote : tête souple sous les forces, regard qui accompagne le virage. */
export class CockpitView {
  constructor(ctx) {
    this.ctx = ctx; this.zoomLn = 0;
    this.x = new Spring(0, 7); this.y = new Spring(0, 7); this.z = new Spring(0, 5);
    this.yaw = new Spring(0, 3.2); this.pitch = new Spring(0, 3.2); this.roll = new Spring(0, 3.2); this.fov = new Spring(58, 3); this.zoom = new Spring(0, 9);
    this.v = this.ax = 0;
  }
  snap() { for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'roll']) this[k].set(0); this.zoomLn = 0; this.zoom.set(0); const a = this.ctx.aircraft; this.v = a ? a.state.airspeed : 0; this.ax = 0; this.fov.set(58); }

  step(dt, a) {
    if (dt <= 0) return;
    const s = a.state, w = s.angularVelocity, up = smooth(-0.2, 0.5, _u.set(0, 1, 0).applyQuaternion(a.render.quaternion).y);
    const bank = clamp(-_r.set(1, 0, 0).applyQuaternion(a.render.quaternion).y, -1, 1) * up * (s.onGround ? 0 : 1);
    this.ax += (clamp((s.airspeed - this.v) / dt, -30, 30) - this.ax) * Math.min(1, dt * 6); this.v = s.airspeed;
    this.x.to(clamp(-s.gLat * 0.03, -0.05, 0.05), dt);
    this.y.to(clamp((s.gForce - 1) * -0.011, -0.07, 0.05), dt);
    this.z.to(clamp(this.ax * 0.004, -0.04, 0.05), dt);
    this.yaw.to(clamp(-bank * 0.2 + clamp(w.y, -1, 1) * 0.12, -0.26, 0.26), dt);
    this.pitch.to(clamp(Math.abs(bank) * 0.05 + clamp(w.x, -0.6, 1) * 0.12, -0.08, 0.16), dt);
    this.roll.to(clamp(bank * 0.13, -0.13, 0.13), dt);
    this.fov.to(58 + 5 * clamp(s.airspeed / Math.max(a.spec.maxLevelSpeed, 1), 0, 1.1) + 2.5 * (a.spec.hasAfterburner ? s.afterburner : 0), dt);
  }

  pose(out, dt, a, look) {
    const eye = a.visual?.anchors?.cockpitEye || a.spec.cockpitEye, q = a.render.quaternion;
    this.zoom.to(this.zoomLn, dt);
    const yaw = look.yaw, k = 1 - look.weight;
    // en regardant derrière soi, le buste se décale : l'œil ne traverse pas l'appuie-tête
    _e.set(eye.x + this.x.x - Math.sin(yaw) * 0.05, eye.y + this.y.x, eye.z + this.z.x - (1 - Math.cos(yaw)) * 0.06);
    out.p.copy(_e).applyQuaternion(q).add(a.render.position);
    out.q.copy(q).multiply(_q.setFromAxisAngle(Y, yaw + this.yaw.x * k)).multiply(_q.setFromAxisAngle(X, look.pitch + (this.pitch.x - 0.05) * k)).multiply(_q.setFromAxisAngle(Z, this.roll.x * k));
    out.fov = 2 * Math.atan(Math.tan(this.fov.x * DEG / 2) * Math.exp(-this.zoom.x)) / DEG;
    return out;
  }
}
