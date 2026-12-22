import { Loop, Param, filterNode, gainNode, clamp, sat, smooth } from './graph.js';

/** Niveaux aérodynamiques (fonction pure, testée). u = vitesse indiquée / VNE. */
export function aeroMix(f, s, profile, out) {
  const u = clamp(f.ias / f.vne, 0, 1.35), q = u * u, c = f.cockpit;
  const w = c ? profile.cabin.wind : 0.8;
  const load = sat((Math.abs(f.nz - 1) - 0.7) / 6), aoa = smooth(0.1, 0.32, Math.abs(f.alpha)), slip = smooth(0.06, 0.3, Math.abs(f.beta));
  out.wind = w * 0.75 * Math.pow(u, 1.75) * (1 + 0.35 * load + 0.4 * slip);
  out.windCut = 260 + (c ? 2600 : 5200) * u * (1 + 0.4 * load);
  out.hiss = w * 0.34 * q * u + (c ? profile.cabin.hiss * (0.45 + 0.55 * f.rpm) : 0);
  out.hissF = 1000 + 2600 * u;
  // sifflement : vitesse proche de VNE, plus fort en piqué ; et filet d'air de travers en dérapage
  out.whistle = w * (0.8 * smooth(0.66, 1.05, u) * (0.45 + 0.55 * sat(-f.vs / 45)) + 0.25 * slip * u);
  out.whistleF = 620 + 1250 * u + 260 * f.alpha;
  // écoulement décollé et traînées parasites : souffle grave et rugueux
  out.rush = 0.9 * Math.pow(u, 1.3) * (0.9 * aoa + 0.75 * load) + 1.5 * q * (0.8 * f.gear * f.gearNoise + 0.6 * s.flaps * 0.8 + 1.7 * s.airbrake);
  out.rushF = 190 + 260 * u + 90 * s.airbrake;
  out.buffet = 0.85 * Math.max(s.buffet, s.stall * 0.6) * smooth(0.08, 0.3, u) + 0.2 * s.airbrake * q;
  out.shake = Math.min(0.75, 0.5 * q + 1.1 * f.turb * smooth(0.05, 0.5, u)) * (c ? 1.15 : 0.7);
  return out;
}

/** Vent relatif, sifflements, écoulement décollé, buffet, turbulence. */
export class AeroVoice {
  constructor(ac, bank, dest) {
    this.m = {};
    this.level = gainNode(ac, dest, 0); this.levelP = new Param(ac, this.level.gain, 0);
    const P = (n, f) => new Param(ac, n.frequency, f, 0.015, 100);
    this.lp = filterNode(ac, this.level, 'lowpass', 400, 0.5); this.lpP = P(this.lp, 400);
    this.bp = filterNode(ac, this.level, 'bandpass', 1200, 0.6); this.bpP = P(this.bp, 1200);
    this.wh = filterNode(ac, this.level, 'bandpass', 900, 16); this.whP = P(this.wh, 900);
    this.ru = filterNode(ac, this.level, 'bandpass', 260, 0.8); this.ruP = P(this.ru, 260);
    this.wind = new Loop(ac, bank.get('pink'), this.lp); this.hiss = new Loop(ac, bank.get('white'), this.bp);
    this.whistle = new Loop(ac, bank.get('white'), this.wh); this.rush = new Loop(ac, bank.get('pink'), this.ru);
    this.buffet = new Loop(ac, bank.get('buffet'), this.level); this.shake = new Loop(ac, bank.get('rumble'), this.level);
    this.gust = 0;
  }
  update(f, s, profile) {
    const m = aeroMix(f, s, profile, this.m), d = f.doppler, tau = f.cut ? 0.008 : 0.07;
    // souffle vivant : lente respiration aléatoire, amplifiée par la turbulence
    this.gust = this.gust * 0.93 + (Math.random() - 0.5) * (0.05 + 0.3 * f.turb);
    const g = clamp(1 + this.gust, 0.6, 1.5);
    this.wind.set(m.wind * g, d, tau); this.lpP.set(m.windCut * g * d, tau);
    this.hiss.set(m.hiss, 1, tau); this.bpP.set(m.hissF * d, tau);
    this.whistle.set(m.whistle * g * 1.6, 1, tau); this.whP.set(m.whistleF * d * (1 + this.gust * 0.12), tau);
    this.rush.set(m.rush * g, 1.04 * d, tau); this.ruP.set(m.rushF * d, tau);
    this.buffet.set(m.buffet, clamp((0.8 + 0.5 * sat(f.ias / f.vne)) * d, 0.5, 1.8), tau);
    this.shake.set(m.shake, d, tau);
    this.levelP.set(f.cockpit ? 1 : 0.85 * f.gain, tau);
  }
  mute(tau = 0.05) { this.levelP.set(0, tau); }
}
