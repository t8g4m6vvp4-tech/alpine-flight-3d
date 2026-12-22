import { Vector3, Quaternion, Euler } from 'three';
/** Provisoire (agent physique) : vol cinématique pour tester le reste. */
export class FlightModel {
  constructor(spec, ctx) {
    this.spec = spec; this.ctx = ctx;
    this.state = { position: new Vector3(), quaternion: new Quaternion(), velocity: new Vector3(), angularVelocity: new Vector3(), airspeed: 0, ias: 0, mach: 0, alpha: 0, beta: 0, gForce: 1, gLat: 0, throttle: 0, rpm: 0.5, thrust: 0, afterburner: 0, engineOn: true, flaps: 0, gear: 1, airbrake: 0, elevator: 0, aileron: 0, rudder: 0, stall: 0, buffet: 0, turbulence: 0, onGround: false, wheels: [], agl: 0, verticalSpeed: 0, heading: 0, pitchDeg: 0, rollDeg: 0, crashed: false, damaged: false, inCloud: 0 };
    this.e = new Euler(0, 0, 0, 'YXZ');
  }
  spawn(o) { const s = this.state; s.position.set(o.position.x, o.position.y + (o.onGround ? 1.5 : 0), o.position.z); this.e.set((o.pitch || 0) / 57.3, -o.heading / 57.3, 0); s.quaternion.setFromEuler(this.e); s.airspeed = o.speed; s.onGround = o.onGround; s.gear = o.gearDown ? 1 : 0; s.throttle = o.throttle; }
  step(h, c) {
    const s = this.state, e = this.e;
    e.z += (-c.roll * 1.1 - e.z) * h * 2; e.x += c.pitch * h * 0.5; e.y += (e.z * 0.35 - c.yaw * 0.3) * h;
    s.quaternion.setFromEuler(e); s.throttle += (c.throttle - s.throttle) * h; s.rpm = 0.3 + s.throttle * 0.7;
    s.velocity.set(0, 0, -s.airspeed).applyQuaternion(s.quaternion); s.position.addScaledVector(s.velocity, h);
    s.agl = s.position.y - this.ctx.world.heightAt(s.position.x, s.position.z); s.verticalSpeed = s.velocity.y; s.ias = s.airspeed; s.mach = s.airspeed / 330;
    s.heading = ((-e.y * 57.3) % 360 + 360) % 360; s.pitchDeg = e.x * 57.3; s.rollDeg = -e.z * 57.3; s.elevator = c.pitch; s.aileron = c.roll; s.rudder = c.yaw;
  }
}
