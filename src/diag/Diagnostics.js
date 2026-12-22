import { isStandalone, embedded } from '../pwa/env.js';
import { BUILD, Journal, formatReport } from './journal.js';

const CSS = `
.af-diag{position:fixed;inset:0;z-index:9600;display:flex;flex-direction:column;box-sizing:border-box;padding:calc(var(--sat,0px) + 10px) calc(var(--sar,0px) + 14px) calc(var(--sab,0px) + 10px) calc(var(--sal,0px) + 14px);background:#0b1436;color:#eef1ff;font:14px/1.4 -apple-system,system-ui,sans-serif}
.af-diag header{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.af-diag h2{flex:1;margin:0;font-size:18px;font-weight:800}
.af-diag button,.af-diag-open{min-height:44px;padding:0 18px;border:0;border-radius:22px;font:inherit;font-weight:700;color:#fff;background:rgba(255,255,255,.16);touch-action:manipulation}
.af-diag button.go{color:#1b1f50;background:linear-gradient(135deg,#fff1c4,#ffb36b)}
.af-diag button:focus-visible{outline:3px solid #fff;outline-offset:2px}
.af-diag textarea{flex:1;min-height:0;box-sizing:border-box;width:100%;padding:12px;border:0;border-radius:14px;resize:none;background:rgba(255,255,255,.07);color:inherit;font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap;touch-action:pan-y;overscroll-behavior:contain;-webkit-user-select:text;user-select:text}
.af-diag-open{position:fixed;z-index:9500;right:calc(var(--sar,0px) + 14px);bottom:calc(var(--sab,0px) + 14px);background:rgba(20,30,80,.9)}
`;
const EXTENSIONS = ['EXT_clip_control', 'EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'EXT_float_blend', 'OES_texture_float_linear', 'EXT_texture_filter_anisotropic', 'KHR_parallel_shader_compile', 'WEBGL_provoking_vertex', 'WEBGL_multi_draw', 'WEBGL_compressed_texture_astc', 'EXT_disjoint_timer_query_webgl2'];
const LIMITS = ['MAX_TEXTURE_SIZE', 'MAX_3D_TEXTURE_SIZE', 'MAX_ARRAY_TEXTURE_LAYERS', 'MAX_TEXTURE_IMAGE_UNITS', 'MAX_VERTEX_TEXTURE_IMAGE_UNITS', 'MAX_VARYING_VECTORS', 'MAX_VERTEX_UNIFORM_VECTORS', 'MAX_FRAGMENT_UNIFORM_VECTORS', 'MAX_DRAW_BUFFERS', 'MAX_SAMPLES'];
const attempt = (fn) => { try { return fn(); } catch { return undefined; } };
const yes = (v) => (v === undefined ? undefined : v ? 'oui' : 'non');

/** Écran de diagnostic : `?diag=1`, Réglages › Données, ou bouton affiché après un démarrage raté. */
export class Diagnostics {
  constructor() {
    this.journal = new Journal(); this.game = null; this.el = null; this.ms = 0; this.raf = 0;
    const j = this.journal, native = console.error.bind(console);
    console.error = (...a) => { native(...a); j.add('console', ...a); };
    addEventListener('error', (e) => { if (e.error || e.message) j.add('erreur', e.error || `${e.message} (${e.filename}:${e.lineno})`); });
    addEventListener('unhandledrejection', (e) => j.add('promesse', e.reason));
    document.addEventListener('visibilitychange', () => j.mark(j.phase, document.visibilityState === 'hidden'));
    addEventListener('pagehide', () => j.mark(j.phase, true));
    addEventListener('pageshow', () => j.mark(j.phase, false));
  }

  attach(game) {
    this.game = game; const { bus } = game.ctx;
    bus.on('state', (s) => { const a = game.ctx.aircraft; this.journal.mark(`${s}${a ? ` ${a.id}` : ''} ${game.ctx.quality.id}`, document.visibilityState === 'hidden'); });
    bus.on('context:lost', () => this.journal.add('webgl', 'contexte perdu'));
    bus.on('context:restored', () => this.journal.add('webgl', 'contexte rétabli'));
  }

  // ---- contenu ----
  #graphics() {
    const { ctx } = this.game, r = ctx.renderer, gl = r.getContext(), info = attempt(() => gl.getExtension('WEBGL_debug_renderer_info'));
    if (gl.isContextLost()) return [['Contexte', 'perdu']];
    const has = attempt(() => gl.getSupportedExtensions()) || [];
    return [
      ['Processeur graphique', attempt(() => gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))], ['WebGL', attempt(() => gl.getParameter(gl.VERSION))],
      ['Profondeur inversée', yes(r.capabilities.reversedDepthBuffer)],
      ...LIMITS.map((k) => [k, attempt(() => gl.getParameter(gl[k]))]),
      ['Extensions présentes', EXTENSIONS.filter((e) => has.includes(e)).join(', ') || 'aucune'], ['Extensions absentes', EXTENSIONS.filter((e) => !has.includes(e)).join(', ') || 'aucune'],
      ['Géométries, textures, programmes', `${r.info.memory.geometries}, ${r.info.memory.textures}, ${r.info.programs?.length}`],
      ['Dernière image', `${r.info.render.calls} appels, ${Math.round(r.info.render.triangles / 1000)} k triangles`],
    ];
  }
  #sections() {
    const css = attempt(() => getComputedStyle(document.documentElement)), inset = (k) => css?.getPropertyValue(k).trim() || '0';
    const out = [['Appareil', [
      ['Navigateur', navigator.userAgent], ['Installé sur l’écran d’accueil', yes(isStandalone())], ['Dans une autre page', embedded ? 'oui' : ''],
      ['Fenêtre', `${innerWidth} × ${innerHeight}, écran ${screen.width} × ${screen.height}, densité ${devicePixelRatio}`],
      ['Fenêtre visible', attempt(() => `${Math.round(visualViewport.width)} × ${Math.round(visualViewport.height)}`)],
      ['Marges sûres (haut, droite, bas, gauche)', ['--sat', '--sar', '--sab', '--sal'].map(inset).join(', ')], ['Orientation', attempt(() => screen.orientation.type)],
      ['Points de contact', navigator.maxTouchPoints], ['Connexion', navigator.onLine === false ? 'hors ligne' : 'en ligne'], ['Page contrôlée hors connexion', yes(attempt(() => !!navigator.serviceWorker.controller))],
    ]]];
    if (!this.game) return out;
    const { ctx, failed } = this.game, s = ctx.systems, st = s.perf?.stats, size = ctx.size, scale = s.post?.scale;
    out.push(['Jeu', [
      ['État', `${ctx.state}${ctx.aircraft ? `, ${ctx.aircraft.id}` : ''}${ctx.mission ? `, mission ${ctx.mission.id}` : ''}`], ['Météo', ctx.env.weatherId], ['Qualité', ctx.quality.id],
      ['Images par seconde visées', ctx.settings.get('targetFps')], ['Images par seconde à l’écran', this.ms ? Math.round(1000 / this.ms) : 'mesure…'], ['Images par seconde du jeu', st?.fps ? Math.round(st.fps) : ''],
      ['Résolution', `${Math.round(size.w * size.dpr)} × ${Math.round(size.h * size.dpr)} (densité ${(+size.dpr).toFixed(2)}${Number.isFinite(scale) ? `, échelle ${scale.toFixed(2)}` : ''})`],
      ['Systèmes en échec', failed.length ? failed.join(', ') : 'aucun'], ['Son', attempt(() => { const a = s.audio.mixer.ac; return `${a.state}, ${a.sampleRate} Hz, horloge ${a.currentTime.toFixed(1)} s`; })],
    ]], ['Graphismes', attempt(() => this.#graphics()) || [['Contexte', 'illisible']]]);
    return out;
  }
  report() { return formatReport(this.#sections(), this.journal); }

  // ---- écran ----
  #style() { if (document.getElementById('af-diag-css')) return; const s = document.createElement('style'); s.id = 'af-diag-css'; s.textContent = CSS; document.head.append(s); }
  #button(label, run, cls = '') { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; b.addEventListener('click', run); return b; }

  /** Bouton flottant, quand le menu n'est pas accessible. */
  offer() { this.#style(); document.body.append(this.#button('Diagnostic', () => this.open(), 'af-diag-open')); }

  open() {
    if (this.el) return;
    this.#style();
    const el = this.el = document.createElement('div'), head = document.createElement('header'), title = document.createElement('h2');
    el.className = 'af-diag'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Diagnostic');
    title.textContent = `Diagnostic · version ${BUILD}`;
    this.text = document.createElement('textarea'); this.text.readOnly = true; this.text.setAttribute('aria-label', 'Rapport'); this.text.value = this.report();
    this.copyButton = this.#button('Copier', () => this.copy(), 'go');
    head.append(title, this.copyButton, this.#button('Fermer', () => this.close()));
    el.append(head, this.text); document.body.append(el);
    // Échap ferme cet écran, pas le menu situé derrière.
    this.onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); this.close(); } };
    addEventListener('keydown', this.onKey, true);
    this.#measure();
  }
  close() { if (!this.el) return; cancelAnimationFrame(this.raf); removeEventListener('keydown', this.onKey, true); this.el.remove(); this.el = null; }

  /** Cadence réelle des images pendant une seconde, puis mise à jour du rapport. */
  #measure() {
    let n = 0, t0 = 0;
    const step = (t) => {
      if (!this.el) return;
      if (!t0) t0 = t; else n++;
      if (t - t0 < 1000) { this.raf = requestAnimationFrame(step); return; }
      this.ms = (t - t0) / n; const y = this.text.scrollTop; this.text.value = this.report(); this.text.scrollTop = y;
    };
    this.raf = requestAnimationFrame(step);
  }

  async copy() {
    const text = this.text.value = this.report(); let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { /* refusé ou absent : ancienne méthode */ }
    if (!this.el) return;
    if (!ok) { this.text.focus({ preventScroll: true }); this.text.setSelectionRange(0, text.length); ok = !!attempt(() => document.execCommand('copy')); }
    this.copyButton.textContent = ok ? 'Copié' : 'Texte sélectionné';
    clearTimeout(this.timer); this.timer = setTimeout(() => { this.copyButton.textContent = 'Copier'; }, 1800);
  }
}
