/**
 * Lois de pilotage. Elles ne produisent QUE des ordres de gouvernes : l'avion reste entièrement mû par
 * l'aérodynamique, les protections disparaissent donc avec la vitesse.
 *
 * Inversion dynamique incrémentale : on connaît l'accélération angulaire réelle et l'efficacité instantanée
 * des gouvernes (calculée par Aerodynamics) ; l'incrément de braquage nécessaire s'en déduit.
 */
const D = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const LAWS = {
  trainer: { soft: [1.3, 1.9], roll: 2.2, rollK: 11, nMax: 4.2, nMin: -0.8, alphaMax: 14.2 * D, alphaMin: -9 * D, bank: 66 * D, level: 1.9, kn: 7.5, ka: 7, kq: 11, kb: 2.8, slip: 14 * D, gamma: 0.8, tau: 0.03, climb: 0.075, rotate: 9 * D, acro: [0.6, 2.1], nAcro: -1.5, acroFloor: 90 },
  aero: { soft: [1.25, 2], roll: 6.2, rollK: 16, nMax: 7, nMin: -3, alphaMax: 15.5 * D, alphaMin: -13 * D, bank: 77 * D, level: 2.4, kn: 9, ka: 9, kq: 16, kb: 3.4, slip: 18 * D, gamma: 1, tau: 0.022, climb: 0.14, rotate: 8 * D },
  fighter: { soft: [1.35, 2.9], roll: 5, rollK: 12, nMax: 7.5, nMin: -2, alphaMax: 23 * D, alphaMin: -9 * D, bank: 78 * D, level: 2, kn: 6, ka: 6, kq: 11, kb: 2.4, slip: 7 * D, gamma: 0.7, tau: 0.03, climb: 0.17, rotate: 11 * D },
};

/** Part de l'inclinaison maximale selon la course : précise au centre, franche au-delà de la mi-course. */
const bankCurve = (r) => r + 0.9 * r * r * r * (1 - r);

/** Course latérale du manche (mode assisté) qui tient l'inclinaison `deg` : inverse de la courbe de _assisted. */
export function stickForBank(id, deg) {
  const r = Math.min(1, Math.abs(deg * D) / LAWS[id].bank);
  let a = 0, b = 1;
  for (let i = 0; i < 20; i++) { const c = (a + b) / 2; if (bankCurve(c) < r) a = c; else b = c; }
  return Math.sign(deg) * b;
}

export class FlightControls {
  constructor(spec) {
    this.spec = spec; this.law = LAWS[spec.id]; this.jet = spec.engine.type === 'jet';
    this.vCorner = spec.vs * Math.sqrt(spec.maxG);
    const w = spec.wheels[1];
    // assiette maximale avant de toucher la queue
    this.strike = spec.gearType === 'taildragger' ? 1 : Math.atan((0.05 - w.y - 0.36 * w.travel) / (spec.tailZ - w.z)) - 2.5 * D;
    this.cmd = { elevator: 0, aileron: 0, rudder: 0 };
    this.steer = 0;
    this.reset(0, 0, false);
  }

  reset(gamma, elevator, onGround) {
    this.gammaRef = clamp(gamma, -0.4, 0.4); this.trim = elevator; this.rollTrim = 0; this.sp = this.sr = this.sy = 0; this.airTime = onGround ? 0 : 1; this.hold = this.gammaRef; this.held = !onGround; this.axis = this.acro = this.rolling = false; this.sway = 0; this.closure = 0; this.lastAgl = -1; this.psi = 0;
    this.cmd.elevator = elevator; this.cmd.aileron = this.cmd.rudder = 0; this.steer = 0;
  }

  /** m : FlightModel (grandeurs du pas courant), c : commandes pilote. */
  update(h, m, c, assisted, autoRudder) {
    const f = Math.min(1, h / 0.025);
    this.sp += (clamp(c.pitch, -1, 1) - this.sp) * f; this.sr += (clamp(c.roll, -1, 1) - this.sr) * f; this.sy += (clamp(c.yaw, -1, 1) - this.sy) * f;
    this.airTime = m.state.onGround ? 0 : this.airTime + h;
    // gouvernes peu efficaces à basse vitesse : gains réduits, sinon elles battent autour de l'équilibre
    this.soft = 0.45 + 0.55 * smooth(this.law.soft[0], this.law.soft[1], m.ias / this.spec.vs);
    if (this.airTime < 0.12) this._ground(h, m, c, assisted, autoRudder);
    else {
      this.steer = this.sy; this.axis = false;
      if (assisted) this._assisted(h, m, autoRudder);
      else if (this.jet) this._fbw(h, m, autoRudder);
      else this._direct(h, m, autoRudder);
    }
    const o = this.cmd;
    o.elevator = clamp(o.elevator, -1, 1); o.aileron = clamp(o.aileron, -1, 1); o.rudder = clamp(o.rudder, -1, 1);
  }

  _ground(h, m, c, assisted, autoRudder) {
    const o = this.cmd, L = this.law, s = this.spec, v = m.V, tail = s.gearType === 'taildragger';
    this.gammaRef = this.hold = this.law.climb; this.held = true;
    if (v < 0.7 * s.vr || (!assisted && !this.jet)) this.trim = 0;
    o.aileron = this.sr; o.rudder = this.sy; this.steer = this.sy;
    const nose = !tail && !m.noseDown && c.throttle < 0.5 && v > 0.45 * s.vr;   // roue avant encore en l'air après le toucher
    if (nose && (assisted || this.jet) && this.sp < 0.3) {
      const e = -0.1 - m.wx;
      this.trim = clamp(this.trim + e * h * 5, -0.8, 1);
      o.elevator = this.trim + 3.5 * e + Math.max(0, this.sp);
      this._runwayHold(m, assisted ? 1 : 0.6);
      return;
    }
    if (!assisted) {
      o.elevator = this.sp;
      if (autoRudder) this._runwayHold(m, 0.6);
      return;
    }
    this._runwayHold(m, 1);
    if (Math.abs(this.sy) < 0.05 && v < 14) this.steer += this.sr * 0.6;   // un seul pouce suffit pour rouler au sol
    if (v < 0.35 * s.vr) { o.elevator = tail ? Math.max(this.sp, 0.45) : this.sp; return; }
    // tenue d'assiette, rotation automatique douce une fois la vitesse atteinte
    const go = c.throttle > 0.6 && c.brake < 0.2;
    let ref = (tail ? (go ? 2.5 : 4) * D : 0) + Math.max(0, this.sp) * L.rotate * 1.25 + Math.min(0, this.sp) * 4 * D;
    if (go && v > 1.06 * s.vr) ref = Math.max(ref, L.rotate * 0.85);
    if (!go && v < 0.62 * s.vr && tail) { o.elevator = 0.5; return; }
    if (!go && !tail && this.sp < 0.05) { o.elevator = this.sp; return; }
    ref = Math.min(ref, L.rotate * 1.15);
    const k = clamp((s.vr / v) * (s.vr / v), 0.3, 2.5);
    this.trim = clamp(this.trim + (ref - m.theta) * h * 5, -0.6, 0.9);
    o.elevator = clamp(this.trim + (5 * (ref - m.theta) - 2.2 * m.wx) * k, -1, 1);
    if (m.V > 10) o.aileron = clamp(this.sr + m.phi * -1.5, -1, 1);
  }

  /** Tenue d'axe au roulement rapide : cap de la trajectoire mémorisé dès que le palonnier est au neutre. */
  _runwayHold(m, k) {
    if (Math.abs(this.sy) > 0.06 || !this.axis) { this.axis = true; this.psi = m.V > 12 ? m.trackPsi : m.psi; }
    if (m.V < 3) return;
    const e = Math.atan2(Math.sin(m.psi - this.psi), Math.cos(m.psi - this.psi));
    const o = clamp((3 * e + 1.4 * m.wy) * k, -0.8, 0.8) * (1 - Math.min(1, 2 * Math.abs(this.sy)));
    this.steer = clamp(this.sy + o, -1, 1); this.cmd.rudder = clamp(this.sy + o * 1.4, -1, 1);
  }

  /** Convertit des taux de rotation demandés en braquages (repère avion, rad/s). */
  _rates(m, qx, qz) {
    const o = this.cmd, L = this.law, s = m.state, soft = this.soft;
    o.elevator = s.elevator + (L.kq * soft * (qx - m.wx) - m.ax) / Math.max(m.effPitch, m.effFloor.x);
    o.aileron = s.aileron + (L.rollK * soft * (m.wz - qz) + m.az) / Math.max(m.effRoll, m.effFloor.z);
  }

  /** Symétrie du vol : dérapage demandé par le palonnier. */
  _yaw(m, target, k) {
    const L = this.law;
    const wy = m.wyPath - L.kb * k * clamp(m.beta - target, -0.35, 0.35);
    this.cmd.rudder = m.state.rudder + (L.kq * 0.8 * (m.wy - clamp(wy, -1.6, 1.6)) + m.ay) / Math.max(m.effYaw, m.effFloor.y);
  }

  _pitchRate(m, nCmd, nMin, nMax, aMin, aMax) {
    const L = this.law, n = clamp(nCmd, nMin, nMax);
    let aDot = (L.kn * this.soft * (n - m.nz)) / Math.max(m.nAlpha, 2.5);
    aDot = clamp(aDot, L.ka * this.soft * (aMin - m.alpha), L.ka * this.soft * (aMax - m.alpha));
    return clamp(m.wxPath + clamp(aDot, -2.2, 2.2), -3.2, 3.2);
  }

  _assisted(h, m, autoRudder) {
    this.trim = m.state.elevator;
    const L = this.law, s = this.spec, sp = this.sp, sr = this.sr, ap = Math.abs(sp), ar = Math.abs(sr);
    const V = Math.max(m.V, 0.5 * s.vs), cphi = Math.cos(m.phi), cg = Math.cos(m.gamma);
    const slow = smooth(0.7, 1.3, m.ias / s.vs);
    // --- roulis : petite course = inclinaison demandée, manche à fond = tonneau
    const pMax = L.roll * clamp(0.35 + (0.65 * m.ias) / s.cruiseSpeed, 0.4, 1.15);
    let acro = smooth(0.92, 0.99, ar);
    // avion-école : pas de tonneau amorcé trop bas, le manche à fond donne alors un virage serré ; un tonneau commencé se termine
    if (acro < 0.5) this.rolling = false; else if (Math.abs(m.phi) > 1.2 && m.state.agl > 60) this.rolling = true;
    if (L.acroFloor && !this.rolling) acro *= smooth(0.6 * L.acroFloor, L.acroFloor, m.state.agl);
    const loop = smooth(0.7, 0.92, ap);          // en boucle, on ne redresse pas les ailes
    const vertical = smooth(0.12, 0.4, Math.cos(m.theta));
    let ref = Math.sign(sr) * bankCurve(ar) * L.bank + this.sy * 9 * D;
    // tirer en virage le resserre au lieu de faire monter : l'inclinaison suit la charge demandée
    const share = smooth(0.2, 0.55, ar) * smooth(0.02, 0.2, sp), steady = Math.cos(ref);
    if (share > 0) { const b = 0.96 * Math.acos(1 / (1 / steady + sp * (L.nMax - 1))); if (b > Math.abs(ref)) ref += Math.sign(sr) * (b - Math.abs(ref)) * share; }
    // dans l'air agité l'avion remue vraiment : la tenue d'ailes absorbe les rafales sans les gommer
    this.sway += (clamp(m.gustRoll * 1.6, -0.16, 0.16) - this.sway) * Math.min(1, h * 5);
    let e = ref + this.sway * (1 - acro) - m.phi;
    const release = ar < 0.06;
    const k = release ? L.level * (Math.abs(m.phi) > 1.2 ? 1.5 : 1) : 4.5;
    const lim = release ? Math.min(pMax, 0.9 + 0.35 * L.roll) : pMax * (0.6 + 0.4 * ar);
    const hold = clamp(k * e, -lim, lim) * vertical * (1 - (release ? loop : 0));
    const p = hold + (sr * pMax - hold) * acro;
    // --- réserve de vitesse : l'énergie reste souveraine, la pente cède avant le décrochage
    const vs = s.vs - (s.vs - s.vs0) * m.state.flaps, reserve = (m.ias - (1.35 - 0.2 * m.state.throttle) * vs) / vs;
    // --- tangage : facteur de charge demandé autour du maintien de pente
    const upright = smooth(0, 0.35, cphi);
    const turn = cg / Math.max(cphi, 0.3, steady * share);
    let n = 0.9 + (turn - 0.9) * upright;
    n += ((L.acro?.[0] ?? 0.3) + (L.acro?.[1] ?? 0.95) * cphi - n) * acro;         // tonneau : la charge suit la gravité, l'axe reste tendu
    const active = ap > 0.015;
    if (active || acro > 0.5 || cphi < 0.2) { this.gammaRef = this.hold = m.gamma; this.held = false; this.acro = (this.acro || acro > 0.5 || cphi < 0.2) && !(active && cphi > 0.5 && acro < 0.1); }
    else {
      if (!this.held) { this.gammaRef = this.acro ? 0 : clamp(m.gamma + 0.35 * m.wxPath, -0.4, 0.4); this.acro = false; this.hold = clamp(m.gamma, -0.4, 0.4); this.held = true; }
      if (Math.abs(this.gammaRef) < 3.5 * D) this.gammaRef -= clamp(this.gammaRef, -0.6 * D * h, 0.6 * D * h);
      const fast = (m.ias - 0.94 * s.vne) / s.vne;
      let g = Math.min(this.gammaRef, clamp(reserve * 1.2, -0.28, 0.6));
      if (fast > 0) g = Math.max(g, Math.min(0.12, fast * 1.5));
      g = this.hold += clamp(g - this.hold, -0.18 * h, 0.18 * h);
      n += (V / 9.81) * L.gamma * clamp(g - m.gamma, -0.35, 0.35) * upright / Math.max(cphi, 0.3);
      n = clamp(n, 0.1, 0.5 * L.nMax);
    }
    n += sp > 0 ? sp * (L.nMax - 1) : -sp * (L.nMin - 1);
    // manche tiré longtemps à basse vitesse : l'avion rend la main et prend la meilleure montée au lieu de s'accrocher
    // à l'incidence maximale. Une boucle franche (manche à fond, nez haut) et l'arrondi près du sol restent libres.
    if (sp > 0 && m.state.agl > 6) {
      const w = smooth(0.4, 0.12, reserve) * upright * (1 - loop * smooth(0.35, 0.6, m.gamma)) * (1 - acro);
      if (w > 0) { const top = turn + (V / 9.81) * L.gamma * clamp(clamp(reserve * 1.2, -0.12, 0.5) - m.gamma, -0.5, 0.35); if (n > top) n += (Math.max(top, 0.2) - n) * w; }
    }
    // aide à l'arrondi : train sorti et gaz réduits, la descente s'adoucit d'elle-même dans les derniers mètres (piste en pente
    // comprise, car c'est la hauteur sol qui compte). Pousser sur le manche ou remettre les gaz l'annule.
    const agl = m.state.agl;
    if (this.lastAgl >= 0) this.closure += (clamp((this.lastAgl - agl) / h, -20, 20) - this.closure) * Math.min(1, h * 7);
    this.lastAgl = agl;
    if (agl < 14 && m.state.gear > 0.9 && m.state.throttle < 0.5 && sp > -0.12 && upright > 0.9) {
      const over = this.closure - (0.8 + 0.38 * agl), under = this.closure - (0.15 + 0.16 * agl);
      if (over > 0) n = Math.max(n, turn + (1.5 * over) / 9.81);
      // manche tiré : l'avion se tient au ras de la piste au lieu de remonter puis de retomber lourdement
      else if (sp > 0 && m.state.throttle < 0.3 && m.ias < 1.7 * s.vs) n = Math.min(n, Math.max(0.5, turn + (1.5 * under) / 9.81));
    }
    const flapA = 1.5 * D * m.state.flaps;
    let aMax = L.alphaMax - flapA;
    if (m.state.agl < 8 && Math.abs(m.gamma) < 0.3) aMax = Math.min(aMax, m.alpha + this.strike - m.theta + m.state.agl * 0.8 * D);
    const q = this._pitchRate(m, n, acro > 0.5 && L.nAcro ? L.nAcro : L.nMin, L.nMax, L.alphaMin, aMax);
    this._rates(m, q, -p * (0.45 + 0.55 * slow));
    if (autoRudder) this._yaw(m, -this.sy * L.slip, 1);
    else this.cmd.rudder = this.sy * this._rudderLimit(m) + clamp(0.5 * m.wy, -0.2, 0.2);
  }

  /** Chasseur en simulation : commandes électriques permissives (l'incidence peut dépasser le décrochage). */
  _fbw(h, m, autoRudder) {
    this.trim = m.state.elevator;
    const L = this.law, s = this.spec, sp = this.sp;
    const pMax = 4.6 * clamp(m.ias / s.cruiseSpeed, 0.3, 1);
    const n = m.up + (sp > 0 ? sp * (s.maxG + 1 - m.up) : -sp * (s.minG - m.up));
    const q = this._pitchRate(m, n, s.minG, s.maxG + 1, -16 * D, (sp > 0.97 ? 38 : 29) * D);
    this._rates(m, q, -this.sr * pMax);
    if (autoRudder) this._yaw(m, -this.sy * 11 * D, 0.8); else this.cmd.rudder = this.sy * this._rudderLimit(m) + clamp(0.5 * m.wy, -0.25, 0.25);
  }

  /** Simulation, avions à hélice : liaison directe, compensateur automatique lent. */
  _direct(h, m, autoRudder) {
    const o = this.cmd, s = this.spec, sp = this.sp;
    const vq = Math.max(m.ias, 1), lim = Math.min(1, (1.2 * this.vCorner * this.vCorner) / (vq * vq));
    if (Math.abs(sp) < 0.05 && Math.abs(m.phi) < 0.9 && m.ias > 1.25 * s.vs && m.state.stall < 0.1 && Math.abs(m.wx) < 0.3)
      this.trim = clamp(this.trim + clamp(Math.min(1.5, 1 / Math.max(0.5, Math.cos(m.phi))) * Math.cos(m.gamma) - m.nz, -0.5, 0.5) * 0.22 * h, -0.45, 0.45);
    o.elevator = this.trim + sp * lim;
    // compense lentement le couple moteur, ailes au neutre
    if (Math.abs(this.sr) < 0.04 && Math.abs(m.phi) < 0.8 && m.state.stall < 0.1 && m.ias > 1.2 * s.vs) this.rollTrim = clamp(this.rollTrim + clamp(m.wz, -0.3, 0.3) * 0.8 * h, -0.12, 0.12);
    o.aileron = this.rollTrim + this.sr * Math.min(1, (1.25 * s.cruiseSpeed) / vq);
    o.rudder = this.sy * this._rudderLimit(m);
    if (autoRudder && Math.abs(this.sy) < 0.06 && m.state.stall < 0.35) {
      const k = (1 - m.state.stall / 0.35) * smooth(1.05, 1.4, m.ias / s.vs);
      o.rudder += clamp(1.6 * m.beta + 0.12 * this.sr, -0.35, 0.35) * k;
    }
  }

  _rudderLimit(m) { const v = 1.25 * this.spec.cruiseSpeed; return Math.min(1, (v * v) / Math.max(1, m.ias * m.ias)); }
}
