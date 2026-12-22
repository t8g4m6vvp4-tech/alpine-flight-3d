import { KIND } from './Particles.js';
import { clamp01, draw } from './fxMath.js';

/** Teintes (albédo linéaire) du sol soulevé. */
export const DUST = {
  dirt: [0.33, 0.24, 0.16], gravel: [0.4, 0.37, 0.32], rock: [0.42, 0.4, 0.37], grass: [0.34, 0.3, 0.2], forest: [0.25, 0.2, 0.13],
  asphalt: [0.42, 0.41, 0.39], snow: [0.93, 0.95, 0.98], water: [0.9, 0.94, 0.97],
};
const CLOD = { grass: [0.09, 0.14, 0.035], forest: [0.07, 0.09, 0.03], dirt: [0.16, 0.11, 0.07], gravel: [0.25, 0.23, 0.2], rock: [0.26, 0.25, 0.23], asphalt: [0.05, 0.05, 0.05], snow: [0.9, 0.93, 0.97] };

/** Volute de poussière ou de poudreuse. (vx, vy, vz) : vitesse initiale. */
export function dust(k, surface, x, y, z, vx, vy, vz, size, alpha, life) {
  const P = k.particles, p = P.seed(KIND.smoke), c = DUST[surface] || DUST.dirt, r = k.random, w = k.env.wind;
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.tx = w.x * 0.6; p.ty = surface === 'snow' ? -0.35 : 0.12; p.tz = w.z * 0.6; p.drag = 1.6 + r();
  p.s0 = size * 0.25; p.s1 = size * (0.8 + 0.5 * r()); p.life = life * (0.7 + 0.6 * r()); p.a = alpha; p.spin = (r() - 0.5) * 0.8; p.age = r() * k.dt;
  p.r = c[0]; p.g = c[1]; p.b = c[2];
  P.emit();
}

/** Brins, mottes, cailloux projetés : balistique, retombent au sol. */
export function clods(k, surface, x, y, z, vx, vy, vz, spread, n, size) {
  const P = k.particles, r = k.random, c = CLOD[surface] || CLOD.dirt;
  for (; n > 0; n--) {
    const p = P.seed(KIND.chunk), j = 0.7 + 0.6 * r();
    p.x = x; p.y = y + 0.03; p.z = z; p.vx = vx + (r() - 0.5) * spread; p.vy = vy * (0.4 + r()); p.vz = vz + (r() - 0.5) * spread;
    p.drag = 0.7; p.ty = -9.81 / 0.7; p.s0 = p.s1 = size * (0.5 + r()); p.life = 1.2 + r(); p.a = 1; p.spin = (r() - 0.5) * 20; p.ground = y + 0.01;
    p.r = c[0] * j; p.g = c[1] * j; p.b = c[2] * j;
    P.emit();
  }
}

/** Gouttelettes et brume d'eau. */
export function spray(k, x, y, z, vx, vy, vz, size, alpha, life, stretch = 0.03) {
  const P = k.particles, p = P.seed(KIND.spray), r = k.random, w = k.env.wind;
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.drag = 1.1 + r() * 0.8; p.tx = w.x * 0.7; p.ty = -4.2; p.tz = w.z * 0.7;
  p.s0 = size * 0.35; p.s1 = size * (0.8 + 0.6 * r()); p.life = life * (0.7 + 0.6 * r()); p.a = alpha; p.stretch = stretch; p.age = r() * k.dt; p.ground = y - 0.2;
  p.r = 0.88; p.g = 0.92; p.b = 0.95;
  P.emit();
}

/** Écume à la surface de l'eau. */
export function foam(k, x, y, z, vx, vz, s0, s1, alpha, life) {
  const P = k.particles, p = P.seed(KIND.foam), r = k.random;
  p.x = x; p.y = y + 0.12; p.z = z; p.vx = vx; p.vz = vz; p.drag = 0.9; p.s0 = s0; p.s1 = s1; p.life = life * (0.8 + 0.4 * r()); p.a = alpha; p.spin = (r() - 0.5) * 0.15; p.age = r() * k.dt;
  p.r = 0.86; p.g = 0.9; p.b = 0.92;
  P.emit();
}

export function smokePuff(k, x, y, z, vx, vy, vz, rise, s0, s1, life, shade, alpha, glow = 0, drag = 1) {
  const P = k.particles, p = P.seed(KIND.smoke), r = k.random, w = k.env.wind;
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.tx = w.x; p.ty = rise; p.tz = w.z; p.drag = drag; p.s0 = s0; p.s1 = s1 * (0.8 + 0.4 * r());
  p.life = life * (0.75 + 0.5 * r()); p.a = alpha; p.glow = glow; p.spin = (r() - 0.5) * 0.5; p.age = r() * k.dt; p.r = shade; p.g = shade * 0.98; p.b = shade * 0.96;
  P.emit();
}

export function flame(k, x, y, z, vx, vy, vz, rise, s0, s1, life, glow, alpha = 0.9) {
  const P = k.particles, p = P.seed(KIND.fire), r = k.random, w = k.env.wind;
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.tx = w.x * 0.7; p.ty = rise; p.tz = w.z * 0.7; p.drag = 1.8; p.s0 = s0; p.s1 = s1 * (0.8 + 0.4 * r());
  p.life = life * (0.7 + 0.6 * r()); p.a = alpha; p.glow = glow; p.spin = (r() - 0.5) * 1.6; p.age = r() * k.dt; p.r = p.g = p.b = 0.03;
  P.emit();
}

/** Impact au sol : boule de feu, terre, débris incandescents, étincelles. e = énergie 0..1, (dx, dz) = élan. */
export function crashLand(k, surface, x, y, z, dx, dz, e, size) {
  const r = k.random, q = Math.min(1, k.amount), P = k.particles, fire = e > 0.3;
  const n = (base) => Math.round(base * q * (0.35 + 0.65 * e));
  for (let i = n(34); i > 0; i--) { const a = r() * 6.283, v = (4 + 16 * r()) * (0.4 + e); dust(k, surface, x + Math.cos(a) * size * 0.3 * r(), y + 0.4, z + Math.sin(a) * size * 0.3 * r(), Math.cos(a) * v + dx * 0.25, 1 + 5 * r() * e, Math.sin(a) * v + dz * 0.25, size * (0.7 + 0.6 * e), 0.5, 5.5); }
  clods(k, surface, x, y, z, dx * 0.3, 11 * (0.4 + e), dz * 0.3, 22 * (0.4 + e), n(46), 0.16);
  for (let i = n(22); i > 0; i--) {                  // morceaux de structure
    const p = P.seed(KIND.chunk), a = r() * 6.283, v = 6 + 20 * r() * e, s = 0.12 + 0.3 * r() * r();
    p.x = x; p.y = y + 0.8; p.z = z; p.vx = Math.cos(a) * v + dx * 0.4; p.vy = 5 + 15 * r() * (0.3 + e); p.vz = Math.sin(a) * v + dz * 0.4; p.drag = 0.35; p.ty = -28; p.s0 = p.s1 = s; p.life = 7 + 5 * r(); p.a = 1; p.spin = (r() - 0.5) * 16; p.ground = y + s * 0.4; p.glow = fire ? 1 : 0;
    p.r = p.g = p.b = r() < 0.4 ? 0.6 : 0.09; P.emit();
  }
  if (!fire) return;
  for (let i = n(34); i > 0; i--) { const a = r() * 6.283, h = r(), v = (3 + 9 * r()) * (0.5 + 0.6 * e); flame(k, x + Math.cos(a) * size * 0.2, y + 0.6 + h, z + Math.sin(a) * size * 0.2, Math.cos(a) * v + dx * 0.35, 3 + 11 * h * e, Math.sin(a) * v + dz * 0.35, 5, size * 0.16, size * (0.42 + 0.35 * e), 1.3, 7); }
  for (let i = n(24); i > 0; i--) { const a = r() * 6.283, v = 5 * r() + 2; smokePuff(k, x, y + 1.5 + 3 * r(), z, Math.cos(a) * v + dx * 0.25, 4 + 9 * r(), Math.sin(a) * v + dz * 0.25, 3.4, size * 0.25, size * (0.8 + 0.5 * e), 8, 0.05, 0.75, 5); }
  for (let i = n(40); i > 0; i--) { const p = P.seed(KIND.spark), a = r() * 6.283, v = 12 + 26 * r(); p.x = x; p.y = y + 0.6; p.z = z; p.vx = Math.cos(a) * v + dx * 0.4; p.vy = 4 + 20 * r(); p.vz = Math.sin(a) * v + dz * 0.4; p.drag = 0.9; p.ty = -10; p.s0 = 0.05; p.s1 = 0.02; p.life = 0.7 + 1.3 * r(); p.a = 1; p.glow = 24; p.stretch = 0.022; p.ground = y; P.emit(); }
}

/** Impact sur l'eau : gerbe, couronne et écume. */
export function crashWater(k, x, y, z, dx, dz, e, size) {
  const r = k.random, q = Math.min(1, k.amount) * (0.4 + 0.6 * e);
  for (let i = Math.round(95 * q); i > 0; i--) { const a = r() * 6.283, c = r(), v = 3 + 10 * c * (0.4 + e); spray(k, x + Math.cos(a) * 1.5, y, z + Math.sin(a) * 1.5, Math.cos(a) * v + dx * 0.3, (6 + 20 * (1 - c * 0.6) * r()) * (0.4 + 0.8 * e), Math.sin(a) * v + dz * 0.3, size * (0.2 + 0.4 * r()), 0.5, 2.4, 0.07); }
  for (let i = Math.round(16 * q); i > 0; i--) { const a = r() * 6.283; smokePuff(k, x + Math.cos(a) * 3, y + 1, z + Math.sin(a) * 3, Math.cos(a) * 4, 3 + 5 * r(), Math.sin(a) * 4, 0.2, size * 0.3, size * 1.1, 5, 0.9, 0.13); }
  for (let i = Math.round(22 * q); i > 0; i--) { const a = r() * 6.283, v = 2 + 7 * r(); foam(k, x, y, z, Math.cos(a) * v + dx * 0.2, Math.sin(a) * v + dz * 0.2, size * 0.12, size * (0.4 + 0.4 * r()), 0.75, 13); }
}

/** Foyer après l'accident. age (s) depuis l'impact, e = énergie. */
export function burning(k, dt, x, y, z, age, e, size) {
  const r = k.random, f = clamp01((45 - age) / 25) * e;
  if (f <= 0) return 0;
  const q = Math.min(1, k.amount);
  for (let i = draw(15 * f * q * dt, r); i > 0; i--) flame(k, x + (r() - 0.5) * size * 0.4, y + 0.2, z + (r() - 0.5) * size * 0.4, 0, 1.5, 0, 4.5, size * 0.09, size * 0.17, 1.0, 8, 0.8);
  for (let i = draw(9 * f * q * dt, r); i > 0; i--) smokePuff(k, x + (r() - 0.5) * size * 0.3, y + 1.8, z + (r() - 0.5) * size * 0.3, 0, 3, 0, 4.2, size * 0.2, size * 1.3, 11, 0.055, 0.5, 1.6, 0.5);
  return f;
}
