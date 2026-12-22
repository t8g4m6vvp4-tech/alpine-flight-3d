import { Vector3 } from 'three';
import { evalAlerts, lowFlight } from '../audio/Alerts.js';
import { PROFILES } from '../audio/profiles.js';
import { addStyle, h, makeProbe, readInsets } from './dom.js';
import { HUD_CSS } from './hudStyles.js';
import { BALL, TAPE_H, drawBall, drawTape, sizeCanvas } from './hudCanvas.js';
import { STRIP, corridor } from './hudLayout.js';
import { Guidance } from './Guidance.js';
import { ALERTS, pickAlerts } from './warnings.js';
import { bearing, clamp, toMagnetic, wrap180 } from './nav.js';
import { dec, distance, duration, heading, int, signed } from './format.js';

const TEXT_DT = 0.1, SLOW_DT = 0.2, NB = '\u202f';
const _v = new Vector3(), _f = new Vector3();

/**
 * Instruments de vol. ctx.systems.hud : .guidance (cible : .select(airportId), .clear()), .visible.
 * Dessins recalculés seulement si l'attitude change ; textes à 10 Hz et seulement si la valeur affichée change.
 */
export class Hud {
  constructor(ctx) {
    this.ctx = ctx;
    this.guidance = new Guidance(ctx);
    this.alerts = { stall: false, terrain: false, gear: false, overspeed: false, overG: false, closest: 0 };
    this.shown = new Map();
    this.picked = [];
    this.marks = [{ on: false, heading: 0, kind: 'target' }, ...ctx.world.meta.airports.map(() => ({ on: false, heading: 0, kind: 'field' }))];
    this.profile = PROFILES.trainer;
    this.heightAt = (x, z) => Math.max(ctx.world.heightAt(x, z), ctx.world.waterHeightAt?.(x, z) ?? -Infinity);
    this.t = this.slow = 0; this.lowT = false; this.drawn = { pitch: 999, roll: 0, hdg: 999, loc: 0, glide: 0, ap: false };
    this.fps = { n: 0, t: 0, value: 0, ms: 0 };
    this.visible = false; this.tapeW = 0;
  }

  init() {
    const { ctx } = this;
    addStyle('af-hud-css', HUD_CSS);
    const n = this.n = {};
    const el = (key, spec, ...kids) => (n[key] = h(spec, null, ...kids));
    n.ball = h('canvas'); n.tape = h('canvas');
    this.root = h('div.af-hud', { 'aria-hidden': 'true' },
      h('div.h-top', null,
        h('div.h-tape.hg', null, n.tape),
        el('nav', 'div.h-line.h-nav.hg', el('navName', 'b'), el('navDist', 'span.n'), el('navHdg', 'span'), el('axis', 'span'), el('plan', 'span')),
        el('mis', 'div.h-line.hg', el('misText', 'b'), el('misProg', 'span'), el('misTime', 'span.n')),
        h('div.h-al', null, Object.entries(ALERTS).map(([id, a]) => (n[`al_${id}`] = h(`span.${a.kind}`, null, a.text))))),
      el('strip', 'div.h-strip.hg', n.ball,
        h('div.h-col.h-l', null, el('spd', 'div.h-big'), el('spdU', 'div.h-u'), el('pwr', 'div.h-a'), el('pwBox', 'div.h-pw', (n.pwBar = h('i'))), el('g', 'div.h-b')),
        h('div.h-col.h-r', null, el('alt', 'div.h-big'), el('altU', 'div.h-u', 'm'), el('agl', 'div.h-a'), el('vs', 'div.h-b'))),
      el('st', 'div.h-st', el('sGear', 'span'), el('sFlaps', 'span'), el('sAir', 'span.amb', 'AÉROFREINS'), el('sBrake', 'span.amb', 'FREINS'), el('sEng', 'span.amb', 'MOTEUR COUPÉ')),
      el('cd', 'div.h-cd'), el('fps', 'div.h-fps'));
    n.vv = h('div.h-vv', { html: '<svg width="36" height="24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"><circle cx="18" cy="13" r="5"/><path d="M13 13H4M23 13h9M18 8V3"/></svg>' });
    n.bs = h('div.h-bs', { html: '<svg width="36" height="24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"><path d="M8 12h6l4 4 4-4h6"/></svg>' });
    this.root.append(n.vv, n.bs);
    this.probe = makeProbe(this.root);
    this.handle = h('button.af-show', { 'aria-label': 'Afficher les instruments', onclick: () => { ctx.settings.set('hud', true); ctx.bus.emit('ui:hudVisible', true); } });
    ctx.uiRoot.append(this.root, this.handle);

    this.wanted = ctx.settings.get('hud');
    ctx.settings.onChange('hud', (v) => { this.wanted = v; this._show(); });
    ctx.bus.on('ui:hudVisible', (v) => { this.wanted = !!v; this._show(); });
    ctx.bus.on('state', () => this._show());
    ctx.bus.on('input:layout', () => this.layout());
    ctx.bus.on('spawn', () => this._spawn());
    this.layout(); this._show();
  }

  _spawn() {
    this.profile = PROFILES[this.ctx.aircraft.id];       // mêmes seuils que le klaxon : bandeau et son vont ensemble
    for (const k in this.alerts) this.alerts[k] = k === 'closest' ? 0 : false;
    this.t = this.slow = 0; this.drawn.pitch = this.drawn.hdg = 999;
  }
  _show() {
    const flying = this.ctx.state === 'flying';
    this.visible = flying && this.wanted;
    this.root.classList.toggle('on', this.visible);
    this.handle.classList.toggle('on', flying && !this.wanted);
  }
  resize() { this.layout(); }
  layout() {
    if (!this.root) return;
    const w = innerWidth, hh = innerHeight, ins = this.insets = readInsets(this.probe);
    const L = this.place = corridor(this.ctx.systems.input?.occupiedRects?.() || {}, w, hh, ins);
    const dpr = Math.min(devicePixelRatio || 1, 3), n = this.n;
    const x = L.x - (STRIP.w * L.scale) / 2, y = L.bottom - STRIP.h * L.scale;
    n.strip.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${L.scale.toFixed(3)})`;
    n.st.style.transform = `translate(${(L.x - 150).toFixed(1)}px,${(y - 23).toFixed(1)}px)`;
    this.gb = sizeCanvas(n.ball, BALL.w, BALL.h, dpr * Math.max(1, L.scale));
    this.tapeW = Math.round(L.tape); this.gt = sizeCanvas(n.tape, this.tapeW, TAPE_H, dpr);
    this.drawn.pitch = this.drawn.hdg = 999;
  }

  // ---- écritures DOM conditionnelles ----
  _text(k, v) { if (this.shown.get(k) !== v) { this.shown.set(k, v); this.n[k].textContent = v; } }
  _class(k, c, on) { const id = `${k}.${c}`; on = !!on; if (this.shown.get(id) !== on) { this.shown.set(id, on); this.n[k].classList.toggle(c, on); } }

  update(dt) {
    this._fps(dt);
    const { ctx } = this, a = ctx.aircraft;
    if (!a || !this.visible || ctx.paused) return;
    const p = a.render.position, s = a.state, g = this.guidance;
    g.attitude(a.render.quaternion);
    this.t -= dt; this.slow -= dt;
    if (this.slow <= 0) { this.slow = SLOW_DT; this.lowT = lowFlight(ctx); g.update(p); this._marks(p); }
    else g.track(p);
    this._draw();
    this._vector(a);
    if (this.t <= 0) { this.t = TEXT_DT; this._texts(a, s); }
  }

  _marks(p) {
    const g = this.guidance, list = this.ctx.world.meta.airports, m = this.marks;
    m[0].on = g.visible; m[0].kind = g.mission ? 'target' : 'runway'; m[0].heading = toMagnetic(g.bearing);
    for (let i = 0; i < list.length; i++) {
      const ap = list[i], dx = ap.x - p.x, dz = ap.z - p.z;
      m[i + 1].on = dx * dx + dz * dz < 4e8 && (ap !== g.airport || g.mission); m[i + 1].heading = toMagnetic(bearing(dx, dz));
    }
    this.drawn.hdg = 999;
  }

  _draw() {
    const g = this.guidance, { att, ap } = g, d = this.drawn;
    const on = ap.active && !this.ctx.aircraft.state.onGround && (!g.mission || ap.dist < 6000);
    if (Math.abs(att.pitch - d.pitch) > 0.15 || Math.abs(att.roll - d.roll) > 0.3 || on !== d.ap || (on && (Math.abs(ap.loc - d.loc) > 0.03 || Math.abs(ap.glide - d.glide) > 0.015))) {
      d.pitch = att.pitch; d.roll = att.roll; d.loc = ap.loc; d.glide = ap.glide; d.ap = on;
      drawBall(this.gb, att.pitch, att.roll, on ? ap : null);
    }
    const hdg = toMagnetic(att.heading);
    if (Math.abs(wrap180(hdg - d.hdg)) > 0.08) { d.hdg = hdg; drawTape(this.gt, this.tapeW, hdg, this.marks); }
  }

  /** Vecteur vitesse et axe avion du chasseur, conformes au paysage. */
  _vector(a) {
    const { ctx, n } = this, s = a.state;
    const on = a.spec.id === 'fighter' && !s.onGround && s.airspeed > 40 && !s.crashed && (ctx.systems.menu?.prefs?.get('flightVector') ?? true);
    let vv = false, bs = false;
    if (on) {
      const { w, h: hh } = ctx.size, cam = ctx.camera;
      const put = (node) => {
        _v.multiplyScalar(4000).add(a.render.position).project(cam);
        if (_v.z > 1 || Math.abs(_v.x) > 0.96 || Math.abs(_v.y) > 0.94) return false;
        node.style.transform = `translate(${((_v.x * 0.5 + 0.5) * w).toFixed(1)}px,${((0.5 - _v.y * 0.5) * hh).toFixed(1)}px)`;
        return true;
      };
      _v.copy(s.velocity).normalize(); vv = put(n.vv);
      _f.set(0, 0, -1).applyQuaternion(a.render.quaternion); _v.copy(_f); bs = put(n.bs);
    }
    this._class('vv', 'on', vv); this._class('bs', 'on', bs);
  }

  _texts(a, s) {
    const { ctx } = this, { spec } = a, c = ctx.controls, g = this.guidance, ap = g.ap;
    // bandeau
    this._text('spd', int(s.ias * 3.6));
    this._text('spdU', s.mach > 0.6 ? `km/h · M${NB}${dec(s.mach, 2)}` : 'km/h');
    const vs = spec.vs + ((spec.vs0 ?? spec.vs) - spec.vs) * s.flaps;
    this._class('spd', 'crit', this.alerts.stall); this._class('spd', 'low', !s.onGround && s.ias < vs * 1.2);
    const ab = s.afterburner > 0.05, pw = clamp(s.throttle, 0, 1);
    this._text('pwr', !s.engineOn ? 'Arrêt' : ab ? 'PC' : `${Math.round(pw * 100)}${NB}%`);
    this._class('pwr', 'ab', ab); this._class('pwBox', 'ab', ab);
    const bar = Math.round((ab ? 1 : pw) * 50) / 50;
    if (this.shown.get('bar') !== bar) { this.shown.set('bar', bar); this.n.pwBar.style.transform = `scaleX(${bar})`; }
    this._text('g', `${dec(s.gForce, 1)}${NB}G`); this._class('g', 'g2', s.gForce > spec.maxG * 0.8 || s.gForce < spec.minG * 0.8);
    this._text('alt', int(s.position.y));
    this._text('agl', `Sol ${int(Math.max(0, s.agl) < 100 ? Math.max(0, s.agl) : Math.round(s.agl / 10) * 10)}${NB}m`);
    this._class('agl', 'g2', !s.onGround && s.agl < 60);
    this._text('vs', `${signed(s.verticalSpeed)}${NB}m/s`);
    // états inhabituels seulement
    this._text('sGear', s.gear > 0.02 && s.gear < 0.98 ? 'TRAIN…' : 'TRAIN SORTI');
    this._class('sGear', 'on', spec.retractable && s.gear > 0.02); this._class('sGear', 'amb', s.gear > 0.02 && s.gear < 0.98);
    const fl = c.flaps > 0.75 ? 2 : c.flaps > 0.25 ? 1 : 0;
    this._text('sFlaps', `VOLETS ${fl}`); this._class('sFlaps', 'on', fl > 0);
    this._class('sAir', 'on', c.airbrake > 0.1); this._class('sBrake', 'on', c.brake > 0.1); this._class('sEng', 'on', !s.engineOn && !s.crashed);
    // guidage
    this._class('nav', 'on', g.visible); this._class('nav', 'mis', g.mission);
    if (g.visible) {
      const line = this.drawn.ap && !g.mission;
      this._text('navName', g.name); this._text('navDist', distance(g.distance)); this._text('navHdg', line ? '' : `cap ${heading(toMagnetic(g.bearing))}`);
      this._text('axis', line ? `axe ${Math.abs(ap.lateral) < 8 ? 'OK' : `${ap.lateral > 0 ? '←' : '→'}${NB}${int(round(Math.abs(ap.lateral)))}${NB}m`}` : '');
      this._text('plan', line ? `plan ${Math.abs(ap.vertical) < 6 ? 'OK' : `${ap.vertical > 0 ? '↓' : '↑'}${NB}${int(round(Math.abs(ap.vertical)))}${NB}m`}` : '');
    }
    this._mission(ctx.mission);
    // alertes
    evalAlerts(this.alerts, s, spec, this.profile, c, this.heightAt, this.lowT);
    this.alerts.bounds = !!ctx.outside;
    pickAlerts(this.alerts, s, spec, this.picked);
    for (const id in ALERTS) this._class(`al_${id}`, 'on', this.picked.includes(id));
  }

  _mission(m) {
    this._class('mis', 'on', !!m?.objective);
    const cd = m && typeof m.countdown === 'number' && m.countdown > 0 ? Math.ceil(m.countdown) : 0;
    this._class('cd', 'on', cd > 0); if (cd) this._text('cd', String(cd));
    if (!m?.objective) return;
    this._text('misText', m.objective);
    this._text('misProg', m.progress?.total ? `${m.progress.done}/${m.progress.total}` : m.score ? `${int(m.score)}${NB}pts` : '');
    this._text('misTime', typeof m.time === 'number' ? duration(m.time) : '');
  }

  _fps(dt) {
    const on = this.ctx.settings.get('showFps') && this.ctx.state === 'flying';
    this._class('fps', 'on', on);
    if (!on) return;
    const f = this.fps, st = this.ctx.systems.perf?.stats;
    f.n++; f.t += dt;
    if (f.t < 0.5) return;
    const v = st?.fps ?? f.n / f.t, ms = st?.ms ?? (1000 * f.t) / f.n;
    this._text('fps', `${Math.round(v)} i/s · ${dec(ms, 1)}${NB}ms${st?.scale ? ` · ×${dec(st.scale, 2)}` : ''}`);
    f.n = f.t = 0;
  }
}
const round = (v) => (v < 100 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10);
