/**
 * Pilote automatique de TEST : ne lit que l'état public de l'avion et n'écrit que des commandes normalisées.
 * Fonctionne en mode assisté et en simulation.
 *
 *   const ap = new Autopilot(ctx);              // ctx.aircraft.{state,spec}, ctx.settings, ctx.controls
 *   ap.hold({ heading, altitude, speed });      // champs facultatifs
 *   ap.follow([{x,y,z,speed?}], { radius });    // suivi de points (y = altitude absolue)
 *   ap.takeoff(runway, { reverse, altitude });  // runway au format world.json
 *   ap.land(runway, { reverse });               // approche 3,5°, arrondi, freinage
 *   à chaque pas ou image : ap.update(dt)  →  ap.phase, ap.done, ap.index
 */
import { LAWS } from './FlightControls.js';

const D = Math.PI / 180, G = 9.81;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrap = (d) => { d = (d + 180) % 360; return (d < 0 ? d + 360 : d) - 180; };

/** Seuil, axe et longueur d'une piste world.json dans le sens choisi. */
export function runwayFrame(rw, reverse = false) {
  const heading = (rw.heading + (reverse ? 180 : 0)) % 360, sx = Math.sin(heading * D), sz = -Math.cos(heading * D);
  const slope = (rw.slope || 0) * (reverse ? -1 : 1), half = rw.length / 2;
  return { heading, sx, sz, slope, length: rw.length, x: rw.x - sx * half, y: rw.y - slope * half, z: rw.z - sz * half };
}

export class Autopilot {
  constructor(ctx, controls = ctx.controls) {
    this.ctx = ctx; this.c = controls; this.mode = 'hold'; this.phase = 'hold'; this.done = false; this.index = 0;
    this.target = { heading: null, altitude: null, speed: null, bank: null };
    this.maxBank = 40; this._i = 0; this._ti = 0.5; this._bank = 0; this._gamma = 0; this._prevErr = 0;
  }

  get s() { return this.ctx.aircraft.state; }
  get spec() { return this.ctx.aircraft.spec; }

  hold(o = {}) { this.c.flaps = 0; this.mode = this.phase = 'hold'; this.done = false; Object.assign(this.target, { heading: null, altitude: null, speed: null, bank: null }, o); return this; }
  follow(points, o = {}) { this.c.flaps = 0; this.mode = this.phase = 'follow'; this.points = points; this.index = 0; this.done = false; this.radius = o.radius || 120; this.loop = !!o.loop; return this; }
  takeoff(runway, o = {}) { this.mode = 'takeoff'; this.phase = 'roll'; this.done = false; this.rw = runwayFrame(runway, o.reverse); this.climbTo = this.rw.y + (o.altitude || 150); this._i = 0; return this; }
  land(runway, o = {}) { this.mode = 'land'; this.phase = 'approach'; this.done = false; this.rw = runwayFrame(runway, o.reverse); this.glide = (o.glide || 3.5) * D; return this; }

  update(h) {
    const c = this.c, s = this.s;
    c.brake = 0; c.airbrake = 0; c.afterburner = false; c.yaw = 0;
    if (s.crashed) { this.phase = 'crashed'; return; }
    if (this.mode === 'hold') this._hold(h, this.target);
    else if (this.mode === 'follow') this._follow(h);
    else if (this.mode === 'takeoff') this._takeoff(h);
    else this._land(h);
  }

  _hold(h, t) {
    const s = this.s;
    const bank = t.bank != null ? t.bank : t.heading == null ? 0 : clamp(wrap(t.heading - s.heading) * 1.6, -this.maxBank, this.maxBank);
    const g = t.altitude == null ? 0 : clamp((t.altitude - s.position.y) / (Math.max(20, s.airspeed) * 4), -0.2, 0.22);
    this._fly(h, bank, g);
    if (t.speed != null) this._speed(h, t.speed);
  }

  /** Inclinaison (°, + droite) et pente (rad) demandées. */
  _fly(h, bank, gamma) {
    const s = this.s, c = this.c, spec = this.spec;
    this._bank += clamp(bank - this._bank, -45 * h, 45 * h);
    if (this.phase !== 'flare') gamma = Math.min(gamma, Math.max(-0.12, ((s.ias - 1.2 * spec.vs) / spec.vs) * 0.7 + 0.02));   // l'énergie d'abord
    this._gamma += clamp(gamma - this._gamma, -0.12 * h, 0.12 * h);
    const gs = Math.hypot(s.velocity.x, s.velocity.z), g = Math.atan2(s.velocity.y, Math.max(gs, 1));
    const eg = this._gamma - g, eb = this._bank - s.rollDeg;
    const p = -s.angularVelocity.z / D, q = s.angularVelocity.x;
    if (this.ctx.settings.get('flightMode') !== 'simulation') {
      c.roll = clamp(this._bank / 62 + 0.006 * eb, -0.78, 0.78);
      const u = clamp((eg * 1.1 * s.airspeed) / G / (LAWS[spec.id].nMax - 1), -0.6, 0.6);
      c.pitch = Math.abs(u) < 0.016 ? 0.016 * Math.sign(u || 1) : u;
    } else {
      const r = spec.id === 'trainer' ? 1 : 0.35, cb = Math.max(0.4, Math.cos(s.rollDeg * D));
      c.roll = clamp((eb * 0.03 - p * 0.012) * r, -0.8, 0.8);
      if (spec.engine.type === 'jet') { c.pitch = clamp((1 / cb - cb) / (spec.maxG + 1) + eg * 2.4, -0.4, 0.6); return; }
      const e = 2.2 * eg + (G / Math.max(s.airspeed, 15)) * (1 / cb - 1) - q;
      this._i = clamp(this._i + e * h * 0.9, -0.8, 0.8);
      const margin = clamp((16 - s.alpha / D) / 5, 0, 1), u = this._i + e * 0.45;
      c.pitch = clamp(u, -0.6, 0.25 + 0.6 * margin);
    }
  }

  _speed(h, v) {
    const s = this.s, c = this.c, e = v - s.ias, dv = (s.ias - (this._lastV ?? s.ias)) / h;
    this._lastV = s.ias; this._dv = (this._dv || 0) + (dv - (this._dv || 0)) * Math.min(1, h * 2);
    this._ti = clamp(this._ti + (e * 0.02 - this._dv * 0.04) * h * 2, 0, 1);
    c.throttle = clamp(this._ti + e * 0.05 - this._dv * 0.06, 0, 1);
    if (this.spec.hasAirbrake && e < -12) c.airbrake = clamp((-e - 12) / 20, 0, 1);
  }

  _follow(h) {
    const s = this.s, p = this.points[this.index];
    if (!p) { this.done = true; this.phase = 'done'; this._fly(h, 0, 0); return; }
    const dx = p.x - s.position.x, dz = p.z - s.position.z, dist = Math.hypot(dx, dz);
    const q = this.points[this.index + 1];
    // point dépassé : on passe au suivant même sans avoir touché le rayon
    const passed = dist < this.radius * 3 && dx * s.velocity.x + dz * s.velocity.z < 0;
    if (dist < this.radius || passed) { this.index++; if (this.loop && !q) this.index = 0; return; }
    const track = Math.atan2(s.velocity.x, -s.velocity.z) / D, brg = Math.atan2(dx, -dz) / D;
    const bank = clamp(wrap(brg - track) * 1.8, -this.maxBank, this.maxBank);
    this._fly(h, bank, clamp(Math.atan2(p.y - s.position.y, Math.max(dist, 60)) * 1.4, -0.25, 0.2));
    this._speed(h, p.speed || this.spec.cruiseSpeed);
  }

  /** Écart latéral (m, + à droite de l'axe) et distance au seuil le long de l'axe. */
  _axis() {
    const s = this.s, r = this.rw, dx = s.position.x - r.x, dz = s.position.z - r.z;
    this.along = dx * r.sx + dz * r.sz; this.cross = -dx * r.sz + dz * r.sx;
    this.drift = -s.velocity.x * r.sz + s.velocity.z * r.sx;
  }

  _steer() {
    const s = this.s, e = wrap(this.rw.heading - s.heading), v = Math.max(4, Math.hypot(s.velocity.x, s.velocity.z));
    const want = clamp((-this.cross * 0.6 - this.drift * 1.2) / v / D * 0.7, -12, 12);
    this.c.yaw = clamp((e + want) * 0.12 + s.angularVelocity.y * 0.7, -1, 1);
  }

  _takeoff(h) {
    const s = this.s, c = this.c, spec = this.spec;
    this._axis();
    c.throttle = 1; c.flaps = spec.id === 'trainer' ? 0.5 : 0; c.afterburner = !!this.useAfterburner; c.gearDown = true;
    if (this.phase === 'roll') {
      this._steer();
      const v = s.ias, sim = this.ctx.settings.get('flightMode') === 'simulation';
      c.roll = clamp(-s.rollDeg * 0.04, -0.4, 0.4);
      const tail = spec.gearType === 'taildragger';
      if (v < 0.95 * spec.vr) c.pitch = tail && sim ? (v < 0.5 * spec.vr ? 0.4 : clamp((4 - s.pitchDeg) * 0.06 - s.angularVelocity.x * 0.25, -0.6, 0.4)) : 0;
      else {
        const want = spec.id === 'fighter' ? 11 : 8;
        c.pitch = clamp((want - s.pitchDeg) * 0.07 - s.angularVelocity.x * 0.4 + (sim ? 0.12 : 0.1), -0.1, 0.8);
      }
      if (!s.onGround && s.agl > 3) { this.phase = 'climb'; this._i = c.pitch * 0.6; this._gamma = Math.atan2(s.velocity.y, s.airspeed); }
      return;
    }
    const climb = clamp((s.ias - 1.2 * spec.vs) / spec.vs * 0.5 + 0.03, 0, 0.16);
    const track = Math.atan2(s.velocity.x, -s.velocity.z) / D;
    this._fly(h, clamp((wrap(this.rw.heading - track) - clamp(this.cross * 0.1, -15, 15)) * 1.5, -20, 20), climb);
    if (s.agl > 25 && spec.retractable) c.gearDown = false;
    if (s.position.y > this.climbTo) { this.phase = 'done'; this.done = true; c.flaps = 0; }
  }

  _land(h) {
    const s = this.s, c = this.c, spec = this.spec, r = this.rw;
    this._axis();
    const aim = Math.min(r.length * 0.15, 220), toAim = aim - this.along;
    c.flaps = 1; c.gearDown = true;
    if (this.phase === 'approach') {
      const path = r.y + r.slope * aim + Math.max(0, toAim) * Math.tan(this.glide), v = Math.max(20, s.airspeed);
      const track = Math.atan2(s.velocity.x, -s.velocity.z) / D;
      const want = clamp(-this.cross * 0.12 * (60 / v), -30, 30);
      this._fly(h, clamp((wrap(r.heading - track) + want) * 1.6, -25, 25), clamp(-this.glide + (path + 1 - s.position.y) / (v * 3), -0.14, 0.05));
      this._speed(h, spec.vapp * (toAim > 1500 ? 1.15 : 1));
      if (s.agl < Math.max(4.5, -s.verticalSpeed * 2.6)) { this.phase = 'flare'; this._ti = 0; }
    } else if (this.phase === 'flare') {
      // arrondi : la vitesse verticale demandée diminue avec la hauteur ; décrabe
      const vs = -clamp(0.35 + s.agl * 0.32, 0.35, 2.6), e = wrap(r.heading - s.heading);
      this._fly(h, clamp(-(this.cross * 0.6 + this.drift * 2.5), -7, 7), vs / Math.max(15, s.airspeed));
      c.throttle = clamp(c.throttle - h * 0.4, 0, 1);
      if (s.agl < 2.5) c.yaw = clamp(e * 0.09, -0.8, 0.8);
      if (s.onGround) { this.phase = 'rollout'; this._t = 0; }
    } else {
      this._t = s.onGround ? this._t + h : this._t - h;
      if (!s.onGround && s.agl > 0.6) { this.phase = 'flare'; c.throttle = 0.25; return; }   // rebond : on reprend l'arrondi
      c.throttle = 0; c.roll = clamp(-s.rollDeg * 0.05, -0.4, 0.4);
      this._steer();
      const v = Math.hypot(s.velocity.x, s.velocity.z), tail = spec.gearType === 'taildragger';
      c.pitch = tail && v < 0.85 * spec.vs ? clamp((0.85 * spec.vs - v) * 0.08, 0, 0.8) : 0;
      if (spec.hasAirbrake) c.airbrake = 1;
      c.brake = clamp((this._t - 0.8) * 0.5, 0, tail ? 0.45 : 0.8);
      if (v < 0.5) { this.phase = 'done'; this.done = true; c.brake = 1; }
    }
  }
}
