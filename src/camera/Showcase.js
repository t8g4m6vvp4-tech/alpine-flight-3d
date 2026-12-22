import { Euler, Vector3 } from 'three';
import { SPECS } from '../physics/aircraftSpecs.js';
import { surfaceY } from './Clearance.js';
import { DEG, Spring, UP, aimAt, clamp } from './math.js';

const _t = new Vector3(), _e = new Euler(0, 0, 0, 'YXZ');

/** Présentation d'un avion sur le parking de Valmont, en orbite lente. L'avion est rendu tel quel à la sortie. */
export class Showcase {
  constructor(ctx) {
    this.ctx = ctx; this.id = null; this.visual = null; this.az = 0; this.t = 0; this.x = new Spring(0, 5); this.y = new Spring(0, 5); this.r = new Spring(20, 5); this.goalX = this.goalY = 0; this.scale = 1;
    // avion à l'arrêt, moteur coupé, tel que l'attendent les animations du modèle
    this.state = { rpm: 0, throttle: 0, afterburner: 0, thrust: 0, engineOn: false, gear: 1, flaps: 0, airbrake: 0, elevator: 0, aileron: 0, rudder: 0, alpha: 0, beta: 0, gForce: 1, gLat: 0, airspeed: 0, ias: 0, mach: 0, stall: 0, buffet: 0, turbulence: 0, agl: 0, verticalSpeed: 0, heading: 0, pitchDeg: 0, rollDeg: 0, onGround: true, crashed: false, damaged: false, inCloud: 0, position: new Vector3(), velocity: new Vector3(), angularVelocity: new Vector3(), wheels: [0, 1, 2].map(() => ({ contact: true, compression: 0.36, spin: 0, skid: 0, position: new Vector3() })) };
    this.controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, afterburner: false, brake: 1, gearDown: true, flaps: 0, airbrake: 0, engineOn: false };
  }

  /** Emplacement dégagé du parking, choisi une fois. */
  _spot() {
    if (this.spot) return this.spot;
    const { world, colliders } = this.ctx, ap = world.meta.airports.find((a) => a.id === 'valmont') || world.meta.airports[0], k = ap.apron, h = k.heading * DEG;
    let best = null, score = -1;
    for (let i = 0; i < 25; i++) {
      const u = ((i % 5) - 2) * k.d * 0.18, v = (Math.floor(i / 5) - 2) * k.w * 0.16;
      const x = k.x + Math.sin(h) * u + Math.cos(h) * v, z = k.z - Math.cos(h) * u + Math.sin(h) * v;
      _t.set(x, world.heightAt(x, z) + 3, z);
      let r = 60; while (r > 10 && colliders?.near(_t, r)) r -= 10;
      const s = r - (Math.abs(u) + Math.abs(v)) * 0.02;
      if (s > score) { score = s; best = { x, z, y: world.heightAt(x, z), heading: h - 0.6 }; }
    }
    return (this.spot = best);
  }

  /** o : { x, y } point de l'écran où centrer l'avion (-1..1), { distance } facteur d'éloignement. */
  show(id, o) {
    if (o) { this.goalX = o.x ?? 0; this.goalY = o.y ?? 0; this.scale = o.distance || 1; }
    if (id === this.id) return false;
    const first = !this.id;
    this.hide();
    const v = this.ctx.game?._visuals?.get(id), spec = SPECS[id];
    if (!v || !spec) return false;
    this.id = id; this.visual = v; this.spec = spec;
    const s = this._spot(), [a, b] = spec.wheels, sit = 0.36;
    _e.set(Math.atan((a.y + a.travel * sit - b.y - b.travel * sit) / (a.z - b.z)), -s.heading, 0);
    v.group.quaternion.setFromEuler(_e);
    v.group.position.set(s.x, s.y, s.z);
    // les roues principales touchent le sol une fois l'assiette de parking appliquée
    _t.set(0, b.y + b.travel * sit, b.z).applyQuaternion(v.group.quaternion);
    v.group.position.y -= _t.y;
    v.group.visible = true; this.state.position.copy(v.group.position);
    v.setCockpitView?.(false);
    if (first) { this.az = -s.heading + 180 * DEG - 0.65; this.x.set(this.goalX); this.y.set(this.goalY); this.r.set(this._radius()); }
    return first;
  }
  _radius() { return (0.72 * this.spec.length + 0.72 * this.spec.wingSpan) * 1.12 * this.scale; }

  hide() {
    if (!this.visual) return;
    if (this.ctx.aircraft?.visual !== this.visual) this.visual.group.visible = false;
    this.visual = null; this.id = null;
  }

  update(dt, out, look, zoom) {
    this.t += dt;
    if (!look.held) this.az += 9 * DEG * dt * (1 - look.weight);
    this.visual.update(dt, this.state, this.controls);
    const aspect = this.ctx.camera.aspect, r = this.r.to(this._radius() * Math.exp(-zoom) * Math.max(1, 1.8 / aspect), dt);
    const el = clamp(8 * DEG + 3 * DEG * Math.sin(this.t * 0.17) + look.pitch, 2 * DEG, 75 * DEG), az = this.az + look.yaw;
    _t.set(0, (this.spec.finTopY + this.spec.wheels[1].y) / 2, (this.spec.noseZ + this.spec.tailZ) / 2).applyQuaternion(this.visual.group.quaternion).add(this.visual.group.position);
    out.p.set(_t.x + Math.sin(az) * Math.cos(el) * r, _t.y + Math.sin(el) * r, _t.z + Math.cos(az) * Math.cos(el) * r);
    out.p.y = Math.max(out.p.y, surfaceY(this.ctx.world, out.p.x, out.p.z) + 1);
    out.fov = 38;
    aimAt(out, _t, UP, this.x.to(this.goalX, dt), this.y.to(this.goalY, dt), aspect);
  }
}
