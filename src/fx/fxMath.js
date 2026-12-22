import { isa } from '../physics/atmosphereISA.js';

/** Lois physiques simplifiées des effets : pures, sans three ni DOM (testées sous node). */
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

const RH = { clear: 0.5, cloudy: 0.66, rain: 0.93, fog: 0.97, storm: 0.95 };
const air = { rho: 0, a: 0, sigma: 0, T: 0 };

/** Humidité relative 0..1 à l'altitude y : couche humide sous les nuages, air sec au-dessus, saturation en nuage. */
export function humidity(env, y, inCloud = 0, overWater = false) {
  const base = RH[env.weatherId] ?? 0.55;
  const near = 0.22 * Math.exp(-(((y - env.cloudBase) / 500) ** 2)) * (0.4 + 0.6 * (env.cloudCover || 0));
  const dry = 0.45 * smooth(env.cloudTop, env.cloudTop + 2500, y);
  const h = base * (1 - dry) + near + (overWater ? 0.1 : 0);
  return clamp01(h + (1 - h) * clamp01(inCloud * 1.5));
}

/** Traînées de condensation : seuil de température adouci (≈ 5 700 m en atmosphère standard), pleines vers 7 500 m. */
export function contrailStrength(y) { return smooth(251.5, 239.5, isa(y, air).T); }

/** Chute de température (K) de l'air au-dessus d'une aile portant n fois le poids. */
export function liftCooling(spec, n, y) {
  const p = 101325 * Math.pow(isa(y, air).T / 288.15, 5.2559);
  const dp = Math.abs(n) * spec.mass * 9.81 / spec.wingArea;
  return air.T * 0.286 * 0.8 * dp / p;
}
/** Écart au point de rosée approché (K). */
export const dewSpread = (rh) => Math.max(0.8, (1 - rh) * 22);

/** Nappe de vapeur sur l'extrados, 0..1. */
export const wingVapor = (spec, n, y, rh) => smooth(0.75, 1.7, liftCooling(spec, n, y) / dewSpread(rh));
/** Tourbillons de saumon : la dépression au cœur est bien plus forte que sur l'aile. */
export const tipVortex = (spec, n, y, rh) => smooth(1.3, 2.9, 3 * liftCooling(spec, n, y) / dewSpread(rh));
/** Cône de Prandtl-Glauert : fenêtre transsonique, modulée par l'humidité. */
export const prandtlGlauert = (mach, rh) => smooth(0.93, 0.975, mach) * (1 - smooth(1.0, 1.06, mach)) * smooth(0.32, 0.78, rh);

/** Longueur visible (m) de la flamme : la pression extérieure faible la laisse s'étirer. */
export const plumeLength = (radius, ab, y) => ab <= 0 ? 0 : radius * (6 + 10 * ab) * (1 + 0.55 * clamp01(y / 11000));

/** Souffle au sol 0..1 : h = hauteur sur la surface, v = vitesse, power = 0..1. */
export function groundWash(spec, h, v, power, afterburner = 0) {
  const jet = !spec.propeller, reach = spec.wingSpan * (jet ? 1.25 : 0.72) * (1 + 0.5 * afterburner);
  const near = clamp01(1 - h / reach);
  const lift = smooth(jet ? 45 : 22, jet ? 170 : 70, v);
  return near * near * Math.min(1, lift + (jet ? 0.8 : 0.5) * power * power);
}

/** Tirage d'un nombre entier d'émissions d'espérance x : indépendant de la cadence d'images. */
export const draw = (x, rnd) => (x <= 0 ? 0 : Math.floor(x + rnd()));

export function makeRandom(seed = 7) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
