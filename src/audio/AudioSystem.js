import { Vector3 } from 'three';
import { Mixer } from './Mixer.js';
import { buildBank } from './bank.js';
import { PROFILES } from './profiles.js';
import { SourceTracker, SOUND_SPEED } from './SourceTracker.js';
import { EngineVoice } from './EngineVoice.js';
import { AeroVoice } from './AeroVoice.js';
import { SystemsVoice } from './SystemsVoice.js';
import { Ambience } from './Ambience.js';
import { Alerts, lowFlight } from './Alerts.js';
import { Shots } from './Shots.js';
import { sat, clamp } from './graph.js';

const STEP = 1 / 30;                                  // cadence des paramètres
const fwd = new Vector3(), right = new Vector3(), camV = new Vector3(), rel = new Vector3();
const UI = { bus: 'ui' };
const WORLD_LEVEL = { flying: 1, paused: 0.08, menu: 0.55, results: 0.3, loading: 0 };

/**
 * Système sonore : boucles et sons synthétisés au chargement, pilotés par l'état de l'avion.
 * API : unlock(), play(nom, gain?, vitesse?, options?), alerts (état des alertes sonores).
 */
export class AudioSystem {
  /** options.audioContext : contexte hors ligne (tests et rendus WAV). */
  constructor(ctx, options = {}) {
    this.ctx = ctx; this.options = options; this.ready = false;
    this.tracker = new SourceTracker();
    this.clock = 0; this.acc = 0; this.state = 'loading';
    this.voice = null; this.old = null; this.oldT = 0;
    this.camPrev = new Vector3(); this.camHas = false;
    this.cutT = 0; this.mode = ''; this.wasAttached = true; this.wasAudible = true; this.lastBoom = -10; this.lastUi = 0;
    this.ab = 0; this.fire = 0; this.crank = 0;
    this.pending = Array.from({ length: 6 }, () => ({ t: -1, d: 0, pan: 0 }));   // éclairs dont le tonnerre est en route
    // trame sonore : tout ce que les voix ont besoin de connaître, réécrite en place
    this.f = {
      attached: true, cockpit: false, cut: false, audible: true, distance: 15, delay: 0, doppler: 1, front: 0, pan: 0, gain: 1, air: 18000, mach: 0,
      rpm: 0, load: 0, ab: 0, fire: 0, lit: false, speed: 0, ias: 0, vne: 100, vs: 0, nz: 1, alpha: 0, beta: 0, turb: 0, gear: 0, gearNoise: 1, loud: 0,
      x: 0, y: 0, z: 0,
    };
    this.listener = { x: 0, y: 0, z: 0 };
  }
  get alerts() { return this.alertVoice?.state; }

  async init(onProgress) {
    const { ctx } = this;
    this.mixer = new Mixer(ctx.settings, this.options.audioContext);
    const { ac } = this.mixer;
    this.bank = this.options.bank || await buildBank(ac, onProgress);
    this.shots = new Shots(ac, this.bank, this.mixer);
    this.shots.enabled = () => this.mixer.live && !this.mixer.silent;
    this.aero = new AeroVoice(ac, this.bank, this.mixer.ambient);
    this.systems = new SystemsVoice(ac, this.bank, this.mixer.engine, this.shots);
    this.ambience = new Ambience(ac, this.bank, this.mixer.ambient, this.shots);
    this.alertVoice = new Alerts(ac, this.bank, this.mixer.alerts);
    this._listen();
    this._state(ctx.state || 'menu');
    this.ready = true;
  }

  play(name, gain, rate, opts) { return this.ready && this.shots.play(name, gain, rate, opts); }
  /** Déverrouille la sortie ; à appeler dans un geste (également automatique au premier toucher). */
  unlock() { return this.mixer ? this.mixer.unlock() : Promise.resolve(); }

  _listen() {
    const { bus } = this.ctx, on = (n, fn) => this.off.push(bus.on(n, fn));
    this.off = [];
    on('state', (s) => this._state(s));
    on('spawn', () => this._spawn());
    on('touchdown', (e) => this._touchdown(e || {}));
    on('crash', (e) => this._crash(e || {}));
    on('sonicBoom', () => { if (this.f.attached) this._boom(this.f.cockpit ? 0.2 : 0.6, this.f.cockpit ? 260 : 3000); });
    on('lightning', (e) => this._lightning(e || {}));
    const ui = (name, sound, g = 0.5, r = 1) => on(name, () => this._ui(sound, g, r));
    on('mission:start', () => this._ui('start', 0.5));
    on('mission:checkpoint', () => this._ui('checkpoint', 0.6));
    on('mission:complete', () => this._ui('success', 0.75));
    on('mission:fail', () => this._ui('fail', 0.6));
    this.count = null;
    const tick = (e) => {
      const v = typeof e === 'number' ? e : e?.countdown;
      if (typeof v !== 'number') { this.count = null; return; }
      const n = Math.ceil(v);
      if (n === this.count || n > 10) return;
      const had = this.count !== null; this.count = n;
      if (n > 0) this._ui('count', 0.5); else if (had) this._ui('go', 0.55);
    };
    on('mission:countdown', tick); on('mission:update', tick);
    on('toast', (e) => { if (e?.kind === 'warn') this._ui('warn', 0.28); });
    for (const n of ['ui:click', 'ui:select', 'ui:toggle', 'ui:open', 'ui:tab', 'ui:change', 'ui:confirm', 'ui:start']) ui(n, 'uiClick');
    for (const n of ['ui:back', 'ui:close', 'ui:cancel']) ui(n, 'uiBack');
    ui('ui:error', 'warn', 0.35);
    // Tout bouton du DOM fait un clic, même s'il n'émet aucun événement ui:*
    this._dom = (e) => {
      const b = e.target?.closest?.('button,[role=button],[role=tab],[role=switch],input[type=checkbox],select');
      if (b && !b.disabled && performance.now() - this.lastUi > 80) this._ui(/back|close|retour|fermer/i.test(`${b.className} ${b.getAttribute('aria-label') || ''}`) ? 'uiBack' : 'uiClick', 0.45);
    };
    this.ctx.uiRoot?.addEventListener?.('click', this._dom);
  }
  _ui(name, gain, rate = 1) {
    this.lastUi = globalThis.performance ? performance.now() : 0;
    this.shots.play(name, gain, rate, UI);
  }
  _state(s) {
    this.state = s;
    this.mixer.worldP.set(WORLD_LEVEL[s] ?? 1, s === 'flying' ? 0.12 : 0.18);
    if (s === 'menu') this._dropVoice();
    else if (s !== 'flying') this.alertVoice.silence();
  }

  // ---------- avion ----------
  _dropVoice() {
    this._freeOld();
    if (this.voice) { this.voice.fadeOut(); this.old = this.voice; this.oldT = 0.4; this.voice = null; }
    this.aero.mute(); this.systems.mute(); this.alertVoice.silence();
  }
  _freeOld() { this.old?.dispose(); this.old = null; }
  _spawn() {
    const a = this.ctx.aircraft;
    if (!a) return;
    if (this.voice?.spec.id !== a.id) {
      this._dropVoice();
      this.profile = PROFILES[a.id] || PROFILES.trainer;
      this.voice = new EngineVoice(this.mixer.ac, this.bank, this.profile, a.spec, this.mixer.engine);
    }
    this.tracker.clear(); this.camHas = false; this.clock = 0; this.acc = STEP; this.cutT = 0.06;
    this.ab = a.state.afterburner; this.crank = 0; this.f.lit = a.state.engineOn && !a.state.crashed; this.fire = this.f.lit ? 1 : 0; this.wasAudible = true; this.lastBoom = -10;
    for (const p of this.pending) p.t = -1;
    this.systems.reset(a.state); this.alertVoice.silence();
  }

  // ---------- événements du monde ----------
  _boom(gain, lp) {
    if (this.clock - this.lastBoom < 1) return;
    this.lastBoom = this.clock;
    this.shots.play('boom', gain, 1, { bus: 'engine', lp });
  }
  /** Écoute d'un point du monde : gain, retard et absorption selon la distance. */
  _worldShot(name, pos, gain, rate, ref = 30) {
    const f = this.f, c = this.ctx.camera.position;
    const d = pos ? Math.hypot(pos.x - c.x, pos.y - c.y, pos.z - c.z) : f.distance;
    const near = f.cockpit || f.attached;
    this.shots.play(name, gain * (near ? 1 : Math.min(1, Math.pow(ref / Math.max(ref, d), 0.8))), rate, {
      bus: 'engine', lp: f.cockpit ? 1800 : clamp(16000 / (1 + d / 260), 300, 16000), delay: near ? 0 : Math.min(8, d / SOUND_SPEED),
    });
  }
  _touchdown(e) {
    const vz = Math.abs(e.verticalSpeed || 0.5), v = e.speed ?? this.f.speed;
    const hard = /asphalt|rock|gravel/.test(this.ctx.world.surfaceAt?.(e.position?.x ?? this.listener.x, e.position?.z ?? this.listener.z) || 'asphalt');
    if (hard && v > 9) this._worldShot(Math.random() < 0.5 ? 'chirp0' : 'chirp1', e.position, clamp(0.12 + v / 160 + vz * 0.06, 0, 0.6), clamp(0.8 + v / 260, 0.8, 1.15));
    this._worldShot('thump', e.position, clamp(0.1 + vz * 0.2, 0, 0.95), clamp(1.15 - vz * 0.06, 0.75, 1.15));
  }
  _crash(e) {
    const wet = /eau|water|lac|amerri/i.test(`${e.reason || ''}`);
    this._worldShot(wet ? 'splash' : 'crash', e.position, 1, 1, 80);
    if (wet) this._worldShot('thump', e.position, 0.8, 0.8, 80);
  }
  _lightning(e) {
    const c = this.ctx.camera.position, p = e.position;
    const d = p ? Math.hypot(p.x - c.x, (p.y || c.y) - c.y, p.z - c.z) : e.distance ?? 3000;
    if (d > 16000) return;
    let slot = this.pending[0];
    for (const q of this.pending) { if (q.t < 0) { slot = q; break; } if (q.t > slot.t) slot = q; }
    let pan = 0;
    if (p) { right.set(1, 0, 0).applyQuaternion(this.ctx.camera.quaternion); pan = ((p.x - c.x) * right.x + (p.z - c.z) * right.z) / Math.max(d, 1); }
    slot.t = d / SOUND_SPEED; slot.d = d; slot.pan = pan * 0.6;
  }
  _thunder(dt) {
    for (const p of this.pending) {
      if (p.t < 0 || (p.t -= dt) > 0) continue;
      p.t = -1;
      const near = p.d < 2200, g = Math.min(1, Math.pow(900 / Math.max(900, p.d), 0.62)) * (this.f.cockpit ? 1.4 : 1.9);
      this.shots.play(near ? 'thunderNear' : 'thunderFar', g, 0.9 + Math.random() * 0.2, { lp: (near ? 7000 : 1500) * Math.min(1, 2000 / Math.max(600, p.d)) * (this.f.cockpit ? 0.35 : 1), pan: p.pan });
    }
  }

  // ---------- boucle ----------
  update(dt) {
    if (!this.ready) return;
    const { ctx } = this;
    this.acc += dt;
    if (this.acc < STEP - 1e-4) return;
    const h = Math.min(this.acc, 0.2); this.acc = 0;
    if (this.old && (this.oldT -= h) <= 0) this._freeOld();
    const paused = ctx.paused, a = ctx.aircraft && this.voice ? ctx.aircraft : null;
    if (paused) return;                                                  // le bus « monde » est déjà abaissé
    this.clock += h;
    this._frame(h, a);
    if (!this.mixer.live) return;                                        // contexte arrêté : seul l'historique avance
    const f = this.f, cam = ctx.camera.position;
    this.ambience.update(h, f, ctx.env, cam, ctx.world);
    this._thunder(h);
    if (!a) return;
    this.voice.update(f);
    this.aero.update(f, a.state, this.profile);
    this.systems.update(h, f, a.state, this.profile, ctx.world);
    this.alertVoice.update(h, f, a.state, a.spec, this.profile, ctx.controls, ctx.world, lowFlight(ctx));
  }

  /** Construit la trame sonore : point d'écoute, propagation, état moteur entendu. */
  _frame(h, a) {
    const { ctx, f, listener: L } = this, cam = ctx.camera.position;
    L.x = cam.x; L.y = cam.y; L.z = cam.z;
    camV.set(0, 0, 0);
    let jump = !this.camHas;
    if (this.camHas) {
      camV.subVectors(cam, this.camPrev).divideScalar(h);
      if (camV.length() > 900) { jump = true; camV.set(0, 0, 0); }
    }
    this.camPrev.copy(cam); this.camHas = true;
    if (!a) { f.attached = false; f.cockpit = false; f.speed = 0; f.loud = 0; f.audible = false; f.rpm = 0; return; }

    const s = a.state, mode = ctx.cam?.mode || 'chase', p = a.render?.position || s.position, q = a.render?.quaternion || s.quaternion;
    fwd.set(0, 0, -1).applyQuaternion(q);
    // allumage : le démarreur entraîne d'abord le moteur, puis la combustion s'établit progressivement
    const jet = this.profile.kind === 'jet';
    if (!s.engineOn || s.crashed) { f.lit = false; this.crank = 0; }
    else if (!f.lit) { this.crank += h; f.lit = this.crank > (jet ? 1.4 : 0.85) && s.rpm > (jet ? 0.12 : 0.09); }
    this.fire += ((f.lit ? 1 : 0) - this.fire) * Math.min(1, h * (jet ? 2.5 : 9));
    if (this.fire < 0.002) this.fire = 0;
    this.tracker.push(this.clock, p, fwd, s.velocity, s.rpm, s.throttle, s.afterburner, this.fire);

    // Caméra solidaire de l'avion (cockpit, poursuite, orbite lointaine) ou observateur extérieur ?
    const speed = Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z);
    const slip = Math.hypot(camV.x - s.velocity.x, camV.y - s.velocity.y, camV.z - s.velocity.z);
    if (mode === 'cockpit' || mode === 'chase') f.attached = true;
    else if (!jump) f.attached = slip < Math.max(6, speed * (this.wasAttached ? 0.5 : 0.3));
    else f.attached = mode !== 'flyby';
    f.cockpit = mode === 'cockpit';

    if (f.attached) {
      rel.set(cam.x - p.x, cam.y - p.y, cam.z - p.z);
      const d = Math.max(0.5, rel.length());
      f.audible = true; f.distance = d; f.delay = 0; f.doppler = 1; f.front = f.cockpit ? 0 : rel.dot(fwd) / d; f.mach = s.mach;
      f.rpm = s.rpm; f.load = s.throttle; f.ab = s.afterburner; f.fire = this.fire; f.x = p.x; f.y = p.y; f.z = p.z;
    } else this.tracker.solve(this.clock, L, camV, f);

    // allumage de la postcombustion, à l'instant où il est ENTENDU
    if (f.audible) {
      if (f.ab > 0.06 && this.ab <= 0.06 && !jump) this.shots.play('abLight', f.cockpit ? 0.6 : Math.min(1, 0.95 * f.gain), 1, { bus: 'engine', lp: f.cockpit ? 500 : Math.min(9000, f.air) });
      this.ab = f.ab;
    }

    // le cône de Mach vient de balayer l'observateur
    if (!f.attached && f.audible && !this.wasAudible && !this.wasAttached) this._boom(clamp(Math.pow(260 / Math.max(260, f.distance), 0.7), 0.12, 1), clamp(12000 / (1 + f.distance / 500), 500, 12000));
    const cut = jump || mode !== this.mode || f.attached !== this.wasAttached;
    this.wasAudible = f.audible || f.attached; this.wasAttached = f.attached;
    if (cut) this.cutT = 0.07;
    this.mode = mode;
    f.cut = this.cutT > 0;                                               // bref fondu pendant un changement de plan
    this.cutT -= h;

    const ref = this.profile.ref;
    f.gain = f.audible && !f.cut ? Math.min(1.25, Math.pow(ref / Math.max(ref * 0.7, f.distance), 0.68)) : 0;
    f.air = clamp(19000 / (1 + Math.max(0, f.distance - 20) / 240), 260, 18000);
    right.set(1, 0, 0).applyQuaternion(ctx.camera.quaternion);
    f.pan = clamp((right.x * (f.x - L.x) + right.y * (f.y - L.y) + right.z * (f.z - L.z)) / Math.max(f.distance, 4), -1, 1) * 0.7;
    f.speed = s.airspeed; f.ias = s.ias; f.vne = a.spec.vne; f.vs = s.verticalSpeed;
    f.nz = s.gForce; f.alpha = s.alpha; f.beta = s.beta; f.turb = sat(s.turbulence);
    f.gear = s.gear; f.gearNoise = a.spec.retractable ? 1 : 0.25;
    f.loud = f.rpm * f.gain;
    if (s.crashed) { f.ias = 0; f.speed = 0; f.rpm = 0; f.ab = 0; f.turb = 0; }
  }

  dispose() {
    for (const o of this.off || []) o();
    this.ctx.uiRoot?.removeEventListener?.('click', this._dom);
    this._freeOld(); this.voice?.dispose(); this.mixer?.dispose(); this.ready = false;
  }
}
