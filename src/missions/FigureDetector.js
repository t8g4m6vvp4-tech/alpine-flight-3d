/**
 * Reconnaissance automatique des figures de voltige.
 *
 * Aucune lecture d'angles d'Euler : l'attitude vient des axes de l'avion exprimés dans le monde (quaternion), les
 * rotations de l'intégrale des vitesses angulaires du repère avion. Le vol est découpé en deux sortes de segments :
 *   - boucle (P) : angle du nez déroulé dans le plan vertical du cap d'entrée (0 = horizon, 90° = vertical montant,
 *     180° = sur le dos au sommet…). Un virage, même serré, fait sortir le nez de ce plan : la référence repart à zéro.
 *   - roulis (R) : intégrale de la vitesse de roulis tant que l'avion roule franchement.
 * Une figure est une suite de segments (Immelmann = P 180° + R 180°, demi-huit cubain = P 225° + R 180°…).
 * update() n'alloue rien ; `onFigure` reçoit un objet réutilisé { id, name, points, quality, count, altitude }.
 */
import { DEG, clamp } from './geo.js';

const PI2 = Math.PI * 2, HALF = Math.PI;
export const FIGURES = {
  roll: { name: 'Tonneau', points: 100 },
  barrel: { name: 'Tonneau barriqué', points: 140 },
  snap: { name: 'Tonneau déclenché', points: 220 },
  hesitation: { name: 'Tonneau à facettes', points: 260 },
  loop: { name: 'Looping', points: 180 },
  outsideLoop: { name: 'Looping inversé', points: 380 },
  immelmann: { name: 'Immelmann', points: 200 },
  splitS: { name: 'Retournement', points: 180 },
  halfCuban: { name: 'Demi-huit cubain', points: 180 },
  cuban: { name: 'Huit cubain', points: 320 },
  hammerhead: { name: 'Renversement', points: 280 },
  inverted: { name: 'Vol dos', points: 120 },
  invertedLong: { name: 'Vol dos prolongé', points: 160 },
  knife: { name: 'Vol tranche', points: 180 },
  spin: { name: 'Vrille', points: 160 },
};

const ROLL_ON = 0.55, ROLL_OFF = 0.3;            // rad/s
const ROLL_MIN = 50 * DEG;                       // en dessous : simple correction d'inclinaison

export class FigureDetector {
  constructor(onFigure) {
    this.onFigure = onFigure;
    this.out = { id: '', name: '', points: 0, quality: 1, count: 1, altitude: 0 };
    this.fx = 0; this.fy = 0; this.fz = -1; this.uy = 1; this.ry = 0;
    this.reset();
  }

  reset() {
    this.time = 0; this.rolling = false;
    // boucle
    this.hx = 0; this.hz = -1; this.ang = 0; this.a0 = 0; this.off = 0; this.pUp0 = 1; this.pValid = false; this.loops = 0;
    // roulis
    this.rAng = 0; this.rBase = 0; this.rDev = 0; this.r0x = 0; this.r0y = 0; this.r0z = -1; this.rUp0 = 1; this.rNoseY0 = 0; this.rStall = 0; this.rT = 0; this.rolls = 0;
    this.pDelta = 0; this.pEntry = 0; this.pUp = 1; this.pOff = 0;    // dernière boucle, mémorisée au début du roulis
    this.halfRollT = -99;                                            // demi-tonneau fini sur le dos
    this.halfCubanT = -99; this.halfCubans = 0;
    this.facets = 0; this.facetSign = 0; this.facetT = -99;
    // tenues et rotations particulières
    this.tInv = 0; this.tKnife = 0; this.spinAng = 0; this.spinGap = 9; this.spins = 0;
    this.hm = false; this.hmYaw = this.hmPitch = this.hmRoll = this.hmT = 0;
  }

  _emit(id, quality, count = 1) {
    const f = FIGURES[id], o = this.out;
    o.id = id; o.name = f.name; o.points = f.points; o.quality = clamp(quality, 0.5, 1); o.count = count; o.altitude = this.alt;
    this.onFigure(o);
  }

  update(h, s) {
    const q = s.quaternion, x = q.x, y = q.y, z = q.z, w = q.w, W = s.angularVelocity;
    this.time += h; this.alt = s.position.y;
    const rx = 1 - 2 * (y * y + z * z), ry = 2 * (x * y + w * z);
    const ux = 2 * (x * y - w * z), uy = 1 - 2 * (x * x + z * z), uz = 2 * (y * z + w * x);
    const bx = 2 * (x * z + w * y), by = 2 * (y * z - w * x), bz = 1 - 2 * (x * x + y * y);
    this.rx = rx; this.ry = ry; this.ux = ux; this.uy = uy; this.uz = uz; this.fx = -bx; this.fy = -by; this.fz = -bz;
    if (s.onGround || s.crashed || s.airspeed < 5) { this._break(); this.tInv = this.tKnife = 0; this.spinAng = 0; this.hm = false; return; }
    const p = -W.z, turn = W.x * ry + W.y * uy + W.z * by;   // roulis à droite, lacet autour de la verticale du monde

    if (this._spin(h, s, turn)) return;
    this._hammerhead(h, W, p);
    this._holds(h, p, turn * s.airspeed);

    if (!this.rolling && Math.abs(p) > ROLL_ON) this._startRoll();
    if (this.rolling) this._roll(h, p, s.stall);
    if (!this.rolling) this._pitch();
  }

  /** Rompt la chaîne en cours : la prochaine figure repart de l'attitude présente. */
  _break() {
    this.rolling = false; this.pValid = false; this.halfRollT = -99; this.halfCubans = 0; this.facets = 0; this.rAng = 0; this.loops = 0;
  }

  // ---- boucles -----------------------------------------------------------------------------------------------
  _anchor() {
    const l = Math.hypot(this.fx, this.fz);
    if (l < 0.25) { this.pValid = false; return; }   // nez vertical : pas de cap de référence
    this.hx = this.fx / l; this.hz = this.fz / l;
    this.a0 = this.ang = Math.atan2(this.fy, l); this.off = 0; this.pUp0 = this.uy; this.pValid = true; this.loops = 0;
  }

  _pitch() {
    if (!this.pValid) { this._anchor(); if (!this.pValid) return; }
    const c = this.fx * this.hx + this.fz * this.hz, side = Math.abs(this.fx * this.hz - this.fz * this.hx);
    if (side > 0.72) { this._anchor(); this.halfRollT = -99; this.halfCubans = 0; return; }   // l'avion a viré
    const raw = Math.atan2(this.fy, c);
    this.ang += Math.atan2(Math.sin(raw - this.ang), Math.cos(raw - this.ang));
    const d = this.ang - this.a0;
    // vol à peu près horizontal : la référence suit le cap
    if (Math.abs(d) < 60 * DEG && Math.abs(this.fy) < 0.3 && Math.abs(this.uy) > 0.5) {
      const keep = this.loops; this._anchor(); this.loops = keep;
      if (this.time - this.halfRollT > 8) this.halfRollT = -99;
      if (this.time - this.halfCubanT > 14) this.halfCubans = 0;
      return;
    }
    this.off = Math.max(this.off, side);
    const plane = 1 - 0.55 * this.off;
    if (Math.abs(d) > 330 * DEG) {
      // tiré depuis le ventre (nez montant) ou depuis le dos (nez descendant) : boucle positive ; sinon poussée
      const pulled = d > 0 === this.pUp0 > 0;
      this.loops++;
      this._emit(pulled ? 'loop' : 'outsideLoop', plane, this.loops);
      this.a0 += Math.sign(d) * PI2; this.off = 0; this.halfRollT = -99; this.halfCubans = 0;
    } else if (d < -150 * DEG && this.halfRollT > 0 && this.uy > 0.8 && this.fy > -0.35) {
      this._emit('splitS', plane);
      this.halfRollT = -99; this._anchor();
    }
  }

  // ---- roulis ------------------------------------------------------------------------------------------------
  _startRoll() {
    this.rolling = true; this.rAng = 0; this.rBase = 0; this.rDev = 0; this.rStall = 0; this.rT = 0; this.rolls = 0;
    this.r0x = this.fx; this.r0y = this.fy; this.r0z = this.fz; this.rUp0 = this.uy; this.rNoseY0 = this.fy;
    this.pDelta = this.pValid ? this.ang - this.a0 : 0; this.pEntry = this.a0; this.pUp = this.pUp0; this.pOff = this.off;
  }

  _roll(h, p, stall) {
    this.rAng += p * h; this.rT += h; this.rStall += stall * h;
    const dot = clamp(this.fx * this.r0x + this.fy * this.r0y + this.fz * this.r0z, -1, 1);
    this.rDev = Math.max(this.rDev, Math.acos(dot));
    const a = this.rAng - this.rBase;
    if (Math.abs(a) > 335 * DEG) {                    // manche rendu un peu tôt : la fin se fait ailes redressées
      this.rolls++;
      if (this.rDev < 65 * DEG) {
        const snap = this.rStall / this.rT > 0.35, barrel = this.rDev > 38 * DEG;
        this._emit(snap ? 'snap' : barrel ? 'barrel' : 'roll', barrel || snap ? 1 : 1 - this.rDev / DEG / 80, this.rolls);
      }
      this.rBase += Math.sign(a) * PI2; this.rDev = 0; this.rStall = 0; this.rT = 0;
      this.r0x = this.fx; this.r0y = this.fy; this.r0z = this.fz; this.halfRollT = -99; this.pDelta = 0; this.facets = 0;
    }
    if (Math.abs(p) < ROLL_OFF) this._endRoll();
  }

  _endRoll() {
    this.rolling = false;
    const a = this.rAng - this.rBase, m = Math.abs(a);
    if (m < ROLL_MIN && !this.rolls) return;          // correction : la boucle en cours continue
    const half = m > 115 * DEG && m < 245 * DEG, now = this.time;
    const looped = this.pValid && this.pDelta > 0 && this.pUp > 0.3 && Math.abs(this.pEntry) < 60 * DEG;
    if (half && looped && this.rUp0 < 0.1 && this.uy > 0.6) {
      const d = this.pDelta + this.pEntry, plane = 1 - 0.55 * this.pOff;     // élévation atteinte depuis l'horizon
      if (d > 140 * DEG && this.rNoseY0 > -0.42) { this._emit('immelmann', plane); this.halfCubans = 0; }
      else if (d > 185 * DEG && d < 290 * DEG && this.rNoseY0 <= -0.42) {
        this.halfCubans = this.halfCubanT > now - 30 ? this.halfCubans + 1 : 1; this.halfCubanT = now;
        if (this.halfCubans === 2) { this._emit('cuban', plane); this.halfCubans = 0; } else this._emit('halfCuban', plane);
      }
      this.halfRollT = -99;
    } else if (m > 115 * DEG && m < 300 * DEG && this.uy < -0.65 && Math.abs(this.fy) < 0.85) this.halfRollT = now;
    else this.halfRollT = -99;
    // facettes : quatre quarts de tour marqués dans le même sens
    if (m > 55 * DEG && m < 125 * DEG && this.rDev < 45 * DEG) {
      const sg = Math.sign(a);
      this.facets = sg === this.facetSign && now - this.rT - this.facetT < 3 ? this.facets + 1 : 1;
      this.facetSign = sg; this.facetT = now;
      if (this.facets === 4) { this._emit('hesitation', 1 - this.rDev / DEG / 90); this.facets = 0; }
    } else this.facets = 0;
    this.pValid = false;
  }

  // ---- vrille, renversement, tenues --------------------------------------------------------------------------
  _spin(h, s, turn) {
    const on = s.stall > 0.3 && this.fy < -0.25 && Math.abs(turn) > 0.6;
    this.spinGap = on ? 0 : this.spinGap + h;
    if (this.spinGap > 0.6) { this.spinAng = 0; this.spins = 0; return false; }
    this.spinAng += turn * h;
    if (Math.abs(this.spinAng) > PI2 * (this.spins + 1)) { this.spins++; this._emit('spin', 1, this.spins); }
    if (Math.abs(this.spinAng) < 1.2) return false;
    this._break(); this.tInv = this.tKnife = 0; this.hm = false;
    return true;
  }

  _hammerhead(h, W, p) {
    if (this.fy > 0.85 && !this.hm) { this.hm = true; this.hmYaw = this.hmPitch = this.hmRoll = this.hmT = 0; }
    if (!this.hm) return;
    if (this.fy > 0.85) { this.hmT = 0; if (Math.abs(W.y) < 0.15) this.hmYaw = this.hmPitch = this.hmRoll = 0; }
    this.hmT += h; this.hmYaw += W.y * h; this.hmPitch += W.x * h; this.hmRoll += p * h;
    if (this.fy < -0.8) {
      if (Math.abs(this.hmYaw) > 95 * DEG && Math.abs(this.hmPitch) < 80 * DEG && Math.abs(this.hmRoll) < 100 * DEG) { this._break(); this._emit('hammerhead', 1 - Math.abs(this.hmPitch) / HALF); }
      this.hm = false;
    } else if (this.hmT > 9) this.hm = false;
  }

  /** `lat` : accélération latérale du virage (m/s²) ; un virage serré n'est pas une tranche. */
  _holds(h, p, lat) {
    if (this.uy < -0.8 && Math.abs(this.fy) < 0.4 && Math.abs(p) < 0.6) {
      const t = this.tInv; this.tInv += h;
      if (t < 3 && this.tInv >= 3) this._emit('inverted', 1); else if (t < 8 && this.tInv >= 8) this._emit('invertedLong', 1);
    } else this.tInv = 0;
    if (Math.abs(this.ry) > 0.92 && Math.abs(this.fy) < 0.4 && Math.abs(p) < 0.5 && Math.abs(lat) < 10) {
      const t = this.tKnife; this.tKnife += h;
      if (t < 2.5 && this.tKnife >= 2.5) this._emit('knife', 1);
    } else this.tKnife = 0;
  }
}
