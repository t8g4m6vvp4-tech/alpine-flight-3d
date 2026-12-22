import { embedded, isIOS, isIPhone, isStandalone, isTouch, store } from './env.js';
import { Offline } from './offline.js';
import { PwaUI } from './ui.js';

const HINT_KEY = 'alpineflight.installHint.v1';
const CRITICAL = ['input', 'terrain', 'camera', 'hud', 'menu'];

/**
 * Cycle de vie de la page sur iPhone : orientation, mise en arrière-plan, contexte WebGL,
 * veille de l'écran, plein écran, installation, hors connexion.
 *
 * API : ctx.systems.pwa.status { standalone, embedded, installable, offlineReady, progress, updateAvailable, canFullscreen }
 *       .showInstallHelp()  .toggleFullscreen()  .applyUpdate()
 * Bus : 'pwa:status'(status), 'app:hidden', 'app:visible', 'context:lost', 'context:restored'
 */
export class Lifecycle {
  constructor(ctx) {
    this.ctx = ctx;
    this.game = ctx.game;
    this._blocked = new Set();       // raisons de couper le rendu : hidden, portrait, context
    this._portraitOk = false;
    this._loaded = false;
    this._offs = [];
    this._sentinel = null;
    this._wakePending = false;
    this._lostTimer = 0;
    this._fsTried = false;
    this._updateDismissed = false;
    this._chipKind = '';
  }

  init() {
    const { ctx } = this;
    this.ui = new PwaUI();
    this.status = {
      standalone: isStandalone(), embedded, installable: isIOS && !isStandalone(),
      offlineReady: false, progress: 0, updateAvailable: false,
      canFullscreen: !!document.fullscreenEnabled,
    };
    this._offline = new Offline((s) => {
      const { offlineReady, progress, updateAvailable } = s;
      Object.assign(this.status, { offlineReady, progress, updateAvailable });
      ctx.bus.emit('pwa:status', this.status);
      if (s.justInstalled) { this._readyToTell = true; s.justInstalled = false; }
      this._refreshChip();
    });

    this._listenPage();
    this._listenViewport();
    this._listenContext();
    this._listenGestures();
    this._offs.push(ctx.bus.on('state', (s) => this._onState(s)));
  }

  /** Une suspension demandée pendant le chargement s'applique dès la première image. */
  update() { if (this._blocked.size) { this.game.pause(); this.game.stop(); } }

  // ---- écouteurs -------------------------------------------------------------------------

  _on(target, type, fn, opts) {
    if (!target) return;
    target.addEventListener(type, fn, opts);
    this._offs.push(() => target.removeEventListener(type, fn, opts));
  }

  _listenPage() {
    const hide = () => {
      this.game.pause();
      if (!this._blocked.has('hidden')) this.ctx.bus.emit('app:hidden');
      this._block('hidden', true);
      this._saveSettings();
    };
    const show = () => {
      if (document.visibilityState === 'hidden') return;
      if (this._blocked.has('hidden')) this.ctx.bus.emit('app:visible');
      this._block('hidden', false);
      this._settleViewport();
      this._wake();
      if (this._gl().isContextLost()) this._watchContextLoss();
      this._offline.check();
    };
    this._on(document, 'visibilitychange', () => (document.visibilityState === 'hidden' ? hide() : show()));
    this._on(window, 'pagehide', hide);
    this._on(window, 'pageshow', show);
    // Centre de contrôle, notification, autre fenêtre : pause sans couper l'affichage.
    this._on(window, 'blur', () => this.game.pause());
    this._on(window, 'beforeinstallprompt', (e) => {
      e.preventDefault();
      this._prompt = e;
      this.status.installable = true;
      this.ctx.bus.emit('pwa:status', this.status);
    });
    this._on(window, 'appinstalled', () => { this._prompt = null; this._dismissHint(); });
  }

  _listenViewport() {
    const settle = () => this._settleViewport();
    this._on(window, 'resize', settle);
    this._on(window, 'orientationchange', settle);
    this._on(window.visualViewport, 'resize', settle);
    try { this._on(screen.orientation, 'change', settle); } catch { /* absent */ }
  }

  _listenGestures() {
    // Zoom, loupe et menu contextuel sont déjà neutralisés par input/PageGuard.js.
    // Balayage depuis un bord dans Safari (page précédente) : neutralisé, sauf sur un élément interactif.
    if (isIOS && !this.status.standalone) {
      this._on(document, 'touchstart', (e) => {
        const x = e.touches[0]?.clientX ?? 100;
        if (e.cancelable && (x < 22 || x > innerWidth - 22) && !e.target.closest?.('button,a,input,select,label,[role=button]')) e.preventDefault();
      }, { passive: false });
    }
    const first = () => {
      this._wake();
      if (this._fsTried) return;
      this._fsTried = true;
      // Sur iOS, un balayage vers le bas quitte le plein écran : incompatible avec le pilotage, laissé au choix du joueur.
      if (isTouch && !isIOS && !this.status.standalone) this._enterFullscreen();
    };
    this._on(document, 'click', first, true);
  }

  // ---- rendu suspendu ----------------------------------------------------------------------

  _block(reason, on) {
    const had = this._blocked.size > 0;
    if (on) this._blocked.add(reason); else this._blocked.delete(reason);
    const has = this._blocked.size > 0;
    if (!this._loaded || had === has) return;
    if (has) this.game.stop();
    else if (this.game.debug.loop !== false) this.game.run();
  }

  _onState(s) {
    if (s === 'menu' && !this._loaded) this._onLoaded();
    if (s === 'flying') {
      this._wake();
      if (!this._persistAsked) {
        this._persistAsked = true;
        try { navigator.storage?.persist?.().catch(() => {}); } catch { /* indisponible */ }
      }
    } else this._sleep();
    this._refreshChip();
  }

  _onLoaded() {
    this._loaded = true;
    if (this.game.debug.capture) return;
    this._checkOrientation();
    this._offline.register();
    const missing = this.game.failed.filter((n) => CRITICAL.includes(n));
    if (missing.length) {
      this.ui.dialog({
        title: 'Chargement incomplet',
        text: 'Des éléments essentiels du jeu ne se sont pas chargés. Vérifie ta connexion, puis réessaie.',
        actions: [{ label: 'Réessayer', run: () => this._reload() }, { label: 'Continuer quand même', alt: true }],
      });
    }
    setTimeout(() => { this._hintReady = true; this._refreshChip(); }, 2500);
  }

  // ---- orientation et dimensions -------------------------------------------------------------

  _checkOrientation() {
    // Pendant le chargement, l'écran d'accueil porte lui-même l'indication.
    if (!this._loaded || this.game.debug.capture) return;
    const portrait = innerHeight > innerWidth;
    if (!portrait) this._portraitOk = false;
    const block = portrait && isTouch && !this._portraitOk;
    if (block === this._blocked.has('portrait')) return;
    // Dans une iframe, le cadre peut rester vertical : le joueur garde la main.
    this.ui.showTurn(block, embedded || !isIPhone ? () => { this._portraitOk = true; this._checkOrientation(); } : null);
    if (block) this.game.pause();
    this._block('portrait', block);
  }

  /** iOS annonce la rotation avant d'avoir mis à jour innerWidth/innerHeight : on revérifie plusieurs fois. */
  _settleViewport() {
    clearTimeout(this._vp1); clearTimeout(this._vp2); clearTimeout(this._vp3);
    const apply = () => {
      this._checkOrientation();
      const { size } = this.ctx;
      if (size.w !== Math.max(1, innerWidth) || size.h !== Math.max(1, innerHeight)) this.game.resize();
      if (scrollX || scrollY) scrollTo(0, 0);
    };
    apply();
    this._vp1 = setTimeout(apply, 80);
    this._vp2 = setTimeout(apply, 300);
    this._vp3 = setTimeout(apply, 800);
  }

  // ---- contexte WebGL --------------------------------------------------------------------------

  _gl() { return this.ctx.renderer.getContext(); }

  _listenContext() {
    const { canvas, bus } = this.ctx;
    this._on(canvas, 'webglcontextlost', (e) => {
      e.preventDefault();
      this.game.pause();
      this._block('context', true);
      bus.emit('context:lost');
      this.ui.dialog({ title: 'Affichage interrompu', text: 'iOS a libéré la mémoire graphique. Rétablissement en cours…' });
      this._watchContextLoss();
    });
    // Three réinitialise son état dans son propre écouteur, enregistré avant celui-ci.
    this._on(canvas, 'webglcontextrestored', () => setTimeout(() => this._recover(), 0));
  }

  /** Sans restauration après 5 s de premier plan, on propose un rechargement. */
  _watchContextLoss() {
    clearTimeout(this._lostTimer);
    this._lostTimer = setTimeout(() => {
      if (document.visibilityState !== 'hidden' && this._gl().isContextLost()) this._offerReload();
    }, 5000);
  }

  async _recover() {
    clearTimeout(this._lostTimer);
    if (this._gl().isContextLost()) { this._watchContextLoss(); return; }
    try {
      this.ctx.bus.emit('context:restored');
      await this.ctx.systems.terrain?.painting;        // sinon le relief reparaît noir pendant quelques images
      this.game.resize();
      this.game.render();
      if (this._gl().isContextLost()) throw new Error('contexte perdu de nouveau');
    } catch { this._offerReload(); return; }
    this.ui.closeDialog();
    this._block('context', false);
  }

  _offerReload() {
    this.ui.dialog({
      title: 'Affichage interrompu',
      text: 'La carte graphique n’a pas répondu. Recharge le jeu pour continuer ; tes réglages et ta progression sont conservés.',
      actions: [{ label: 'Recharger le jeu', run: () => this._reload() }],
    });
  }

  _saveSettings() {
    // Les réglages forcés par l'URL (tests) ne doivent pas être enregistrés.
    const d = this.game.debug;
    if (!d.quality && !d.assist && d.hud !== false) this.ctx.settings.save();
  }
  _reload() { this._saveSettings(); location.reload(); }

  // ---- veille et plein écran -------------------------------------------------------------------

  async _wake() {
    if (this._sentinel || this._wakePending || this.ctx.state !== 'flying' || document.visibilityState === 'hidden') return;
    this._wakePending = true;
    try {
      const s = await navigator.wakeLock?.request('screen');
      if (s) {
        this._sentinel = s;
        s.addEventListener('release', () => { if (this._sentinel === s) this._sentinel = null; });
      }
    } catch { /* refusé (économie d'énergie, iframe) */ }
    this._wakePending = false;
    if (this.ctx.state !== 'flying') this._sleep();
  }
  _sleep() { const s = this._sentinel; this._sentinel = null; s?.release().catch(() => {}); }

  async _enterFullscreen() {
    if (!document.fullscreenEnabled || document.fullscreenElement) return;
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch { /* refusé ou non pris en charge */ }
  }

  /** À appeler depuis un appui du joueur. */
  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else this._enterFullscreen();
  }

  // ---- installation et mise à jour ----------------------------------------------------------------

  /** Aide à l'installation. Android/Chrome : invite native ; iOS : étapes illustrées. */
  showInstallHelp() {
    if (this._prompt) {
      const p = this._prompt;
      this._prompt = null;
      p.prompt().catch(() => {});
      return;
    }
    let intro = 'Tu joueras en plein écran, sans les barres de Safari, et même sans connexion. Au premier lancement depuis l’icône, reste connecté le temps du téléchargement.';
    if (this.status.standalone) intro = 'Le jeu est déjà installé sur cet appareil. Voici comment l’ajouter sur un autre iPhone :';
    else if (embedded) intro = 'Ouvre d’abord le jeu dans son propre onglet Safari (pas à l’intérieur d’une autre page), puis :';
    this.ui.installHelp({ intro, onClose: () => this._dismissHint() });
  }

  _dismissHint() { store.set(HINT_KEY, '1'); this._hintDone = true; this._refreshChip(); }

  applyUpdate() { this._offline.applyUpdate(() => this._saveSettings()); }

  /** Un seul bandeau à la fois, uniquement au menu. Priorité : mise à jour, prêt hors connexion, installation. */
  _refreshChip() {
    const st = this.status;
    let kind = '';
    if (this._loaded && this.ctx.state === 'menu') {
      if (st.updateAvailable && !this._updateDismissed) kind = 'update';
      else if (this._readyToTell) kind = 'ready';
      else if (this._hintReady && isIOS && !st.standalone && !embedded && !this._hintDone && !store.get(HINT_KEY)) kind = 'install';
    }
    if (kind === this._chipKind) return;
    this._chipKind = kind;
    if (kind === 'update') {
      this.ui.showChip({ text: 'Nouvelle version disponible', action: { label: 'Mettre à jour', run: () => this.applyUpdate() }, onClose: () => { this._updateDismissed = true; this._refreshChip(); } });
    } else if (kind === 'ready') {
      this.ui.showChip({ text: 'Prêt hors connexion' });
      setTimeout(() => { this._readyToTell = false; this._refreshChip(); }, 4500);
    } else if (kind === 'install') {
      this.ui.showChip({ text: 'Joue en plein écran, même hors connexion', action: { label: 'Installer', run: () => this.showInstallHelp() }, onClose: () => this._dismissHint() });
    } else this.ui.hideChip();
  }

  dispose() {
    for (const off of this._offs) off();
    this._offs.length = 0;
    for (const t of [this._vp1, this._vp2, this._vp3, this._lostTimer]) clearTimeout(t);
    this._sleep();
  }
}
