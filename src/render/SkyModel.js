import { halfArray } from './half.js';
import { heavy } from '../core/workers/pool.js';
import { ALTS, DIP, LUT_H, LUT_W, SUN_ELEV, buildScattering, transmittance } from './scattering.js';

const DEG = Math.PI / 180;
const NOON_SUN = [4.7, 4.5, 4.2];     // éclairement direct visé à midi (unités three)
const SKY_GAIN = 1.4;                 // ciel relevé d'un demi-diaphragme, comme un tirage photo équilibré
const SLICE = LUT_W * LUT_H * 4, NS = SUN_ELEV.length;
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * Ciel courant : mélange des tables précalculées selon l'altitude et le soleil, nuit, couverture nuageuse.
 * Toutes les valeurs sont « pré-exposées » : `gain` compense la chute de lumière au crépuscule pour que
 * les sources artificielles des autres modules gardent la même échelle de jour comme de nuit.
 */
export class SkyModel {
  constructor() {
    this.lut = new Float32Array(SLICE); this.bits = new Uint32Array(this.lut.buffer);
    this.mieTint = [1, 1, 1];
    this.gain = 1;
    this.ambSky = [0, 0, 0]; this.horizon = [0, 0, 0]; this.sunward = [0, 0, 0];
    this.sunRgb = [0, 0, 0];
    this._t = [0, 0, 0];
    this.weights = new Float32Array(LUT_W * LUT_H);
    for (let j = 0; j < LUT_H; j++) for (let i = 0; i < LUT_W; i++) {
      const v = j / (LUT_H - 1), y = v * v * (1 + DIP) - DIP;
      if (y <= 0) continue;
      const dy = 2 * v * (1 + DIP) / (LUT_H - 1) * (j === LUT_H - 1 ? 0.5 : 1);
      const u0 = Math.max(0, (i - 0.5) / (LUT_W - 1)), u1 = Math.min(1, (i + 0.5) / (LUT_W - 1));
      this.weights[j * LUT_W + i] = y * dy * 4 * (Math.asin(u1) - Math.asin(u0));
    }
  }

  async init(pause) {
    let made = null; try { made = await heavy('scattering'); } catch { /* calculé ici */ }
    const { data, mieTint } = made || await buildScattering(pause);
    this.table = data; this.tints = mieTint;
    const t = transmittance(2.5, Math.sin(62 * DEG), this._t);
    this.E0 = NOON_SUN.map((e, c) => e / t[c]);
    // Adaptation : éclairement horizontal total pour chaque hauteur de soleil
    const E = SUN_ELEV.map((e, s) => {
      let sky = 0;
      for (let k = 0; k < this.weights.length; k++) {
        const q = s * SLICE + k * 4;
        sky += this.weights[k] * lum(data[q] * this.E0[0], data[q + 1] * this.E0[1], data[q + 2] * this.E0[2]);
      }
      transmittance(ALTS[0], Math.sin(e * DEG), t);
      return sky + Math.max(0, Math.sin(e * DEG)) * lum(t[0] * this.E0[0], t[1] * this.E0[1], t[2] * this.E0[2]);
    });
    const ref = E[SUN_ELEV.indexOf(48)];
    // adaptation partielle : retenue au soleil rasant (couleurs denses), plus forte au crépuscule
    this.gains = E.map((e, s) => Math.log(Math.min(45, Math.max(0.94, (ref / e) ** (0.33 + 0.12 * smooth(1, -6, SUN_ELEV[s]))))));
  }

  _bracket(elev) {
    let s = 0; while (s < NS - 2 && SUN_ELEV[s + 1] < elev) s++;
    this._s = s; this._f = clamp01((elev - SUN_ELEV[s]) / (SUN_ELEV[s + 1] - SUN_ELEV[s]));
  }

  /** Éclairement direct du soleil (pré-exposé), sans météo. */
  sunLight(sinElev, altKm, out) {
    const e = Math.asin(sinElev) / DEG;
    transmittance(altKm, sinElev, out, 24);
    const dip = -Math.acos(6360 / (6360 + altKm)) / DEG, vis = smooth(dip - 0.05, dip + 1.1, e);
    for (let c = 0; c < 3; c++) out[c] *= this.E0[c] * this.gain * vis;
    return out;
  }

  setSun(sinElev) {
    this._bracket(Math.asin(sinElev) / DEG);
    this.gain = Math.exp(this.gains[this._s] * (1 - this._f) + this.gains[this._s + 1] * this._f);
  }

  /**
   * p = { altKm, overcast 0..1, dim 0..1 (transmission de la couverture), night 0..1, moon 0..1 }
   * Écrit la texture (Uint16Array demi-flottant) et met à jour ambSky, horizon, sunward, mieTint.
   */
  compose(p, dst) {
    const { table, tints, lut, E0, weights, _s: s, _f: f } = this;
    const a = clamp01((Math.sqrt(p.altKm) - Math.sqrt(ALTS[0])) / (Math.sqrt(ALTS[1]) - Math.sqrt(ALTS[0])));
    const w00 = (1 - a) * (1 - f), w01 = (1 - a) * f, w10 = a * (1 - f), w11 = a * f;
    const b0 = s * SLICE, b1 = b0 + SLICE, b2 = (NS + s) * SLICE, b3 = b2 + SLICE;
    const g = this.gain * SKY_GAIN, k0 = E0[0] * g, k1 = E0[1] * g, k2 = E0[2] * g;
    let eR = 0, eG = 0, eB = 0;
    for (let c = 0; c < 3; c++) {
      const q = c + s * 3, r = c + (NS + s) * 3;
      this.mieTint[c] = Math.min(5, tints[q] * w00 + tints[q + 3] * w01 + tints[r] * w10 + tints[r + 3] * w11) * E0[c] * g;
    }
    const mt = this.mieTint;
    for (let i = 0, k = 0; k < SLICE; k += 4, i++) {
      const r = (table[b0 + k] * w00 + table[b1 + k] * w01 + table[b2 + k] * w10 + table[b3 + k] * w11) * k0;
      const v = (table[b0 + k + 1] * w00 + table[b1 + k + 1] * w01 + table[b2 + k + 1] * w10 + table[b3 + k + 1] * w11) * k1;
      const b = (table[b0 + k + 2] * w00 + table[b1 + k + 2] * w01 + table[b2 + k + 2] * w10 + table[b3 + k + 2] * w11) * k2;
      const m = table[b0 + k + 3] * w00 + table[b1 + k + 3] * w01 + table[b2 + k + 3] * w10 + table[b3 + k + 3] * w11;
      lut[k] = r; lut[k + 1] = v; lut[k + 2] = b; lut[k + 3] = m;
      const w = weights[i], mm = m * 0.0796;
      eR += w * (r + mm * mt[0]); eG += w * (v + mm * mt[1]); eB += w * (b + mm * mt[2]);
    }
    // Couverture : le ciel devient un diffuseur gris dont la luminance suit l'éclairement total.
    const o = p.overcast, sunH = Math.max(0, p.sinElev), S = this.sunRgb;
    const total = (lum(eR, eG, eB) + sunH * lum(S[0], S[1], S[2])) * p.dim;
    const warm = lum(eR, eG, eB) + 1e-6, cr = 0.82 + 0.16 * eR / warm, cg = 0.86 + 0.14 * eG / warm, cb = 0.93 + 0.07 * eB / warm;
    const nm = 0.35 + 0.65 * p.moon, nk = p.night * (1 - 0.6 * o);
    eR = eG = eB = 0;
    const hz = this.horizon, sw = this.sunward; hz.fill(0); let hw = 0;
    const mieK = 1 - o;
    for (let j = 0, i = 0; j < LUT_H; j++) {
      const v = j / (LUT_H - 1), y = Math.max(0, v * v * (1 + DIP) - DIP);
      const grey = o * total / Math.PI * (0.62 + 0.5 * y);
      const low = Math.exp(-y * 5), n0 = nk * nm * (0.0075 + 0.0145 * low), n1 = nk * nm * (0.0145 + 0.0235 * low), n2 = nk * nm * (0.0325 + 0.036 * low);
      for (let x = 0; x < LUT_W; x++, i++) {
        const k = i * 4;
        const r = lut[k] * mieK + grey * cr + n0, gg = lut[k + 1] * mieK + grey * cg + n1, b = lut[k + 2] * mieK + grey * cb + n2, m = lut[k + 3] * mieK;
        lut[k] = r; lut[k + 1] = gg; lut[k + 2] = b; lut[k + 3] = m;
        const w = weights[i], mm = m * 0.0796;
        eR += w * (r + mm * mt[0]); eG += w * (gg + mm * mt[1]); eB += w * (b + mm * mt[2]);
        if (j === 11) { hz[0] += r + mm * mt[0]; hz[1] += gg + mm * mt[1]; hz[2] += b + mm * mt[2]; hw++; if (x === 0) { sw[0] = r + m * 0.6 * mt[0]; sw[1] = gg + m * 0.6 * mt[1]; sw[2] = b + m * 0.6 * mt[2]; } }
      }
    }
    halfArray(this.bits, dst, SLICE);
    for (let c = 0; c < 3; c++) hz[c] /= hw;
    this.ambSky[0] = eR; this.ambSky[1] = eG; this.ambSky[2] = eB;
  }
}
