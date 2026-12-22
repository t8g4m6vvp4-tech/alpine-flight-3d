/**
 * Missions et défis. Point d'entrée unique pour l'interface :
 *   list, categories, prepare(id, aircraftId) → options de ctx.game.start(), begin(), abort(),
 *   getRecords(id), bestMedal(id), clearRecords().
 * Les règles vivent dans modes/ ; ce système tient l'état public ctx.mission, les événements du bus et les records.
 * Tout ce qui juge le joueur tourne en fixedUpdate : le résultat ne dépend pas du nombre d'images par seconde.
 */
import { CATEGORIES, MISSIONS } from './catalog.js';
import { Records, medalFor } from './records.js';
import { FigureDetector } from './FigureDetector.js';
import { BridgeWatch, FreeFlight } from './FreeFlight.js';
import { Bounds } from './Bounds.js';
import { Race } from './modes/Race.js';
import { LowLevel } from './modes/LowLevel.js';
import { Landing } from './modes/Landing.js';
import { Aerobatics } from './modes/Aerobatics.js';
import { CircuitLesson, TakeoffLesson } from './modes/School.js';
import { SPECS } from '../physics/aircraftSpecs.js';

const MODES = { race: Race, low: LowLevel, landing: Landing, aerobatics: Aerobatics, takeoff: TakeoffLesson, circuit: CircuitLesson };
const CRASH = { water: 'Avion abîmé en eau', tree: 'Collision avec un arbre', hardLanding: 'Atterrissage trop brutal', terrain: 'Collision avec le relief' };
const UPDATE_PERIOD = 0.2;                          // s : cadence maximale de mission:update

/** Vue d'une mission offerte à son mode de jeu. */
class Run {
  constructor(sys, def, M) {
    this.sys = sys; this.ctx = sys.ctx; this.def = def; this.M = M; this.over = false; this.dirty = true; this.wait = 0; this.targetStore = { x: 0, y: 0, z: 0, label: '' };
  }
  get field() { return this.sys.field; }
  get spec() { return this.ctx.aircraft.spec; }
  get state() { return this.ctx.aircraft.state; }
  get tips() { return this.ctx.settings.get('flightTips') !== false; }
  touch() { this.dirty = true; }
  objective(text) { if (this.M && this.M.objective !== text) { this.M.objective = text; this.dirty = true; } }
  target(x, y, z, label) { if (x === null) this.M.target = null; else { const t = (this.M.target = this.targetStore); t.x = x; t.y = y; t.z = z; t.label = label; } this.dirty = true; }
  countdown(n) { this.M.countdown = n > 0 ? n : null; this.ctx.bus.emit('mission:countdown', n); }
  toast(text, kind = 'info', duration = 2) { this.ctx.bus.emit('toast', { text, kind, duration }); }
  checkpoint(index, total, ok) { this.dirty = true; this.ctx.bus.emit('mission:checkpoint', { id: this.def.id, index, total, ok, time: this.M.time }); }
  complete(value, details) { this.sys._finish(this, value, details); }
  fail(reason) { this.sys._fail(this, reason); }
}

export class MissionSystem {
  constructor(ctx) {
    this.ctx = ctx; this.records = new Records(); this.categories = CATEGORIES; this.field = null; this.setups = new Map();
    this.defs = new Map(MISSIONS.map((d) => [d.id, d]));
    this.list = MISSIONS.map(({ id, category, title, description, aircraft, difficulty, medals, unit, icon }) => ({ id, category, title, description, aircraft, difficulty, medals, unit, icon }));
    this.run = null; this.mode = null; this.prev = { x: 0, y: 0, z: 0 }; this.hasPrev = false;
    this.detector = new FigureDetector((f) => this.mode?.figure?.(f));
    this.bridges = ctx.world ? new BridgeWatch(ctx.world.meta, (name) => this.mode?.bridge?.(name)) : null;
    this.bounds = ctx.world ? new Bounds(ctx) : null;
    const { bus } = ctx;
    this.offs = [
      bus.on('touchdown', (e) => { if (this._live()) this.mode.touchdown?.(e, ctx.aircraft.state); }),
      bus.on('stall', (on) => { if (this._live()) this.mode.stall?.(on); }),
      bus.on('crash', (e) => { if (this._live() && this.run.def) this.run.fail(CRASH[e?.reason] || 'Collision avec un obstacle'); }),
      bus.on('state', (s) => { if (s === 'menu') this.field?.clear(); }),
    ];
  }

  async init() {
    if (!this.ctx.scene || typeof document === 'undefined') return;
    const { GateField } = await import('./GateField.js');
    this.field = new GateField(this.ctx);
  }

  // ---- interface publique ----
  getRecords(id) { return this.records.get(id); }
  bestMedal(id) { const best = this.records.get(id)[0], def = this.defs.get(id); return best && def ? medalFor(def, best.value) : null; }
  clearRecords() { this.records.clear(); }

  /** Options complètes pour ctx.game.start(). L'avion demandé est remplacé s'il n'est pas autorisé. */
  prepare(id, aircraftId) {
    const def = this.defs.get(id);
    if (!def) throw new Error(`Mission inconnue : ${id}`);
    const plane = def.aircraft.includes(aircraftId) ? aircraftId : def.aircraft[0];
    return { missionId: id, aircraftId: plane, weather: def.weather, time: def.time, start: { ...this._setup(def, plane).start } };
  }

  /** Appelé par Game.start() une fois l'avion en place. missionId nul : vol libre. */
  begin(missionId, opts = {}) {
    const { ctx } = this, def = missionId ? this.defs.get(missionId) : null;
    this._clear();
    if (missionId && !def) { ctx.bus.emit('toast', { text: 'Mission inconnue', kind: 'warn', duration: 2 }); }
    if (def && ctx.game && (!opts.start || !def.aircraft.includes(ctx.aircraft.id))) { ctx.game.start({ ...opts, ...this.prepare(def.id, ctx.aircraft.id) }); return; }
    if (!def) { this.run = new Run(this, null, null); this.mode = new FreeFlight(this.run); return; }
    const M = ctx.mission = {
      id: def.id, title: def.title, category: def.category, unit: def.unit, medals: def.medals, objective: '', phase: 'ready',
      time: 0, score: 0, progress: { done: 0, total: 0 }, target: null, countdown: null,
    };
    this.run = new Run(this, def, M);
    this.mode = new MODES[def.mode](this.run, this._setup(def, ctx.aircraft.id));
    this.mode.start();
    ctx.bus.emit('mission:start', M);
  }

  abort() { this._clear(); }

  // ---- boucle ----
  fixedUpdate(h) {
    const { ctx, run, mode } = this, a = ctx.aircraft;
    if (!run || !a) return;
    const s = a.state, p = s.position, q = this.prev;
    if (this.hasPrev && !s.crashed) {
      if (!run.over) mode.step(h, s, q, p);
      if (!run.over && this.run === run) { this.detector.update(h, s); if (!run.over && mode.bridge) this.bridges?.step(h, q, p); }
    }
    q.x = p.x; q.y = p.y; q.z = p.z; this.hasPrev = true;
  }

  update(dt) {
    const { ctx, run } = this;
    this.field?.update(ctx.paused || !ctx.playing ? 0 : dt);
    if (run && !run.over && !ctx.paused) this.bounds?.update(dt, run);
    if (this.run !== run || !run || !run.def || run.over || ctx.paused) return;
    run.wait -= dt;
    if (run.dirty && run.wait <= 0) { run.dirty = false; run.wait = UPDATE_PERIOD; ctx.bus.emit('mission:update', ctx.mission); }
  }

  dispose() { for (const off of this.offs) off(); this.field?.dispose(); }

  // ---- interne ----
  _live() { return this.mode && this.run && !this.run.over && this.hasPrev; }
  _clear() { this.run = null; this.mode = null; this.hasPrev = false; this.ctx.mission = null; this.bounds?.reset(); this.detector.reset(); this.field?.clear(); }

  _setup(def, plane) {
    const key = `${def.id}/${plane}`;
    let s = this.setups.get(key);
    if (!s) this.setups.set(key, (s = def.setup(this.ctx.world, SPECS[plane])));
    return s;
  }

  _end(run, phase) { run.over = true; run.M.phase = phase; run.M.countdown = null; run.M.target = null; this.field?.finish(); }

  _finish(run, value, details) {
    if (run.over) return;
    const { def, M } = run, aircraftId = this.ctx.aircraft.id, medal = medalFor(def, value);
    if (def.unit === 'time') M.time = value; else M.score = value;
    this._end(run, 'complete');
    run.objective(medal ? 'Mission réussie' : 'Mission terminée');
    const isRecord = this.records.add(def, value, aircraftId);
    this.ctx.bus.emit('mission:complete', { id: def.id, value, unit: def.unit, medal, isRecord, details, reason: null });
  }

  _fail(run, reason) {
    if (run.over || !run.def) return;
    this._end(run, 'failed'); run.objective(reason);
    this.ctx.bus.emit('mission:fail', { id: run.def.id, value: null, unit: run.def.unit, medal: null, isRecord: false, details: [], reason });
  }
}
