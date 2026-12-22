/**
 * Diffusion atmosphérique (Rayleigh, Mie, ozone, diffusion multiple approchée) calculée une fois au
 * chargement, en JavaScript pur : aucune cible flottante requise, rien à reconstruire après une perte
 * de contexte WebGL, et le jeu connaît les couleurs du ciel sans jamais lire le GPU.
 *
 * Table 4D : [altitude observateur][hauteur du soleil][élévation du regard v][azimut relatif au soleil u]
 *   u = |sin(Δazimut / 2)|          (0 = vers le soleil, 1 = à l'opposé)
 *   v = sqrt((y + DIP) / (1 + DIP)) (y = sinus de l'élévation du regard)
 * RGB = Rayleigh + diffusion multiple (phase incluse) ; A = Mie simple (vert), sans fonction de phase.
 * Longueurs en km, soleil d'éclairement unitaire hors atmosphère.
 */
const RG = 6360, RT = 6460;
const BR = [5.802e-3, 13.558e-3, 33.1e-3], HR = 8;
const BMS = 3.6e-3, BME = 4.2e-3, HM = 1.25;
const BO = [1.05e-3, 1.88e-3, 0.085e-3]; // ozone (bande de Chappuis large : heure bleue franche)

export const LUT_W = 24, LUT_H = 48, DIP = 0.05;
/** Hauteurs de soleil tabulées (degrés), resserrées autour de l'horizon. */
export const SUN_ELEV = [-18, -14, -11, -9, -7.5, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4.5, 6, 8, 11, 15, 20, 27, 36, 48, 62, 75];
export const ALTS = [0.7, 7];
const DEG = Math.PI / 180;

const den = new Float64Array(3);
function densities(h) {
  den[0] = Math.exp(-h / HR); den[1] = Math.exp(-h / HM); den[2] = Math.max(0, 1 - Math.abs(h - 25) / 15);
}
function rayTop(r, mu) { return -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT)); }
function rayGround(r, mu) {
  const d = r * r * (mu * mu - 1) + RG * RG;
  return mu < 0 && d >= 0 ? -r * mu - Math.sqrt(d) : -1;
}

/** Transmittance de r (km) vers l'espace dans la direction de cosinus zénithal mu. */
export function transmittance(altKm, mu, out, steps = 40) {
  const r = RG + Math.max(altKm, 0.01);
  if (rayGround(r, mu) > 0) { out[0] = out[1] = out[2] = 0; return out; }
  const L = rayTop(r, mu);
  let oR = 0, oM = 0, oO = 0, prev = 0;
  for (let i = 1; i <= steps; i++) {
    const f = i / steps, t = L * f * f, tm = (t + prev) / 2, dt = t - prev; prev = t;
    densities(Math.sqrt(r * r + tm * tm + 2 * r * mu * tm) - RG);
    oR += den[0] * dt; oM += den[1] * dt; oO += den[2] * dt;
  }
  for (let c = 0; c < 3; c++) out[c] = Math.exp(-(BR[c] * oR + BME * oM + BO[c] * oO));
  return out;
}

const TH = 40, TM = 160;
/** Table de transmittance vers le soleil : hauteur en racine, mu resserré autour de l'horizon local. */
function buildTransmittance() {
  const T = new Float32Array(TH * TM * 3), o = [0, 0, 0];
  for (let i = 0; i < TH; i++) {
    const h = 100 * (i / (TH - 1)) ** 2, r = RG + h, mh = -Math.sqrt(Math.max(0, 1 - (RG / r) ** 2));
    for (let j = 0; j < TM; j++) {
      const x = j / (TM - 1), mu = mh + (1 - mh) * x * x * x;
      transmittance(Math.max(h, 0.02), Math.max(mu, mh + 1e-5), o);
      T.set(o, (i * TM + j) * 3);
    }
  }
  return T;
}
function sampleT(T, h, mu, out) {
  const r = RG + h, mh = -Math.sqrt(Math.max(0, 1 - (RG / r) ** 2));
  if (mu <= mh) { out[0] = out[1] = out[2] = 0; return; }
  const a = Math.min(TH - 1.001, Math.sqrt(Math.max(h, 0) / 100) * (TH - 1)), i = a | 0, fa = a - i;
  const b = Math.min(TM - 1.001, Math.cbrt((mu - mh) / (1 - mh)) * (TM - 1)), j = b | 0, fb = b - j;
  const k = (i * TM + j) * 3, n = TM * 3;
  // demi-diamètre solaire : extinction douce du disque à l'horizon
  const vis = Math.min(1, (mu - mh) / 0.009);
  for (let c = 0; c < 3; c++) {
    out[c] = vis * ((T[k + c] * (1 - fb) + T[k + 3 + c] * fb) * (1 - fa) + (T[k + n + c] * (1 - fb) + T[k + n + 3 + c] * fb) * fa);
  }
}

const MH = 12, MS = 32;
/** Diffusion multiple isotrope (Hillaire 2020), tabulée en hauteur et cosinus solaire. */
function buildMulti(T) {
  const M = new Float32Array(MH * MS * 3), t = [0, 0, 0], N = 6, STEPS = 16;
  for (let i = 0; i < MH; i++) for (let j = 0; j < MS; j++) {
    const h = 0.02 + 60 * (i / (MH - 1)) ** 2, r = RG + h, mus = msMu(j / (MS - 1)), ss = Math.sqrt(1 - mus * mus);
    const L2 = [0, 0, 0], F = [0, 0, 0];
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
      const mu = 1 - 2 * (a + 0.5) / N, s = Math.sqrt(1 - mu * mu), ph = Math.PI * 2 * (b + 0.5) / N;
      const nu = mu * mus + s * ss * Math.cos(ph), g = rayGround(r, mu), L = g > 0 ? g : rayTop(r, mu);
      const tr = [1, 1, 1]; let prev = 0;
      for (let q = 1; q <= STEPS; q++) {
        const f = q / STEPS, x = L * f * f, xm = (x + prev) / 2, dx = x - prev; prev = x;
        const rr = Math.sqrt(r * r + xm * xm + 2 * r * mu * xm), hh = rr - RG;
        densities(hh); const dR = den[0], dM = den[1], dO = den[2];
        sampleT(T, hh, (r * mus + xm * nu) / rr, t);
        for (let c = 0; c < 3; c++) {
          const sc = BR[c] * dR + BMS * dM, ex = BR[c] * dR + BME * dM + BO[c] * dO + 1e-9;
          const st = Math.exp(-ex * dx), w = tr[c] * (1 - st) / ex;
          L2[c] += w * sc * t[c] / (4 * Math.PI); F[c] += w * sc; tr[c] *= st;
        }
      }
      if (g > 0) { // rebond du sol (albédo moyen 0,2)
        const rr = RG, mg = (r * mus + g * nu) / rr; sampleT(T, 0.02, mg, t);
        for (let c = 0; c < 3; c++) L2[c] += tr[c] * t[c] * Math.max(mg, 0) * 0.2 / Math.PI;
      }
    }
    for (let c = 0; c < 3; c++) M[(i * MS + j) * 3 + c] = (L2[c] / (N * N)) / (1 - Math.min(0.95, F[c] / (N * N)));
  }
  return M;
}
const msMu = (x) => { const s = x * 2 - 1; return Math.sign(s) * s * s; };
function sampleM(M, h, mus, out) {
  const a = Math.min(MH - 1.001, Math.sqrt(Math.max(h - 0.02, 0) / 60) * (MH - 1)), i = a | 0, fa = a - i;
  const b = Math.min(MS - 1.001, (Math.sign(mus) * Math.sqrt(Math.abs(mus)) * 0.5 + 0.5) * (MS - 1)), j = b | 0, fb = b - j;
  const k = (i * MS + j) * 3, n = MS * 3;
  for (let c = 0; c < 3; c++) out[c] = (M[k + c] * (1 - fb) + M[k + 3 + c] * fb) * (1 - fa) + (M[k + n + c] * (1 - fb) + M[k + n + 3 + c] * fb) * fa;
}

/** Intègre un rayon ; out = [r, v, b (Rayleigh + multiple), mieR, mieV, mieB]. */
function integrate(T, M, alt, y, mus, cosAz, out) {
  const r = RG + alt, s = Math.sqrt(Math.max(0, 1 - y * y)), ss = Math.sqrt(Math.max(0, 1 - mus * mus));
  const nu = y * mus + s * ss * cosAz;
  // Le regard sous l'horizon géométrique est ramené juste au-dessus : la brume lointaine remplace le sol.
  const mh = -Math.sqrt(1 - (RG / r) ** 2) + 0.0008, mu = Math.max(y, mh);
  const L = Math.min(rayTop(r, mu), 900), STEPS = 28, pr = 3 / (16 * Math.PI) * (1 + nu * nu);
  const t = integrate.t, m = integrate.m; let t0 = 1, t1 = 1, t2 = 1, prev = 0;
  out.fill(0);
  for (let q = 1; q <= STEPS; q++) {
    const f = q / STEPS, x = L * f * f, xm = (x + prev) / 2, dx = x - prev; prev = x;
    const rr = Math.sqrt(r * r + xm * xm + 2 * r * mu * xm), h = rr - RG, ms = (r * mus + xm * nu) / rr;
    densities(h); const dR = den[0], dM = den[1] * BMS, eM = den[1] * BME, dO = den[2];
    sampleT(T, h, ms, t); sampleM(M, h, ms, m);
    for (let c = 0; c < 3; c++) {
      const sR = BR[c] * dR, ex = sR + eM + BO[c] * dO + 1e-9, st = Math.exp(-ex * dx);
      const tr = c === 0 ? t0 : c === 1 ? t1 : t2, w = tr * (1 - st) / ex;
      out[c] += w * (sR * pr * t[c] + (sR + dM) * m[c]);
      out[3 + c] += w * dM * t[c];
      if (c === 0) t0 *= st; else if (c === 1) t1 *= st; else t2 *= st;
    }
  }
}
integrate.t = [0, 0, 0]; integrate.m = [0, 0, 0];

/**
 * Construit la table complète. `pause` est appelée entre les tranches pour rendre la main.
 * @returns {Promise<{data:Float32Array, mieTint:Float32Array}>}
 */
export async function buildScattering(pause = async () => {}) {
  const T = buildTransmittance(); await pause(0.05);
  const M = buildMulti(T); await pause(0.15);
  const nS = SUN_ELEV.length, slice = LUT_W * LUT_H * 4, data = new Float32Array(ALTS.length * nS * slice);
  const mieTint = new Float32Array(ALTS.length * nS * 3), o = new Float64Array(6);
  for (let a = 0; a < ALTS.length; a++) for (let s = 0; s < nS; s++) {
    const mus = Math.sin(SUN_ELEV[s] * DEG), base = (a * nS + s) * slice;
    for (let j = 0; j < LUT_H; j++) {
      const v = j / (LUT_H - 1), y = v * v * (1 + DIP) - DIP;
      for (let i = 0; i < LUT_W; i++) {
        const u = i / (LUT_W - 1);
        integrate(T, M, ALTS[a], y, mus, 1 - 2 * u * u, o);
        const k = base + (j * LUT_W + i) * 4;
        data[k] = o[0]; data[k + 1] = o[1]; data[k + 2] = o[2]; data[k + 3] = o[4];
      }
    }
    integrate(T, M, ALTS[a], Math.max(mus, 0.02), mus, 1, o);
    const g = Math.max(o[4], 1e-9), q = (a * nS + s) * 3;
    mieTint[q] = o[3] / g; mieTint[q + 1] = 1; mieTint[q + 2] = o[5] / g;
    if (s % 4 === 3) await pause(0.15 + 0.85 * (a * nS + s) / (ALTS.length * nS));
  }
  return { data, mieTint };
}
