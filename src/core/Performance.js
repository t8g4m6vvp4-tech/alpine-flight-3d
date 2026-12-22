import { ADAPT, QUALITY } from './Quality.js';
import { Governor, Pacer } from './pacing.js';

const LOW = 300, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ECO_STEP = 0.12;                    // le mode éco change la taille du canevas : par paliers francs, espacés

/**
 * Cadence, résolution dynamique et protection contre la chauffe.
 *
 * Game : idle(now) avant la première image, shouldSkip(now), delta(now) → s, beginFrame(now, dt), endFrame(),
 *        holdRender (l'image affichée reste valable), restart(), pixelRatio().
 * stats { fps, ms, scale, cpu, low1 } : ms = intervalle moyen, cpu = travail JavaScript moyen, low1 = 1 % d'images les
 *        plus lentes (i/s). capped : l'écran est plafonné à 30 i/s par le système (économie d'énergie).
 * Allégement : ADAPT.trees et ADAPT.clouds (Quality.js), lus par la végétation et les nuages, sans recompilation.
 */
export class Performance {
  constructor(ctx) {
    this.ctx = ctx; this.stats = { fps: 0, ms: 0, scale: 1, cpu: 0, low1: 0 };
    this.pacer = new Pacer(60); this.gov = new Governor();
    this.ring = new Float32Array(LOW); this.sorted = new Float32Array(LOW); this.n = 0; this.tick = 0;
    this.scale = 1; this.ecoScale = 1; this.lastEco = -1e9; this.sum = 0; this.count = 0; this.cpuSum = 0;
    this.touch = -1e9; this.dirty = 0; this.map = false; this.start = 0; this.prev = 0; this.trial = null; this.own = false; this.told = false; this.trees = this.clouds = 1;
  }

  init() {
    const { ctx } = this, { settings, bus } = ctx, d = ctx.game.debug;
    // une qualité enregistrée différente de celle d'origine est forcément un choix
    if (settings.get('autoQuality') && settings.get('quality') !== 'high') settings.set('autoQuality', false);
    this.fixed = !!(d.quality || d.capture || d.auto || d.dpr || !d.loop);        // tests : rien ne bouge tout seul
    const refresh = () => { this.dirty = 20; };
    const wake = () => { this.touch = performance.now(); };
    this._off = [
      settings.onChange('quality', () => { if (!this.own && !d.quality) settings.set('autoQuality', false); this.trial = null; this.gov.reset(); this.#apply(true); refresh(); }),
      settings.onChange('dynamicResolution', () => { this.gov.reset(); this.#apply(true); refresh(); }),
      settings.onChange('targetFps', () => this.gov.reset()),
      bus.on('state', (s) => { refresh(); this.gov.settle(60); if (s === 'menu' && settings.get('autoQuality') && !this.fixed) this.trial = { at: performance.now() + 1500, times: [], warm: 4 }; else this.trial = null; }),
      bus.on('ui:map', (on) => { this.map = !!on; refresh(); }),
      bus.on('spawn', () => this.gov.settle(60)),
    ];
    addEventListener('pointerdown', wake, { passive: true }); addEventListener('pointermove', wake, { passive: true });
    addEventListener('resize', refresh); ctx.canvas.addEventListener('webglcontextrestored', refresh);
    this._off.push(() => { removeEventListener('pointerdown', wake); removeEventListener('pointermove', wake); removeEventListener('resize', refresh); ctx.canvas.removeEventListener('webglcontextrestored', refresh); });
  }

  // ---- résolution ---------------------------------------------------------------------------

  #native() { return Math.min(devicePixelRatio || 1, this.ctx.quality.pixelRatioMax); }
  /** Plus petite échelle permise par le préréglage. */
  #floor() { return clamp(this.ctx.quality.pixelRatioMin / this.#native(), 0.5, 0.8); }
  pixelRatio() { const p = this.ctx.systems.post; return this.#native() * (p && !p.active ? this.ecoScale : 1); }

  #apply(now = false) {
    const { gov, ctx } = this, on = ctx.settings.get('dynamicResolution') && !this.fixed, post = ctx.systems.post, lo = this.#floor();
    const want = on ? lo + (1 - lo) * gov.resolution : 1;
    if (post?.active) { this.ecoScale = 1; if (this.scale !== want) { this.scale = want; } post.setRenderScale(want); } else {
      const q = Math.max(lo, 1 - Math.round((1 - want) / ECO_STEP) * ECO_STEP), t = performance.now();
      if (Math.abs(q - this.ecoScale) > 1e-3 && (now || t - this.lastEco > 4000)) { this.ecoScale = q; this.lastEco = t; ctx.game.resize(); }
      this.scale = this.ecoScale;
    }
    const a = on ? gov.adapt : 1, r = on ? gov.resolution : 1;
    this.trees = 0.55 + 0.45 * a; this.clouds = (0.72 + 0.28 * r) * (0.75 + 0.25 * a);
    if (now) { ADAPT.trees = this.trees; ADAPT.clouds = this.clouds; }
  }

  // ---- cadence ------------------------------------------------------------------------------

  /** Écran figé (pause, grande carte) : l'image déjà affichée suffit. */
  get frozen() { const c = this.ctx; return (c.state === 'paused' || (this.map && c.paused)) && !this.fixed; }
  /** Vrai si le jeu doit avancer sans redessiner. */
  get holdRender() { return (this.frozen || (this.map && !this.fixed)) && this.dirty <= 0; }

  #target(now) {
    const c = this.ctx, t = c.settings.get('targetFps');
    if (this.dirty > 0) return Math.min(60, t);
    if (this.frozen) return 10;
    if (c.state === 'flying' || this.trial) return t;
    return now - this.touch < 1500 ? Math.min(60, t) : 30;                         // menu, résultats
  }

  /** Mesure l'écran sans rien dessiner ; vrai quand c'est fait. */
  idle(now) { return this.pacer.idle(now); }
  shouldSkip(now) { this.pacer.target = this.fixed ? 60 : this.#target(now); return !this.pacer.accept(now); }
  delta(now) { return this.pacer.delta(now); }
  restart() { this.pacer.restart(); this.prev = 0; this.gov.settle(20); this.dirty = Math.max(this.dirty, 6); }

  beginFrame(now) {
    this.start = performance.now();
    const gap = this.prev ? now - this.prev : 0; this.prev = now; this.gap = gap;
    if (this.dirty > 0) this.dirty--;
    // l'allégement glisse, jamais d'un coup
    const k = Math.min(0.05, gap / 1000) * 0.35;
    ADAPT.trees += clamp(this.trees - ADAPT.trees, -k, k); ADAPT.clouds += clamp(this.clouds - ADAPT.clouds, -k * 3, k * 3);
  }

  endFrame() {
    const cpu = performance.now() - this.start, gap = this.gap, p = this.pacer, st = this.stats;
    if (!gap || gap > 1000) return;
    this.sum += gap; this.cpuSum += cpu; this.count++;
    this.ring[this.n++ % LOW] = gap;
    if (this.sum > 500) {
      st.ms = this.sum / this.count; st.fps = 1000 / st.ms; st.cpu = this.cpuSum / this.count; st.scale = this.scale;
      this.sum = this.cpuSum = this.count = 0;
      if ((this.tick++ & 1) === 0) { const m = Math.min(this.n, LOW); this.sorted.fill(0); for (let i = 0; i < m; i++) this.sorted[i] = this.ring[i]; this.sorted.sort(); st.low1 = 1000 / this.sorted[LOW - 1 - Math.floor(m * 0.01)]; }
      if (p.capped && !this.told && this.ctx.state === 'flying' && !this.fixed) { this.told = true; this.ctx.bus.emit('toast', { text: 'Mode économie d’énergie : l’iPhone limite l’affichage à 30 images/s', kind: 'info', duration: 4 }); }
    }
    if (this.trial) { this.#measure(); return; }
    if (this.ctx.state === 'flying' && !this.fixed && !this.map && this.gov.push(gap, cpu, p.budget, p.period)) this.#apply();
    else if (this.scale !== 1 && !this.ctx.systems.post?.active) this.#apply();
  }

  // ---- premier lancement ----------------------------------------------------------------------

  /**
   * Au menu, une seule fois et tant que le joueur n'a rien choisi : durée réelle de quelques images complètes, attente du
   * GPU comprise (lecture d'un pixel). Le vol coûte environ un tiers de plus que le menu.
   */
  #measure() {
    const T = this.trial, { ctx } = this, now = performance.now(); if (now < T.at) return;
    if (T.warm-- > 0) { this.#sync(); return; }
    const a = performance.now(); ctx.game.render(); this.#sync(); T.times.push(performance.now() - a);
    if (T.times.length < 8) return;
    T.times.sort((x, y) => x - y); const ms = T.times[2] * 1.35; this.trial = null; this.measured = ms;
    const id = ms < 15 ? 'high' : ms < 32 ? 'balanced' : 'eco';
    this.own = true; if (id !== ctx.settings.get('quality')) { ctx.settings.set('quality', id); ctx.bus.emit('toast', { text: `Qualité « ${QUALITY[id].label} » choisie pour ton appareil. À changer dans les réglages.`, kind: 'info', duration: 4 }); }
    this.own = false; ctx.settings.set('autoQuality', false);
  }
  #sync() { const gl = this.ctx.renderer.getContext(); this.ctx.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, PIXEL); }

  /** Exercice du limiteur et du régulateur sur écran simulé (tools/perf.mjs --scenario pacing). */
  selfTest() {
    const out = [];
    for (const hz of [60, 120]) for (const target of [30, 60, 120]) {
      const p = new Pacer(target), P = 1000 / hz; for (let i = 0; i < 12 && !p.idle(Math.round(i * P)); i++);
      let n = 0, lo = 1e9, hi = 0, last = 0; for (let v = 0; v < hz * 10; v++) { const t = 1000 + v * P; if (p.accept(Math.round(t))) { p.delta(Math.round(t)); if (last) { lo = Math.min(lo, t - last); hi = Math.max(hi, t - last); } last = t; n++; } }
      out.push({ ecran: hz, cible: target, imagesParSeconde: n / 10, intervalleMin: +lo.toFixed(2), intervalleMax: +hi.toFixed(2) });
    }
    return out;
  }

  dispose() { this._off?.forEach((f) => f()); }
}
const PIXEL = new Uint8Array(4);
