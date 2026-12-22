/** Lecture des sons ponctuels, polyphonie bornée. */
export class Shots {
  constructor(ac, bank, buses) { this.ac = ac; this.bank = bank; this.buses = buses; this.live = 0; }
  /** opts : { bus:'engine'|'ambient'|'alerts'|'ui', lp (Hz), pan, delay (s) } */
  play(name, gain = 1, rate = 1, opts) {
    const s = this.bank.get(name);
    if (!s || !(gain > 0.002) || this.live >= 14 || !this.enabled()) return false;
    const { ac } = this, src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = s.buffer; src.playbackRate.value = rate; g.gain.value = gain;
    let head = src, lp = null, pan = null;
    if (opts?.lp) { lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(20000, Math.max(60, opts.lp)); lp.Q.value = 0.5; head.connect(lp); head = lp; }
    if (opts?.pan && ac.createStereoPanner) { pan = ac.createStereoPanner(); pan.pan.value = opts.pan; head.connect(pan); head = pan; }
    head.connect(g); g.connect(this.buses[opts?.bus || 'ambient']);
    this.live++;
    src.onended = () => { this.live--; src.disconnect(); lp?.disconnect(); pan?.disconnect(); g.disconnect(); };
    src.start(ac.currentTime + 0.003 + (opts?.delay || 0));
    return true;
  }
  /** Remplacé par le système : évite d'empiler des sons quand le contexte est arrêté. */
  enabled() { return true; }
}
