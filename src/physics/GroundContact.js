import { PX, PY, PZ, VX, VY, VZ, WX, WY, WZ, R } from './RigidBody.js';

/** mu : adhérence, roll : résistance au roulement, bump : amplitude des irrégularités (m). */
export const SURFACES = {
  asphalt: { mu: 0.85, roll: 0.018, bump: 0.0015 }, grass: { mu: 0.55, roll: 0.045, bump: 0.011 },
  dirt: { mu: 0.6, roll: 0.05, bump: 0.013 }, gravel: { mu: 0.55, roll: 0.06, bump: 0.012 },
  rock: { mu: 0.7, roll: 0.06, bump: 0.03 }, snow: { mu: 0.28, roll: 0.06, bump: 0.007 },
  forest: { mu: 0.5, roll: 0.12, bump: 0.03 }, water: { mu: 0.1, roll: 0.3, bump: 0 },
};
const NO = { x: 0, y: 1, z: 0 };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Points de structure pouvant toucher le sol ou un obstacle. */
export function structurePoints(spec) {
  const w = spec.wingtip, f = spec.fuselage, pts = [
    { part: 'wing', x: -w.x, y: w.y, z: w.z }, { part: 'wing', x: w.x, y: w.y, z: w.z },
    { part: 'nose', x: 0, y: -0.1, z: spec.noseZ }, { part: 'tail', x: 0, y: 0.05, z: spec.tailZ },
    { part: 'belly', x: 0, y: f.bottomY, z: spec.noseZ * 0.55 }, { part: 'belly', x: 0, y: f.bottomY, z: spec.tailZ * 0.3 },
    { part: 'fin', x: 0, y: spec.finTopY, z: spec.tailZ - 0.4 }, { part: 'canopy', x: 0, y: f.topY, z: spec.cockpitEye.z },
  ];
  if (spec.propeller) pts.push({ part: 'prop', x: 0, y: spec.propeller.y - spec.propeller.diameter / 2, z: spec.propeller.z });
  return pts;
}

/** Train (ressort-amortisseur, pneus à brosse avec longueur de relaxation) et contacts de structure. */
export class GroundContact {
  constructor(spec, state) {
    this.spec = spec; this.state = state; this.tail = spec.gearType === 'taildragger';
    const g = 9.81, W = spec.mass * g, a = spec.wheels[0], b = spec.wheels[1];
    const share = b.z / (b.z - a.z);
    this.wheels = spec.wheels.map((w, i) => {
      const load = i === 0 ? W * share : (W * (1 - share)) / 2;
      const k = load / (0.36 * w.travel), c = Math.sqrt(k * (load / g));
      return { ...w, k, cIn: c * 0.95, cOut: c * 1.5, load, sign: w.z < 0 ? 1 : -1, sx: 0, sl: 0, comp: 0, spin: 0, contact: false, air: 1, skid: 0, gh: 0, nx: 0, ny: 1, nz: 0, surf: SURFACES.asphalt, hitV: 0, hitNew: false };
    });
    this.points = structurePoints(spec).map((p) => ({ ...p, gh: 0, nx: 0, ny: 1, nz: 0, contact: false, vn: 0, slide: 0, hit: false }));
    this.kp = W / 0.05; this.cp = 1.1 * Math.sqrt(this.kp * spec.mass * 0.35); this.maxN = W * 7;
    this.scrape = false;
  }

  reset() {
    for (const w of this.wheels) { w.sx = w.sl = w.comp = w.spin = w.skid = 0; w.contact = false; w.air = 1; w.hitNew = false; }
    for (const p of this.points) { p.contact = p.hit = false; p.vn = 0; }
  }

  /** Échantillonne le sol sous chaque point, une fois par pas (plan tangent réutilisé dans les sous-pas). */
  sample(body, ctx, wetness, withPoints) {
    const world = ctx.world, col = ctx.colliders, decks = !!(col && col.topAt && col.size);
    for (let i = 0; i < 3; i++) this._sampleOne(this.wheels[i], body.s, world, decks ? col : null, wetness, true);
    if (withPoints) for (let i = 0; i < this.points.length; i++) this._sampleOne(this.points[i], body.s, world, decks ? col : null, 0, false);
  }

  _sampleOne(w, s, world, col, wetness, wheel) {
    const x = s[PX] + s[R] * w.x + s[R + 1] * w.y + s[R + 2] * w.z, z = s[PZ] + s[R + 6] * w.x + s[R + 7] * w.y + s[R + 8] * w.z;
    const y = s[PY] + s[R + 3] * w.x + s[R + 4] * w.y + s[R + 5] * w.z;
    let gh = world.heightAt(x, z), deck = false;
    if (col) { const top = col.topAt(x, z, y + 0.6); if (top > gh) { gh = top; deck = true; } }
    w.sx0 = x; w.sz0 = z;
    if (y < gh + 1.5) {
      if (deck) { w.nx = 0; w.ny = 1; w.nz = 0; } else { world.normalAt(x, z, NO); w.nx = NO.x; w.ny = NO.y; w.nz = NO.z; }
      if (wheel) {
        const sf = deck ? SURFACES.asphalt : SURFACES[world.surfaceAt(x, z)] || SURFACES.grass;
        w.surf = sf; w.mu = sf.mu * (1 - 0.35 * wetness);
        gh += sf.bump * (Math.sin(x * 1.9 + z * 0.7) + Math.sin(z * 2.3 - x * 0.9)) * 0.5;
      }
    }
    w.gh = gh;
  }

  /** Forces de train pour un sous-pas. brake 0..1, yaw : ordre de direction (+ droite). */
  wheelForces(h, body, gear, brake, yaw) {
    const s = body.s, moving = s[VX] * s[VX] + s[VZ] * s[VZ] > 9;
    let any = false;
    for (let i = 0; i < 3; i++) {
      const w = this.wheels[i];
      // avion à roulette de queue : freinage différentiel associé au palonnier
      let b = brake * w.brake;
      if (this.tail && w.brake) { const d = i === 2 ? yaw : -yaw; b = clamp(b * (1 + 0.7 * d) + (d > 0.15 && moving ? 0.22 * d : 0), 0, 1); }
      const c = this._wheel(h, w, body, s, gear, b, yaw);
      if (c) any = true;
      w.contact = c;
    }
    return any;
  }

  _wheel(h, w, body, s, gear, brake, yaw) {
    if (gear < 0.95) { w.comp = 0; w.air += h; return false; }
    const px = s[PX] + s[R] * w.x + s[R + 1] * w.y + s[R + 2] * w.z, py = s[PY] + s[R + 3] * w.x + s[R + 4] * w.y + s[R + 5] * w.z, pz = s[PZ] + s[R + 6] * w.x + s[R + 7] * w.y + s[R + 8] * w.z;
    const nx = w.nx, ny = w.ny, nz = w.nz;
    const pen = (w.gh - py) * ny - (px - w.sx0) * nx - (pz - w.sz0) * nz;
    const up = s[R + 1] * nx + s[R + 4] * ny + s[R + 7] * nz;
    if (pen <= 0 || up < 0.35 || pen > 3) {
      w.comp = 0; w.sx = w.sl = 0; w.air += h; w.skid *= 1 - 4 * h;
      w.spin *= 1 - h * (0.12 + 8 * brake);
      return false;
    }
    const comp = pen / up, ry = w.y + Math.min(comp, w.travel);
    // vitesse du point de contact
    const ox = s[WY] * w.z - s[WZ] * ry, oy = s[WZ] * w.x - s[WX] * w.z, oz = s[WX] * ry - s[WY] * w.x;
    const vx = s[VX] + s[R] * ox + s[R + 1] * oy + s[R + 2] * oz, vy = s[VY] + s[R + 3] * ox + s[R + 4] * oy + s[R + 5] * oz, vz = s[VZ] + s[R + 6] * ox + s[R + 7] * oy + s[R + 8] * oz;
    const vn = vx * nx + vy * ny + vz * nz, rate = -vn / up;
    if (w.air > 0.25) { w.hitNew = true; w.hitV = -vn; }
    w.air = 0;
    let N = w.k * comp + (rate > 0 ? w.cIn : w.cOut) * rate;
    if (comp > w.travel) N += w.k * 7 * (comp - w.travel) + (rate > 0 ? w.cIn * 1.5 * rate : 0);
    N = clamp(N, 0, w.load * 14);
    w.comp = comp > w.travel ? w.travel : comp;
    // axes du pneu dans le plan du sol
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const st = w.steer ? yaw * w.steer * w.sign / (1 + (speed * speed) / 160) : 0, ss = Math.sin(st), cs = -Math.cos(st);
    let fx = s[R] * ss + s[R + 2] * cs, fy = s[R + 3] * ss + s[R + 5] * cs, fz = s[R + 6] * ss + s[R + 8] * cs;
    const d = fx * nx + fy * ny + fz * nz; fx -= d * nx; fy -= d * ny; fz -= d * nz;
    const l = 1 / (Math.sqrt(fx * fx + fy * fy + fz * fz) + 1e-9); fx *= l; fy *= l; fz *= l;
    const lx = fy * nz - fz * ny, ly = fz * nx - fx * nz, lz = fx * ny - fy * nx;
    const vl = vx * fx + vy * fy + vz * fz, vs = vx * lx + vy * ly + vz * lz, al = vl < 0 ? -vl : vl;
    // longitudinal : roulement + freins (antiblocage), brosse élastique qui tient l'avion à l'arrêt
    const mu = w.mu, cap = (w.surf.roll + brake * mu * 0.82) * N;
    const K = 45 * N + 1, C = 2.2 * N;
    w.sx += vl * h;
    let Fl = -(K * w.sx + C * vl);
    if (Fl > cap || Fl < -cap) { Fl = Fl > 0 ? cap : -cap; const m = cap / K; w.sx = clamp(w.sx, -m, m); }
    // mise en rotation de la roue au toucher
    const free = vl / w.radius, sl0 = free - w.spin;
    w.spin += sl0 * Math.min(1, h * 22) - (brake > 0.9 ? free * 0.06 : 0) * h * 60;
    const slip = clamp((sl0 * w.radius) / Math.max(6, al), -1, 1);
    Fl -= slip * mu * 0.35 * N;
    // latéral : longueur de relaxation, cercle de friction
    w.sl += (vs - (al / 0.35) * w.sl) * h;
    const room = mu * N, capS = Math.sqrt(Math.max(room * room - Fl * Fl, room * room * 0.09));
    let Fs = -(K * w.sl + (C / (1 + al * 0.4)) * vs), sliding = 0;
    if (Fs > capS || Fs < -capS) { Fs = Fs > 0 ? capS : -capS; const m = capS / K; w.sl = clamp(w.sl, -m, m); sliding = Math.min(1, Math.abs(vs) / 2.5); }
    const sk = Math.max(sliding, Math.min(1, Math.abs(slip) * 1.2), brake > 0.85 && al > 4 ? 0.35 : 0);
    w.skid += (sk - w.skid) * Math.min(1, h * 14);
    body.addForceAt(N * nx + Fl * fx + Fs * lx, N * ny + Fl * fy + Fs * ly, N * nz + Fl * fz + Fs * lz, w.x, ry, w.z);
    return true;
  }

  /** Frottement de la structure (ventre, saumons…) ; enregistre la vitesse d'impact normale. */
  pointForces(body) {
    const s = body.s; let any = false;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      const px = s[PX] + s[R] * p.x + s[R + 1] * p.y + s[R + 2] * p.z, py = s[PY] + s[R + 3] * p.x + s[R + 4] * p.y + s[R + 5] * p.z, pz = s[PZ] + s[R + 6] * p.x + s[R + 7] * p.y + s[R + 8] * p.z;
      const pen = (p.gh - py) * p.ny - (px - p.sx0) * p.nx - (pz - p.sz0) * p.nz;
      if (pen <= 0) { p.contact = false; continue; }
      const ox = s[WY] * p.z - s[WZ] * p.y, oy = s[WZ] * p.x - s[WX] * p.z, oz = s[WX] * p.y - s[WY] * p.x;
      const vx = s[VX] + s[R] * ox + s[R + 1] * oy + s[R + 2] * oz, vy = s[VY] + s[R + 3] * ox + s[R + 4] * oy + s[R + 5] * oz, vz = s[VZ] + s[R + 6] * ox + s[R + 7] * oy + s[R + 8] * oz;
      const vn = vx * p.nx + vy * p.ny + vz * p.nz;
      const tx = vx - vn * p.nx, ty = vy - vn * p.ny, tz = vz - vn * p.nz, vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (-vn > p.vn || !p.contact) p.vn = -vn;
      p.slide = vt; p.contact = p.hit = any = true;
      const N = clamp(this.kp * Math.min(pen, 0.4) - this.cp * vn, 0, this.maxN), f = -(p.part === 'wing' ? 0.3 : 0.48) * N / (vt + 0.35);
      body.addForceAt(N * p.nx + f * tx, N * p.ny + f * ty, N * p.nz + f * tz, p.x, p.y, p.z);
    }
    return any;
  }
}
