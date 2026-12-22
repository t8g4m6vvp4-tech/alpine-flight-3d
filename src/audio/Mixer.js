import { Param, gainNode, filterNode } from './graph.js';

/** Courbe de sécurité : linéaire jusqu'à ±0.8, puis genou doux plafonné à 0.98. Entrée utile : ±2. */
function clipCurve(n = 4097) {
  const c = new Float32Array(n), k = 0.8, h = 0.18;
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * 2, a = Math.abs(x);
    c[i] = Math.sign(x) * (a <= k ? a : k + h * Math.tanh((a - k) / h));
  }
  return c;
}

/**
 * Contexte audio, bus et cycle de vie.
 *   moteur ─┐
 *   ambiance ┼─ monde (pause) ─┐
 *   alertes ─┘                 ├─ limiteur ─ écrêteur doux ─ volume ─ sortie
 *   interface ─────────────────┘
 */
export class Mixer {
  constructor(settings, ac) {
    this.settings = settings;
    this.offline = !!ac;
    if (!ac) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) throw new Error('Web Audio indisponible');
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* non pris en charge */ }
      ac = new AC({ latencyHint: 'balanced' });
    }
    this.ac = ac;
    this.volume = gainNode(ac, ac.destination, 0);
    const clip = ac.createWaveShaper(); clip.curve = clipCurve(); clip.connect(this.volume);
    const pre = gainNode(ac, clip, 0.5 * 0.98);                         // ×0,5 : la courbe couvre ±2
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(pre);
    const input = filterNode(ac, comp, 'highpass', 30, 0.7);
    this.world = gainNode(ac, input, 0);
    this.engine = gainNode(ac, this.world); this.ambient = gainNode(ac, this.world);
    this.alerts = gainNode(ac, this.world); this.ui = gainNode(ac, input);
    this.volumeP = new Param(ac, this.volume.gain, 0); this.worldP = new Param(ac, this.world.gain, 0);
    this.engineP = new Param(ac, this.engine.gain, 1); this.ambientP = new Param(ac, this.ambient.gain, 1);
    this.off = ['volume', 'engineVolume', 'ambientVolume', 'muted'].map((k) => settings.onChange?.(k, () => this.applySettings()));
    this.hidden = false; this.timer = 0; this.probing = 0;
    this.applySettings();
    if (!this.offline) this._bindLifecycle();
  }

  applySettings() {
    const s = this.settings, m = s.get('muted'), v = Number(s.get('volume')) || 0;
    this.volumeP.set(m ? 0 : v * v * 0.6 + v * 0.4, 0.04);              // loi proche de la perception
    this.engineP.set(Number(s.get('engineVolume')) || 0, 0.05);
    this.ambientP.set(Number(s.get('ambientVolume')) || 0, 0.05);
    if (this.offline) return;
    clearTimeout(this.timer);
    if (m || v === 0) this.timer = setTimeout(() => this._sync(), 600);  // muet : on libère la puce audio
    else this._sync();
  }
  get silent() { return this.settings.get('muted') || !(Number(this.settings.get('volume')) > 0); }
  /** Le graphe avance-t-il ? Sinon aucun paramètre n'est envoyé. */
  get live() { return this.offline || this.ac.state === 'running'; }

  _bindLifecycle() {
    this.unlock = this.unlock.bind(this);
    this.onVis = () => { this.hidden = document.visibilityState === 'hidden'; this._sync(); this._probe(); };
    this.onHide = () => { this.hidden = true; this._sync(); };
    // Écouteurs permanents : après un appel ou Siri, iOS exige parfois un nouveau geste.
    for (const e of ['touchend', 'pointerdown', 'pointerup', 'click', 'keydown']) window.addEventListener(e, this.unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', this.onVis);
    window.addEventListener('pagehide', this.onHide); window.addEventListener('pageshow', this.onVis); window.addEventListener('focus', this.onVis);
    this.ac.onstatechange = () => { if (this.ac.state === 'interrupted') this._sync(); };
  }
  _sync() {
    const run = !this.hidden && !this.silent, st = this.ac.state;
    if (st === 'closed') return;
    if (run && st !== 'running') this.ac.resume().catch(() => {});
    else if (!run && st === 'running') this.ac.suspend().catch(() => {});
  }
  /**
   * iOS annonce parfois « running » au retour dans l'app alors que l'horloge audio est figée (WebKit 276016) :
   * plus aucun son ne sort. On compare l'horloge à 400 ms d'écart ; figée, le contexte est suspendu puis relancé.
   */
  _probe() {
    if (this.offline || this.probing || this.hidden || this.silent || this.ac.state !== 'running') return;
    const t = this.ac.currentTime;
    this.probing = setTimeout(() => {
      this.probing = 0;
      if (this.hidden || this.silent || this.ac.state !== 'running' || this.ac.currentTime !== t) return;
      this.ac.suspend().catch(() => {});
      this.probing = setTimeout(() => { this.probing = 0; if (!this.hidden && !this.silent) this.ac.resume().catch(() => {}); }, 300);
    }, 400);
  }
  /** À appeler dans un geste utilisateur (fait automatiquement au premier toucher). */
  unlock() {
    this._probe();
    if (this.offline || this.ac.state === 'running' || this.hidden || this.silent) return Promise.resolve();
    if (!this.primed) {                                                   // un échantillon muet joué dans le geste : exigé par d'anciens iOS
      const s = this.ac.createBufferSource(); s.buffer = this.ac.createBuffer(1, 1, 22050); s.connect(this.ac.destination); s.start(); this.primed = true;
    }
    return this.ac.resume().catch(() => {});
  }
  dispose() {
    for (const f of this.off) f?.();
    clearTimeout(this.timer); clearTimeout(this.probing);
    if (this.offline) return;
    for (const e of ['touchend', 'pointerdown', 'pointerup', 'click', 'keydown']) window.removeEventListener(e, this.unlock, { capture: true });
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('pagehide', this.onHide); window.removeEventListener('pageshow', this.onVis); window.removeEventListener('focus', this.onVis);
    this.ac.onstatechange = null; this.ac.close().catch(() => {});
  }
}
