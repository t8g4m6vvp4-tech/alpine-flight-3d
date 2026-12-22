import { aeroConfig } from './aeroConfig.js';

const P = 26;    // nombre de champs par élément
const X = 0, Y = 1, Z = 2, AREA = 3, CHORD = 4, SLOPE = 5, CL0 = 6, CM0 = 7, CY = 8, CZ = 9, NX = 10, NY = 11, NZ = 12,
  AS = 13, DS = 14, CD0 = 15, K = 16, CDW = 17, AIL = 18, EL = 19, RUD = 20, FLAP = 21, WASH = 22, DW = 23, LEVER = 24, SHIFT = 25;

const smooth = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };

/**
 * Modèle par éléments : chaque panneau voit sa propre vitesse locale (rotation, rafales, souffle, déflexion)
 * et sa propre séparation dynamique. Le départ en vrille, l'effet dièdre, le lacet inverse et les
 * amortissements en découlent sans terme ajouté.
 */
export class Aerodynamics {
  constructor(spec) {
    const cfg = this.cfg = aeroConfig(spec.id);
    const s = cfg.surfaces;
    this.n = s.length;
    this.p = new Float64Array(this.n * P);
    this.sep = new Float64Array(this.n);      // séparation 0..1
    this.isWing = new Uint8Array(this.n);
    this.isFin = new Uint8Array(this.n);
    this.span = spec.wingSpan;
    this.wingArea = 0; this.liftSlope = 0;
    s.forEach((e, i) => {
      const o = i * P, p = this.p, ci = Math.cos(e.inc || 0), si = Math.sin(e.inc || 0);
      const g = (e.dihedral || 0) * Math.sign(e.x || 0);
      p[o + X] = e.x; p[o + Y] = e.y; p[o + Z] = e.z; p[o + AREA] = e.S; p[o + CHORD] = e.chord;
      p[o + SLOPE] = e.a; p[o + CL0] = e.cl0 || 0; p[o + CM0] = e.cm0 || 0;
      if (e.vertical) { p[o + CZ] = -1; p[o + NX] = 1; this.isFin[i] = 1; }
      else { p[o + CY] = si; p[o + CZ] = -ci; p[o + NX] = -Math.sin(g); p[o + NY] = Math.cos(g) * ci; p[o + NZ] = Math.cos(g) * si; }
      p[o + AS] = e.as; p[o + DS] = e.ds; p[o + CD0] = e.cd0; p[o + K] = e.k; p[o + CDW] = e.cdw || 0;
      p[o + AIL] = e.ail || 0; p[o + EL] = e.el || 0; p[o + RUD] = e.rud || 0; p[o + FLAP] = e.flap || 0;
      p[o + WASH] = e.wash || 0; p[o + DW] = e.dw || 0; p[o + LEVER] = e.lever ?? 0.25; p[o + SHIFT] = e.acShift || 0;
      if (e.wing) { this.isWing[i] = 1; this.wingArea += e.S; }
      if (!e.vertical) this.liftSlope += e.S * e.a;
    });
    this.reset();
  }

  reset() {
    this.sep.fill(0);
    this.fx = this.fy = this.fz = this.mx = this.my = this.mz = 0;
    this.stall = 0; this.wingCl = 0;
    this.effPitch = this.effRoll = this.effYaw = 0;  // couple (N·m) par unité de braquage
  }

  /**
   * v* : vitesse air du CG (repère avion), w* : rotation (rafale de roulis déjà ajoutée), c : commandes réelles.
   * slip : vitesse de sillage de l'hélice, ground : effet de sol 0..1.
   */
  compute(h, vx, vy, vz, wx, wy, wz, rho, mach, c, slip, swirl, ground) {
    const p = this.p, sep = this.sep, n = this.n, cfg = this.cfg;
    const el = c.elevator, ail = c.aileron, rud = c.rudder, flap = c.flaps;
    // compressibilité : Prandtl-Glauert, puis théorie supersonique linéarisée
    let comp = 1, wave = 0;
    if (mach > 0.25) {
      comp = mach < 0.85 ? 1 / Math.sqrt(1 - mach * mach) : mach < 1.25 ? 1.898 - (mach - 0.85) * 1.12 : 1.45 / Math.sqrt(mach * mach - 1) * 0.75;
      if (comp > 1.9) comp = 1.9;
      comp = 1 + (comp - 1) * (comp > 1 ? 0.55 : 1);
      if (mach > 0.8) wave = 0.045 * smooth(0.86, 1.1, mach) * (mach < 1.15 ? 1 : 1 / (1 + (mach - 1.15) * 1.0));
    }
    const superK = smooth(0.92, 1.2, mach);
    const dw = cfg.downwash * this.wingCl * (1 - 0.45 * ground);
    let fx = 0, fy = 0, fz = 0, mx = 0, my = 0, mz = 0, wcl = 0, wst = 0, ep = 0, er = 0, ey = 0;
    const halfRho = 0.5 * rho, wake = this.stall, sepCm = cfg.spin.cm, plate = cfg.spin.plate;
    for (let i = 0; i < n; i++) {
      const o = i * P, x = p[o + X], y = p[o + Y], z = p[o + Z];
      const w = p[o + WASH] * slip;
      const fin = this.isFin[i] === 1;
      const ux = vx + wy * z - wz * y - (fin ? swirl * w : 0), uy = vy + wz * x - wx * z, uz = vz + wx * y - wy * x - w;
      const cy = p[o + CY], cz = p[o + CZ], nx = p[o + NX], ny = p[o + NY], nz = p[o + NZ];
      const vc = uy * cy + uz * cz;
      let vn = (fin ? ux * nx : ux * nx * (1 - cfg.spin.shield * sep[i])) + uy * ny + uz * nz;
      if (p[o + DW] !== 0) vn += dw * p[o + DW] * (vc > 0 ? vc : 0);
      const V2 = vc * vc + vn * vn;
      if (V2 < 0.01) continue;
      const V = Math.sqrt(V2), sa = -vn / V, ca = vc / V;
      const alpha = Math.atan2(sa, ca);
      const S = p[o + AREA], ch = p[o + CHORD], ctl = p[o + AIL] * ail + p[o + EL] * el + p[o + RUD] * rud;
      const f = p[o + FLAP] * flap;
      const slope = p[o + SLOPE] * comp * (1 + 0.1 * ground);
      // séparation dynamique : établissement et recollement progressifs
      const as = p[o + AS] - f * 0.035 - 0.3 * ctl * (alpha < 0 ? -1 : 1);
      const aa = alpha < 0 ? -alpha : alpha;
      const e = (aa - as) / p[o + DS];
      const target = e > 9 ? 1 : e < -9 ? 0 : 1 / (1 + Math.exp(-e));
      let tau = (5 * ch) / V; if (tau < 0.03) tau = 0.03; else if (tau > 0.22) tau = 0.22;
      const s = sep[i] += (target - sep[i]) * (h / (tau + h));
      const att = 1 - s, ctlK = 1 - 0.65 * s;
      const back = ca < 0 ? 0.35 : 1;
      const dcl = (slope * ctl * back + f) * ctlK;
      const linear = p[o + CL0] + slope * (aa < 0.7 ? alpha : 0) * (fin ? 1 - cfg.spin.fin * wake : 1);
      const clA = linear * att + dcl;
      // aile décrochée : portance lentement décroissante, moteur de l'autorotation
      const ss = sa > 0.3 ? 1 : sa < -0.3 ? -1 : sa / 0.3;
      const cl = clA + s * plate * ca * ss;
      const cd = p[o + CD0] + p[o + K] * (1 - 0.75 * ground) * (1 + superK * 1.3) * clA * clA + s * 1.85 * sa * sa
        + p[o + CDW] * wave + 0.05 * ctl * ctl + 0.035 * f;
      let q = halfRho * V2 * S;
      if (wake > 0 && !this.isWing[i] && z > 1) q *= fin ? 1 - 0.15 * wake : 1 - cfg.spin.tail * wake;   // empennage masqué par l'aile décrochée
      // portance ⟂ vitesse locale, traînée opposée
      const Lc = q * (cl * sa - cd * ca), Ln = q * (cl * ca + cd * sa);
      const Fx = Ln * nx, Fy = Lc * cy + Ln * ny, Fz = Lc * cz + Ln * nz;
      const zz = z + p[o + SHIFT] * superK * ch;
      fx += Fx; fy += Fy; fz += Fz;
      mx += y * Fz - zz * Fy; my += zz * Fx - x * Fz; mz += x * Fy - y * Fx;
      // moment propre : cambrure, gouverne (levier arrière), recul du foyer au décrochage
      const cm = p[o + CM0] * att - p[o + LEVER] * dcl - sepCm * s * (cl * ca + cd * sa);
      if (fin) my -= q * ch * cm; else mx += q * ch * cm;
      const eff = q * slope * back * ctlK, arm = z + p[o + LEVER] * ch;
      ep -= eff * p[o + EL] * arm; er += eff * p[o + AIL] * x; ey += eff * p[o + RUD] * arm;
      if (this.isWing[i]) { wcl += clA * S; wst += s * S; }
    }
    this.wingCl = wcl / this.wingArea;
    this.stall = wst / this.wingArea;
    // fuselage : portance de corps élancé + traînée de culot transversale
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
    for (let i = 0; i < cfg.bodies.length; i++) {
      const b = cfg.bodies[i];
      const ux = vx + wy * b.z - wz * b.y, uy = vy + wz * 0 - wx * b.z;
      const ax = ux < 0 ? -ux : ux, ay = uy < 0 ? -uy : uy;
      const Fx = -halfRho * b.side * ux * (b.kl * speed + b.cdc * ax);
      const Fy = -halfRho * b.top * uy * (b.kl * speed + b.cdc * ay);
      fx += Fx; fy += Fy; mx -= b.z * Fy; my += b.z * Fx; mz -= b.y * Fx;
    }
    // traînée axiale : fuselage, train, aérofreins, volets
    const av = vz < 0 ? -vz : vz;
    const cda = cfg.axial.cda + cfg.axial.cdw * wave * 8 + cfg.flapDrag * flap * flap;
    const Fz = -halfRho * vz * av * cda;
    const Gz = -halfRho * vz * av * cfg.gearDrag * c.gear;
    const Bz = -halfRho * vz * av * cfg.airbrakeDrag * c.airbrake * (1 - 0.5 * superK);
    fz += Fz + Gz + Bz;
    mx += cfg.axial.y * Fz - 1.1 * Gz;
    this.fx = fx; this.fy = fy; this.fz = fz; this.mx = mx; this.my = my; this.mz = mz;
    this.effPitch = ep; this.effRoll = -er; this.effYaw = -ey;
  }
}
