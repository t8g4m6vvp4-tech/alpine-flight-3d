import { Vector3 } from 'three';
import { FlightModel } from '../src/physics/FlightModel.js';
import { SPECS } from '../src/physics/aircraftSpecs.js';
import { Colliders } from '../src/physics/Colliders.js';

export const H = 1 / 120, DEG = Math.PI / 180;
export { SPECS };

/** Monde plat par défaut ; tout est surchargeable. */
export function flatWorld(o = {}) {
  return {
    size: 40960, heightAt: () => 0, waterHeightAt: () => -Infinity, surfaceAt: () => 'asphalt',
    normalAt(x, z, out) {
      const e = 0.5, a = this.heightAt(x - e, z) - this.heightAt(x + e, z), b = this.heightAt(x, z - e) - this.heightAt(x, z + e), l = Math.hypot(a, 2 * e, b);
      out.x = a / l; out.y = (2 * e) / l; out.z = b / l; return out;
    }, ...o,
  };
}

export function makeSim(id, { mode = 'assisted', world, wind, autoRudder = true } = {}) {
  const spec = SPECS[id], events = [], settings = { flightMode: mode, autoRudder };
  const ctx = {
    world: world || flatWorld(), colliders: new Colliders(), systems: {}, time: 0, playing: true,
    settings: { get: (k) => settings[k], set: (k, v) => { settings[k] = v; } },
    env: { wetness: 0, wind: new Vector3(), windAt: wind || ((p, t, out) => out.set(0, 0, 0)) },
    controls: { pitch: 0, roll: 0, yaw: 0, throttle: 0, afterburner: false, brake: 0, gearDown: true, flaps: 0, airbrake: 0, engineOn: true },
  };
  const sim = { ctx, spec, events, c: ctx.controls, t: 0 };
  ctx.bus = { emit: (name, data) => events.push({ name, t: sim.t, data: data && typeof data === 'object' ? { ...data } : data }) };
  const model = new FlightModel(spec, ctx);
  sim.model = model; sim.s = model.state;
  ctx.aircraft = { id, spec, state: model.state, model };
  sim.air = (o = {}) => {
    sim.c.gearDown = o.gearDown ?? !spec.retractable; sim.c.throttle = o.throttle ?? 0.6; sim.c.flaps = o.flaps || 0; sim.c.engineOn = o.engineOn !== false;
    model.spawn({ position: { x: o.x || 0, y: o.y ?? 2000, z: o.z || 0 }, heading: o.heading || 0, pitch: o.pitch || 0, roll: o.roll || 0, speed: o.speed ?? spec.cruiseSpeed, onGround: false, gearDown: sim.c.gearDown, throttle: sim.c.throttle, engineOn: sim.c.engineOn, flaps: sim.c.flaps });
    return sim;
  };
  sim.runway = (o = {}) => {
    sim.c.gearDown = true; sim.c.throttle = 0; sim.c.flaps = o.flaps || 0;
    const x = o.x || 0, z = o.z || 0;
    model.spawn({ position: { x, y: ctx.world.heightAt(x, z), z }, heading: o.heading || 0, pitch: o.pitch || 0, speed: o.speed || 0, onGround: true, gearDown: true, throttle: 0, engineOn: true, flaps: sim.c.flaps });
    return sim;
  };
  /** Avance de `seconds` ; fn(t, sim) avant chaque pas, rendre true arrête. */
  sim.run = (seconds, fn) => {
    const n = Math.round(seconds / H);
    for (let i = 0; i < n; i++) {
      if (fn && fn(i * H, sim) === true) return i * H;
      ctx.time += H; sim.t += H;
      model.step(H, sim.c);
    }
    return seconds;
  };
  sim.count = (name) => events.filter((e) => e.name === name).length;
  sim.first = (name) => events.find((e) => e.name === name);
  sim.energy = () => sim.s.position.y + sim.s.velocity.lengthSq() / 19.6133;
  return sim;
}

export function isFiniteState(s) {
  const q = s.quaternion, p = s.position, v = s.velocity, w = s.angularVelocity;
  return [p.x, p.y, p.z, v.x, v.y, v.z, w.x, w.y, w.z, q.x, q.y, q.z, q.w, s.airspeed, s.ias, s.mach, s.alpha, s.beta, s.gForce, s.gLat, s.throttle, s.rpm, s.thrust,
    s.elevator, s.aileron, s.rudder, s.stall, s.buffet, s.turbulence, s.agl, s.heading, s.pitchDeg, s.rollDeg, ...s.wheels.flatMap((x) => [x.compression, x.spin, x.skid, x.position.x, x.position.y])].every(Number.isFinite);
}

/** Générateur pseudo-aléatoire déterministe. */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
