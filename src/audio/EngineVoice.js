import { Loop, Param, filterNode, gainNode, clamp, sat, smooth } from './graph.js';

/** Gains relatifs des couches d'un moteur à pistons (fonction pure, testée). f : trame sonore. */
export function pistonMix(p, spec, f, out) {
  const rpm = f.rpm, tr = rpm * p.maxRpm, [a, b, c] = p.layers, load = f.load, fire = f.fire;
  const spin = smooth(0.015, 0.1, rpm);
  // couches corrélées en phase : fondu à gain constant, sur une échelle logarithmique
  const lx = Math.log(Math.max(tr, 60)), la = Math.log(a), lb = Math.log(b), lc = Math.log(c);
  out.w0 = 1 - sat((lx - la) / (lb - la)); out.w2 = sat((lx - lb) / (lc - lb)); out.w1 = 1 - out.w0 - out.w2;
  const side = 1 - f.front * f.front;                                     // l'hélice rayonne surtout dans son plan
  out.exhaust = spin * p.exhaust * fire * (0.36 + 0.64 * Math.pow(load, 0.8)) * (0.5 + 0.5 * rpm) * (0.8 + 0.2 * side);
  const tip = Math.hypot(Math.PI * (spec.propeller?.diameter || 1.9) * tr / 60, f.speed) / 335;
  out.tipMach = tip;
  out.prop = spin * p.prop * Math.pow(rpm, 1.9) * (0.3 + 0.7 * load) * (0.6 + 0.4 * side);
  out.hard = spin * p.propHard * smooth(0.7, 0.96, tip) * (0.25 + 0.75 * load) * (0.45 + 0.55 * side);
  out.mech = spin * p.mech * (0.3 + 0.7 * rpm) * (0.5 + 0.5 * fire);
  out.cut = 700 + 6800 * (0.25 + 0.75 * load) * rpm;
  return out;
}

/** Gains relatifs des couches du biréacteur (fonction pure, testée). */
export function jetMix(p, f, out) {
  const rear = (1 - f.front) / 2, front = 1 - rear, run = f.fire, spin = smooth(0.02, 0.3, f.rpm);
  const P = run * (0.05 + 0.95 * Math.pow(f.load, 1.35)), rel = 1 - 0.3 * sat(f.speed / 400), ab = f.ab;
  // lobe arrière du bruit de jet : maximal à ~40° de l'axe de sortie
  const lobe = 0.3 + 0.7 * smooth(0.12, 0.72, rear) * (1 - 0.2 * smooth(0.93, 1, rear));
  const inlet = 0.22 + 0.78 * Math.pow(front, 1.3);
  out.N = 0.34 + 0.66 * f.rpm;
  out.whine = spin * inlet * (0.3 + 0.14 * f.rpm) * (0.35 + 0.65 * run);
  out.roar = (P * 0.72 + 0.6 * ab) * rel * lobe;
  out.cut = 420 + 5200 * P + 3500 * ab;
  out.crackle = Math.pow(ab, 0.7) * 1.5 * rel * lobe + 0.12 * P * P * lobe;
  out.bass = (0.25 * P + 1.15 * ab) * rel * (0.6 + 0.4 * lobe);
  return out;
}

/** Moteur d'un avion : couches bouclées, filtre de cabine/absorption de l'air, panoramique. */
export class EngineVoice {
  constructor(ac, bank, profile, spec, dest) {
    this.ac = ac; this.p = profile; this.spec = spec; this.m = {}; this.wander = 0;
    this.id = profile.kind === 'jet' ? 'jet' : spec.id;
    this.level = gainNode(ac, dest, 0); this.levelP = new Param(ac, this.level.gain, 0);
    let tail = this.level;
    if (ac.createStereoPanner) { this.pan = ac.createStereoPanner(); this.pan.connect(this.level); this.panP = new Param(ac, this.pan.pan, 0, 0.02, 0.5); tail = this.pan; }
    this.boom = filterNode(ac, tail, 'peaking', profile.cabin.boom, 1.1, 0); this.boomP = new Param(ac, this.boom.gain, 0, 0.02, 1);
    this.cabin = filterNode(ac, this.boom, 'lowpass', 18000, 0.6); this.cutP = new Param(ac, this.cabin.frequency, 18000, 0.02, 100);
    this.tone = filterNode(ac, this.cabin, 'lowpass', 3000, 0.6); this.toneP = new Param(ac, this.tone.frequency, 3000, 0.015, 100);
    const L = (n, d, a = true) => { const l = new Loop(ac, bank.get(`${this.id}.${n}`), d, a); this.loops.push(l); return l; };
    this.loops = [];
    if (this.id === 'jet') {
      this.w1 = L('whine', this.cabin); this.w2 = L('whine', this.cabin, false);
      this.roar = L('roar', this.tone); this.crackle = L('crackle', this.cabin, false); this.bass = L('bass', this.cabin, false);
    } else {
      this.ex = [L('ex0', this.tone), L('ex1', this.tone), L('ex2', this.tone)];
      this.prop = L('prop', this.cabin); this.hard = L('propHard', this.cabin); this.mech = L('mech', this.cabin);
    }
  }

  update(f) {
    const p = this.p, c = p.cabin, in_ = f.cockpit, tau = f.cut ? 0.008 : 0.045;
    // petite instabilité de régime : évite la fixité d'une machine de synthèse
    this.wander = this.wander * 0.96 + (Math.random() - 0.5) * 0.0011;
    const dop = f.doppler;
    if (this.id === 'jet') {
      const m = jetMix(p, f, this.m), r = m.N * dop * (1 + this.wander * 0.4);
      this.w1.set(m.whine, r, tau); this.w2.set(m.whine * 0.8, r * 1.0065, tau);
      this.roar.set(m.roar * (in_ ? 0.6 : 1), clamp((0.86 + 0.14 * f.load) * dop, 0.4, 1.9), tau);
      this.crackle.set(m.crackle * (in_ ? 0.35 : 1), clamp(0.92 * dop, 0.4, 1.9), tau);
      this.bass.set(m.bass * (in_ ? 1.1 : 1), clamp(dop, 0.5, 1.8), tau);
      this.toneP.set(m.cut, tau);
    } else {
      const m = pistonMix(p, this.spec, f, this.m), tr = Math.max(f.rpm, 0.02) * p.maxRpm * dop * (1 + this.wander);
      for (let i = 0; i < 3; i++) this.ex[i].set(m.exhaust * (i === 0 ? m.w0 : i === 1 ? m.w1 : m.w2), tr / this.ex[i].sound.rpm, tau);
      this.prop.set(m.prop, tr / this.prop.sound.rpm, tau);
      this.hard.set(m.hard * (in_ ? 0.6 : 1), tr / this.hard.sound.rpm, tau);
      this.mech.set(m.mech * (in_ ? c.mech : 1), tr / this.mech.sound.rpm, tau);
      this.toneP.set(m.cut, tau);
    }
    this.cutP.set(in_ ? c.cut * (1 + 0.5 * f.load) : f.air, tau);
    this.boomP.set(in_ ? c.boomDb : 0, tau);
    this.panP?.set(in_ ? 0 : f.pan, tau);
    this.levelP.set(p.level * (in_ ? c.gain : f.gain), tau);
  }
  fadeOut() { this.levelP.set(0, 0.03); }
  dispose() {
    for (const l of this.loops) l.dispose();
    for (const n of [this.tone, this.cabin, this.boom, this.pan, this.level]) n?.disconnect();
  }
}
