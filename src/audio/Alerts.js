import { Loop, sat } from './graph.js';

/**
 * Logique d'alerte (pure, testée). `a` conserve les états d'hystérésis.
 * Renvoie a : { stall, terrain, gear, overspeed, overG } booléens.
 */
export function evalAlerts(a, s, spec, profile, controls, heightAt) {
  const air = !s.onGround && !s.crashed, v = s.velocity, jet = profile.kind === 'jet';
  // --- décrochage : la palette GA se déclenche un peu AVANT le décrochage ---
  const vs = spec.vs + ((spec.vs0 ?? spec.vs) - spec.vs) * s.flaps, nz = Math.max(0.3, s.gForce);
  const near = s.ias < vs * 1.09 * Math.sqrt(nz) && s.alpha > 0.1 && s.ias > vs * 0.35;
  const level = Math.max(s.stall, jet ? (s.buffet - 0.45) * 0.6 : 0);
  a.stall = air && s.agl > 1.5 && (level > (a.stall ? 0.03 : 0.08) || (profile.stallHorn === 'horn' && near));
  // --- relief : trajectoire prolongée en ligne droite ---
  let hit = 0;
  const T = jet ? 7 : 5.5, landing = s.gear > 0.9 && s.ias < spec.vapp * 1.55;
  if (air && s.airspeed > 15) {
    for (let t = T; t > 0.9; t -= T / 5) {
      const x = s.position.x + v.x * t, z = s.position.z + v.z * t;
      if (s.position.y + v.y * t < heightAt(x, z) + (a.terrain ? 12 : 0)) hit = t;
    }
  }
  const closure = hit ? s.agl / hit : 0;
  // en configuration d'approche, seule une descente franche ou un obstacle devant déclenche
  a.terrain = hit > 0 && (!landing || (-s.verticalSpeed > 6.5) || (closure > 9 && s.agl > 25));
  a.closest = hit;
  a.gear = air && !!spec.retractable && s.gear < 0.9 && !controls.gearDown && s.agl < 160 && s.ias < spec.vapp * 1.45 && controls.throttle < 0.6 && s.verticalSpeed < 1;
  const m = a.overspeed ? 0.985 : 1;
  a.overspeed = air && (s.ias > spec.vne * m || (spec.maxMach && s.mach > spec.maxMach * m)
    || (spec.retractable && s.gear > 0.05 && s.ias > spec.vle * 1.03 * m) || (s.flaps > 0.05 && s.ias > spec.vfe * 1.05 * m));
  const k = a.overG ? 0.9 : 0.96;
  a.overG = air && (s.gForce > spec.maxG * k || s.gForce < spec.minG * k);
  return a;
}

export class Alerts {
  constructor(ac, bank, dest) {
    this.state = { stall: false, terrain: false, gear: false, overspeed: false, overG: false, closest: 0 };
    this.t = 0; this.loops = {}; this.world = null;
    this.heightAt = (x, z) => Math.max(this.world.heightAt(x, z), this.world.waterHeightAt?.(x, z) ?? -Infinity);
    for (const n of ['horn', 'hornHigh', 'aoa', 'terrain', 'overspeed', 'overG', 'gearWarn']) this.loops[n] = new Loop(ac, bank.get(n), dest);
  }
  update(dt, f, s, spec, profile, controls, world) {
    if ((this.t -= dt) > 0) return;
    this.t = 0.1;
    this.world = world;
    const a = evalAlerts(this.state, s, spec, profile, controls, this.heightAt);
    const g = f.cockpit ? 1 : f.attached ? 0.72 : 0.45, L = this.loops, o = 0.018;
    // le klaxon à anche force et monte avec l'incidence
    const horn = a.stall ? g * (0.34 + 0.22 * sat(s.stall)) : 0, hr = 0.94 + 0.12 * sat(s.stall * 1.3);
    L.horn.set(profile.stallHorn === 'horn' ? horn : 0, hr, o);
    L.hornHigh.set(profile.stallHorn === 'hornHigh' ? horn * 0.85 : 0, hr, o);
    L.aoa.set(profile.stallHorn === 'aoa' ? horn * 0.8 : 0, 0.85 + 0.35 * sat(s.stall), o);
    // une seule alerte secondaire à la fois, par ordre de gravité
    const second = a.terrain ? 1 : a.gear ? 2 : a.overspeed ? 3 : a.overG ? 4 : 0, q = a.stall ? 0.6 : 1;
    L.terrain.set(second === 1 ? g * q * 0.55 : 0, a.closest && a.closest < 3 ? 1.22 : 1, o);
    L.gearWarn.set(second === 2 ? g * q * 0.4 : 0, 1, o);
    L.overspeed.set(second === 3 ? g * q * 0.3 : 0, 1, o);
    L.overG.set(second === 4 ? g * q * 0.32 : 0, 1, o);
  }
  silence() {
    const st = this.state; st.stall = st.terrain = st.gear = st.overspeed = st.overG = false;
    for (const n in this.loops) this.loops[n].set(0, this.loops[n].rate, 0.02);
    this.t = 0;
  }
}
