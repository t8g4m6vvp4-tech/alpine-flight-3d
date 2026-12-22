import { TAU, rng, gauss, noise, filters, pipe, saturate, slowMod, noiseLoop, pinkLoop, toRms, mix, removeDc, rms, scale } from './dsp.js';

const RMS = 0.2;                     // niveau commun des boucles

/**
 * Échappement d'un moteur 4 temps à `cyl` cylindres au régime `rpm` (deux tours par cycle).
 * Chaque allumage est une bouffée de pression avec irrégularités cycle à cycle ; les cylindres sont
 * répartis sur deux collecteurs de longueurs différentes, ce qui crée les demi-ordres du grondement.
 * Les couches d'un même moteur ont le même nombre de cycles : elles restent en phase entre elles.
 */
export function pistonLoop({ cyl, rpm, cycles, seed, irregular, rasp, pipes, tone, sr }) {
  const n = Math.round(sr * cycles * 120 / rpm), cycleLen = n / cycles, r = rng(seed);
  const banks = [new Float32Array(n), new Float32Array(n)];
  const amp = [], off = [];
  for (let k = 0; k < cyl; k++) { amp.push(1 + gauss(r) * 0.16); off.push(gauss(r) * 0.006); }
  const rise = sr * 0.00042, decay = sr * Math.min(0.0045, 9 / rpm), span = Math.ceil(decay * 7);
  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < cyl; k++) {
      const t = (c + k / cyl + off[k] + gauss(r) * 0.004 * irregular) * cycleLen;
      const a = amp[k] * Math.max(0.15, 1 + gauss(r) * 0.32 * irregular), b = banks[k & 1];
      const i0 = Math.ceil(t);
      for (let i = 0; i < span; i++) {
        const u = i0 + i - t, e = (1 - Math.exp(-u / rise)) * Math.exp(-u / decay);
        const v = a * e * (1 + rasp * (r() * 2 - 1));
        b[(((i0 + i) % n) + n) % n] += v;
      }
    }
  }
  pipe(banks[0], sr * pipes[0], 0.62, 0.45, true);
  pipe(banks[1], sr * pipes[1], 0.58, 0.45, true);
  const x = mix(banks[0], banks[1], 0.9);
  removeDc(x); scale(x, 0.5 / rms(x));
  saturate(x, 1.1 + rasp);
  return { data: toRms(filters(x, sr, true, ['hp', 38, 0.7], ...tone), RMS), rpm: cycles * 120 * sr / n };
}

/** Mécanique : culbuteurs, pignons. Un cliquetis par soupape et par cycle. */
export function mechLoop({ cyl, rpm, cycles, seed, sr }) {
  const n = Math.round(sr * cycles * 120 / rpm), cl = n / cycles, r = rng(seed), x = new Float32Array(n);
  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < cyl * 2; k++) {
      const i0 = Math.floor((c + (k + 0.35 * (k & 1)) / (cyl * 2)) * cl), a = 0.6 + r() * 0.6, f = 1900 + 500 * (k % 3);
      for (let i = 0; i < 260; i++) x[(i0 + i) % n] += a * Math.exp(-i / 42) * Math.sin(TAU * f * i / sr);
    }
  }
  mix(x, noiseLoop((n + 0.1) / sr, sr, seed + 1, 0.12, ['bp', 1500, 0.6]));
  return { data: toRms(filters(x, sr, true, ['hp', 500, 0.7], ['lp', 6500, 0.7]), RMS), rpm: cycles * 120 * sr / n };
}

/**
 * Hélice. hard=0 : bruit de charge, rond ; hard=1 : pales transsoniques, front raide et
 * claquement riche en harmoniques. `cycles` compte des cycles moteur (2 tours).
 */
export function propLoop({ blades, rpm, cycles, seed, hard, sr }) {
  const n = Math.round(sr * cycles * 120 / rpm), revs = cycles * 2, per = n / (revs * blades), r = rng(seed);
  const x = new Float32Array(n), track = [];
  for (let b = 0; b < blades; b++) track.push(1 + gauss(r) * 0.09);
  const w = hard ? sr * 0.00034 : per * 0.13;
  const span = Math.ceil(w * 5);
  for (let p = 0; p < revs * blades; p++) {
    const t = (p + 0.5) * per, a = track[p % blades] * (1 + gauss(r) * (hard ? 0.12 : 0.06));
    for (let i = Math.ceil(t - span); i <= t + span; i++) {
      const u = (i - t) / w;
      // dérivée de gaussienne, dissymétrique pour l'onde de choc
      x[((i % n) + n) % n] += -a * u * Math.exp(-0.5 * u * u) * (hard && u > 0 ? 0.62 : 1);
    }
  }
  const sw = noise(n, seed + 3);
  filters(sw, sr, true, ['bp', hard ? 1700 : 700, 0.6]);
  const g = hard ? 1.3 : 0.55, k = TAU * revs * blades / n;
  for (let i = 0; i < n; i++) x[i] += sw[i] * g * (0.5 - 0.5 * Math.cos(k * i));
  filters(x, sr, true, ['hp', 30, 0.7], ['lp', hard ? 7500 : 2600, 0.7]);
  return { data: toRms(x, RMS), rpm: cycles * 120 * sr / n };
}

/** Raies de compresseur et « scie circulaire » de soufflante à N = 100 %. */
export function whineLoop({ dur, sr, seed, partials, shaft }) {
  const n = Math.round(dur * sr), r = rng(seed), x = new Float32Array(n), T = n / sr;
  const list = partials.map((p) => p.slice());
  for (let k = 3; k <= 15; k++) list.push([shaft * k, 0.07 * (0.3 + r()) * Math.exp(-Math.abs(k - 7) / 6)]);
  const wob = slowMod(n, sr, 0.6, 6, seed + 1), am = slowMod(n, sr, 2, 17, seed + 2);
  for (const [f, a] of list) {
    const w = TAU * Math.round(f * T) / n, ph = r() * TAU, d = 0.9 * r() + 0.3;
    for (let i = 0; i < n; i++) x[i] += a * (1 + 0.28 * am[i] * d) * Math.sin(w * i + ph + wob[i] * d);
  }
  mix(x, noiseLoop((n + 0.1) / sr, sr, seed + 5, 0.055, ['bp', 3400, 1.1]));
  return { data: toRms(x, RMS) };
}

/** Bruit de jet : spectre large, maximum vers 200-300 Hz, fluctuations lentes. */
export function roarLoop({ dur, sr, seed }) {
  const x = noise(Math.round(dur * sr), seed), hiss = noise(x.length, seed + 1);
  filters(x, sr, true, ['bp', 240, 0.35], ['pk', 130, 1, 4], ['lp', 4200, 0.6]);
  filters(hiss, sr, true, ['bp', 1900, 0.5]);
  mix(x, hiss, 0.16);
  const m = slowMod(x.length, sr, 3, 26, seed + 2, 12);
  for (let i = 0; i < x.length; i++) x[i] *= 1 + 0.3 * m[i];
  return toRms(x, RMS);
}

/** Crépitement de postcombustion : chocs à montée instantanée, répartis au hasard, amplitude à longue traîne. */
export function crackleLoop({ dur, sr, seed }) {
  const n = Math.round(dur * sr), r = rng(seed), x = new Float32Array(n), count = Math.round(dur * 260);
  const burst = slowMod(n, sr, 4, 22, seed + 1, 9);
  for (let k = 0; k < count; k++) {
    const i0 = Math.floor(r() * n), a = Math.pow(r(), 3) * (1 + 0.8 * burst[i0]), L = sr * (0.0009 + r() * 0.0032);
    for (let i = 0; i < L * 2; i++) x[(i0 + i) % n] += a * (1 - i / L) * Math.exp(-i / L);
  }
  mix(x, noiseLoop((n + 0.1) / sr, sr, seed + 4, 0.05, ['bp', 500, 0.4]));
  return toRms(filters(x, sr, true, ['hp', 70, 0.7], ['lp', 9000, 0.7]), RMS);
}

/** Grave dense, saturé pour rester perceptible sur les haut-parleurs d'un téléphone. */
export function bassLoop({ dur, sr, seed, f = 62 }) {
  const x = noise(Math.round(dur * sr), seed);
  filters(x, sr, true, ['bp', f, 0.9], ['lp', 160, 0.7]);
  scale(x, 0.5 / rms(x)); saturate(x, 2.2);
  return toRms(filters(x, sr, true, ['hp', 28, 0.7], ['lp', 420, 0.7]), RMS);
}

/** Buffet : coups de bélier irréguliers sur la cellule, plus vibrations de tôle. */
export function buffetLoop({ dur, sr, seed }) {
  const n = Math.round(dur * sr), r = rng(seed), x = new Float32Array(n);
  for (let t = 0; t < n - sr * 0.03; t += sr * (0.05 + r() * 0.055)) {
    const i0 = Math.floor(t), a = 0.45 + r() * 0.75, f = 52 + r() * 38, D = sr * 0.034;
    for (let i = 0; i < D * 6; i++) {
      const e = a * Math.min(1, i / (sr * 0.003)) * Math.exp(-i / D);
      x[(i0 + i) % n] += e * (Math.sin(TAU * f * i / sr) + 0.45 * Math.sin(TAU * f * 3.1 * i / sr) + 0.35 * (r() * 2 - 1));
    }
  }
  saturate(x, 1.5);
  return toRms(filters(x, sr, true, ['hp', 30, 0.7], ['lp', 1300, 0.6]), RMS);
}

/** Roulement. hard : bitume (grain et joints) ; sinon herbe/terre (bosses sourdes, frottement). */
export function rollLoop({ dur, sr, seed, hard }) {
  const n = Math.round(dur * sr), r = rng(seed), x = noise(n, seed);
  filters(x, sr, true, ...(hard ? [['bp', 210, 0.5], ['lp', 1500, 0.7]] : [['bp', 120, 0.6], ['lp', 700, 0.7]]));
  scale(x, 0.25 / rms(x));
  for (let t = 0; t < n - sr * 0.05; t += sr * (hard ? 0.16 : 0.05 + r() * 0.12)) {
    const i0 = Math.floor(t), a = hard ? 0.5 : 0.35 + r() * 0.9, f = hard ? 95 : 48 + r() * 40;
    for (let i = 0; i < sr * 0.12; i++) x[(i0 + i) % n] += a * Math.min(1, i / 60) * Math.exp(-i / (sr * 0.02)) * Math.sin(TAU * f * i / sr);
  }
  if (!hard) mix(x, noiseLoop((n + 0.1) / sr, sr, seed + 2, 0.05, ['bp', 2100, 0.7]));
  return toRms(filters(x, sr, true, ['hp', 28, 0.7]), RMS);
}

/** Crissement de pneu : frottement adhérence-glissement, hauteur instable, formants de gomme. */
export function squealLoop({ dur, sr, seed }) {
  const n = Math.round(dur * sr), x = new Float32Array(n), T = n / sr, w = slowMod(n, sr, 3, 14, seed), a = slowMod(n, sr, 6, 30, seed + 1);
  for (const [f, g] of [[610, 1], [640, 0.7], [1225, 0.75], [1850, 0.5], [2470, 0.3]]) {
    const k = TAU * Math.round(f * T) / n;
    for (let i = 0; i < n; i++) x[i] += g * (1 + 0.5 * a[i]) * Math.sin(k * i + 4 * w[i] * f / 610);
  }
  mix(x, noiseLoop((n + 0.1) / sr, sr, seed + 2, 0.45, ['bp', 1300, 0.8]));
  saturate(x, 0.8);
  return toRms(filters(x, sr, true, ['hp', 300, 0.7], ['lp', 5200, 0.7]), RMS);
}

/** Pluie. canopy : gouttes sourdes frappant la verrière ; sinon nappe d'averse. */
export function rainLoop({ dur, sr, seed, canopy }) {
  const n = Math.round(dur * sr), r = rng(seed), x = new Float32Array(n), rate = canopy ? 260 : 420;
  for (let k = 0; k < rate * dur; k++) {
    const i0 = Math.floor(r() * n), a = Math.pow(r(), 2.5), f = canopy ? 420 + r() * 1500 : 2200 + r() * 5000, D = sr * (canopy ? 0.0035 : 0.0011);
    for (let i = 0; i < D * 6; i++) x[(i0 + i) % n] += a * Math.min(1, i / 8) * Math.exp(-i / D) * Math.sin(TAU * f * i / sr);
  }
  mix(x, noiseLoop((n + 0.1) / sr, sr, seed + 1, canopy ? 0.07 : 0.13, ['bp', canopy ? 1300 : 3600, 0.4]));
  return toRms(filters(x, sr, true, ['hp', 160, 0.7], ['lp', canopy ? 5000 : 10000, 0.7]), RMS);
}

/** Torrent ou cascade : souffle médium, gargouillis aléatoires. */
export function waterLoop({ dur, sr, seed }) {
  const n = Math.round(dur * sr), r = rng(seed), x = noise(n, seed);
  filters(x, sr, true, ['bp', 750, 0.35], ['lp', 5000, 0.6]);
  scale(x, 0.2 / rms(x));
  for (let k = 0; k < 55 * dur; k++) {
    const i0 = Math.floor(r() * n), f = 320 + r() * 900, D = sr * (0.012 + 0.02 * r()), a = 0.12 * r();
    for (let i = 0; i < D * 4; i++) x[(i0 + i) % n] += a * Math.min(1, i / 90) * Math.exp(-i / D) * Math.sin(TAU * f * i / sr * (1 + 0.12 * i / D));
  }
  return toRms(x, RMS);
}

/** Moteur électrique ou pompe hydraulique : fondamentale, harmoniques, engrènement. */
export function motorLoop({ dur, sr, seed, f, gear, hiss }) {
  const n = Math.round(dur * sr), x = new Float32Array(n), T = n / sr, w = slowMod(n, sr, 1, 9, seed);
  for (const [m, g] of [[1, 1], [2, 0.6], [3, 0.42], [4, 0.2], [gear, 0.5], [gear * 2, 0.22]]) {
    const k = TAU * Math.round(f * m * T) / n;
    for (let i = 0; i < n; i++) x[i] += g * Math.sin(k * i + m + 0.25 * m * w[i]);
  }
  mix(x, noiseLoop((n + 0.1) / sr, sr, seed + 1, hiss, ['bp', 1800, 0.5]));
  return toRms(filters(x, sr, true, ['hp', 110, 0.7], ['lp', 6000, 0.7]), RMS);
}

/** Démarreur : couple pulsé par les compressions des cylindres. */
export function starterLoop({ dur, sr, seed }) {
  const x = motorLoop({ dur, sr, seed, f: 170, gear: 5, hiss: 0.5 }), n = x.length, k = TAU * Math.round(7 * dur) / n;
  for (let i = 0; i < n; i++) x[i] *= 0.62 + 0.38 * Math.sin(k * i);
  return toRms(x, RMS);
}

/** Avertisseurs continus ou cadencés, exactement périodiques. seq : [début, durée, fréquence][] sur `dur` s. */
export function toneLoop({ dur, sr, seq, harm, vib = 0 }) {
  const n = Math.round(dur * sr), x = new Float32Array(n), ramp = 0.004;
  for (const [t0, d, f0] of seq) {
    const full = d >= dur, f = full ? Math.round(f0 * dur) / dur : f0;
    const i0 = Math.round(t0 * sr), m = Math.min(n - i0, Math.round(d * sr));
    for (let i = 0; i < m; i++) {
      const t = i / sr, e = full ? 1 : Math.min(1, t / ramp, (m - i) / sr / ramp);
      const ph = TAU * f * t + (vib ? vib * Math.sin(TAU * Math.round(23 * dur) * i / n) : 0);
      let v = 0;
      for (let h = 0; h < harm.length; h++) v += harm[h] * Math.sin((h + 1) * ph);
      x[i0 + i] += v * e;
    }
  }
  return x;
}

export { pinkLoop, noiseLoop };
