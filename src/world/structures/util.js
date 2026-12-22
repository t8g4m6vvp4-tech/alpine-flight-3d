/** Outils purs des structures (node et navigateur). */
export const DEG = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Générateur déterministe (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.pick = (arr) => arr[(f() * arr.length) | 0];
  f.chance = (p) => f() < p;
  return f;
}
export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }

/** Repère local (+X droite, -Z avant) posé au sol : yaw autour de +Y, convention three. */
export class Frame {
  constructor(x, y, z, yaw) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  wx(x, z) { return this.x + x * this.c + z * this.s; }
  wz(x, z) { return this.z - x * this.s + z * this.c; }
}

/** Repère d'une piste : u le long du cap (0 au centre), v vers la droite. */
export class RunwayFrame {
  constructor(r) { this.r = r; this.s = Math.sin(r.heading * DEG); this.c = Math.cos(r.heading * DEG); this.yaw = -r.heading * DEG; }
  x(u, v) { return this.r.x + u * this.s + v * this.c; }
  z(u, v) { return this.r.z - u * this.c + v * this.s; }
  y(u) { return this.r.y + this.r.slope * u; }
  u(x, z) { return (x - this.r.x) * this.s - (z - this.r.z) * this.c; }
  v(x, z) { return (x - this.r.x) * this.c + (z - this.r.z) * this.s; }
}

const segDist = (x, z, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)); return Math.hypot(x - ax - ex * t, z - az - ez * t); };

/** Zones interdites à la construction : pistes et axes d'approche, canyons volables, ponts, eau. */
export class Avoid {
  constructor(world) {
    this.world = world; this.runways = world.meta.airports.flatMap((a) => a.runways.map((r) => new RunwayFrame(r)));
    this.flats = world.meta.flats.map((f) => ({ f, s: Math.sin(f.heading * DEG), c: Math.cos(f.heading * DEG) }));
    this.q = { edge: 0, k: 0, t: 0 };
  }
  /** Hauteur libre au-dessus de (x,z) sous les surfaces d'approche ; Infinity hors des axes. */
  ceiling(x, z) {
    let m = Infinity;
    for (const f of this.runways) {
      const r = f.r, u = Math.abs(f.u(x, z)) - r.length / 2, v = Math.abs(f.v(x, z)); if (u > 4200) continue;
      const e = Math.max(0, u); if (v > r.width / 2 + 45 + e * 0.12) continue;
      m = Math.min(m, u < 0 ? -1e9 : r.y - Math.abs(r.slope) * r.length / 2 + e * 0.035 - 6);
    }
    return m;
  }
  onFlat(x, z, margin = 0) {
    for (const { f, s, c } of this.flats) { const dx = x - f.x, dz = z - f.z, u = dx * s - dz * c, v = dx * c + dz * s; if (Math.abs(u) < f.half + margin && v > -f.left - margin && v < f.right + margin) return true; }
    return false;
  }
  nearBridge(x, z, d) {
    for (const b of this.world.meta.bridges) { if (Math.abs(x - b.a[0]) > 1700 || Math.abs(z - b.a[2]) > 1700) continue; if (segDist(x, z, b.a[0], b.a[2], b.b[0], b.b[2]) < d + b.width / 2) return true; }
    return false;
  }
  nearCanyon(x, z, d) {
    for (const c of this.world.meta.canyons) for (let i = 1; i < c.points.length; i++) { const a = c.points[i - 1], b = c.points[i]; if (Math.abs(a[0] - x) < 900 && Math.abs(a[2] - z) < 900 && segDist(x, z, a[0], a[2], b[0], b[2]) < c.width / 2 + d) return true; }
    return false;
  }
  wet(x, z) { const w = this.world; return w.lakeAt(x, z) > 0 || w.rivers.query(x, z, this.q).edge < 4; }
}
