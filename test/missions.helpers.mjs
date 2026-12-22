/** Outils communs aux tests des missions : vrai relief, vrai modèle de vol, pilotes de tracé et de plané. */
import { stickForBank } from '../src/physics/FlightControls.js';
import { WorldData } from '../src/world/WorldData.js';
import { makeSim, H, DEG, SPECS } from './physics.helpers.mjs';
import { wrapDeg, headingOf, clamp, findRunway, runwayFrame } from '../src/missions/geo.js';
import { radiusAt } from '../src/missions/path.js';

export { makeSim, H, DEG, SPECS };
export const world = await WorldData.load();

/**
 * Pilote de tracé : point de mire à distance variable, inclinaison = accélération latérale nécessaire, vitesse limitée
 * par la courbure à venir. Il n'écrit que des commandes normalisées, en mode assisté ou en simulation.
 */
export class CoursePilot {
  constructor(sim, course, o = {}) {
    this.m = sim; this.c = course; this.i = 0;
    const id = sim.spec.id;
    this.vMax = o.vMax ?? { trainer: 66, aero: 100, fighter: 255 }[id];
    this.nMax = o.nMax ?? { trainer: 1.49, aero: 4, fighter: 4.5 }[id];
    this.look = o.look ?? { trainer: 1.9, aero: 1.25, fighter: 1.9 }[id];
    this.bankMax = { trainer: 62, aero: 72, fighter: 72 }[id]; this.n = { trainer: 4.2, aero: 7, fighter: 7.5 }[id];
    this.pMax = { trainer: 1.15, aero: 6, fighter: 4.4 }[id];
    this.assisted = sim.ctx.settings.get('flightMode') !== 'simulation'; this.jet = id === 'fighter';
    if (this.assisted) { this.look *= id === 'trainer' ? 1 : 1.5; this.nMax = Math.min(this.nMax, 1 / Math.cos(0.77 * this.bankMax * DEG)); }
    const p = course.path;
    this.vLim = p.map((_, i) => Math.min(this.vMax, Math.sqrt(radiusAt(p, clamp(i, 2, p.length - 3), 2) * 9.81 * Math.sqrt(this.nMax ** 2 - 1)) * 0.93));
    const dec = { trainer: 1.2, aero: 2.5, fighter: 6 }[id];
    for (let i = p.length - 2; i >= 0; i--) this.vLim[i] = Math.min(this.vLim[i], Math.sqrt(this.vLim[i + 1] ** 2 + 2 * dec * course.ds));
  }
  update() {
    const s = this.m.s, c = this.m.c, p = this.c.path, ds = this.c.ds, x = s.position;
    while (this.i < p.length - 2 && (p[this.i + 1].x - x.x) * p[this.i].tx + (p[this.i + 1].z - x.z) * p[this.i].tz < 0) this.i++;
    const V = Math.max(20, s.airspeed), L = Math.max(60, V * this.look);
    const u = this.i + L / ds, k = Math.min(p.length - 2, u | 0), t = clamp(u - k, 0, 1);
    let tx = p[k].x + (p[k + 1].x - p[k].x) * t, tz = p[k].z + (p[k + 1].z - p[k].z) * t, ty = p[k].y + (p[k + 1].y - p[k].y) * t;
    if (u > p.length - 1) { const e = p[p.length - 1], d = (u - p.length + 1) * ds; tx = e.x + e.tx * d; tz = e.z + e.tz * d; ty = e.y; }
    const dx = tx - x.x, dz = tz - x.z, d = Math.hypot(dx, dz);
    const eta = wrapDeg(headingOf(dx, dz) - headingOf(s.velocity.x, s.velocity.z)) * DEG;
    const a = (2 * V * V * Math.sin(clamp(eta, -1.5, 1.5))) / d;
    const gam = Math.atan2(ty - x.y, d), eg = gam - Math.atan2(s.velocity.y, Math.hypot(s.velocity.x, s.velocity.z));
    if (this.assisted) {
      // manche dosé dans la zone « inclinaison demandée » du mode assisté
      const phi = Math.atan(a / 9.81) / DEG, pitch = (eg * 1.5 * V) / 9.81 / (this.n - 1);
      c.pitch = Math.abs(pitch) < 0.016 ? 0.016 * Math.sign(pitch || 1) : clamp(pitch, -0.5, 0.9);
      c.roll = clamp(stickForBank(this.m.spec.id, phi) + 0.004 * (phi - s.rollDeg), -0.78, 0.78);
    } else {
      // accélération voulue (latérale + verticale) → inclinaison et facteur de charge
      const up = Math.max(1.5, 9.81 * Math.cos(gam) + clamp(eg * V * 1.4, -14, 25)), n = Math.min(this.nMax * 1.15, Math.hypot(a, up) / 9.81);
      const e = wrapDeg(Math.atan2(a, up) / DEG - s.rollDeg), rate = clamp(e * DEG * 4, -this.pMax, this.pMax);
      c.roll = clamp(rate / this.pMax + (this.jet ? 0 : 0.06 * (rate + s.angularVelocity.z)), -1, 1);
      if (this.jet) { const u = Math.cos(s.rollDeg * DEG); c.pitch = clamp(n > u ? (n - u) / (this.m.spec.maxG + 1 - u) : (n - u) / (u - this.m.spec.minG), -1, 1); }
      else { const en = n - s.gForce; this.int = clamp((this.int || 0) + en * H * 0.35, -0.3, 0.6); c.pitch = clamp(this.int + 0.035 * en, -0.4, 0.6); }
    }
    const v = this.vLim[Math.min(p.length - 1, this.i + Math.round((V * 0.8) / ds))], e = v - s.airspeed;
    c.throttle = clamp(0.75 + e * 0.08, 0, 1); c.airbrake = this.m.spec.hasAirbrake && e < -10 ? 1 : 0; c.afterburner = false;
    c.gearDown = !this.m.spec.retractable; c.flaps = 0; c.yaw = 0; c.brake = 0;
  }
  get done() { return this.i >= this.c.path.length - 2; }
}

/** Bus réel, stockage en mémoire et contexte complet autour d'un simulateur. */
export async function missionSim(id, missionId, o = {}) {
  const { MissionSystem } = await import('../src/missions/MissionSystem.js');
  const { EventBus } = await import('../src/core/EventBus.js');
  const sim = makeSim(id, { world, mode: o.mode || 'assisted' }), { ctx } = sim, bus = new EventBus();
  const log = sim.events, names = ['toast', 'mission:start', 'mission:countdown', 'mission:checkpoint', 'mission:complete', 'mission:fail'];
  ctx.bus = bus;
  for (const n of [...names, 'touchdown', 'crash', 'liftoff']) bus.on(n, (d) => log.push({ name: n, t: sim.t, data: d && typeof d === 'object' ? { ...d } : d }));
  const sys = new MissionSystem(ctx);
  sys.records.storage = null; sys.records.data = {};
  sim.sys = sys;
  const opts = missionId ? sys.prepare(missionId, id) : { start: o.start };
  const st = opts.start;
  if (st.type === 'runway') {
    const f = runwayFrame(findRunway(world.meta, st.airportId).runway, st.reverse);
    sim.runway({ x: f.x + f.sx * 35, z: f.z + f.sz * 35, heading: f.heading, pitch: Math.atan(f.slope) / DEG, flaps: 0.5 });
  } else sim.air(st);
  sys.begin(missionId, opts);
  sim.result = () => { const e = log.find((x) => x.name === 'mission:complete' || x.name === 'mission:fail'); return e && { ok: e.name === 'mission:complete', ...e.data }; };
  /** fn(t) commande l'avion ; s'arrête à la fin de la mission. */
  sim.play = (seconds, fn, every = 2) => sim.run(seconds, (t) => {
    if (fn(t) === true) return true;                 // même ordre que Game : commandes, missions, physique
    sys.fixedUpdate(H);
    if (Math.round(t / H) % every === 0) sys.update(H * every);
    return !!sim.result();
  });
  return sim;
}

/**
 * Pilote d'approche : vol guidé vers l'axe, plan réglé sur le point visé, arrondi parallèle à la pente de la piste.
 * Moteur coupé, il gère son énergie en S puis avec les volets et la vitesse.
 */
export class LandingPilot {
  constructor(sim, landing, o = {}) {
    this.m = sim; this.f = landing.frame; this.aim = landing.aim; this.dead = !!o.dead; this.glide = (o.glide ?? landing.glide ?? 4) * DEG;
    this.phase = 'approach'; this.t = 0; this.ti = 0.4; this.ld = { trainer: 8.5, aero: 7, fighter: 10 }[sim.spec.id];
  }
  update(h) {
    const { s, c, spec } = this.m, f = this.f, dx = s.position.x - f.x, dz = s.position.z - f.z;
    const along = dx * f.sx + dz * f.sz, cross = -dx * f.sz + dz * f.sx, V = Math.max(18, s.airspeed), n = { trainer: 4.2, aero: 7, fighter: 7.5 }[spec.id], bankMax = { trainer: 62, aero: 72, fighter: 72 }[spec.id];
    const yAim = f.y + f.slope * this.aim, toAim = this.aim - along, track = headingOf(s.velocity.x, s.velocity.z), gam = Math.atan2(s.velocity.y, Math.hypot(s.velocity.x, s.velocity.z));
    c.yaw = 0; c.brake = 0; c.airbrake = 0; c.gearDown = !this.dead || toAim < 2200; c.afterburner = false;
    let g = 0, bank = 0;
    if (this.phase === 'approach') {
      const near = toAim < 900, want = clamp(-cross * (near ? 0.12 : 0.05) * (60 / V), -50, 50);
      bank = clamp(wrapDeg(f.heading + want - track) * 1.5, -30, 30);
      const height = s.position.y - yAim, req = toAim / Math.max(1, height - 6);          // finesse nécessaire
      if (this.dead) {
        const r = req / this.ld;                                                            // < 1 : marge d'altitude
        const vRef = spec.bestGlideSpeed * (1.08 + 0.5 * clamp(0.72 - r, 0, 0.6)), low = toAim < 2600;
        c.throttle = 0; c.flaps = low && r < 0.66 ? 1 : low && r < 0.8 ? Math.max(0.5, c.flaps) : c.flaps;
        if (spec.hasAirbrake) { c.airbrake = low ? clamp((0.62 - r) * 5, 0, 1) : 0; c.gearDown = toAim < 1500 || r < 0.5; }
        const k = spec.id === 'aero' ? 0.2 : 0;                                               // pas de volets : plus de S
        this.ess = r < (this.ess ? 0.66 : 0.58) + k && toAim > (this.ess ? 1150 : 1500) + Math.abs(cross) * 1.6;           // S pour perdre de l'altitude
        if (this.ess) { if (Math.abs(cross) > 110 || !this.sgn) this.sgn = -Math.sign(cross) || 1; bank = clamp(wrapDeg(f.heading + 78 * this.sgn - track) * 1.8, -48, 48); }
        g = clamp((vRef - s.ias) * -0.012 - Math.atan(1 / this.ld), -0.32, 0.1);
        if (toAim < 700) g = clamp(Math.min(g + 0.06, Math.atan2(yAim - s.position.y, Math.max(60, toAim - (spec.id === 'aero' ? 150 : 60)))), -0.3, 0);
      } else {
        const path = yAim + Math.max(0, toAim) * Math.tan(this.glide);
        g = clamp(-this.glide + (path - s.position.y) / (V * 3), -0.2, 0.06); c.flaps = toAim < 2000 ? 1 : 0.5;
        const v = spec.vapp * (toAim > 1400 ? 1.12 : 1.0), e = v - s.ias; this.ti = clamp(this.ti + e * h * 0.03, 0, 1); c.throttle = clamp(this.ti + e * 0.06, 0, 1);
        if (spec.hasAirbrake && e < -10) c.airbrake = 1;
      }
      const sink = f.slope * V - s.velocity.y;                                              // vitesse de rapprochement du sol en pente
      if (along > -120 && s.agl < Math.max(3.5, sink * 1.9)) { this.phase = 'flare'; }
    } else if (this.phase === 'flare') {
      const vs = f.slope * V - clamp(0.4 + s.agl * 0.42, 0.4, 3); g = Math.atan2(vs, V);
      bank = clamp(-(cross * 0.8 + (-s.velocity.x * f.sz + s.velocity.z * f.sx) * 2.2), -6, 6); c.throttle = this.dead ? 0 : clamp(c.throttle - h * (f.slope > 0.05 ? 0.12 : 0.45), 0, 1);
      if (s.agl < 2.5) c.yaw = clamp(wrapDeg(f.heading - s.heading) * 0.08, -0.7, 0.7);
      if (s.onGround) { this.phase = 'roll'; this.t0 = this.t; }
    }
    this.t += h;
    if (this.phase === 'roll') {
      const v = Math.hypot(s.velocity.x, s.velocity.z);
      c.throttle = 0; c.pitch = spec.gearType === 'taildragger' && v < 24 ? 0.4 : 0; c.roll = clamp(-s.rollDeg * 0.05, -0.4, 0.4);
      const drift = -s.velocity.x * f.sz + s.velocity.z * f.sx;
      c.yaw = clamp((wrapDeg(f.heading - s.heading) + clamp((-cross * 0.6 - drift * 1.2) * 20 / Math.max(5, v), -10, 10)) * 0.1 + s.angularVelocity.y * 0.7, -1, 1);
      c.brake = clamp((this.t - this.t0 - 0.6) * 0.5, 0, spec.gearType === 'taildragger' ? 0.45 : 0.8); if (spec.hasAirbrake) c.airbrake = 1;
      return;
    }
    const e = ((g - gam) * 1.4 * V) / 9.81 / (n - 1);
    c.pitch = Math.abs(e) < 0.016 ? 0.016 * Math.sign(e || 1) : clamp(e, -0.4, 0.6);
    c.roll = clamp(stickForBank(spec.id, bank) + 0.006 * (bank - s.rollDeg), -0.75, 0.75);
  }
}

/** Pilote de voltige scripté (mode assisté) : revient au centre et à la bonne altitude entre deux figures. */
export class AcroPilot {
  constructor(sim, program, center, o = {}) { this.m = sim; this.list = program; this.center = center; this.i = 0; this.p = 0; this.a = 0; this.r = 0; this.w = 0; this.high = o.high ?? center.y + (sim.spec.id === 'fighter' ? 1600 : 350); this.phase = 'recover'; }
  update(h) {
    const { s, c, spec } = this.m, W = s.angularVelocity;
    c.throttle = 1; c.afterburner = false; c.yaw = 0; c.flaps = 0; c.gearDown = !spec.retractable; c.pitch = 0; c.roll = 0;
    if (this.phase === 'recover') {
      const fig = this.list[this.i], vUp = spec.cruiseSpeed * (fig === 'splitS' ? 0.7 : 0.95), low = s.agl < (fig === 'splitS' ? (spec.id === 'fighter' ? 1500 : 420) : spec.id === 'fighter' ? (fig === 'halfCuban' ? 1000 : 600) : 260), dx = this.center.x - s.position.x, dz = this.center.z - s.position.z;
      const e = wrapDeg(headingOf(dx, dz) - s.heading), far = Math.hypot(dx, dz) > 1500;
      if (Math.abs(s.rollDeg) < 100 && far && Math.abs(e) > 25) c.roll = clamp(e * 0.03, -0.78, 0.78);
      const g = low ? (spec.id === 'fighter' ? 0.4 : 0.25) : s.ias < vUp ? -0.05 : s.position.y > this.high ? -0.15 : 0, gam = Math.atan2(s.velocity.y, Math.hypot(s.velocity.x, s.velocity.z));
      if (Math.abs(s.rollDeg) < 70) c.pitch = clamp((g - gam) * 1.2, -0.4, 0.4) || 0;
      if (Math.abs(c.roll) > 0.7 && Math.abs(s.rollDeg) > 50) c.pitch = clamp(0.3 + (g - gam) * 1.2, 0, 0.5);   // virage serré : manche tiré, comme un joueur
      this.w += h;
      const ready = fig && this.w > 0.5 && Math.abs(s.rollDeg) < 12 && Math.abs(s.pitchDeg) < 14 && s.ias > vUp && !low && (!far || Math.abs(e) < 30);
      if (ready) { this.phase = fig; this.a = this.r = 0; this.stage = 0; this.w = 0; }
      return;
    }
    const f = this.phase; let done = false;
    this.w += h;
    if (f === 'roll') { this.r -= W.z * h; c.roll = 1; done = this.r > 6.05; }
    else if (f === 'loop') { this.a += W.x * h; c.pitch = 1; done = this.a > 6.05; }
    else if (f === 'immelmann') { this.a += W.x * h; if (this.a < 3 && !this.stage) c.pitch = 1; else { this.stage = 1; done = Math.abs(s.rollDeg) < 10; } }
    else if (f === 'splitS') { if (!this.stage) { this.r -= W.z * h; c.roll = 1; c.throttle = 0.2; if (this.r > 2.95) this.stage = 1; } else { this.a += W.x * h; c.throttle = 0.2; c.pitch = 1; done = this.a > 3; } }
    else if (f === 'halfCuban') { if (!this.stage) { this.a += W.x * h; c.pitch = 1; if (this.a > 3.75) this.stage = 1; } else { this.r -= W.z * h; c.roll = this.r < 2.9 ? 1 : 0; done = Math.abs(s.rollDeg) < 12 && this.r > 1; } }
    if (done || this.w > 25) { this.phase = 'recover'; this.i++; this.w = 0; }
  }
}

/** Pilote d'école : roulage, montée, anneaux du circuit, puis atterrissage (leçon 2). */
export class SchoolPilot {
  constructor(sim, circuit, gates, land) { this.m = sim; this.c = circuit; this.g = gates; this.i = 0; this.phase = 'roll'; this.lp = land ? new LandingPilot(sim, { frame: circuit.frame, aim: circuit.aim, glide: 4 }) : null; }
  update(h) {
    const { s, c, spec } = this.m, f = this.c.frame, V = Math.max(20, s.airspeed);
    c.gearDown = true; c.brake = 0;
    if (this.phase === 'roll') { c.throttle = 1; c.pitch = s.ias > spec.vr ? 0.25 : 0; c.roll = 0; c.yaw = clamp(wrapDeg(f.heading - s.heading) * 0.1, -0.5, 0.5); if (s.agl > 95) this.phase = 'gates'; return; }
    c.yaw = 0; c.flaps = 0;
    const g = this.g[this.i];
    if (g) {
      const dx = g.x - s.position.x, dz = g.z - s.position.z, d = Math.hypot(dx, dz);
      if (dx * g.nx + dz * g.nz < 0 && d < 400) { this.i++; return; }
      const bank = clamp(wrapDeg(headingOf(dx, dz) - headingOf(s.velocity.x, s.velocity.z)) * 1.6, -38, 38), gam = Math.atan2(s.velocity.y, V), want = clamp(Math.atan2(g.y - s.position.y, Math.max(80, d)) * 1.3, -0.12, 0.12);
      c.roll = clamp(stickForBank(spec.id, bank), -0.75, 0.75); const e = ((want - gam) * 1.5 * V) / 9.81 / 3.2; c.pitch = Math.abs(e) < 0.016 ? 0.016 * Math.sign(e || 1) : clamp(e, -0.4, 0.5);
      c.throttle = clamp(0.55 + ((this.i > 2 ? 46 : 58) - s.ias) * 0.06, 0, 1);
    } else if (this.lp) this.lp.update(h);
    else { c.roll = 0; c.pitch = 0; c.throttle = 0.6; }
  }
}
