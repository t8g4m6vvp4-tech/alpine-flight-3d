import { Vector3 } from 'three';
import { ChaseView } from './ChaseView.js';
import { CockpitView } from './CockpitView.js';
import { CrashView, FarView } from './OrbitViews.js';
import { DemoReel } from './DemoReel.js';
import { Fade } from './Fade.js';
import { FlybyView } from './FlybyView.js';
import { FreeLook } from './FreeLook.js';
import { Shake } from './Shake.js';
import { Showcase } from './Showcase.js';
import { surfaceY } from './Clearance.js';
import { DEG, Pose, clamp, ease, mix, smooth } from './math.js';

export const MODES = ['chase', 'cockpit', 'far', 'flyby'];
const NEAR_COCKPIT = 0.1, BLEND = 0.85;
const _v = new Vector3();

/**
 * CAMÉRA (ctx.cam)
 *   mode                 'chase' | 'cockpit' | 'far' | 'flyby'
 *   setMode(m), cycle()  changement de vue, fondu de trajectoire ; émet 'camera'(mode)
 *   shake(a)             secousse ponctuelle 0..1 (cumulable)
 *   reset()              coupe franche derrière l'avion (appelé au départ)
 *   showcase(id|null, { x, y, distance })   au menu : avion présenté sur le parking de Valmont ; x, y = position
 *                        à l'écran (-1..1, y vers le haut) pour laisser la place aux panneaux ; null = fin
 *   cuts                 compteur de coupes franches (historique temporel, son…)
 * Regard : input:look / input:lookEnd / input:zoom ; fonctionne aussi pendant la présentation d'un avion.
 */
export class CameraRig {
  constructor(ctx) {
    this.ctx = ctx; this.mode = 'chase'; this.cuts = 0; this.wanted = null;
    this.look = new FreeLook(); this.vib = new Shake(); this.fade = new Fade(ctx.uiRoot);
    this.views = { chase: new ChaseView(ctx), cockpit: new CockpitView(ctx), far: new FarView(ctx), flyby: new FlybyView(ctx) };
    this.crash = new CrashView(ctx); this.crashed = false;
    this.reel = new DemoReel(ctx); this.stage = new Showcase(ctx); this.stageZoom = 0;
    this.now = new Pose(); this.from = new Pose(); this.fromOff = new Vector3(); this.blend = 1; this.blendTime = BLEND; this.fromCockpit = false;
    this.inside = false; this.blur = 0; this.off = [];
    const on = (n, f) => this.off.push(ctx.bus.on(n, f));
    on('cam:cycle', () => this.cycle());
    on('input:look', (e) => this.look.drag(e));
    on('input:lookEnd', () => this.look.release());
    on('input:zoom', (d) => this._zoom(d));
    on('touchdown', (e) => { if (e) this.shake(clamp((Math.abs(e.verticalSpeed || 0) - 0.3) * 0.16, 0.06, 0.7)); });
    on('crash', (e) => this._crash(e));
    on('sonicBoom', () => this.shake(0.4));
    on('state', (s) => { if (s !== 'flying') this.look.release(); if (s === 'menu') this._toMenu(); });
  }
  init() {}

  shake(a) { this.vib.add(a); }

  cycle() {
    if (!this.ctx.aircraft || this.crashed) return;
    this.setMode(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]);
  }

  setMode(m) {
    if (!this.views[m]) return;
    if (this.crashed) { this.wanted = m; return; }
    if (m === this.mode) return;
    const prev = this.mode, live = this.ctx.aircraft && !this.reelOn;
    this.mode = m;
    if (live) {
      this.look.clear(); if (m !== 'chase') this.views[m].snap();       // la poursuite est entretenue en permanence
      const a = this.ctx.aircraft;
      // un point de vue fixe se prend par une coupe ; les autres vues se rejoignent en mouvement
      if (m === 'flyby' || (prev === 'flyby' && this.now.p.distanceTo(a.render.position) > 260)) this._cut();
      else this._from(prev === 'cockpit', m === 'cockpit' ? 0.65 : BLEND);
    }
    this.ctx.bus.emit('camera', m);
  }

  _cut() { this.blend = 1; this.fromCockpit = false; this.cuts++; }
  _from(cockpit, time) {
    this.from.copy(this.now); this.fromOff.subVectors(this.now.p, this.ctx.aircraft.render.position);
    this.blend = 0; this.blendTime = time; this.fromCockpit = cockpit;
  }

  reset() {
    this.stage.hide();
    if (this.wanted) { const m = this.wanted; this.wanted = null; if (m !== this.mode) { this.mode = m; this.ctx.bus.emit('camera', m); } }
    this.crashed = false; this.reelOn = false; this.look.clear(); this.vib.clear(); this.blur = 0;
    this._cut(); this.fade.from(0.35);
    if (this.ctx.aircraft) { this.views.chase.snap(); if (this.mode !== 'chase') this.views[this.mode].snap(); }
  }

  _crash(e) {
    const a = this.ctx.aircraft; if (!a || this.crashed) return;
    this.shake(clamp(0.45 + (e?.speed || 40) / 160, 0.5, 1));
    if (this.mode === 'cockpit') { this.wanted = 'cockpit'; this.mode = 'chase'; this.ctx.bus.emit('camera', 'chase'); }
    this.crashed = true; this.look.clear();
    this.crash.start(this.now, a); this._from(false, 1.1);
  }

  _toMenu() { this.crashed = false; if (this.wanted) { this.mode = this.wanted; this.wanted = null; } this.look.clear(); this.vib.clear(); this._inside(false); }

  _zoom(d) {
    if (!(Math.abs(d) < 3)) return;
    if (!this.ctx.aircraft) { this.stageZoom = clamp(this.stageZoom + d, -0.3, 0.7); return; }
    if (this.mode === 'cockpit' && !this.crashed) { const c = this.views.cockpit; c.zoomLn = clamp(c.zoomLn + d, -0.12, 1); return; }
    const s = this.ctx.settings;
    s.set('cameraZoom', Math.round(clamp((s.get('cameraZoom') || 1) * Math.exp(d), 0.5, 2.2) * 1e4) / 1e4);
  }

  showcase(id, o) {
    if (!id) { if (this.stage.id) { this.stage.hide(); this.stageZoom = 0; this.look.clear(); this.reel.t = this.reel.shot ? this.reel.shot.time : 0; this._cut(); this.fade.from(0.5); } return; }
    if (this.ctx.aircraft) return;
    if (this.stage.show(id, o)) { this.look.clear(); this._cut(); this.fade.from(0.5); }
  }

  /** Masque la tête du pilote et la verrière lorsque l'œil est dans l'habitacle. */
  _inside(on) {
    const v = this.ctx.aircraft?.visual || this.insideVisual;
    if (on === this.inside && v === this.insideVisual) return;
    if (this.insideVisual && this.insideVisual !== v) this.insideVisual.setCockpitView?.(false);
    this.inside = on; this.insideVisual = v; v?.setCockpitView?.(on);
  }

  update(dt) {
    const { ctx, now } = this, a = ctx.aircraft;
    if (!a) { this._menu(dt); return; }
    const run = ctx.paused ? 0 : dt, s = a.state, view = this.crashed ? this.crash : this.views[this.mode];
    if (this.crashed) this.look.update(dt, Infinity, -0.2, 1.1);
    else if (this.mode === 'cockpit') this.look.update(dt, 2.3, -0.85, 1.25);
    else this.look.update(dt, Infinity, -1.35, 1.25);

    // le bras de poursuite reste entretenu dans toutes les vues : y revenir ne provoque aucun sursaut
    if (!this.crashed) this.views.chase.step(run, a);
    if (view !== this.views.chase) view.step(run, a);
    view.pose(now, dt, a, this.look);
    if (this.mode === 'flyby' && !this.crashed && view.cut) { view.cut = false; this._cut(); }

    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / this.blendTime);
      const t = this.blend, u = t * t * t * (t * (t * 6 - 15) + 10);
      _v.subVectors(now.p, a.render.position).lerp(this.fromOff, 1 - u); now.p.copy(a.render.position).add(_v);
      now.q.slerp(this.from.q, 1 - u); now.fov = mix(this.from.fov, now.fov, u);
    }
    const cockpit = this.mode === 'cockpit' && !this.crashed, eye = cockpit ? this.blend > 0.86 : this.fromCockpit && this.blend < 0.14;
    this._inside(eye);

    const flow = s.airspeed / Math.max(s.agl, 6);
    if (run > 0) this.vib.drive(run, s, flow, ctx.world);
    const shake = ctx.settings.get('cameraShake') ?? 1, fixed = this.mode === 'flyby' && !this.crashed;
    this.vib.apply(now, run, shake * (fixed ? 0.12 : this.mode === 'far' ? 0.3 : cockpit ? 0.75 : 1), fixed ? 0 : cockpit ? 0.02 : 0.25);

    let near;
    if (cockpit || (this.fromCockpit && this.blend < 1)) near = NEAR_COCKPIT;
    else {
      const free = now.p.y - surfaceY(ctx.world, now.p.x, now.p.z);
      if (free < 0.9) now.p.y += 0.9 - free;
      const hull = now.p.distanceTo(a.render.position) - Math.max(a.spec.wingSpan, a.spec.length) * 0.62;
      near = clamp(Math.min(hull * 0.6, Math.max(free, 0.9) * 0.45), 0.3, 2);
    }
    this._speedBlur(run, a, flow);
    this.fade.update(dt);
    this._write(near);
  }

  _menu(dt) {
    this._inside(false);
    this.look.update(dt, Infinity, -0.3, 1.1);
    if (this.stage.id) { this.stage.update(dt, this.now, this.look, this.stageZoom); this.fade.update(dt); this._write(0.5); }
    else {
      if (!this.reelOn) { this.reelOn = true; this._cut(); this.reel.next(); this.fade.from(1.2); }
      const shot = this.reel.shot;
      this.reel.update(dt, this.now, this.ctx.camera.aspect);
      if (shot !== this.reel.shot) { this._cut(); this.fade.from(0.8); }
      const free = this.now.p.y - surfaceY(this.ctx.world, this.now.p.x, this.now.p.z);
      if (free < 3) this.now.p.y += 3 - free;
      this.fade.update(dt, this.reel.ending(0.7)); this._write(2);
    }
    const post = this.ctx.systems.post; if (post) post.speedBlur = 0;
  }

  _speedBlur(dt, a, flow) {
    const s = a.state, post = this.ctx.systems.post;
    const sp = a.spec, fast = 0.4 * smooth(0.75 * sp.cruiseSpeed, 1.15 * sp.maxLevelSpeed, s.airspeed) + 0.6 * smooth(0.6, 5, flow) * smooth(0.6 * sp.cruiseSpeed, 1.2 * sp.cruiseSpeed, s.airspeed) + 0.2 * s.afterburner;
    const goal = this.crashed || s.crashed || this.mode === 'far' || this.mode === 'flyby' ? 0 : Math.min(1, fast) * (this.mode === 'cockpit' ? 0.55 : 1) * (1 - 0.7 * this.look.weight);
    this.blur += (goal - this.blur) * ease(dt, 0.3);
    if (post) post.speedBlur = this.blur < 0.01 ? 0 : this.blur;
  }

  _write(near) {
    const c = this.ctx.camera, p = this.now;
    if (!Number.isFinite(p.p.x + p.p.y + p.p.z + p.q.x + p.q.y + p.q.z + p.q.w + p.fov)) { this.reset(); return; }
    c.position.copy(p.p); c.quaternion.copy(p.q);
    // écran presque carré ou vertical : le champ vertical s'ouvre pour garder la largeur utile
    c.fov = c.aspect >= 1.5 ? p.fov : Math.min(95, 2 * Math.atan(Math.tan(p.fov * DEG / 2) * Math.min(1.7, 1.5 / c.aspect)) / DEG);
    c.near = near;
    c.updateProjectionMatrix();
  }

  dispose() { for (const f of this.off) f(); this.stage.hide(); this.fade.dispose(); }
}
