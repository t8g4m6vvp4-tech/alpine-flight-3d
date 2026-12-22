import { Vector3, Quaternion, Euler } from 'three';
import { RigidBody, PX, PY, PZ, VX, VY, VZ, WX, WY, WZ, QX, QY, QZ, QW, R } from './RigidBody.js';
import { Aerodynamics } from './Aerodynamics.js';
import { createEngine } from './Engine.js';
import { GroundContact } from './GroundContact.js';
import { FlightControls, LAWS } from './FlightControls.js';
import { isa, RHO0 } from './atmosphereISA.js';

const G = 9.80665, DEG = Math.PI / 180, SUB = 4;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

const E = new Euler(0, 0, 0, 'YXZ'), Q = new Quaternion(), W = new Vector3(), W2 = new Vector3(), P0 = new Vector3(), P1 = new Vector3();
const NO_CONTROLS = { pitch: 0, roll: 0, yaw: 0, throttle: 0, afterburner: false, brake: 1, gearDown: true, flaps: 0, airbrake: 0, engineOn: true };

/** Seuils d'impact vertical (m/s) : [endommagé, écrasé], simulation puis assisté. */
const GEAR_LIMITS = { trainer: [[3.6, 6.2], [5, 9]], aero: [[4, 6.8], [5.2, 9]], fighter: [[5, 8.5], [6.5, 11]] };

function createState() {
  return {
    position: new Vector3(), quaternion: new Quaternion(), velocity: new Vector3(), angularVelocity: new Vector3(),
    airspeed: 0, ias: 0, mach: 0, alpha: 0, beta: 0, gForce: 1, gLat: 0,
    throttle: 0, rpm: 0, thrust: 0, afterburner: 0, engineOn: true,
    flaps: 0, gear: 1, airbrake: 0, elevator: 0, aileron: 0, rudder: 0,
    stall: 0, buffet: 0, turbulence: 0, onGround: false,
    wheels: [0, 1, 2].map(() => ({ contact: false, compression: 0, spin: 0, skid: 0, position: new Vector3() })),
    agl: 0, verticalSpeed: 0, heading: 0, pitchDeg: 0, rollDeg: 0, crashed: false, damaged: false, inCloud: 0,
  };
}

/** Avion à six degrés de liberté, pas fixe (1/120 s), sous-pas de contact au sol. */
export class FlightModel {
  constructor(spec, ctx) {
    this.spec = spec; this.ctx = ctx; this.state = createState();
    this.body = new RigidBody(spec.mass, spec.inertia);
    this.aero = new Aerodynamics(spec); this.engine = createEngine(spec);
    this.ground = new GroundContact(spec, this.state); this.controls = new FlightControls(spec);
    this.air = { rho: RHO0, a: 340, sigma: 1, T: 288 };
    this.reach = Math.max(spec.wingSpan / 2, -spec.noseZ, spec.tailZ) + 0.5;
    this.staticHeight = -spec.wheels[1].y - spec.wheels[1].travel * 0.36;
    this.windMean = new Vector3(); this.effFloor = { x: 1, y: 1, z: 1 };
    this.pts = this.ground.points.map(() => new Vector3());   // positions précédentes (balayage)
    this.now = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]; this.seg = { part: 'wing', x: 0, y: 0, z: 0 };
    this.recoveries = 0;
    this._resetFlight();
    this._measureAuthority();
    this.spawn({ position: { x: 0, y: 0, z: 0 }, heading: 0, speed: 0, onGround: false, gearDown: true, throttle: 0 });
  }

  /** Efficacité des gouvernes à la moitié de la vitesse de décrochage : plancher de l'inversion dynamique. */
  _measureAuthority() {
    const s = this.state, v = 0.55 * this.spec.vs;
    this.aero.compute(1 / 120, 0, 0, -v, 0, 0, 0, RHO0, 0.05, s, 0, 0, 0);
    this.effFloor.x = this.aero.effPitch / this.spec.inertia.x; this.effFloor.y = this.aero.effYaw / this.spec.inertia.y; this.effFloor.z = this.aero.effRoll / this.spec.inertia.z;
    this.aero.reset();
  }

  _resetFlight() {
    this.V = this.ias = this.alpha = this.beta = 0; this.nz = 1; this.nx = 0; this.up = 1;
    this.theta = this.phi = this.psi = this.gamma = this.trackPsi = 0;
    this.wx = this.wy = this.wz = 0; this.ax = this.ay = this.az = 0; this.wxPath = this.wyPath = 0; this.nAlpha = 10;
    this.effPitch = this.effRoll = this.effYaw = 1;
    this.gust = 0; this.gustTick = 0; this.tipR = this.tipL = 0; this.gustRoll = 0; this.windInit = false; this.time = 0;
    this.airborne = 1; this.grounded = 0; this.liftSent = true; this.stalled = false; this.stallTimer = 0;
    this.supersonic = false; this.wheelTimer = 0; this.engineDead = false; this.treeTimer = 0;
    this.lastGear = null; this.lastFlaps = null; this.silent = false;
  }

  /** o = { position (sol si onGround), heading°, pitch°, roll°, speed, onGround, gearDown, throttle, engineOn, flaps } */
  spawn(o) {
    const s = this.state, b = this.body.s, spec = this.spec;
    this._resetFlight();
    this.aero.reset(); this.ground.reset();
    const on = o.engineOn !== false, speed = o.speed || 0;
    s.crashed = s.damaged = false; s.stall = s.buffet = s.turbulence = 0; s.elevator = s.aileron = s.rudder = 0;
    s.gear = o.gearDown || !spec.retractable || o.onGround ? 1 : 0; s.flaps = o.flaps || 0; s.airbrake = 0; s.engineOn = on;
    this.engine.reset(o.throttle || 0, on);
    b.fill(0);
    const gamma = (o.pitch || 0) * DEG;
    let alpha = 0;
    const rest = o.onGround ? this._parkingPitch() : 0;
    if (!o.onGround && speed > 5) alpha = this._levelAlpha(speed, o.position.y, Math.cos(gamma), s);
    E.set(gamma + alpha + rest, -(o.heading || 0) * DEG, -(o.roll || 0) * DEG);
    this.body.setQuaternion(Q.setFromEuler(E));
    b[PX] = o.position.x; b[PY] = o.position.y; b[PZ] = o.position.z;
    if (o.onGround) this._settle(o);
    const h = (o.heading || 0) * DEG, cg = Math.cos(gamma);
    b[VX] = Math.sin(h) * cg * speed; b[VY] = Math.sin(gamma) * speed; b[VZ] = -Math.cos(h) * cg * speed;
    this.controls.reset(gamma, o.onGround ? 0 : s.elevator, !!o.onGround);
    this.lastGear = !spec.retractable || !!(o.gearDown || o.onGround); this.lastFlaps = clamp(o.flaps || 0, 0, 1);
    s.onGround = !!o.onGround; this.airborne = o.onGround ? 0 : 1; this.grounded = o.onGround ? 1 : 0; this.liftSent = !o.onGround;
    if (speed > 0) for (const w of this.ground.wheels) w.spin = o.onGround ? speed / w.radius : 0;
    isa(b[PY], this.air);
    this._attitude();
    for (let i = 0; i < this.pts.length; i++) this._point(this.ground.points[i], this.pts[i]);
    this.V = speed; this.ias = speed * Math.sqrt(this.air.sigma);
    this._publish(this._surfaceHeight());
  }

  _parkingPitch() {
    const [a, b] = this.spec.wheels;
    return Math.atan((a.y + a.travel * 0.36 - b.y - b.travel * 0.36) / (a.z - b.z));
  }

  /** Incidence et gouverne de profondeur d'équilibre à la vitesse donnée (recherche par sécantes). */
  _levelAlpha(speed, alt, n, s) {
    const A = this.aero, air = isa(alt, this.air), m = this.spec.mass, floor = this.spec.id === 'fighter' ? 0.4 : 0.28;
    let a = 0.03; s.elevator = 0;
    for (let i = 0; i < 40; i++) {
      A.compute(0.05, 0, -speed * Math.sin(a), -speed * Math.cos(a), 0, 0, 0, air.rho, speed / air.a, s, 0, 0, 0);
      const lift = A.fy * Math.cos(a) - A.fz * Math.sin(a), q = 0.5 * air.rho * speed * speed;
      a = clamp(a + clamp((m * G * n - lift) / (q * A.liftSlope + 1), -0.03, 0.03), -0.2, floor);
      s.elevator = clamp(s.elevator - (0.5 * A.mx) / Math.max(A.effPitch, 1), -1, 1);
    }
    return a;
  }

  /** Laisse l'avion s'asseoir sur ses amortisseurs avant de rendre la main. */
  _settle(o) {
    const b = this.body.s, g = this.ground, F = this.body.F, M = this.body.M;
    b[PY] = this.ctx.world.heightAt(b[PX], b[PZ]) + this.staticHeight + 0.02;
    for (let i = 0; i < 300; i++) {
      g.sample(this.body, this.ctx, 0, false);
      for (let k = 0; k < SUB; k++) {
        F[0] = F[2] = 0; F[1] = -this.spec.mass * G; M[0] = M[1] = M[2] = 0;
        g.wheelForces(1 / 480, this.body, 1, 1, 0);
        this.body.integrate(1 / 480);
      }
      const d = i < 200 ? 0.97 : 0.9;
      for (let k = VX; k <= WZ; k++) b[k] *= d;
    }
    b[PX] = o.position.x; b[PZ] = o.position.z;
    for (let k = VX; k <= WZ; k++) b[k] = 0;
    for (const w of g.wheels) { w.hitNew = false; w.air = 0; w.sx = w.sl = 0; w.spin = 0; w.skid = 0; }
  }

  _point(p, out) {
    const s = this.body.s;
    out.x = s[PX] + s[R] * p.x + s[R + 1] * p.y + s[R + 2] * p.z;
    out.y = s[PY] + s[R + 3] * p.x + s[R + 4] * p.y + s[R + 5] * p.z;
    out.z = s[PZ] + s[R + 6] * p.x + s[R + 7] * p.y + s[R + 8] * p.z;
    return out;
  }

  _attitude() {
    const b = this.body.s;
    this.theta = Math.asin(clamp(-b[R + 5], -1, 1));
    this.up = b[R + 4];
    this.phi = Math.atan2(-b[R + 3], b[R + 4]);
    if (Math.abs(b[R + 5]) < 0.99995) this.psi = Math.atan2(b[R + 2], b[R + 8]);
  }

  _surfaceHeight() {
    const b = this.body.s, w = this.ctx.world;
    this.terrain = w.heightAt(b[PX], b[PZ]);
    this.water = w.waterHeightAt(b[PX], b[PZ]);
    // toits et tabliers de pont : surface d'appui seulement quand on les survole de près
    const col = this.ctx.colliders, top = col && col.topAt ? col.topAt(b[PX], b[PZ], b[PY]) : -Infinity;
    this.deck = b[PY] - top < 15 ? top : -Infinity;
    return Math.max(this.terrain, this.water, this.deck);
  }

  step(h, c = NO_CONTROLS) {
    const s = this.state;
    if (s.crashed) { this._afterCrash(h); return; }
    const spec = this.spec, body = this.body, b = body.s, ctx = this.ctx, env = ctx.env, settings = ctx.settings;
    const assisted = (settings ? settings.get('flightMode') : 'assisted') !== 'simulation';
    const autoRudder = settings ? settings.get('autoRudder') !== false : true;
    this.time += h; this.assisted = assisted;
    const air = isa(b[PY], this.air);

    this._systems(h, c, s);
    this._wind(h, assisted, env);

    // --- vitesse air dans le repère avion
    const ax = b[VX] - W.x, ay = b[VY] - W.y, az = b[VZ] - W.z;
    const vx = b[R] * ax + b[R + 3] * ay + b[R + 6] * az, vy = b[R + 1] * ax + b[R + 4] * ay + b[R + 7] * az, vz = b[R + 2] * ax + b[R + 5] * ay + b[R + 8] * az;
    const V = Math.sqrt(vx * vx + vy * vy + vz * vz), mach = V / air.a;
    this.V = V; this.ias = V * Math.sqrt(air.sigma);
    this.alpha = V > 1.5 ? Math.atan2(-vy, -vz) : 0; this.beta = V > 1.5 ? Math.asin(clamp(vx / V, -1, 1)) : 0;
    this.wx = b[WX]; this.wy = b[WY]; this.wz = b[WZ];
    this._attitude();

    // --- moteur
    const eng = this.engine, on = s.engineOn, health = s.damaged ? 0.85 : 1;
    eng.step(h, clamp(c.throttle, 0, 1), on, !!c.afterburner, -vz, air.rho, air.sigma, mach, health);

    // --- aérodynamique
    const surf = this._surfaceHeight(), clear = b[PY] - surf;
    const hb = Math.max(0.3, clear) / spec.wingSpan, r16 = 256 * hb * hb, ge = hb < 1.5 && b[R + 4] > 0 ? 1 / (1 + r16) : 0;
    const A = this.aero;
    A.compute(h, vx, vy, vz, b[WX], b[WY], b[WZ] - this.gustRoll, air.rho, mach, s, eng.slip, spec.engine.swirl || 0, ge);
    const T = eng.thrust;
    let mx = A.mx - eng.y * T, my = A.my, mz = A.mz;
    if (eng.r > 0) {
      const e = spec.engine, H = e.inertia * eng.omega;
      mz += eng.torque * e.torque;
      my += T * clamp(Math.sin(this.alpha), -0.5, 0.5) * eng.r * e.pFactor;
      mx += -T * clamp(Math.sin(this.beta), -0.5, 0.5) * eng.r * e.pFactor * 0.5 + b[WY] * H; my -= b[WX] * H;
    }
    const fx = A.fx, fy = A.fy, fz = A.fz - T, m = spec.mass;

    // --- grandeurs utilisées par les lois de pilotage
    this.nz = fy / (m * G);
    const gx = -G * b[R + 3], gy = -G * b[R + 4];
    const vf = Math.min(vz, -0.45 * spec.vs);
    this.wxPath = clamp((b[WZ] * vx - fy / m - gy) / vf, -2.5, 2.5);
    this.wyPath = clamp((fx / m + gx + b[WZ] * vy) / vf, -1.5, 1.5);
    this.ax = (mx - (body.iz - body.iy) * b[WY] * b[WZ]) / body.ix; this.ay = (my - (body.ix - body.iz) * b[WZ] * b[WX]) / body.iy; this.az = (mz - (body.iy - body.ix) * b[WX] * b[WY]) / body.iz;
    this.effPitch = A.effPitch / body.ix; this.effRoll = A.effRoll / body.iz; this.effYaw = A.effYaw / body.iy;
    this.nAlpha = (0.5 * air.rho * V * V * A.liftSlope) / (m * G);
    const gs = Math.sqrt(b[VX] * b[VX] + b[VZ] * b[VZ]);
    this.gamma = Math.atan2(b[VY], Math.max(gs, 0.5));
    if (gs > 2) this.trackPsi = Math.atan2(-b[VX], -b[VZ]);
    this.noseDown = this.ground.wheels[0].contact;
    this.controls.update(h, this, c, assisted, autoRudder);
    const cmd = this.controls.cmd, k = h / (this.controls.law.tau + h), rate = 14 * h;
    s.elevator += clamp((cmd.elevator - s.elevator) * k, -rate, rate); s.aileron += clamp((cmd.aileron - s.aileron) * k, -rate, rate); s.rudder += clamp((cmd.rudder - s.rudder) * k, -rate, rate);

    // --- forces de champ en repère monde, puis intégration (sous-pas près du sol)
    const Fx = b[R] * fx + b[R + 1] * fy + b[R + 2] * fz, Fy = b[R + 3] * fx + b[R + 4] * fy + b[R + 5] * fz - m * G, Fz = b[R + 6] * fx + b[R + 7] * fy + b[R + 8] * fz;
    const F = body.F, M = body.M, g = this.ground;
    const vx0 = b[VX], vy0 = b[VY], vz0 = b[VZ];
    const nearGround = clear < this.reach * 1.9 + 3;
    let wheels = false, points = false;
    if (nearGround) {
      g.sample(body, ctx, env && env.wetness || 0, true);
      const parked = c.throttle < 0.03 && gs < 0.7;
      let brake = parked ? 1 : clamp(c.brake, 0, 1);
      // train classique en Assisté : le frein se relâche avant que l'avion ne bascule sur le nez
      if (assisted && !parked && spec.gearType === 'taildragger') brake = Math.min(brake, 0.8 * smooth(-0.06, 0.02, this.theta - 2 * b[WX] * 0.1));
      const hs = h / SUB;
      for (let i = 0; i < SUB; i++) {
        F[0] = Fx; F[1] = Fy; F[2] = Fz; M[0] = mx; M[1] = my; M[2] = mz;
        if (g.wheelForces(hs, body, s.gear, brake, this.controls.steer)) wheels = true;
        if (g.pointForces(body)) points = true;
        body.integrate(hs);
      }
    } else {
      F[0] = Fx; F[1] = Fy; F[2] = Fz; M[0] = mx; M[1] = my; M[2] = mz;
      body.integrate(h);
      for (let i = 0; i < 3; i++) { const w = g.wheels[i]; w.contact = false; w.comp = 0; w.air += h; w.skid = 0; w.spin *= 1 - 0.15 * h; }
    }
    if (!(Math.abs(b[PX] + b[PY] + b[PZ] + b[VX] + b[VY] + b[VZ] + b[WX] + b[WY] + b[WZ] + b[QW]) < 1e9)) { this._recover(); return; }

    // --- facteur de charge ressenti
    const gax = (b[VX] - vx0) / h, gay = (b[VY] - vy0) / h + G, gaz = (b[VZ] - vz0) / h, fk = Math.min(1, h * 22);
    s.gForce += ((b[R + 1] * gax + b[R + 4] * gay + b[R + 7] * gaz) / G - s.gForce) * fk;
    s.gLat += ((b[R] * gax + b[R + 3] * gay + b[R + 6] * gaz) / G - s.gLat) * fk;
    if (!assisted && Math.abs(s.gForce) > 1.55 * spec.maxG && !wheels && !points) s.damaged = true;

    this._stallAndBuffet(h, s, mach);
    this._contacts(h, s, wheels, points, gs);
    if (!s.crashed) this._obstacles(h, s, clear);
    if (!s.crashed && mach > 1 && !this.supersonic) { this.supersonic = true; ctx.bus?.emit('sonicBoom', { position: s.position }); }
    else if (mach < 0.96) this.supersonic = false;
    this._attitude();
    this._publish(Math.max(this.terrain, this.water, this.deck));
  }

  /** Train, volets, aérofreins, allumage : positions réelles et événements. */
  _systems(h, c, s) {
    const spec = this.spec, bus = this.ctx.bus;
    const down = !spec.retractable || c.gearDown !== false;
    if (this.lastGear === null) this.lastGear = down;
    if (down !== this.lastGear) { this.lastGear = down; bus?.emit('gear', { down }); }
    if (spec.retractable && (down || !s.onGround)) s.gear = approach(s.gear, down ? 1 : 0, h / 3.2);
    const fl = clamp(c.flaps || 0, 0, 1);
    if (this.lastFlaps === null) this.lastFlaps = fl;
    if (fl !== this.lastFlaps) { this.lastFlaps = fl; bus?.emit('flaps', fl); }
    // au-delà de la vitesse limite, l'effort aérodynamique empêche les volets de sortir complètement
    const lim = this.ias > spec.vfe ? clamp((spec.vfe * spec.vfe) / (this.ias * this.ias), 0.15, 1) : 1;
    s.flaps = approach(s.flaps, Math.min(fl, lim), h / 2.4);
    s.airbrake = approach(s.airbrake, spec.hasAirbrake ? clamp(c.airbrake || 0, 0, 1) : 0, h / 0.7);
    s.engineOn = c.engineOn !== false && !this.engineDead;
  }

  /** Vent local, rafales filtrées en mode assisté, gradient de rafale en envergure. */
  _wind(h, assisted, env) {
    const s = this.state, b = this.body.s;
    if (!env || !env.windAt) { W.set(0, 0, 0); return; }
    P0.set(b[PX], b[PY], b[PZ]);
    env.windAt(P0, this.ctx.time ?? this.time, W);
    if (!this.windInit) { this.windMean.copy(W); this.windInit = true; }
    const m = this.windMean, k = h / 3;
    m.x += (W.x - m.x) * k; m.y += (W.y - m.y) * k; m.z += (W.z - m.z) * k;
    const gx = W.x - m.x, gy = W.y - m.y, gz = W.z - m.z;
    this.gust += (Math.sqrt(gx * gx + gy * gy + gz * gz) - this.gust) * Math.min(1, h * 1.5);
    s.turbulence = clamp(this.gust / 5, 0, 1);
    // une aile échantillonnée à chaque pas, en alternance
    const right = (this.gustTick ^= 1) === 1, x = (right ? 1 : -1) * this.spec.wingSpan * 0.4;
    P0.x += b[R] * x; P0.y += b[R + 3] * x; P0.z += b[R + 6] * x;
    env.windAt(P0, this.ctx.time ?? this.time, W2);
    const v = W2.x * b[R + 1] + W2.y * b[R + 4] + W2.z * b[R + 7];
    if (right) this.tipR = v; else this.tipL = v;
    const grad = clamp((this.tipR - this.tipL) / (this.spec.wingSpan * 0.8), -0.6, 0.6) * (assisted ? 0.45 : 1);
    if (this.time > 0.05) this.gustRoll += (grad - this.gustRoll) * Math.min(1, h * 12);
    if (assisted) { W.x = m.x + gx * 0.6; W.y = m.y * 0.85 + gy * 0.5; W.z = m.z + gz * 0.6; }
    // le sol bloque la composante verticale
    const agl = Math.max(0, b[PY] - (this.terrain ?? -1e9));
    if (agl < 30) W.y *= smooth(0, 30, agl);
  }

  _stallAndBuffet(h, s, mach) {
    const spec = this.spec, fly = smooth(0.3, 0.55, this.ias / spec.vs) * (s.onGround ? 0 : 1);
    const st = clamp(this.aero.stall * 1.25, 0, 1) * fly;
    s.stall += (st - s.stall) * Math.min(1, h * 14);
    const a = Math.abs(this.alpha), on = this.aero.cfg.buffetAlpha;
    let bf = Math.max(smooth(on, on * 1.35, a) * 0.75 * smooth(0.6, 1.3, this.ias / spec.vs) * (s.onGround ? 0 : 1), s.stall * 0.9);
    bf = Math.max(bf, smooth(0.97, 1.2, this.ias / spec.vne), s.gear * (spec.retractable ? smooth(1, 1.5, this.ias / spec.vle) * 0.6 : 0), s.airbrake * 0.3 * smooth(60, 200, this.ias));
    if (mach > 0.9 && mach < 1.06) bf = Math.max(bf, 0.22 * (1 - Math.abs(mach - 0.98) / 0.08));
    s.buffet += (bf - s.buffet) * Math.min(1, h * 10);
    // événement avec hystérésis et durée minimale
    const want = this.stalled ? s.stall > 0.22 : s.stall > 0.5;
    this.stallTimer = want !== this.stalled ? this.stallTimer + h : 0;
    if (this.stallTimer > (this.stalled ? 0.35 : 0.08)) { this.stalled = want; this.stallTimer = 0; this.ctx.bus?.emit('stall', want); }
  }

  _contacts(h, s, wheels, points, gs) {
    const g = this.ground, spec = this.spec, bus = this.ctx.bus, b = this.body.s;
    const lim = GEAR_LIMITS[spec.id][this.assisted ? 1 : 0];
    this.wheelTimer -= h;
    if (wheels) for (let i = 0; i < 3; i++) {
      const w = g.wheels[i];
      if (!w.hitNew) continue;
      w.hitNew = false;
      const v = w.hitV * (i === 0 ? 0.75 : 1);
      this._wheelPos(i);
      if (v > lim[1]) { this.crash(w.ny > 0.9 ? 'hardLanding' : 'terrain'); return; }
      if (v > lim[0]) s.damaged = true;
      if (this.airborne > 0.25 || this.wheelTimer <= 0) {
        this.wheelTimer = 0.4;
        bus?.emit('touchdown', { verticalSpeed: -w.hitV, speed: gs, position: s.wheels[i].position, wheel: i });
      }
    }
    if (wheels) { this.airborne = 0; this.grounded += h; if (this.grounded > 0.3) this.liftSent = false; }
    else {
      this.airborne += h;
      if (this.airborne > 0.2) { this.grounded = 0; if (!this.liftSent && !points) { this.liftSent = true; bus?.emit('liftoff'); } }
    }
    s.onGround = wheels || (this.airborne < 0.08 && s.onGround);
    // structure au sol
    if (points) {
      const soft = this.assisted ? 1.6 : 1, speed = Math.sqrt(b[VX] * b[VX] + b[VY] * b[VY] + b[VZ] * b[VZ]);
      for (let i = 0; i < g.points.length; i++) {
        const p = g.points[i];
        if (!p.hit) continue;
        p.hit = false;
        const wing = p.part === 'wing', belly = p.part === 'belly' || p.part === 'tail';
        const max = (wing ? 5.5 : belly ? 4.5 : p.part === 'prop' ? 5 : 3) * soft;
        if (p.vn > max || speed > (wing ? 3.6 : 2.6) * spec.vs) { this.crash('terrain'); return; }
        if (p.part === 'prop') { if (s.rpm > 0.2) { s.damaged = true; this.engineDead = true; } }
        else if (p.vn > (wing ? 1.8 : 1.2) || (belly && p.slide > 12 && p.part === 'belly') || (!belly && p.slide > 18)) s.damaged = true;
      }
    }
    if (this.water > this.terrain) this._waterContact(h, s, b);
  }

  _waterContact(h, s, b) {
    for (let i = 0; i < this.ground.points.length; i++) {
      const p = this.ground.points[i];
      if (p.part === 'prop') continue;
      if (b[PY] + b[R + 3] * p.x + b[R + 4] * p.y + b[R + 5] * p.z < this.water - (p.part === 'wing' ? 0.25 : 0)) { this.crash('water'); return; }
    }
    // les roues peuvent effleurer la surface : traînée brutale et cabré résistant
    if (s.gear > 0.5) for (let i = 0; i < 3; i++) {
      const w = this.spec.wheels[i], d = this.water - (b[PY] + b[R + 3] * w.x + b[R + 4] * w.y + b[R + 5] * w.z);
      if (d <= 0) continue;
      const v = Math.sqrt(b[VX] * b[VX] + b[VZ] * b[VZ]) + 0.01, j = -Math.min(0.02 * v, 14 * Math.min(d, 0.4) * h * (v / 30)) * this.body.mass / v;
      this.body.addImpulseAt(j * b[VX], Math.min(d, 0.3) * 18 * h * this.body.mass * Math.min(1, v / 25), j * b[VZ], w.x, w.y, w.z);
    }
  }

  /** Obstacles bâtis et arbres : balayage des points de structure, de la voilure et du fuselage. */
  _obstacles(h, s, clear) {
    const g = this.ground, col = this.ctx.colliders, b = this.body.s, n = this.pts.length;
    P0.set(b[PX], b[PY], b[PZ]);
    const speed = Math.sqrt(b[VX] * b[VX] + b[VY] * b[VY] + b[VZ] * b[VZ]);
    const near = col && col.near && col.near(P0, this.reach + speed * h + 0.5);
    const veg = this.ctx.systems && this.ctx.systems.vegetation, trees = clear < 60 && veg && veg.treeHit;
    this.treeTimer -= h;
    if (near) {
      // voilure et fuselage : segments balayés par tranches d'au plus 0,5 m, pour les mâts et câbles fins
      const cuts = Math.min(8, Math.ceil((speed * h) / 0.5) || 1);
      for (let j = 0; j < 4; j++) this._point(g.points[j], this.now[j]);
      for (let c = 1; c <= cuts; c++) for (let k = 0; k < 2; k++) {
        const i = k * 2, f = c / cuts;
        P0.lerpVectors(this.pts[i], this.now[i], f); P1.lerpVectors(this.pts[i + 1], this.now[i + 1], f);
        const hit = col.sweep(P0, P1, k ? 0.45 : 0.1);
        if (!hit) continue;
        const t = hit.t, a = g.points[i], z = g.points[i + 1], p = this.seg;
        // la normale d'une rencontre « en long » n'a pas de sens : on oppose la vitesse, sauf en se posant sur un toit
        if (hit.collider.type === 'box' && hit.point.y > hit.collider.maxY - 0.15) { hit.normal.x = hit.normal.z = 0; hit.normal.y = 1; }
        else if (speed > 0.5) { hit.normal.x = -b[VX] / speed; hit.normal.y = -b[VY] / speed; hit.normal.z = -b[VZ] / speed; }
        p.part = k ? 'nose' : 'wing'; p.x = a.x + (z.x - a.x) * t; p.y = a.y + (z.y - a.y) * t; p.z = a.z + (z.z - a.z) * t;
        if (this._bump(hit, p, s, speed)) return;
      }
    }
    for (let i = 0; i < n; i++) {
      const p = g.points[i];
      this._point(p, P1);
      if (near && p.part !== 'prop') {
        const hit = col.sweep(this.pts[i], P1, 0.12);
        if (hit && this._bump(hit, p, s, speed)) return;
      }
      if (trees && i < 5 && speed > 3 && veg.treeHit(P1, p.part === 'wing' ? 0.3 : 0.6)) { this._tree(p, s, speed); if (s.crashed) return; }
      this.pts[i].copy(P1);
    }
  }

  /** Choc contre un obstacle : rebond si lent ou rasant, sinon destruction. Rend true si l'avion est détruit. */
  _bump(hit, p, s, speed) {
    const b = this.body.s, N = hit.normal;
    const ox = b[WY] * p.z - b[WZ] * p.y, oy = b[WZ] * p.x - b[WX] * p.z, oz = b[WX] * p.y - b[WY] * p.x;
    const vx = b[VX] + b[R] * ox + b[R + 1] * oy + b[R + 2] * oz, vy = b[VY] + b[R + 3] * ox + b[R + 4] * oy + b[R + 5] * oz, vz = b[VZ] + b[R + 6] * ox + b[R + 7] * oy + b[R + 8] * oz;
    const vn = vx * N.x + vy * N.y + vz * N.z;
    if (vn >= 0) return false;
    const max = (p.part === 'wing' ? 7 : 4.5) * (this.assisted ? 1.5 : 1);
    if (-vn > max) { this.crash(hit.kind || 'structure'); return true; }
    if (-vn > 1.5) s.damaged = true;
    const j = -1.25 * vn * this.body.mass * (p.part === 'wing' ? 0.3 : 0.85);
    this.body.addImpulseAt(j * N.x, j * N.y, j * N.z, p.x, p.y, p.z);
    b[PX] += N.x * 0.03; b[PY] += N.y * 0.03; b[PZ] += N.z * 0.03;
    return false;
  }

  _tree(p, s, speed) {
    const b = this.body.s, wing = p.part === 'wing';
    if (!wing && speed > (this.assisted ? 22 : 14)) { this.crash('tree'); return; }
    if (this.treeTimer > 0) return;
    this.treeTimer = 0.25;
    // un bout d'aile accroche la cime : freinage et embardée ; un second choc est fatal en simulation
    if (wing && speed > 12 && s.damaged && !this.assisted) { this.crash('tree'); return; }
    if (speed > 6) s.damaged = true;
    const j = -Math.min(0.1 * speed, 4) * this.body.mass * 0.35 / Math.max(speed, 1);
    this.body.addImpulseAt(j * b[VX], j * b[VY], j * b[VZ], p.x, p.y, p.z);
  }

  /** Fige l'avion sur place ; reason : 'terrain' | 'water' | 'tree' | 'hardLanding' | kind de l'obstacle. */
  crash(reason) {
    const s = this.state, b = this.body.s;
    if (s.crashed) return;
    const speed = Math.sqrt(b[VX] * b[VX] + b[VY] * b[VY] + b[VZ] * b[VZ]);
    s.crashed = s.damaged = true; s.engineOn = false;
    const floor = (reason === 'water' ? this.water - 0.3 : this.ctx.world.heightAt(b[PX], b[PZ]) + 0.4);
    if (b[PY] < floor) b[PY] = floor;
    for (let i = VX; i <= WZ; i++) b[i] = 0;
    this._attitude();
    this._publish(this._surfaceHeight());
    s.thrust = 0; s.throttle = 0; s.afterburner = 0; s.airspeed = s.ias = s.mach = 0; s.gForce = 1; s.gLat = 0; s.stall = s.buffet = 0; s.verticalSpeed = 0;
    for (const w of s.wheels) { w.spin = 0; w.skid = 0; }
    if (this.stalled) { this.stalled = false; this.ctx.bus?.emit('stall', false); }
    this.ctx.bus?.emit('crash', { reason, position: s.position, speed });
  }

  _afterCrash(h) { const s = this.state; s.rpm = Math.max(0, s.rpm - h * 1.5); s.turbulence = 0; }

  /** Garde-fou numérique : revient au dernier état publié si une valeur n'est plus finie. */
  _recover() {
    const s = this.state, b = this.body.s;
    this.recoveries++;
    b[PX] = s.position.x; b[PY] = s.position.y; b[PZ] = s.position.z; b[VX] = s.velocity.x; b[VY] = s.velocity.y; b[VZ] = s.velocity.z;
    b[WX] = b[WY] = b[WZ] = 0;
    this.body.setQuaternion(s.quaternion); this.aero.reset(); this.ground.reset();
  }

  _wheelPos(i) {
    const w = this.spec.wheels[i], b = this.body.s, y = w.y + this.ground.wheels[i].comp, o = this.state.wheels[i].position;
    o.x = b[PX] + b[R] * w.x + b[R + 1] * y + b[R + 2] * w.z; o.y = b[PY] + b[R + 3] * w.x + b[R + 4] * y + b[R + 5] * w.z; o.z = b[PZ] + b[R + 6] * w.x + b[R + 7] * y + b[R + 8] * w.z;
  }

  _publish(surf) {
    const s = this.state, b = this.body.s, e = this.engine;
    s.position.set(b[PX], b[PY], b[PZ]); s.quaternion.set(b[QX], b[QY], b[QZ], b[QW]);
    s.velocity.set(b[VX], b[VY], b[VZ]); s.angularVelocity.set(b[WX], b[WY], b[WZ]);
    s.airspeed = this.V; s.ias = this.ias; s.mach = this.V / this.air.a; s.alpha = this.alpha; s.beta = this.beta;
    s.throttle = e.throttle; s.rpm = e.rpm; s.thrust = e.thrust; s.afterburner = e.afterburner;
    s.agl = Math.max(0, b[PY] - surf - this.staticHeight); s.verticalSpeed = b[VY];
    s.heading = ((-this.psi / DEG) % 360 + 360) % 360; s.pitchDeg = this.theta / DEG; s.rollDeg = this.phi / DEG;
    for (let i = 0; i < 3; i++) {
      const w = this.ground.wheels[i], o = s.wheels[i];
      o.contact = w.contact; o.compression = w.comp / w.travel; o.spin = w.spin; o.skid = w.skid;
      this._wheelPos(i);
    }
  }
}
export { LAWS };
