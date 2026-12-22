import { Vector3 } from 'three';
import { ChaseView } from './ChaseView.js';
import { Clearance } from './Clearance.js';
import { DEG, Spring, UP, aimAt, clamp, mix, smooth } from './math.js';

const _o = new Vector3(), ZERO = new Vector3();
const orbit = (az, el, r, out) => out.set(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r);

/** Plan large : orbite lente autour de l'avion, horizon toujours droit. */
export class FarView {
  constructor(ctx) { this.ctx = ctx; this.zoom = new Spring(0, 9); this.safe = new Clearance(ctx, { soft: 6, hard: 2 }); this.t = 0; this.az = 0; }
  snap() {
    const a = this.ctx.aircraft; if (!a) return;
    // départ de trois quarts arrière, du côté éclairé
    _o.set(0, 0, 1).applyQuaternion(a.render.quaternion);
    const back = Math.atan2(_o.x, _o.z), sun = this.ctx.env?.sunDir, side = sun && Math.sin(Math.atan2(sun.x, sun.z) - back) < 0 ? -1 : 1;
    this.az = back + side * 0.75; this.dir = side; this.t = 0; this.zoom.set(this._goal()); this.safe.reset();
  }
  _goal() { return Math.log(clamp(this.ctx.settings.get('cameraZoom') || 1, 0.45, 2.5)); }
  step(dt) { this.t += dt; this.az += (this.dir || 1) * 3.6 * DEG * dt; }
  pose(out, dt, a, look) {
    this.zoom.to(this._goal(), dt);
    const D = ChaseView.distance(a.spec), R = D * 3.6 * Math.exp(-this.zoom.x), el = 13 * DEG + 6 * DEG * Math.sin(this.t * 0.11);
    out.fov = 40;
    orbit(this.az + look.yaw, clamp(el + look.pitch, -60 * DEG, 85 * DEG), R, _o);
    out.p.copy(a.render.position).add(_o);
    this.safe.ground(out.p, a.render.position, a.state.velocity, dt);
    this.safe.obstacles(out.p, a.render.position, a.state.velocity, dt, 2);
    return aimAt(out, a.render.position, UP, 0, -0.06, this.ctx.camera.aspect);
  }
}

/** Après un accident : la caméra recule et tourne lentement autour de l'épave. */
export class CrashView {
  constructor(ctx) { this.ctx = ctx; this.safe = new Clearance(ctx, { soft: 4, hard: 2 }); this.target = new Vector3(); this.t = 0; }
  start(from, a) {
    this.target.copy(a.render.position); this.t = 0;
    _o.subVectors(from.p, this.target);
    const r = _o.length(); this.R = 1.9 * ChaseView.distance(a.spec);
    this.r0 = clamp(r, 0.5 * this.R, 4 * this.R); this.az = Math.atan2(_o.x, _o.z); this.el0 = clamp(Math.asin(clamp(_o.y / Math.max(r, 0.1), -1, 1)), 0.05, 1.1);
    this.safe.reset();
  }
  step(dt, a) { this.t += dt; this.target.lerp(a.render.position, 1 - Math.exp(-dt * 4)); this.az += 7 * DEG * smooth(0, 2.5, this.t) * dt; }
  pose(out, dt, a, look) {
    const k = smooth(0, 3.5, this.t);
    orbit(this.az + look.yaw, clamp(mix(this.el0, 17 * DEG, k) + look.pitch, 4 * DEG, 80 * DEG), mix(this.r0, this.R, k), _o);
    out.p.copy(this.target).add(_o); out.fov = mix(52, 44, k);
    this.safe.ground(out.p, this.target, ZERO, dt); this.safe.obstacles(out.p, this.target, ZERO, dt, 1.5);
    return aimAt(out, this.target, UP, 0, 0.04, this.ctx.camera.aspect);
  }
}
