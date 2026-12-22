import { h, svg } from './dom.js';
import { ICON } from './icons.js';
import { sizeCanvas } from './hudCanvas.js';
import { AMBER, ICE, drawBase, drawPlane, drawRunways, drawTarget, drawTrail, sx, sy } from './mapDraw.js';
import { bearing, clamp, glideAngle, toMagnetic, wrap360 } from './nav.js';
import { AIRPORT_TYPES, SURFACES, dec, distance, heading, int } from './format.js';

const F = '-apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif';
const S_MAX = 0.2;                                 // pt par mètre
/** Style des noms par nature : échelle minimale d'apparition, police, couleur. */
const KIND = {
  airport: { min: 0, font: `700 13px ${F}`, color: '#fff' },
  city: { min: 0, font: `700 14px ${F}`, color: '#fff' },
  bigpeak: { min: 0.012, font: `600 12px ${F}`, color: '#fff' },
  lake: { min: 0.012, font: `italic 600 12px ${F}`, color: '#c9e8ff' },
  canyon: { min: 0.017, font: `italic 600 12px ${F}`, color: '#ffe0b0' },
  town: { min: 0.013, font: `600 12px ${F}`, color: '#fff' },
  peak: { min: 0.024, font: `600 11.5px ${F}`, color: '#fff' },
  bridge: { min: 0.03, font: `500 11.5px ${F}`, color: '#ffe0b0' },
  village: { min: 0.03, font: `500 11.5px ${F}`, color: 'rgba(255,255,255,.92)' },
  hamlet: { min: 0.05, font: `500 11px ${F}`, color: 'rgba(255,255,255,.85)' },
};

/** Carte plein écran : glisser, pincer, double toucher ; toucher un aérodrome ouvre sa fiche. Met le vol en pause. */
export class MapView {
  constructor(mini) {
    this.mini = mini; this.ctx = mini.ctx;
    this.on = false; this.raf = 0;
    this.v = { cx: 0, cz: 0, s: 0.03, w: 1, h: 1 };
    this.pts = new Map(); this.vx = this.vy = 0; this.pinch = 0; this.tapT = 0; this.moved = 0; this.anim = null;
    this.canvas = h('canvas');
    this.card = h('div.fiche', { role: 'dialog', 'aria-label': 'Aérodrome' });
    this.locate = h('button', { onclick: () => this.centre(true) }, svg(ICON.locate), 'Ma position');
    this.root = h('div.af-map', { role: 'dialog', 'aria-label': 'Carte' }, this.canvas,
      h('div.mbar', null, h('button', { 'aria-label': 'Fermer la carte', onclick: () => this.close() }, svg(ICON.close), 'Fermer'), this.locate), this.card);
    this.ctx.uiRoot.append(this.root);
    this._labels();
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this._down(e));
    c.addEventListener('pointermove', (e) => this._move(e));
    c.addEventListener('pointerup', (e) => this._up(e, true));
    c.addEventListener('pointercancel', (e) => this._up(e, false));
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.anim = null; this._zoom(Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); this.draw(); }, { passive: false });
    this._key = (e) => {
      if (e.key === 'Escape' || e.code === 'KeyP') { e.preventDefault(); e.stopImmediatePropagation(); if (this.airport) this._card(null); else this.close(); }
    };
    this._frame = this._frame.bind(this);
  }

  _labels() {
    const m = this.ctx.world.meta, out = this.labels = [];
    const add = (kind, name, x, z, extra) => out.push({ kind, name, x, z, w: 0, ...extra });
    for (const a of m.airports) add('airport', a.name, a.x, a.z, { airport: a });
    for (const t of m.towns) if (t.type === 'city') add('city', t.name, t.x, t.z);
    [...m.peaks].sort((a, b) => b.y - a.y).forEach((p, i) => add(i < 7 ? 'bigpeak' : 'peak', p.name, p.x, p.z, { sub: `${int(p.y)} m` }));
    for (const l of m.lakes) if (l.radius > 400) add('lake', l.name, l.x, l.z);
    for (const c of m.canyons) { const p = c.points[c.points.length >> 1]; add('canyon', c.name, p[0], p[2]); }
    for (const t of m.towns) if (t.type === 'town') add('town', t.name, t.x, t.z);
    for (const b of m.bridges) if (b.clearance >= 36) add('bridge', b.name, (b.a[0] + b.b[0]) / 2, (b.a[2] + b.b[2]) / 2);
    for (const l of m.lakes) if (l.radius <= 400) add('village', l.name, l.x, l.z);
    for (const t of m.towns) if (t.type === 'village' || t.type === 'hamlet') add(t.type, t.name, t.x, t.z);
    this.rects = new Float32Array(out.length * 4);
  }
  /** Lacs et routes en vectoriel : nets aux forts grossissements. Construits à la première ouverture. */
  _vectors() {
    if (this.lakes) return;
    const m = this.ctx.world.meta;
    this.lakes = new Path2D(); this.roads = new Path2D(); this.main = new Path2D();
    for (const l of m.lakes) { l.polygon.forEach((p, i) => (i ? this.lakes.lineTo(p[0], p[1]) : this.lakes.moveTo(p[0], p[1]))); this.lakes.closePath(); }
    for (const r of m.roads) { const P = r.type === 'mountain' ? this.roads : this.main; r.points.forEach((p, i) => (i ? P.lineTo(p[0], p[2]) : P.moveTo(p[0], p[2]))); }
    for (const b of m.bridges) { this.main.moveTo(b.a[0], b.a[2]); this.main.lineTo(b.b[0], b.b[2]); }
  }

  // ---- ouverture ----
  open() {
    if (this.on) return;
    const { game } = this.ctx;
    this.on = true;                               // avant la pause : le menu sait que la carte la justifie
    this.resumeOnClose = this.ctx.state === 'flying';
    if (this.resumeOnClose) game.pause();
    this._vectors();
    this.root.classList.add('on');
    addEventListener('keydown', this._key, true);
    this.resize(); this._card(null);
    this.locate.style.display = this.ctx.aircraft ? '' : 'none';
    this.v.s = this.ctx.aircraft ? 0.034 : this.min;
    this.centre(false);
    this.ctx.bus.emit('ui:map', true);
  }
  close() {
    if (!this.on) return;
    this.on = false;
    this.root.classList.remove('on');
    removeEventListener('keydown', this._key, true);
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.pts.clear(); this.anim = null;
    this.ctx.bus.emit('ui:map', false);
    if (this.resumeOnClose) this.ctx.game.resume();
  }
  resize() {
    if (!this.on) return;
    const v = this.v; v.w = innerWidth; v.h = innerHeight;
    this.g = sizeCanvas(this.canvas, v.w, v.h, this.dpr = Math.min(devicePixelRatio || 1, 2));
    this.min = (Math.min(v.w, v.h) / this.ctx.world.size) * 0.98;
    this._limit(); this.draw();
  }
  centre(animate) {
    const p = this.ctx.aircraft?.render.position, x = p ? p.x : 0, z = p ? p.z : 0;
    if (animate) this._go(x, z, Math.max(this.v.s, 0.034)); else { this.v.cx = x; this.v.cz = z; this._limit(); this.draw(); }
  }

  // ---- gestes ----
  _down(e) {
    if (this.pts.size >= 2) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.anim = null; this.vx = this.vy = 0;
    if (this.pts.size === 1) { this.moved = 0; this.downT = e.timeStamp; this.moveT = e.timeStamp; } else { this.moved = 99; this.pinch = this._dist(); }
  }
  _dist() { const [a, b] = this.pts.values(); return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; }
  _move(e) {
    const p = this.pts.get(e.pointerId);
    if (!p) return;
    const n = this.pts.size, dx = (e.clientX - p.x) / n, dy = (e.clientY - p.y) / n, v = this.v;
    p.x = e.clientX; p.y = e.clientY;
    v.cx -= dx / v.s; v.cz -= dy / v.s;
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (n === 2) {
      const d = this._dist(), [a, b] = this.pts.values();
      if (this.pinch > 0 && d > 0) this._zoom(d / this.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
      this.pinch = d;
    } else {
      const dt = Math.max(4, e.timeStamp - this.moveT); this.moveT = e.timeStamp;
      this.vx += ((dx / dt) * 16.7 - this.vx) * 0.5; this.vy += ((dy / dt) * 16.7 - this.vy) * 0.5;
    }
    this._limit(); this.draw();
  }
  _up(e, ok) {
    if (!this.pts.delete(e.pointerId)) return;
    if (this.pts.size) { this.vx = this.vy = 0; this.pinch = 0; return; }
    if (e.timeStamp - this.moveT > 70) this.vx = this.vy = 0;
    if (ok && this.moved < 8 && e.timeStamp - this.downT < 400) { this._tap(e.clientX, e.clientY, e.timeStamp); return; }
    if (Math.hypot(this.vx, this.vy) > 1) this.draw();
  }
  _tap(x, y, t) {
    this.vx = this.vy = 0;
    if (t - this.tapT < 320 && Math.hypot(x - this.tapX, y - this.tapY) < 40) {
      this.tapT = 0;
      const v = this.v, s = Math.min(S_MAX, v.s * 2), k = 1 / v.s - 1 / s;
      this._go(v.cx + (x - v.w / 2) * k, v.cz + (y - v.h / 2) * k, s);
      return;
    }
    this.tapT = t; this.tapX = x; this.tapY = y;
    let best = null, bd = 32;
    for (const a of this.ctx.world.meta.airports) { const d = Math.hypot(sx(this.v, a.x) - x, sy(this.v, a.z) - y); if (d < bd) { bd = d; best = a; } }
    if (!best) this.labels.forEach((l, i) => {              // le nom est aussi une cible
      const r = i * 4, R = this.rects;
      if (l.airport && l.shown && x > R[r] - 6 && x < R[r + 2] + 6 && y > R[r + 1] - 12 && y < R[r + 3] + 12) best = l.airport;
    });
    this._card(best);
  }
  _zoom(k, x, y) {
    const v = this.v, s = clamp(v.s * k, this.min, S_MAX), d = 1 / v.s - 1 / s;
    v.cx += (x - v.w / 2) * d; v.cz += (y - v.h / 2) * d; v.s = s; this._limit();
  }
  _go(cx, cz, s) { const v = this.v; this.anim = { t: 0, x0: v.cx, z0: v.cz, s0: v.s, cx, cz, s }; this.draw(); }
  _limit() {
    const v = this.v, half = this.ctx.world.size / 2, mx = Math.max(0, half - v.w / 2 / v.s), mz = Math.max(0, half - v.h / 2 / v.s);
    // les fiches et boutons ne doivent jamais cacher un bord : petite marge de débordement
    v.cx = clamp(v.cx, -mx - (mx ? 90 / v.s : 0), mx + (mx ? 90 / v.s : 0)); v.cz = clamp(v.cz, -mz - (mz ? 60 / v.s : 0), mz + (mz ? 60 / v.s : 0));
  }

  // ---- fiche ----
  _card(a) {
    this.airport = a;
    this.card.classList.toggle('on', !!a);
    if (!a) { this.draw(); return; }
    const free = this.v.w - 330 - (this.ctx.systems.hud?.insets?.r || 0);           // la fiche ne doit pas couvrir l'aérodrome
    if (sx(this.v, a.x) > free - 70) this._go(a.x + (this.v.w - free) / 2 / this.v.s, a.z, this.v.s);
    const guide = this.ctx.systems.hud?.guidance, p = this.ctx.aircraft?.render.position, on = guide?.selected && guide.airport === a;
    const rows = [];
    for (const r of a.runways) {
      rows.push([`Piste ${r.id}`, `${int(r.length)} × ${r.width} m, ${SURFACES[r.surface] || r.surface}`]);
      if (Math.abs(r.slope) > 0.012) rows.push(['Pente', `${dec(Math.abs(r.slope) * 100)} %${Math.abs(r.slope) > 0.05 ? ', atterrir en montée' : ''}`]);
    }
    rows.push(['Approche', `${glideAngle(a)}°`]);
    if (p) { const dx = a.x - p.x, dz = a.z - p.z; rows.push(['Depuis l’avion', `${distance(Math.hypot(dx, dz))}, cap ${heading(toMagnetic(bearing(dx, dz)))}`]); }
    this.card.replaceChildren(
      h('button.x', { 'aria-label': 'Fermer la fiche', onclick: () => this._card(null) }, svg(ICON.close)),
      h('h3', null, a.name), h('p', null, `${AIRPORT_TYPES[a.type] || 'Aérodrome'} ${a.icao}, altitude ${int(a.elevation)} m`),
      h('dl', null, rows.map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
      p && guide ? h(`button.go${on ? '.off' : ''}`, { onclick: () => {
        if (on) guide.select(null); else guide.select(a.id);
        this.ctx.bus.emit('toast', { text: on ? 'Guidage arrêté' : `Guidage vers ${a.name}`, kind: 'info', duration: 2.2 });
        if (on || !this.resumeOnClose) this._card(on ? null : a); else this.close();
      } }, on ? 'Arrêter le guidage' : 'Guider vers') : null);
    this.draw();
  }

  // ---- dessin à la demande ----
  draw() { if (this.on && !this.raf) this.raf = requestAnimationFrame(this._frame); }
  _frame() {
    this.raf = 0;
    if (!this.on) return;
    const v = this.v, a = this.anim;
    if (a) {
      a.t = Math.min(1, a.t + 1 / 18); const k = 1 - (1 - a.t) ** 3;
      v.s = a.s0 * (a.s / a.s0) ** k;
      const q = a.s === a.s0 ? k : (1 / a.s0 - 1 / v.s) / (1 / a.s0 - 1 / a.s);           // trajectoire droite à l'écran
      v.cx = a.x0 + (a.cx - a.x0) * q; v.cz = a.z0 + (a.cz - a.z0) * q; this._limit();
      if (a.t >= 1) this.anim = null;
      this.draw();
    } else if (!this.pts.size && Math.hypot(this.vx, this.vy) > 0.25) {
      v.cx -= this.vx / v.s; v.cz -= this.vy / v.s; this.vx *= 0.93; this.vy *= 0.93; this._limit(); this.draw();
    }
    this._paint();
  }
  _paint() {
    const { g, v, ctx, dpr } = this, w = ctx.world, guide = ctx.systems.hud?.guidance;
    drawBase(g, v, this.mini.img, w.size);
    if (v.s > 0.045) {
      g.setTransform(dpr * v.s, 0, 0, dpr * v.s, dpr * (v.w / 2 - v.cx * v.s), dpr * (v.h / 2 - v.cz * v.s));
      g.lineJoin = g.lineCap = 'round';
      g.fillStyle = '#4a93c4'; g.fill(this.lakes);
      g.strokeStyle = 'rgba(40,34,26,.55)'; g.lineWidth = 3.6 / v.s; g.stroke(this.main);
      g.strokeStyle = '#f6e7c4'; g.lineWidth = 1.2 / v.s; g.stroke(this.roads); g.lineWidth = 2.1 / v.s; g.stroke(this.main);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const p = ctx.aircraft?.render.position;
    if (p) drawTrail(g, v, this.mini.trail, p.x, p.z);
    drawRunways(g, v, w.meta.airports, guide?.selected ? guide.airport : null, 14);
    if (this.airport) { g.strokeStyle = AMBER; g.lineWidth = 2; g.beginPath(); g.arc(sx(v, this.airport.x), sy(v, this.airport.z), 17, 0, 7); g.stroke(); }
    if (p && guide?.selected) { g.setLineDash([5, 5]); g.strokeStyle = ICE; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(v, p.x), sy(v, p.z)); g.lineTo(sx(v, guide.airport.x), sy(v, guide.airport.z)); g.stroke(); g.setLineDash([]); }
    this._names(g, v);
    const t = ctx.mission?.target;
    if (t) { drawTarget(g, v, t.x, t.z, AMBER, 26); }
    for (const m of this.mini.markers) {
      const x = sx(v, m.x), y = sy(v, m.z);
      drawPlane(g, x, y, m.heading || 0, 8, m.color || ICE);
      if (m.label) this._text(g, m.label, x, y - 16, `600 12px ${F}`, m.color || ICE);
    }
    if (p) drawPlane(g, sx(v, p.x), sy(v, p.z), wrap360(guide?.att.heading ?? 0), 11);
    this._scale(g, v);
  }
  _text(g, s, x, y, font, color) {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(9,17,27,.78)'; g.lineWidth = 3.2; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
  }
  /** Noms par ordre d'importance, sans chevauchement. */
  _names(g, v) {
    const R = this.rects; let n = 0;
    const kept = this._kept || (this._kept = new Uint16Array(this.labels.length));
    for (let i = 0; i < this.labels.length; i++) {
      const l = this.labels[i], k = KIND[l.kind]; l.shown = false;
      if (v.s < k.min) continue;
      const x = sx(v, l.x), y = sy(v, l.z);
      if (x < -60 || y < -20 || x > v.w + 60 || y > v.h + 20) continue;
      if (!l.w) { g.font = k.font; l.w = g.measureText(l.name).width; }
      const peak = l.kind === 'peak' || l.kind === 'bigpeak', dot = l.kind !== 'lake' && l.kind !== 'canyon', dy = l.airport ? 19 + Math.abs(Math.cos(l.airport.runways[0].heading * Math.PI / 180)) * l.airport.runways[0].length * v.s / 2 : dot ? 13 : 0, r = i * 4;
      const hh = l.sub ? 28 : 15, top = y + dy - 7;
      R[r] = x - l.w / 2 - 4; R[r + 1] = dot ? y - 7 : top; R[r + 2] = x + l.w / 2 + 4; R[r + 3] = top + hh;
      let hit = false;
      for (let j = 0; j < n && !hit; j++) { const q = kept[j] * 4; hit = R[r] < R[q + 2] && R[r + 2] > R[q] && R[r + 1] < R[q + 3] && R[r + 3] > R[q + 1]; }
      if (hit) continue;
      kept[n++] = i; l.shown = true;
      if (peak) { g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 5, y + 4); g.lineTo(x - 5, y + 4); g.closePath(); g.lineWidth = 2.500; g.strokeStyle = 'rgba(9,17,27,.8)'; g.stroke(); g.fillStyle = '#fff'; g.fill(); }
      else if (dot && l.kind !== 'airport') { g.beginPath(); g.arc(x, y, l.kind === 'city' ? 4.500 : 3, 0, 7); g.lineWidth = 2.500; g.strokeStyle = 'rgba(9,17,27,.8)'; g.stroke(); g.fillStyle = l.kind === 'bridge' ? '#ffcf8a' : '#fff'; g.fill(); }
      this._text(g, l.name, x, y + dy, k.font, k.color);
      if (l.sub) this._text(g, l.sub, x, y + dy + 13, `500 11px ${F}`, 'rgba(255,255,255,.9)');
    }
  }
  _scale(g, v) {
    let km = 10; for (const c of [0.5, 1, 2, 5, 10]) if (c * 1000 * v.s > 55) { km = c; break; }
    const w = km * 1000 * v.s, x = (this.ctx.systems.hud?.insets?.l || 0) + 18, y = v.h - 20 - (this.ctx.systems.hud?.insets?.b || 0) * 0.5;
    g.strokeStyle = 'rgba(9,17,27,.8)'; g.lineWidth = 4; g.lineCap = 'butt';
    for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y - 4); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.600; }
    this._text(g, km < 1 ? '500 m' : `${km} km`, x + w / 2, y - 10, `600 11px ${F}`, '#fff');
  }
}
