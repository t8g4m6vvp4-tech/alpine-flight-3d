import { WEATHERS } from '../weather/presets.js';
import { SPECS } from '../physics/aircraftSpecs.js';
import { addStyle, h } from './dom.js';
import { CSS } from './styles.js';
import { Prefs } from './prefs.js';
import { Toasts } from './Toasts.js';
import { Tutorial } from './Tutorial.js';
import { airPlaces, airStart, runwayStart } from './nav.js';
import { home } from './screens/home.js';
import { freeFlight } from './screens/freeFlight.js';
import { missions } from './screens/missions.js';
import { records } from './screens/records.js';
import { settings } from './screens/settings.js';
import { pause } from './screens/pause.js';
import { crash, results } from './screens/outcome.js';

const SCREENS = { home, freeFlight, missions, records, settings, pause, crash, results };
const CRASH_DELAY = 1.7, RESULT_DELAY = 1.1;

/**
 * Menus : pile d'écrans au-dessus de la vue 3D. ctx.systems.menu : .show(nom, params), .back(), .current, .prefs.
 * Un écran est une fonction (menu, params) → { el, leave?, back? } ; il est reconstruit à chaque ouverture.
 */
export class Menu {
  constructor(ctx) {
    this.ctx = ctx; this.game = ctx.game;
    this.prefs = new Prefs(); this.stack = [];
    this.places = airPlaces(ctx.world.meta);
    this.pending = null;                       // { t, name, data } : accident ou résultat à afficher
  }

  init() {
    const { ctx } = this, { bus } = ctx;
    addStyle('af-ui-css', CSS);
    this.root = h('div.af-ui'); ctx.uiRoot.append(this.root);
    this.toasts = new Toasts(ctx);
    this.tutorial = new Tutorial(this);
    bus.on('state', (s) => this._state(s));
    bus.on('spawn', () => { this.pending = null; });
    bus.on('crash', (e) => { this.pending = { t: CRASH_DELAY, name: 'crash', data: { reason: e?.reason } }; });
    bus.on('mission:complete', (e) => this._outcome({ ...e, success: true }));
    bus.on('mission:fail', (e) => this._outcome({ ...e, success: false }));
    addEventListener('keydown', (e) => {
      if (this.ctx.systems.input?.editing || document.querySelector('.af-modal.on')) return;
      if (e.key === 'Escape' || (e.code === 'KeyP' && this.current === 'pause')) { if (this.stack.length && !e.repeat) { e.preventDefault(); this.back(); } }
    });
  }

  get current() { return this.stack[this.stack.length - 1]?.name || null; }

  // ---- navigation ----
  show(name, params) {
    const top = this.stack[this.stack.length - 1];
    if (top) this._hide(top);
    this._open(name, params);
  }
  _open(name, params) {
    const s = { name, params, ...SCREENS[name](this, params) };
    this.stack.push(s);
    s.el.classList.add('scr'); this.root.append(s.el);
    void s.el.offsetWidth;                     // départ de la transition
    s.el.classList.add('on');
  }
  _hide(s) { s.leave?.(); s.el.remove(); }
  back() {
    const top = this.stack[this.stack.length - 1];
    if (!top || top.back?.()) return;          // l'écran a consommé le retour
    if (this.stack.length === 1) return;
    this._hide(this.stack.pop());
    const { name, params } = this.stack.pop();
    this._open(name, params);
  }
  clear() { const top = this.stack[this.stack.length - 1]; if (top) this._hide(top); this.stack.length = 0; }
  /** Repart d'une pile vide (« reset » est réservé par Game à chaque départ). */
  replace(name, params) { this.clear(); this.show(name, params); }

  _state(s) {
    if (s === 'flying') { this.clear(); this.tutorial.maybeStart(); return; }
    if (s === 'menu') { this.tutorial.stop(); this.preview(); this.replace('home'); return; }
    if (s !== 'paused') return;
    if (this.pending) { this._flush(); return; }
    if (this.current === 'crash' || this.current === 'results' || this.ctx.systems.minimap?.isOpen) return;
    this.replace('pause');
  }

  // ---- fin de vol ----
  _outcome(data) {
    if (this.pending?.name === 'crash' || this.current === 'crash') return;
    this.pending = { t: RESULT_DELAY, name: 'results', data };
  }
  _flush() {
    const { name, data } = this.pending; this.pending = null;
    if (this.ctx.systems.minimap?.isOpen) { this.ctx.systems.minimap.full.resumeOnClose = false; this.ctx.systems.minimap.close(); }
    if (name === 'results') this.ctx.paused = true;       // l'accident, lui, continue de fumer derrière la fiche
    this.replace(name, data);
    this.game.setState('results');
  }
  update(dt) {
    this.toasts.update(dt); this.tutorial.update(dt);
    if (this.pending && (this.pending.t -= dt) <= 0) this._flush();
  }

  // ---- parties ----
  /** Applique météo et heure choisies à la vue du menu. */
  preview() {
    const { ctx } = this, d = this.game.debug;
    if (d.auto) return;
    ctx.env.timeOfDay = ctx.settings.get('lastTime');
    if (ctx.env.weatherId !== this.weather) ctx.systems.weather?.setWeather?.(this.weather, false);
  }
  get aircraft() { const id = this.ctx.settings.get('lastAircraft'); return SPECS[id] ? id : 'trainer'; }
  get weather() { const id = this.ctx.settings.get('lastWeather'); return WEATHERS.some((w) => w.id === id) ? id : 'clear'; }
  get airport() { const l = this.ctx.world.meta.airports; return l.find((a) => a.id === this.prefs.get('airportId')) || l[0]; }
  get place() { return this.places.find((p) => p.id === this.prefs.get('placeId')) || this.places[0]; }

  flyFree() {
    const { ctx } = this, s = ctx.settings;
    const start = this.prefs.get('startKind') === 'air' ? airStart(ctx.world, this.place) : runwayStart(this.airport);
    ctx.systems.hud?.guidance.select(null);
    this.game.start({ aircraftId: this.aircraft, weather: this.weather, time: s.get('lastTime'), flightMode: s.get('flightMode'), missionId: null, start });
  }
  flyMission(id, aircraftId) {
    const o = this.ctx.systems.missions?.prepare?.(id, aircraftId);
    if (!o) { this.ctx.bus.emit('toast', { text: 'Cette mission ne peut pas démarrer', kind: 'warn' }); return; }
    this.ctx.systems.hud?.guidance.select(null);
    this.game.start({ missionId: id, aircraftId, ...o });
  }
  /** Repart en vol au-dessus du lieu de l'accident, météo et heure inchangées. */
  flyAgain() {
    const { ctx } = this, a = ctx.aircraft, p = a.state.position, last = this.game.lastStart || {};
    const start = airStart(ctx.world, { x: p.x, z: p.z, heading: a.state.heading, floor: p.y + 500 });
    this.game.start({ ...last, aircraftId: a.id, missionId: null, time: ctx.env.timeOfDay, weather: ctx.env.weatherId, start });
  }
}
