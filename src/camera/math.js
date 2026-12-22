import { Quaternion, Vector3 } from 'three';

export const DEG = Math.PI / 180;
export const UP = Object.freeze(new Vector3(0, 1, 0));
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Fraction d'un lissage exponentiel de constante `tau` parcourue en `dt` : indépendant du nombre d'images/s. */
export const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

/** Ressort critique scalaire (solution exacte : stable et identique à 30 ou 120 images/s). */
export class Spring {
  constructor(value = 0, omega = 4) { this.x = value; this.v = 0; this.w = omega; }
  set(x) { this.x = x; this.v = 0; return this; }
  to(target, dt, w = this.w) {
    const d = this.x - target, k = this.v + w * d, e = Math.exp(-w * dt);
    this.x = target + (d + k * dt) * e;
    this.v = (this.v - w * k * dt) * e;
    return this.x;
  }
}

/** Plan de caméra : position, orientation, champ vertical (degrés). */
export class Pose {
  constructor() { this.p = new Vector3(); this.q = new Quaternion(); this.fov = 50; }
  copy(o) { this.p.copy(o.p); this.q.copy(o.q); this.fov = o.fov; return this; }
}

const _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _v = new Vector3(), _q = new Quaternion(), BACK = new Vector3(0, 0, -1);

/** Quaternion d'axes orthonormés (colonnes x, y, z). */
export function basisToQuat(x, y, z, out) {
  const t = x.x + y.y + z.z;
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); out.set((y.z - z.y) * s, (z.x - x.z) * s, (x.y - y.x) * s, 0.25 / s); }
  else if (x.x > y.y && x.x > z.z) { const s = 2 * Math.sqrt(1 + x.x - y.y - z.z); out.set(0.25 * s, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s); }
  else if (y.y > z.z) { const s = 2 * Math.sqrt(1 + y.y - x.x - z.z); out.set((y.x + x.y) / s, 0.25 * s, (z.y + y.z) / s, (z.x - x.z) / s); }
  else { const s = 2 * Math.sqrt(1 + z.z - x.x - y.y); out.set((z.x + x.z) / s, (z.y + y.z) / s, 0.25 * s, (x.y - y.x) / s); }
  return out.normalize();
}

/** Orientation regardant dans la direction unitaire `dir`, `up` donnant le haut de l'image. */
export function lookAlong(dir, up, out) {
  _z.copy(dir).negate(); _x.crossVectors(up, _z);
  if (_x.lengthSq() < 1e-8) _x.crossVectors(Math.abs(_z.y) < 0.9 ? UP : _v.set(0, 0, 1), _z);
  _x.normalize(); _y.crossVectors(_z, _x);
  return basisToQuat(_x, _y, _z, out);
}

/** Oriente `pose` pour que `target` apparaisse au point (nx, ny) de l'écran, en coordonnées -1..1. */
export function aimAt(pose, target, up, nx, ny, aspect) {
  _v.subVectors(target, pose.p);
  if (_v.lengthSq() < 1e-8) return pose;
  lookAlong(_v.normalize(), up, pose.q);
  if (nx || ny) {
    const t = Math.tan(pose.fov * DEG / 2);
    _v.set(nx * t * aspect, ny * t, -1).normalize();
    pose.q.multiply(_q.setFromUnitVectors(BACK, _v).invert());
  }
  return pose;
}
