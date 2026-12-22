import * as THREE from 'three';
import { TRAIL } from './Ribbons.js';
import { burning, clods, crashLand, crashWater, dust, foam, smokePuff, spray } from './bursts.js';
import { clamp01, contrailStrength, draw, groundWash, humidity, plumeLength, prandtlGlauert, smooth, tipVortex, wingVapor } from './fxMath.js';

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), W = new THREE.Vector3(), T = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const FAR = 2600;                                   // au-delà : seulement flammes et rubans (m)
const LOOSE = { grass: 1, dirt: 1, gravel: 1, rock: 0.6, forest: 1, snow: 1 };

/**
 * Tous les effets d'UN avion. Indépendant de ctx.aircraft : reçoit pose et état à chaque image, ce qui convient
 * aussi à un avion distant (roues, facteur de charge… manquants sont tolérés).
 *   new AircraftFx(visual, spec, kernel) ; update(dt, position, quaternion, state) ; setSmoke(on, color)
 *   crashed({ reason, speed }), sonicBoom() : facultatifs, sinon déduits de l'état.
 */
export class AircraftFx {
  constructor(visual, spec, kernel) {
    this.visual = visual; this.spec = spec; this.k = kernel;
    const A = visual?.anchors ?? {}, tip = spec.wingtip;
    this.jet = !spec.propeller; this.nozzles = spec.nozzles ?? [];
    this.tips = A.wingtips ?? [new THREE.Vector3(-tip.x, tip.y, tip.z), new THREE.Vector3(tip.x, tip.y, tip.z)];
    this.exhausts = A.exhausts ?? []; this.lamps = A.landingLights ?? [];
    this.lamp = new THREE.Vector3(); for (const l of this.lamps) this.lamp.addScaledVector(l, 1 / this.lamps.length);
    this.size = spec.length * 0.75;
    this.contrails = this.nozzles.map(() => kernel.ribbons.trail(TRAIL.contrail));
    this.vortices = [0, 1].map(() => kernel.ribbons.trail(TRAIL.vortex));
    this.wakes = [0, 1].map(() => kernel.ribbons.trail(TRAIL.wake));
    this.smokeTrail = kernel.ribbons.trail(TRAIL.smoke);
    this.smoke = false; this.smokeColor = new THREE.Color(0.9, 0.9, 0.92);
    this.wheels = spec.wheels.map(() => ({ contact: false, air: 1, skid: 0, slot: -1, serial: -1, x: 0, y: 0, z: 0, n: new THREE.Vector3(0, 1, 0), surface: 'asphalt', puff: 0 }));
    this.heat = [0, 1].map(() => ({ position: new THREE.Vector3(), strength: 0, radius: 1 }));
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.pending = null;
    this.reset();
  }

  reset() {
    this.dead = false; this.crashAge = 0; this.crashEnergy = 0; this.crashOnWater = false; this.ab = 0; this.ignite = 0; this.boom = 0; this.vapor = 0; this.vortex = 0;
    this.surface = 'grass'; this.ground = -1e5; this.overWater = false; this.scan = 0; this.landing = 0; this.hum = 0.5; this.fresh = true; this.pending = null; this.wasSupersonic = false; this.wasOn = true;
    this.normal ??= new THREE.Vector3(); this.normal.set(0, 1, 0);
    for (const w of this.wheels) { w.contact = false; w.air = 1; w.skid = 0; w.slot = -1; w.puff = 0; }
    for (const h of this.heat) h.strength = 0;
  }

  setSmoke(on, color) { this.smoke = !!on; if (color != null) this.smokeColor.set(color); }
  sonicBoom() { this.boom = 1; }
  crashed(info) { this.pending = info; }

  #at(x, y, z, out = W) { return out.copy(this.pos).addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z); }

  update(dt, position, quaternion, s) {
    const { k } = this;
    this.pos.copy(position); X.set(1, 0, 0).applyQuaternion(quaternion); Y.set(0, 1, 0).applyQuaternion(quaternion); Z.set(0, 0, 1).applyQuaternion(quaternion);
    this.dist = k.ctx.camera.position.distanceTo(position);
    if (s.crashed) { this.#wreck(dt, s); return; }
    if (this.dead) this.reset();
    this.vel.copy(s.velocity); const v = this.speed = this.vel.length();
    this.hum += (humidity(k.env, position.y, s.inCloud || 0, this.overWater && (s.agl ?? 1e4) < 400) - this.hum) * (this.fresh ? 1 : Math.min(1, dt * 1.5));
    this.fresh = false;
    if (this.nozzles.length) this.#engines(dt, quaternion, s); else this.#pistons(dt, s);
    this.#trails(dt, s, v);
    this.#vapors(dt, quaternion, s, v);
    if (this.dist < FAR) { this.#surface(dt, s); this.#wheels(dt, s, v); this.#wash(dt, s, v); }
    this.#lights(dt, quaternion, s);
  }

  /* ---------- moteurs ---------- */
  #engines(dt, q, s) {
    const { k, nozzles: N } = this, target = s.afterburner || 0;
    if (target > 0.05 && this.ab < 0.05) this.ignite = 1;      // allumage : bouffée brève
    this.ab += (target - this.ab) * Math.min(1, dt * 14); this.ignite *= Math.exp(-dt * 6);
    const ab = this.ab, on = s.engineOn !== false ? 1 : 0, thr = s.throttle || 0;
    if (ab > 0.02) for (let i = 0; i < N.length; i++) {
      const n = N[i], r = n.radius * 0.8, L = plumeLength(r, ab, this.pos.y) * (1 + 0.35 * this.ignite), hz = L * 0.5 + 0.1;
      k.volumes.add(0, this.#at(n.x, n.y, n.z - 0.12 + L * 0.5), q, r * 1.45, r * 1.45, hz, (0.35 + 0.65 * ab) * (1 + this.ignite), r, L, ab, i * 0.37, -L * 0.5);
    }
    const h = this.heat[0];
    this.#at(0, N[0].y, N[0].z + 2.6 + 1.6 * ab, h.position); h.radius = 1.7 + 0.7 * ab; h.strength = on * (0.16 + 0.3 * thr + 0.1 * ab);
    if (ab > 0.02) {
      const g = ab * (0.9 + 0.2 * k.random()), p = this.#at(0, N[0].y, N[0].z + 1.6);
      k.lights.add(1, p.x, p.y, p.z, 0, -1, 0, 1, 1.1 * g, 0.5 * g, 0.24 * g, 17, this.normal, p.y - this.ground);
    }
  }

  #pistons(dt, s) {
    const { k, exhausts: E } = this, on = s.engineOn !== false, thr = s.throttle || 0;
    const h = this.heat[0], p = E[0]; if (!p) return;
    this.#at(0, p.y, p.z + 0.9, h.position); h.radius = 0.55; h.strength = on ? 0.1 + 0.12 * thr : 0;
    if (this.dist > 500) return;
    const start = on && !this.wasOn; this.wasOn = on;
    // Gaz d'échappement : à peine un voile, plus franc au démarrage et au ralenti.
    const rate = on ? 3 + 5 * thr : 0, r = k.random;
    for (let n = start ? 12 : draw(rate * k.amount * dt, r); n > 0; n--) {
      const e = E[n % E.length], w = this.#at(e.x, e.y - 0.05, e.z), b = 5 + 9 * thr;
      smokePuff(k, w.x, w.y, w.z, this.vel.x + Z.x * b, this.vel.y + Z.y * b - 0.6, this.vel.z + Z.z * b, 0.4, 0.05, start ? 1.1 : 0.5, start ? 1.6 : 0.45, start ? 0.5 : 0.32, start ? 0.3 : 0.055, 0, 3);
    }
  }

  /* ---------- rubans ---------- */
  #trails(dt, s, v) {
    const { k, spec } = this, d = v > 1 ? T.copy(this.vel).multiplyScalar(1 / v) : T.copy(Z).negate();
    const dx = d.x, dy = d.y, dz = d.z, cold = this.jet && v > 60 && s.engineOn !== false ? contrailStrength(this.pos.y) * (0.45 + 0.55 * (s.throttle || 0)) : 0;
    for (let i = 0; i < this.contrails.length; i++) {
      const n = this.nozzles[i], w = this.#at(n.x * 1.6, n.y, n.z + 1.5);
      this.contrails[i].push(w.x, w.y, w.z, dx, dy, dz, cold);
    }
    const g = Math.abs(s.gForce ?? 1), want = v > 35 && !s.onGround ? tipVortex(spec, g, this.pos.y, this.hum) * (1 - 0.6 * (s.stall || 0)) : 0;
    this.vortex += (want - this.vortex) * Math.min(1, dt * 7);
    for (let i = 0; i < 2; i++) { const t = this.tips[i], w = this.#at(t.x, t.y, t.z + 0.45); this.vortices[i].push(w.x, w.y, w.z, dx, dy, dz, this.vortex * 0.7); }
    this.smokeTrail.setColor(this.smokeColor);
    const e = this.exhausts[0] ?? this.tips[0], w = this.#at(0, e.y - 0.12, e.z + 0.8);
    this.smokeTrail.push(w.x, w.y, w.z, dx, dy, dz, this.smoke && s.engineOn !== false && v > 8 ? 0.85 : 0);
  }

  /* ---------- condensation ---------- */
  #vapors(dt, q, s, v) {
    const { k, spec } = this, g = Math.abs(s.gForce ?? 1), wing = spec.geometry.wing, y = this.pos.y;
    const want = v > 45 && !s.onGround ? wingVapor(spec, g, y, this.hum) * (0.88 + 0.12 * Math.sin(k.time * 31)) : 0;
    this.vapor += (want - this.vapor) * Math.min(1, dt * (want > this.vapor ? 9 : 5));
    if (this.vapor > 0.02) {
      const hs = spec.wingSpan * 0.5, z0 = Math.min(wing.rootLE, wing.tipLE), z1 = Math.max(wing.rootLE + wing.rootChord, wing.tipLE + wing.tipChord) + wing.rootChord * 0.35;
      const hz = (z1 - z0) / 2, cz = (z0 + z1) / 2, th = Math.min(0.85, wing.rootChord * 0.2) * ((s.gForce ?? 1) < 0 ? -1 : 1), hy = Math.abs(th) * 0.9;
      const sy = Math.max(wing.rootY, wing.tipY) + 0.04;
      k.volumes.add(1, this.#at(0, sy + hy, cz), q, hs, hy, hz, this.vapor, wing.rootLE, wing.tipLE, wing.rootChord, wing.tipChord, Math.abs(th), cz, Math.min(6, v * 0.045), spec.fuselage.width / spec.wingSpan);
    }
    // Cône transsonique et éclat au passage du son
    const m = s.mach || 0;
    if (m > 1 && !this.wasSupersonic && this.jet) this.boom = 1;
    this.wasSupersonic = m > (this.wasSupersonic ? 0.985 : 1);
    this.boom = Math.max(0, this.boom - dt * 1.9);
    const flash = this.boom * this.boom, pg = this.jet ? Math.min(1.5, prandtlGlauert(m, this.hum) + flash * 1.1) : 0;
    if (pg > 0.02) {
      const len = spec.length, rb = spec.fuselage.width * 0.55, R = spec.wingSpan * (0.47 + 0.2 * (1 - this.boom) * flash), hz = len * 0.24;
      k.volumes.add(2, this.#at(0, 0.1, spec.noseZ + len * 0.56), q, R * 1.35, R * 1.25, hz, pg, rb, R, 0, 0, k.time * 0.13 % 1, flash);
    }
  }

  /* ---------- sol ---------- */
  #surface(dt, s) {
    if ((this.scan -= dt) > 0 || (s.agl ?? 1e4) > 60) return;
    this.scan = 0.06;
    const { world } = this.k, p = this.pos, h = world.heightAt(p.x, p.z), w = world.waterHeightAt(p.x, p.z);
    this.overWater = w > h; this.ground = Math.max(h, w); this.surface = this.overWater ? 'water' : world.surfaceAt(p.x, p.z);
    if (this.overWater) this.normal.set(0, 1, 0); else world.normalAt(p.x, p.z, this.normal);
  }

  #wheels(dt, s, v) {
    const { k, spec } = this;
    if ((s.gear ?? 1) < 0.9 || (s.agl ?? 0) > 12) { for (const w of this.wheels) { w.contact = false; w.air = 1; w.slot = -1; } return; }
    const wet = k.env.wetness || 0, r = k.random, vx = this.vel.x, vz = this.vel.z;
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i], c = spec.wheels[i], st = s.wheels?.[i], contact = st ? st.contact : !!s.onGround;
      if (!contact) { w.contact = false; w.air += dt; w.slot = -1; w.skid = 0; continue; }
      const p = this.#at(c.x, c.y + (st?.compression || 0) * c.travel, c.z), hit = !w.contact && w.air > 0.25;
      if (!w.contact || (w.scan = (w.scan || 0) - dt) < 0) { w.scan = 0.1; w.surface = k.world.surfaceAt(p.x, p.z); k.world.normalAt(p.x, p.z, w.n); }
      w.contact = true; w.air = 0; w.skid = st ? st.skid : 0;
      const hard = w.surface === 'asphalt', big = c.radius / 0.3;
      if (hit) { w.puff = i && v > 14 ? 0.16 : 0; if (!hard && v > 8) clods(k, w.surface, p.x, p.y, p.z, vx * 0.35, 3.2, vz * 0.35, 4, 5, 0.05); }
      w.puff -= dt;
      const slip = Math.max(w.skid, w.puff > 0 ? 1 : 0);
      if (hard) {
        // fumée de gomme : bouffée au toucher, filet en dérapage
        if (wet < 0.4 && v > 9 && slip > 0.45) {
          const rate = (w.puff > 0 ? 260 : 70) * slip * smooth(8, 45, v) * k.amount;
          for (let n = draw(rate * dt, r); n > 0; n--) { const b = r() * dt; smokePuff(k, p.x - vx * b, p.y + 0.08, p.z - vz * b, vx * 0.28 + (r() - 0.5) * 2, 0.5 + r() * 1.2, vz * 0.28 + (r() - 0.5) * 2, 0.35, 0.28 * big, (1.3 + 1.3 * r()) * big, 1.9, 0.62, 0.16, 0, 1.8); }
        }
        this.#skidMark(w, p, i, slip, v, c.radius * 0.36, 0.02, wet);
        if (wet > 0.3 && v > 12) for (let n = draw(26 * wet * smooth(10, 45, v) * k.amount * dt, r); n > 0; n--) spray(k, p.x, p.y + 0.05, p.z, vx * 0.55 + (r() - 0.5) * 3, 1.2 + 2.2 * r(), vz * 0.55 + (r() - 0.5) * 3, 0.75 * big, 0.17, 0.8, 0.012);
      } else if (v > 4) {
        const f = smooth(4, 32, v) * k.amount * (0.5 + 0.8 * big), dry = 1 - 0.85 * wet, snow = w.surface === 'snow';
        for (let n = draw((snow ? 24 : 11 * dry) * f * (1 + slip) * dt, r); n > 0; n--) dust(k, w.surface, p.x, p.y + 0.08, p.z, vx * 0.3 + (r() - 0.5) * 2, 0.6 + 1.6 * r(), vz * 0.3 + (r() - 0.5) * 2, (snow ? 1.4 : 1.9) * big, snow ? 0.34 : 0.12, snow ? 1.3 : 2.2);
        for (let n = draw(9 * f * dt, r); n > 0; n--) clods(k, w.surface, p.x, p.y, p.z, vx * 0.45, 2.4, vz * 0.45, 2.5, 1, snow ? 0.045 : 0.035);
        this.#skidMark(w, p, i, 0.55 + 0.45 * slip, v, c.radius * 0.4, snow ? 0.6 : 0.1, snow ? 0 : 0.45);
      } else w.slot = -1;
    }
  }

  /** Bande continue : allonge le segment courant, en ouvre un autre tous les 5 m. */
  #skidMark(w, p, i, slip, v, half, shade, wet) {
    const D = this.k.decals, on = slip > 0.28 && v > 3, alpha = clamp01((slip - 0.12) * 1.5) * 0.85 * (1 - 0.7 * wet);
    if (!on) { w.slot = -1; return; }
    const dx = p.x - w.x, dy = p.y - w.y, dz = p.z - w.z, len = dx * dx + dy * dy + dz * dz;
    if (w.slot >= 0) D.stretch(w.slot, p.x, p.y, p.z, alpha);
    if (w.slot < 0 || len > 25) { w.slot = D.add(p.x, p.y, p.z, p.x + this.vel.x * 0.001, p.y, p.z + this.vel.z * 0.001, w.n, half, alpha, alpha, false, shade); w.x = p.x; w.y = p.y; w.z = p.z; }
  }

  /** Souffle au ras du sol ou de l'eau. */
  #wash(dt, s, v) {
    const { k, spec } = this, h = this.pos.y - this.ground;
    const f = h > 26 || h < -3 ? 0 : groundWash(spec, h, v, s.engineOn !== false ? s.throttle || 0 : 0, this.ab);
    this.#wake(h, v, this.surface === 'water' ? smooth(0.02, 0.3, f) : 0);
    if (f < 0.015) return;
    const r = k.random, q = k.amount, sf = this.surface, span = spec.wingSpan, vx = this.vel.x, vz = this.vel.z, back = this.jet ? spec.tailZ + 3 : 0.5;
    const hx = Z.x, hz = Z.z, y = this.ground + 0.05, kick = this.jet ? 1.6 : 1, blow = (this.jet ? 14 + 24 * this.ab : 7) * (s.throttle || 0) + 0.12 * v;
    if (sf === 'water') {
      if (v < 15) return;
      for (let n = draw((this.jet ? 210 : 95) * smooth(0, 0.35, f) * q * dt, r); n > 0; n--) {
        const side = r() < 0.5 ? -1 : 1, o = side * span * (0.12 + 0.3 * r()), b = back + h * 0.6 + v * r() * dt, w = W.set(this.pos.x + X.x * o + hx * b, y, this.pos.z + X.z * o + hz * b);
        spray(k, w.x, w.y, w.z, vx * 0.16 + X.x * side * 4 * r(), (1.5 + 4.5 * r()) * kick * (0.4 + f), vz * 0.16 + X.z * side * 4 * r(), (2 + 2.6 * r()) * kick, 0.07 + 0.16 * f, 1.6, 0.05);
      }
      return;
    }
    const loose = LOOSE[sf]; if (!loose) return;
    const wet = k.env.wetness || 0, snow = sf === 'snow', dry = snow ? 1 : (sf === 'grass' || sf === 'forest' ? 0.35 : 1) * (1 - 0.9 * wet);
    for (let n = draw((this.jet ? 46 : 20) * (snow ? 8 : 1) * f * loose * dry * q * dt, r); n > 0; n--) {
      const o = (r() - 0.5) * span * 0.7, b = back + r() * 3 + v * r() * dt;
      dust(k, sf, this.pos.x + X.x * o + hx * b, y, this.pos.z + X.z * o + hz * b, hx * blow + X.x * o * 0.8, 0.8 + 2.4 * r() * kick, hz * blow + X.z * o * 0.8, (2 + 2.2 * r()) * kick, (snow ? 0.17 : 0.2) * (0.35 + f), snow ? 2 : 2.8);
    }
    if (!snow) for (let n = draw(12 * f * q * dt, r); n > 0; n--) { const o = (r() - 0.5) * span * 0.5, b = back + r() * 2; clods(k, sf, this.pos.x + X.x * o + hx * b, y, this.pos.z + X.z * o + hz * b, hx * blow * 0.8, 2.2, hz * blow * 0.8, 5, 1, 0.03); }
  }

  /** Deux lignes d'écume à la surface, écartées selon la hauteur de passage. */
  #wake(h, v, f) {
    if (v < 15) f = 0;
    const i = 1 / Math.max(1, Math.hypot(this.vel.x, this.vel.z)), dx = this.vel.x * i, dz = this.vel.z * i, b = (this.jet ? this.spec.tailZ : 0) + h * 0.8, o = this.spec.wingSpan * 0.2 + h * 0.25;
    for (let n = 0; n < 2; n++) { const e = n ? o : -o; this.wakes[n].push(this.pos.x - dx * b - dz * e, this.ground + 0.14, this.pos.z - dz * b + dx * e, dx, 0, dz, f * 0.8); }
  }

  /* ---------- phares ---------- */
  #lights(dt, q, s) {
    if (!this.lamps.length) return;
    const { k, spec } = this, on = (s.gear ?? 1) > 0.9 && s.engineOn !== false ? 1 : 0, env = k.env, murk = clamp01((env.fogDensity || 0) / 1.2e-3 + (env.rain || 0) * 0.6 + (env.snowfall || 0) * 0.6 + (s.inCloud || 0));
    this.landing += (on - this.landing) * Math.min(1, dt * 4);
    const dark = Math.max(env.night || 0, 0.25 * murk), lv = this.landing * dark; if (lv < 0.02 || this.dist > 6000) return;
    const pw = this.jet ? 1.5 : 1, l = this.lamp, p = this.#at(l.x, l.y, l.z), sp = 0.075;
    // faisceau légèrement plongeant
    T.copy(Z).multiplyScalar(-1).addScaledVector(Y, -sp).normalize();
    k.lights.add(0, p.x, p.y, p.z, T.x, T.y, T.z, 0.32, 1.8 * lv * pw, 1.58 * lv * pw, 1.2 * lv * pw, 340, this.normal, Math.min(60, p.y - this.ground));
    if (this.dist > 900) return;
    const L = 26, tan = 0.12;
    for (const a of this.lamps) k.volumes.add(3, this.#at(a.x, a.y - sp * L * 0.5, a.z - L * 0.5), q, tan * L + 0.2, tan * L + sp * L * 0.5 + 0.2, L * 0.5, lv * (0.004 + 0.05 * murk), tan, L, 0.07, 0);
  }

  /* ---------- accident ---------- */
  #wreck(dt, s) {
    const { k, size } = this, p = this.pos;
    if (!this.dead) {
      this.dead = true; this.crashAge = 0;
      const info = this.pending, v = info?.speed ?? this.speed ?? 0; this.pending = null;
      const h = k.world.heightAt(p.x, p.z), w = k.world.waterHeightAt(p.x, p.z);
      this.crashOnWater = info?.reason === 'water' || w > h + 0.5; this.ground = this.crashOnWater ? w : h; this.crashEnergy = clamp01(v / 70);
      this.surface = this.crashOnWater ? 'water' : k.world.surfaceAt(p.x, p.z);
      const e = this.crashEnergy, vx = clampAbs(this.vel.x, 60) * 0.7, vz = clampAbs(this.vel.z, 60) * 0.7, high = p.y - this.ground > 4;
      if (this.crashOnWater) crashWater(k, p.x, this.ground, p.z, vx, vz, e, size * 1.2);
      else {
        crashLand(k, this.surface, p.x, high ? p.y : this.ground, p.z, vx, vz, e, size);
        if (!high) { k.world.normalAt(p.x, p.z, this.normal); const R = size * (0.5 + 0.5 * e); k.decals.add(p.x - R, this.ground + this.normal.x / this.normal.y * R, p.z, p.x + R, this.ground - this.normal.x / this.normal.y * R, p.z, this.normal, R, 0.8, 0.8, true, 0.03); }
      }
      this.#cut();
      for (const w2 of this.wheels) { w2.contact = false; w2.slot = -1; }
    }
    this.crashAge += dt;
    for (const h of this.heat) h.strength = 0;
    if (this.crashOnWater) {
      if (this.crashAge < 12) for (let n = draw(2 * k.amount * dt, k.random); n > 0; n--) { const a = k.random() * 6.283; foam(k, p.x + Math.cos(a) * 2, this.ground, p.z + Math.sin(a) * 2, Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.6, 3, 0.3, 6); }
      return;
    }
    const e = this.crashEnergy; if (e < 0.3) return;
    const f = burning(k, dt, p.x, p.y, p.z, this.crashAge, e, size);
    if (f <= 0) return;
    const g = f * (1.1 + 5 * Math.exp(-this.crashAge * 1.6)) * (0.85 + 0.15 * Math.sin(k.time * 17) + 0.1 * Math.sin(k.time * 29.3));
    k.lights.add(1, p.x, p.y + 2.5, p.z, 0, -1, 0, 1, 3 * g, 1.15 * g, 0.3 * g, 60, this.normal, p.y + 2.5 - this.ground);
    const h = this.heat[0]; h.position.copy(p); h.position.y += 3; h.radius = 5; h.strength = 0.6 * f;
  }

  /** Termine proprement tous les rubans. */
  #cut() { const p = this.pos; for (const t of this.contrails) t.push(p.x, p.y, p.z, 0, 0, 1, 0); for (const t of this.vortices) t.push(p.x, p.y, p.z, 0, 0, 1, 0); for (const t of this.wakes) t.push(p.x, p.y, p.z, 0, 0, 1, 0); this.smokeTrail.push(p.x, p.y, p.z, 0, 0, 1, 0); }

  dispose() { this.#cut(); for (const h of this.heat) h.strength = 0; }
}
const clampAbs = (x, m) => Math.max(-m, Math.min(m, x));
