import { TAU, rng, noise, filters, saturate, slowMod, toPeak, mix, edges, scale, rms } from './dsp.js';

/** Sons ponctuels, tous normalisés en crête et munis de fondus de bord. */
const buf = (d, sr) => new Float32Array(Math.round(d * sr));
const done = (x, sr, p, a = 0.001, b = 0.03) => edges(toPeak(filters(x, sr, false, ['hp', 25, 0.7]), p), sr, a, b);

/** Bruit filtré à enveloppe exponentielle ajouté dans x à l'instant t. */
function burst(x, sr, seed, t, dur, gain, attack, tau, ...defs) {
  const b = noise(Math.min(x.length - Math.round(t * sr), Math.round(dur * sr)), seed);
  filters(b, sr, false, ...defs);
  scale(b, 0.35 / (rms(b) || 1));
  for (let i = 0; i < b.length; i++) { const s = i / sr; b[i] *= Math.min(1, s / attack) * Math.exp(-s / tau); }
  return mix(x, edges(b, sr, 0.0005, Math.min(0.05, dur * 0.2)), gain, Math.round(t * sr));
}
/** Partiel amorti, avec glissement de fréquence éventuel. */
function ping(x, sr, t, f, gain, tau, f2 = f) {
  const i0 = Math.round(t * sr), n = Math.min(x.length - i0, Math.round(tau * 7 * sr));
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const s = i / sr; ph += TAU * (f2 + (f - f2) * Math.exp(-s / (tau * 0.5))) / sr;
    x[i0 + i] += gain * Math.min(1, s / 0.0015) * Math.exp(-s / tau) * Math.sin(ph);
  }
}

export function clunk(sr) {
  const x = buf(0.5, sr);
  ping(x, sr, 0, 150, 1, 0.045, 85); ping(x, sr, 0.002, 410, 0.5, 0.03); ping(x, sr, 0.002, 1130, 0.25, 0.02);
  burst(x, sr, 11, 0, 0.1, 0.6, 0.001, 0.012, ['bp', 900, 0.6]);
  ping(x, sr, 0.085, 230, 0.45, 0.03); burst(x, sr, 12, 0.085, 0.08, 0.35, 0.001, 0.01, ['bp', 1500, 0.7]);
  return done(x, sr, 0.8);
}
export function chirp(sr, seed) {
  const x = buf(0.5, sr), r = rng(seed), f0 = 760 + r() * 260, w = slowMod(x.length, sr, 12, 45, seed);
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const s = i / sr, f = f0 * (0.62 + 0.38 * Math.exp(-s / 0.09)) * (1 + 0.05 * w[i]); ph += TAU * f / sr;
    x[i] = Math.min(1, s / 0.004) * Math.exp(-s / 0.075) * (Math.sin(ph) + 0.6 * Math.sin(2 * ph) + 0.4 * Math.sin(3 * ph) + 0.2 * Math.sin(5 * ph));
  }
  burst(x, sr, seed + 1, 0, 0.35, 1.1, 0.003, 0.06, ['bp', 1500, 0.8]);
  return done(saturate(x, 0.9), sr, 0.8);
}
export function thump(sr) {
  const x = buf(0.9, sr);
  ping(x, sr, 0, 120, 1, 0.09, 52); ping(x, sr, 0.004, 240, 0.4, 0.05, 160);
  burst(x, sr, 21, 0, 0.5, 0.7, 0.002, 0.06, ['lp', 700, 0.7]);
  burst(x, sr, 22, 0.03, 0.5, 0.25, 0.004, 0.09, ['bp', 2300, 1.4]);
  return done(saturate(x, 1.4), sr, 0.9);
}
export function crash(sr) {
  const x = buf(3.6, sr), r = rng(31);
  burst(x, sr, 32, 0, 1.6, 2.4, 0.001, 0.22, ['lp', 2600, 0.6]);
  burst(x, sr, 33, 0, 2.5, 1.6, 0.002, 0.5, ['bp', 180, 0.5]);
  ping(x, sr, 0, 95, 1.6, 0.25, 38);
  for (let k = 0; k < 26; k++) {
    const t = Math.pow(r(), 1.8) * 1.9, f = 260 + r() * 2600, g = 0.42 * Math.exp(-t);
    for (const m of [1, 1.47, 2.09, 2.83]) ping(x, sr, t, f * m, g / m, 0.04 + 0.12 * r());
    burst(x, sr, 40 + k, t, 0.12, g * 1.4, 0.001, 0.02, ['bp', 700 + r() * 3000, 0.8]);
  }
  burst(x, sr, 90, 0.4, 3, 0.35, 0.4, 0.8, ['bp', 420, 0.4]);
  return done(saturate(x, 0.9), sr, 0.95, 0.0005, 0.4);
}
export function splash(sr) {
  const x = buf(3, sr), r = rng(51);
  burst(x, sr, 52, 0, 2.9, 1.6, 0.012, 0.55, ['bp', 900, 0.35]);
  burst(x, sr, 53, 0, 1, 2, 0.002, 0.12, ['lp', 500, 0.7]);
  ping(x, sr, 0, 85, 1.3, 0.16, 40);
  for (let k = 0; k < 60; k++) ping(x, sr, 0.25 + r() * 2.2, 350 + r() * 1200, 0.12 * r(), 0.02, 900);
  return done(saturate(x, 0.8), sr, 0.9, 0.0005, 0.5);
}
/** Tonnerre. near : déchirement puis grondement ; far : grondement seul, attaque lente. */
export function thunder(sr, near) {
  const D = near ? 7 : 9, x = buf(D, sr), r = rng(near ? 61 : 62), n = x.length;
  const b = noise(n, near ? 63 : 64), env = new Float32Array(n);
  filters(b, sr, false, ['lp', near ? 260 : 130, 0.6], ['hp', 24, 0.7], ['pk', 70, 0.8, 6]);
  scale(b, 0.3 / rms(b));
  for (let k = 0; k < (near ? 11 : 9); k++) {
    const t = Math.pow(r(), 1.3) * D * 0.55, a = (0.4 + 0.6 * r()) * Math.exp(-t / (D * 0.35)), up = near ? 0.03 + r() * 0.08 : 0.2 + r() * 0.4, dn = 0.35 + r() * 0.8;
    for (let i = Math.round(t * sr); i < n; i++) { const s = i / sr - t; env[i] += a * Math.min(1, s / up) * Math.exp(-s / dn); }
  }
  for (let i = 0; i < n; i++) x[i] = b[i] * env[i];
  if (near) {
    for (let k = 0; k < 24; k++) burst(x, sr, 70 + k, Math.pow(r(), 2) * 0.55, 0.3, 0.9 * r() + 0.15, 0.0007, 0.02 + 0.05 * r(), ['bp', 500 + r() * 2200, 0.4]);
    burst(x, sr, 99, 0.05, 1.2, 1.1, 0.004, 0.2, ['lp', 900, 0.6]);
  }
  return done(saturate(x, 1.2), sr, 0.95, 0.001, 1.2);
}
/** Bang supersonique : onde en N (choc de nez, choc de queue 130 ms après), puis échos des montagnes. */
export function boom(sr) {
  const x = buf(4.5, sr), r = rng(101);
  const N = (t, g) => {
    ping(x, sr, t, 130, 1.5 * g, 0.05, 42);
    burst(x, sr, 102 + Math.round(t * 1e3), t, 0.25, 1.7 * g, 0.0004, 0.014, ['lp', 5000, 0.6]);
    burst(x, sr, 202 + Math.round(t * 1e3), t, 0.7, 1.2 * g, 0.001, 0.07, ['lp', 260, 0.7]);
  };
  N(0, 1); N(0.13, 0.92);
  for (let k = 0; k < 9; k++) { const t = 0.5 + r() * 2.2; burst(x, sr, 300 + k, t, 1.2, 0.5 * Math.exp(-t * 0.8), 0.03, 0.22, ['lp', 420 / t, 0.7]); }
  return done(saturate(x, 1.3), sr, 0.97, 0.0004, 1);
}
/** Allumage de la postcombustion : coup sourd puis souffle qui s'établit. */
export function abLight(sr) {
  const x = buf(1.3, sr);
  ping(x, sr, 0.02, 105, 1.2, 0.13, 44);
  burst(x, sr, 111, 0, 1.2, 1.3, 0.05, 0.22, ['bp', 260, 0.4]);
  burst(x, sr, 112, 0.02, 0.5, 0.7, 0.002, 0.04, ['bp', 1100, 0.5]);
  return done(saturate(x, 1.3), sr, 0.9, 0.002, 0.3);
}
/** Premiers allumages irréguliers d'un moteur à pistons. */
export function cough(sr) {
  const x = buf(0.9, sr), r = rng(121);
  let t = 0;
  for (let k = 0; k < 7; k++) {
    const g = 0.5 + r() * 0.7;
    ping(x, sr, t, 170, g, 0.03, 80); burst(x, sr, 122 + k, t, 0.12, g, 0.001, 0.018, ['bp', 480, 0.6]);
    t += 0.13 - k * 0.012 + r() * 0.035;
  }
  return done(saturate(x, 1.3), sr, 0.85);
}
export function bird(sr, kind) {
  const x = buf(kind ? 0.75 : 1.1, sr), r = rng(131 + kind);
  let t = 0.01, ph = 0;
  const notes = kind ? 4 : 7;
  for (let k = 0; k < notes; k++) {
    const d = kind ? 0.12 : 0.05 + r() * 0.07, f0 = (kind ? 2600 : 3600) + r() * 1300, sweep = (r() - 0.45) * 1700, i0 = Math.round(t * sr), m = Math.round(d * sr);
    for (let i = 0; i < m && i0 + i < x.length; i++) { const u = i / m; ph += TAU * (f0 + sweep * u + 160 * Math.sin(u * 40)) / sr; x[i0 + i] += Math.sin(Math.PI * u) ** 2 * Math.sin(ph); }
    t += d + 0.03 + r() * 0.05;
  }
  return done(x, sr, 0.5);
}

/** Petites phrases tonales (interface, missions). notes : [t, fréquence, durée tau, gain][] */
export function chime(sr, dur, notes, bright = 0.3) {
  const x = buf(dur, sr);
  for (const [t, f, tau, g] of notes) { ping(x, sr, t, f, g, tau); ping(x, sr, t, f * 2, g * bright, tau * 0.6); ping(x, sr, t, f * 3.01, g * bright * 0.4, tau * 0.35); }
  return done(x, sr, 0.6, 0.002, 0.06);
}
export function click(sr, f) {
  const x = buf(0.07, sr);
  ping(x, sr, 0, f, 1, 0.008); burst(x, sr, 141, 0, 0.03, 0.3, 0.0008, 0.004, ['bp', f * 2, 1]);
  return done(x, sr, 0.5, 0.0015, 0.02);
}
