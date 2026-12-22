/** Commandes tactiles DOM/SVG. N'écrit que transform/opacity en vol ; la disposition est posée au redimensionnement. */
import { CSS } from './styles.js';
import { ICONS } from './icons.js';
import { SIZE, IDS, computeLayout } from './layout.js';
import { AB_DETENT, FloatingStick, clamp, deadzone, expo, lateralRudder } from './curves.js';

const STICK_R = 62;                  // course du manche (pt, échelle 1)
const TH = { zero: 203, full: 29, fullAb: 52, ab: 22, bottom: 218, len: 204 };   // géométrie de la manette
const HOLD = { reset: 0.9, engine: 0.7 };
const LABEL = {
  brake: 'Frein (double appui : frein de parking)', flaps: 'Volets', gear: 'Train', airbrake: 'Aérofreins', smoke: 'Fumigènes',
  pause: 'Pause', camera: 'Changer de caméra', hud: 'Afficher ou masquer les instruments',
  engine: 'Moteur', reset: 'Réinitialiser (maintenir)', recenter: 'Recentrer le gyroscope',
};
const TEXT = { brake: 'FREIN', gear: 'TRAIN', airbrake: 'AÉROF.', smoke: 'FUMÉE' };

const make = (tag, cls, parent, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
};

const ticks = (y100, cls) => {
  let s = `<g class="${cls}" stroke="#fff" stroke-width="1.2" opacity=".6">`;
  for (let i = 0; i <= 4; i++) {
    const y = TH.zero + (y100 - TH.zero) * (i / 4), l = i % 2 ? 4 : 7;
    s += `<path d="M${16 - l} ${y}h${l}M40 ${y}h${l}"/>`;
  }
  return s + '</g>';
};

export class TouchControls {
  constructor(input) {
    this.input = input;
    this.stick = new FloatingStick();
    this.rudder = 0; this.rudderActive = false;   // glissière
    this.lateral = 0;                             // palonnier par écart latéral sur les gaz
    this.lookDx = 0; this.lookDy = 0; this.zoom = 0; this.lookEnded = false;
    this.editor = null;
    this.pointers = new Map();                    // pointerId → { id, el, x, y, x0, touch }
    this.look = [];                               // pointeurs de regard, dans l'ordre d'arrivée
    this.pinch = 0;
    this.layout = null;
    this.c = {};
    this._shown = {};
    this._build();
  }

  _build() {
    if (!document.getElementById('afi-css')) {
      const st = make('style', '', document.head); st.id = 'afi-css'; st.textContent = CSS;
    }
    const root = this.root = make('div', 'afi', this.input.ctx.uiRoot);
    this.probe = make('div', 'afi-probe', root);
    make('div', 'afi-look', root).dataset.c = 'look';
    this.zone = make('div', 'afi-zone', root); this.zone.dataset.c = 'stick';
    for (const id of ['stick', ...IDS.filter((k) => k !== 'stick')]) this._control(id);

    root.addEventListener('pointerdown', (e) => this._down(e));
    root.addEventListener('pointermove', (e) => this._move(e));
    root.addEventListener('pointerup', (e) => this._up(e, false));
    root.addEventListener('pointercancel', (e) => this._up(e, true));
    root.addEventListener('lostpointercapture', (e) => { if (this.editor || this.pointers.get(e.pointerId)?.el === e.target) this._up(e, true); });
    // iOS peut oublier un pointercancel (gestes système) : plus aucun doigt = tout relâcher.
    const none = (e) => { if (e.touches.length === 0) this.releaseTouches(); };
    addEventListener('touchend', none, { passive: true });
    addEventListener('touchcancel', none, { passive: true });
    root.addEventListener('wheel', (e) => {
      if (!this.editor) this.zoom -= clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * 0.0016;
    }, { passive: true });
  }

  _control(id) {
    const el = make('div', 'afi-c', this.root);
    el.dataset.c = id;
    el.style.width = `${SIZE[id].w}px`; el.style.height = `${SIZE[id].h}px`;
    const c = this.c[id] = { id, el, held: false, hold: 0 };
    const pad = make('div', 'afi-pad', el);
    if (id === 'throttle') {
      pad.style.inset = '-14px -10px -8px -30px';
      el.classList.add('afi-t');
      make('div', '', el, `<svg width="56" height="232">
        <rect x=".5" y=".5" width="55" height="231" rx="16" fill="rgba(9,16,25,.62)" stroke="rgba(255,255,255,.42)"/>
        <rect x="20" y="14" width="16" height="204" rx="8" fill="rgba(255,255,255,.13)"/>
        ${ticks(TH.full, 'nopc')}${ticks(TH.fullAb, 'pc')}
        <g class="pc"><rect x="20" y="14" width="16" height="32" rx="8" fill="#ffb547" opacity=".5"/>
        <path d="M6 ${TH.fullAb - 6}h44" stroke="#ffb547" stroke-width="1.4"/></g></svg>`);
      c.fill = make('i', '', make('div', 'afi-fill', el));
      c.knob = make('div', 'afi-handle', el);
      el.setAttribute('role', 'slider'); el.setAttribute('aria-label', 'Manette des gaz');
      el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100');
    } else if (id === 'rudder') {
      pad.style.inset = '-4px -14px -14px -4px';
      el.classList.add('afi-r');
      make('div', '', el, `<svg width="156" height="50">
        <rect x=".5" y=".5" width="155" height="49" rx="16" fill="rgba(9,16,25,.62)" stroke="rgba(255,255,255,.42)"/>
        <path d="M26 25h104" stroke="rgba(255,255,255,.3)" stroke-width="3" stroke-linecap="round"/>
        <path d="M17 19l-6 6 6 6M139 19l6 6-6 6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M78 8v5M78 37v5" stroke="#ffb547" stroke-width="1.6"/></svg>`);
      c.knob = make('div', 'afi-rk', el);
      el.setAttribute('role', 'slider'); el.setAttribute('aria-label', 'Palonnier');
    } else if (id === 'stick') {
      el.classList.add('afi-s');
      make('div', '', el, `<svg width="148" height="148"><circle cx="74" cy="74" r="72.5" fill="rgba(9,16,25,.4)" stroke="rgba(255,255,255,.5)" stroke-width="1.2"/>
        <circle cx="74" cy="74" r="38" fill="none" stroke="rgba(255,255,255,.2)"/>
        <path d="M74 5v10M74 133v10M5 74h10M133 74h10" stroke="#ffb547" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M74 22v104M22 74h104" stroke="rgba(255,255,255,.14)"/></svg>`);
      c.knob = make('div', 'afi-sk', el);
      el.setAttribute('role', 'application'); el.setAttribute('aria-label', 'Manche : roulis et tangage');
    } else {
      const util = SIZE[id].util;
      pad.style.inset = util ? '-3px' : '-5px -3px';
      el.classList.add('afi-b');
      make('i', '', el);
      el.insertAdjacentHTML('beforeend', ICONS[id]);
      if (TEXT[id]) { el.classList.add('lab'); make('b', '', el).textContent = TEXT[id]; }
      if (id === 'flaps') { el.classList.add('lab'); c.dots = [...make('u', '', el, '<span></span><span></span><span></span>').children]; c.flap = el.querySelector('.afi-flap'); }
      if (id === 'hud') { c.onSvg = ICONS.hud; c.offSvg = ICONS.hudOff; }
      if (HOLD[id]) {
        el.insertAdjacentHTML('beforeend', '<svg class="afi-ring" viewBox="0 0 50 50"><rect width="50" height="50" fill="none"/><circle cx="25" cy="25" r="23" pathLength="100"/></svg>');
        c.ring = el.querySelector('.afi-ring circle');
      }
      el.setAttribute('role', 'button'); el.setAttribute('aria-label', LABEL[id]);
    }
  }

  // ---- disposition ----
  insets() {
    const s = getComputedStyle(this.probe), f = parseFloat;
    return { t: f(s.paddingTop) || 0, r: f(s.paddingRight) || 0, b: f(s.paddingBottom) || 0, l: f(s.paddingLeft) || 0 };
  }

  /** o = { scale, opacity, leftHanded, custom } */
  applyLayout(o) {
    const w = this.w = innerWidth, h = this.h = innerHeight;
    const L = this.layout = computeLayout({ w, h, insets: this.insets(), ...o });
    this.leftHanded = o.leftHanded;
    this.root.style.setProperty('--o', clamp(o.opacity, 0.15, 1));
    for (const id of IDS) this._place(id, L[id].x, L[id].y);
    const z = L.zone, zs = this.zone.style;
    zs.transform = `translate(${z.x}px,${z.y}px)`; zs.width = `${z.w}px`; zs.height = `${z.h}px`;
    this.input.ctx.bus.emit('input:layout');
  }

  _place(id, x, y) {
    const { w, h } = SIZE[id];
    this.c[id].el.style.transform = `translate(${(x - w / 2).toFixed(1)}px,${(y - h / 2).toFixed(1)}px) scale(${this.layout[id].s.toFixed(4)})`;
  }

  setVisible(id, v) { this.c[id].el.classList.toggle('gone', !v); }

  occupied() {
    const out = {};
    for (const id of IDS) {
      if (this.c[id].el.classList.contains('gone')) continue;
      const q = this.layout[id];
      out[id] = { x: q.x - q.w / 2, y: q.y - q.h / 2, w: q.w, h: q.h };
    }
    out.stickZone = { ...this.layout.zone };
    return out;
  }

  // ---- pointeurs ----
  _down(e) {
    const el = e.target.closest?.('[data-c]');
    if (!el || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const id = el.dataset.c;
    if (this.editor) { this.editor.down(id, e); return; }
    if (!this.input.flying || this.pointers.has(e.pointerId)) return;
    if (e.pointerType !== 'mouse') this.input.setMode('touch');
    // Une commande déjà tenue ignore un second doigt (pas de saut) ; il ne devient pas un regard non plus.
    if (id !== 'look' && this.c[id].held) return;
    try { el.setPointerCapture(e.pointerId); } catch { /* pointeur déjà levé */ }
    const p = { id, el, x: e.clientX, y: e.clientY, x0: e.clientX, touch: e.pointerType !== 'mouse' };
    this.pointers.set(e.pointerId, p);
    if (id === 'look') { this.look.push(p); this.pinch = this._pinchDist(); return; }
    const c = this.c[id];
    c.held = true; c.hold = 0;
    c.el.classList.add('act');
    const inp = this.input;
    switch (id) {
      case 'stick': {
        this.stick.down(p.x, p.y);
        c.el.classList.remove('back');
        this._place('stick', p.x, p.y);
        break;
      }
      case 'rudder': this.rudderActive = true; this._rudder(p.x); break;
      case 'throttle': break;
      case 'brake': inp.brakeDown(); break;
      case 'flaps': case 'gear': case 'airbrake': case 'smoke': case 'camera': case 'hud': case 'recenter': inp.command(id); break;
      case 'engine': if (!inp.ctx.controls.engineOn) { inp.command('engine'); c.hold = -1; } break;
    }
    if (HOLD[id] && c.hold === 0) { c.el.classList.add('hold'); c.ring.style.strokeDashoffset = 100; }
  }

  _move(e) {
    if (this.editor) { this.editor.move(e); return; }
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const x = e.clientX, y = e.clientY, dx = x - p.x, dy = y - p.y;
    p.x = x; p.y = y;
    switch (p.id) {
      case 'look':
        if (this.look.length === 1) { this.lookDx += dx; this.lookDy += dy; }
        else if (p === this.look[0] || p === this.look[1]) {
          const d = this._pinchDist();
          if (this.pinch > 0 && d > 0) this.zoom += Math.log(d / this.pinch);
          this.pinch = d;
        }
        break;
      case 'stick': {
        const s = this.stick, bx = s.bx, by = s.by;
        s.move(x, y, this.w, this.h, STICK_R * this.layout.stick.s);
        if (s.bx !== bx || s.by !== by) this._place('stick', s.bx, s.by);
        break;
      }
      case 'rudder': this._rudder(x); break;
      case 'throttle': {
        const top = this.input.lever.hasAb ? TH.fullAb : TH.full;
        this.input.moveThrottle(-dy / ((TH.zero - top) * this.layout.throttle.s));
        this.lateral = lateralRudder(x - p.x0, p.x0, this.w);
        break;
      }
    }
  }

  _up(e, cancelled) {
    if (this.editor) { this.editor.up(e); return; }
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    this._release(p, cancelled);
  }

  _release(p, cancelled) {
    if (p.id === 'look') {
      const i = this.look.indexOf(p);
      if (i >= 0) this.look.splice(i, 1);
      this.pinch = this._pinchDist();
      if (!this.look.length) this.lookEnded = true;
      return;
    }
    const c = this.c[p.id], inp = this.input;
    const pending = c.hold >= 0;
    c.held = false; c.hold = 0;
    c.el.classList.remove('act', 'hold');
    switch (p.id) {
      case 'stick': this._stickHome(); break;
      case 'rudder': this.rudderActive = false; this.rudder = 0; break;
      case 'throttle': this.lateral = 0; inp.lever.settle(); break;
      case 'brake': inp.brakeUp(); break;
      case 'pause': if (!cancelled && this._inside(p)) inp.command('pause'); break;
      case 'reset': if (!cancelled && pending) inp.toast('Maintiens pour réinitialiser'); break;
      case 'engine': if (!cancelled && pending) inp.toast('Maintiens pour couper le moteur'); break;
    }
  }

  _inside(p) {
    const q = this.layout[p.id];
    return Math.abs(p.x - q.x) < q.w && Math.abs(p.y - q.y) < q.h;
  }

  _rudder(x) {
    const q = this.layout.rudder;
    this.rudder = clamp((x - q.x) / (54 * q.s), -1, 1);
  }

  _stickHome() {
    this.stick.up();
    this.c.stick.el.classList.add('back');
    this._place('stick', this.layout.stick.x, this.layout.stick.y);
  }

  _pinchDist() {
    const a = this.look[0], b = this.look[1];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  releaseTouches() {
    for (const [id, p] of this.pointers) if (p.touch) { this.pointers.delete(id); this._release(p, true); }
  }
  releaseAll() {
    for (const [id, p] of this.pointers) { this.pointers.delete(id); this._release(p, true); }
  }

  /** Lacet demandé, −1..1. */
  yaw() {
    const v = this.rudderActive ? expo(deadzone(this.rudder, 0.08), 0.35) : 0;
    return clamp(v + this.lateral, -1, 1);
  }

  /** Appuis longs. */
  tickHolds(dt) {
    for (const id in HOLD) {
      const c = this.c[id];
      if (!c.held || c.hold < 0) continue;
      c.hold += dt;
      const k = Math.min(1, c.hold / HOLD[id]);
      c.ring.style.strokeDashoffset = 100 - 100 * k;
      if (k >= 1) { c.hold = -1; c.el.classList.remove('hold'); this.input.command(id); }
    }
  }

  // ---- affichage (écritures DOM seulement si la valeur change) ----
  _set(key, v) { if (this._shown[key] === v) return false; this._shown[key] = v; return true; }

  render() {
    const { input, c, _shown } = this;
    const ctl = input.ctx.controls, lever = input.lever, st = input.ctx.aircraft?.state;
    const f = this.stick.active ? STICK_R : 0;
    // Manche : sous le doigt quand il est tenu, sinon suit la commande lissée (clavier, manette, gyroscope, retour au centre).
    const sx = f ? this.stick.x * f : input.shownRoll * STICK_R, sy = f ? this.stick.y * f : input.shownPitch * STICK_R;
    if (this._set('sx', Math.round(sx * 4)) | this._set('sy', Math.round(sy * 4))) c.stick.knob.style.transform = `translate(${_shown.sx / 4}px,${_shown.sy / 4}px)`;

    const yaw = this.rudderActive ? this.rudder : ctl.yaw;
    if (this._set('yaw', Math.round(yaw * 216))) c.rudder.knob.style.transform = `translateX(${_shown.yaw / 4}px)`;

    const full = lever.hasAb ? TH.fullAb : TH.full;
    const over = lever.hasAb ? clamp((lever.raw - 1) / AB_DETENT, 0, 1) : 0;
    const y = TH.zero + (full - TH.zero) * lever.value + (TH.ab - TH.fullAb) * over;
    if (this._set('ty', Math.round(y * 4))) {
      c.throttle.knob.style.transform = `translateY(${y - 15}px)`;
      c.throttle.fill.style.transform = `scaleY(${(TH.bottom - y) / TH.len})`;
    }
    const pct = ctl.afterburner ? 'PC' : Math.round(lever.value * 100);
    if (this._set('pct', pct)) {
      c.throttle.knob.textContent = pct === 'PC' ? 'PC' : `${pct}%`;
      c.throttle.el.classList.toggle('ab', pct === 'PC');
      c.throttle.el.setAttribute('aria-valuenow', pct === 'PC' ? 100 : pct);
    }
    if (this._set('hasAb', lever.hasAb)) {
      c.throttle.el.classList.toggle('hasab', lever.hasAb);
      c.throttle.el.querySelector('.nopc').style.display = lever.hasAb ? 'none' : '';
    }
    const notch = Math.round(ctl.flaps * 2);
    if (this._set('flaps', notch)) {
      c.flaps.dots.forEach((d, i) => d.classList.toggle('on', i <= notch));
      c.flaps.flap.style.transform = `rotate(${notch * 24}deg)`;
      this._lit('flaps', notch > 0, `Volets : cran ${notch} sur 2`);
    }
    if (this._set('gear', ctl.gearDown)) this._lit('gear', ctl.gearDown, ctl.gearDown ? 'Train : sorti' : 'Train : rentré');
    const moving = !!st && st.gear > 0.02 && st.gear < 0.98;
    if (this._set('gearMove', moving)) c.gear.el.classList.toggle('mov', moving);
    if (this._set('air', ctl.airbrake > 0.5)) this._lit('airbrake', ctl.airbrake > 0.5);
    if (this._set('smoke', input.smoking)) this._lit('smoke', input.smoking);
    if (this._set('park', input.parking)) {
      this._lit('brake', input.parking);
      c.brake.el.querySelector('b').textContent = input.parking ? 'PARK' : 'FREIN';
    }
    if (this._set('eng', ctl.engineOn)) this._lit('engine', !ctl.engineOn, ctl.engineOn ? 'Couper le moteur (maintenir)' : 'Démarrer le moteur');
    if (this._set('hud', input.hudOn)) {
      const old = c.hud.el.querySelector('svg');
      old.outerHTML = input.hudOn ? c.hud.onSvg : c.hud.offSvg;
      this._lit('hud', !input.hudOn);
      this.root.classList.toggle('dim', !input.hudOn);
    }
  }

  _lit(id, on, label) {
    const el = this.c[id].el;
    el.classList.toggle('lit', on);
    if (label) el.setAttribute('aria-label', label); else el.setAttribute('aria-pressed', on);
  }
}
