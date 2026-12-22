/**
 * Briques de synthèse pures (aucune dépendance au navigateur, testables sous node).
 * Toutes les boucles sont construites de façon CIRCULAIRE : les impulsions débordent sur le début du
 * tampon et les filtres sont exécutés jusqu'au régime périodique. Le raccord est donc exact, sans fondu.
 */
export const TAU = Math.PI * 2;

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const gauss = (r) => (r() + r() + r() + r() - 2) * 1.2;

export function noise(n, seed) {
  const r = rng(seed), x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = r() * 2 - 1;
  return x;
}

/** Coefficients biquad (RBJ) : [b0,b1,b2,a1,a2]. */
export function biquad(type, f, q, sr, gainDb = 0) {
  const w = TAU * Math.min(f, sr * 0.49) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
  const A = Math.pow(10, gainDb / 40);
  let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = (1 + c) / 2; } else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else {
    b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A;   // 'pk' : cloche
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** Applique un biquad sur place. circular : premier passage de mise en régime, puis passage utile. */
export function filter(x, k, circular = false) {
  const n = x.length, [b0, b1, b2, a1, a2] = k;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  if (circular) {
    for (let i = 0; i < n; i++) {
      const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = y;
    }
  }
  for (let i = 0; i < n; i++) {
    const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
  }
  return x;
}
/** Chaîne : filters(x, sr, circular, ['lp',800,.7], ['pk',300,2,6]…) */
export function filters(x, sr, circular, ...defs) {
  for (const [t, f, q, g] of defs) filter(x, biquad(t, f, q, sr, g), circular);
  return x;
}

/** Tuyau résonant à réflexion inversée, amortie dans l'aigu (échappement). */
export function pipe(x, delay, fb, damp, circular) {
  const n = x.length, d = Math.max(2, Math.round(delay)), line = new Float32Array(d);
  let p = 0, lp = 0;
  for (let pass = circular ? 0 : 1; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      lp += (line[p] - lp) * damp;
      const y = x[i] - fb * lp;
      line[p] = y; if (++p === d) p = 0;
      if (pass) x[i] = y;
    }
  }
  return x;
}

export function saturate(x, drive) {
  const k = 1 / Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) * k;
  return x;
}
export function rms(x) { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); }
export function peak(x) { let m = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; } return m; }
export function removeDc(x) { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]; s /= x.length; for (let i = 0; i < x.length; i++) x[i] -= s; return x; }
export function scale(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
/** Niveau RMS cible, crête bornée à 1 (tanh doux au-delà si nécessaire). */
export function toRms(x, target) {
  removeDc(x);
  scale(x, target / (rms(x) || 1));
  if (peak(x) > 0.98) { for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > 0.6) x[i] = Math.sign(x[i]) * (0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38)); } }
  return x;
}
export function toPeak(x, target) { return scale(x, target / (peak(x) || 1)); }
export function mix(dst, src, g = 1, at = 0) {
  const n = Math.min(src.length, dst.length - at);
  for (let i = 0; i < n; i++) dst[at + i] += src[i] * g;
  return dst;
}
/** Fondus de bord d'un son ponctuel : aucun clic au début ni à la fin. */
export function edges(x, sr, inS, outS) {
  const a = Math.max(1, Math.round(inS * sr)), b = Math.max(1, Math.round(outS * sr)), n = x.length;
  for (let i = 0; i < a && i < n; i++) x[i] *= i / a;
  for (let i = 0; i < b && i < n; i++) x[n - 1 - i] *= i / b;
  return x;
}

/** Modulation lente périodique sur la longueur du tampon : somme de k sinus entiers, valeur ~[-1,1]. */
export function slowMod(n, sr, fMin, fMax, seed, k = 7) {
  const r = rng(seed), T = n / sr, out = new Float32Array(n);
  for (let j = 0; j < k; j++) {
    const f = Math.max(1, Math.round((fMin + (fMax - fMin) * r()) * T)), w = TAU * f / n, ph = r() * TAU, a = 1.6 / k;
    for (let i = 0; i < n; i++) out[i] += a * Math.sin(w * i + ph);
  }
  return out;
}

/** Bruit bouclable de couleur donnée (liste de filtres). */
export function noiseLoop(dur, sr, seed, level, ...defs) {
  const x = noise(Math.round(dur * sr), seed);
  return toRms(filters(x, sr, true, ...defs), level);
}

/** Bruit rose bouclable (cascade de Kellet mise en régime). */
export function pinkLoop(dur, sr, seed, level) {
  const w = noise(Math.round(dur * sr), seed), n = w.length;
  let b0 = 0, b1 = 0, b2 = 0;
  const x = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const v = w[i];
      b0 = 0.99765 * b0 + v * 0.099046; b1 = 0.963 * b1 + v * 0.2965164; b2 = 0.57 * b2 + v * 1.0526913;
      if (pass) x[i] = b0 + b1 + b2 + v * 0.1848;
    }
  }
  return toRms(filters(x, sr, true, ['hp', 25, 0.7]), level);
}
