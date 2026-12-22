const LEAD = 0.02;                   // s : anticipation, pour que des paramètres liés démarrent au même échantillon
const COMPACT = 256;                 // événements avant purge de la file d'automation

/**
 * Paramètre lissé. N'envoie une commande que si la cible a bougé de façon perceptible, et purge la file
 * d'automation pendant les paliers (certains moteurs conservent tous les événements passés).
 */
export class Param {
  constructor(ac, param, value, eps = 0.004, floor = 0.02) {
    this.ac = ac; this.p = param; this.target = value; this.eps = eps; this.floor = floor;
    this.n = 0; this.settled = 0; this.hz = floor >= 100;
    param.value = value;
  }
  /** tau : constante de temps en s. Renvoie true si une commande a été envoyée. */
  set(v, tau = 0.05, force = false) {
    if (!(v === v)) return false;                                        // NaN : on garde l'ancienne valeur
    if (this.hz) v = v < 10 ? 10 : v > 20000 ? 20000 : v;                // filtre : jamais hors de la bande audible
    const old = this.target;
    if (!force && Math.abs(v - old) <= this.eps * Math.max(Math.abs(old), this.floor) && !(v === 0 && old !== 0)) return false;
    if (v === old) return false;
    const t = this.ac.currentTime + LEAD;
    if (this.n > COMPACT && (t > this.settled || this.n > COMPACT * 8)) {
      const hold = t > this.settled ? old : this.p.value;
      this.p.cancelScheduledValues(0); this.p.setValueAtTime(hold, this.ac.currentTime); this.n = 0;
    }
    this.p.setTargetAtTime(v, t, tau);
    this.target = v; this.n++; this.settled = t + tau * 9;
    return true;
  }
}

export function gainNode(ac, dest, value = 1) {
  const g = ac.createGain(); g.gain.value = value; g.connect(dest); return g;
}
export function filterNode(ac, dest, type, f, q = 0.7, gain = 0) {
  const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; b.connect(dest); return b;
}

/**
 * Boucle à gain et vitesse pilotés. La source n'existe que lorsqu'elle est audible (coût nul au repos),
 * sauf `always` (couches moteur devant rester en phase).
 */
export class Loop {
  constructor(ac, sound, dest, always = false) {
    this.ac = ac; this.sound = sound; this.always = always;
    this.node = gainNode(ac, dest, 0);
    this.gain = new Param(ac, this.node.gain, 0);
    this.src = null; this.rateP = null; this.rate = 1; this.quietAt = 0;
    if (always) this.start(0);
  }
  start(offset) {
    const s = this.ac.createBufferSource();
    s.buffer = this.sound.buffer; s.loop = true; s.connect(this.node);
    this.rateP = new Param(this.ac, s.playbackRate, this.rate, 0.0006, 0.1);
    s.start(this.ac.currentTime + LEAD, offset * s.buffer.duration);
    this.src = s;
  }
  stop() {
    if (!this.src) return;
    this.src.stop(); this.src.disconnect(); this.src = null; this.rateP = null;
  }
  set(gain, rate = 1, tau = 0.05) {
    if (gain < 0.0008) gain = 0;
    this.rate = rate;
    if (gain > 0) {
      if (!this.src) this.start(Math.random());
      this.quietAt = 0;
    } else if (this.src && !this.always) {
      const now = this.ac.currentTime;
      if (!this.quietAt) this.quietAt = now + 1 + tau * 9;
      else if (now > this.quietAt) { this.stop(); this.quietAt = 0; }
    }
    this.gain.set(gain, tau);
    if (this.rateP) this.rateP.set(rate, tau);
  }
  dispose() { this.stop(); this.node.disconnect(); }
}

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
