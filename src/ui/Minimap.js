import { addStyle, h } from './dom.js';
import { sizeCanvas } from './hudCanvas.js';
import { AMBER, ICE, drawBase, drawPlane, drawRunways, drawTarget, drawTrail, sx, sy } from './mapDraw.js';
import { MapView } from './MapView.js';
import { MAP_CSS } from './mapStyles.js';

const SIZE = 120, DT = 1 / 30, TRAIL = 400;

/**
 * Mini-carte (nord en haut) et grande carte. ctx.systems.minimap :
 *  .markers : [{ x, z, heading?, label?, color? }], dessinés sur les deux cartes (autres joueurs, repères) ; modifiable à tout instant.
 *  .open() / .close() ; .isOpen
 */
export class Minimap {
  constructor(ctx) {
    this.ctx = ctx;
    this.markers = [];
    this.trail = { x: new Float32Array(TRAIL), z: new Float32Array(TRAIL), n: 0, head: 0, t: 0 };
    this.v = { cx: 0, cz: 0, s: 0.01, w: SIZE, h: SIZE };
    this.img = null; this.t = 0; this.range = 0;
  }

  async init() {
    const { ctx } = this;
    addStyle('af-map-css', MAP_CSS);
    this.canvas = h('canvas');
    this.el = h('button.af-mm', { 'aria-label': 'Ouvrir la carte', onclick: () => this.open() }, this.canvas);
    ctx.uiRoot.append(this.el);
    this.full = new MapView(this);
    ctx.bus.on('state', () => this._show());
    ctx.bus.on('ui:hudVisible', (v) => { this.hudOn = !!v; this._show(); });
    ctx.settings.onChange('hud', (v) => { this.hudOn = v; this._show(); });
    ctx.settings.onChange('minimap', () => this._show());
    ctx.bus.on('spawn', () => { this.trail.n = this.trail.head = 0; this.trail.t = 0; this.range = 0; this.t = 0; });
    this.hudOn = ctx.settings.get('hud');
    this.resize(); this._show();
    const img = new Image();
    img.src = `${import.meta.env?.BASE_URL ?? './'}world/minimap.jpg`;
    try { await img.decode(); this.img = img; } catch { /* la carte reste utilisable sans fond */ }
  }

  get isOpen() { return !!this.full?.on; }
  open() { this.full.open(); }
  close() { this.full.close(); }
  _show() { this.visible = this.ctx.state === 'flying' && this.hudOn && this.ctx.settings.get('minimap'); this.el.classList.toggle('on', this.visible); }
  resize() { if (!this.canvas) return; this.g = sizeCanvas(this.canvas, SIZE, SIZE, Math.min(devicePixelRatio || 1, 3)); this.t = 0; this.full.resize(); }

  update(dt) {
    const { ctx } = this, a = ctx.aircraft;
    if (!a || ctx.paused) return;
    const p = a.render.position, s = a.state;
    this._trail(dt, p);
    if (!this.visible || (this.t -= dt) > 0) return;
    this.t = DT;
    // rayon couvert : 3,5 km à basse vitesse, 12 km en supersonique
    const want = Math.min(12000, 3200 + s.airspeed * 24);
    this.range = this.range ? this.range + (want - this.range) * 0.04 : want;
    const { g, v } = this, guide = ctx.systems.hud?.guidance;
    v.cx = p.x; v.cz = p.z; v.s = SIZE / 2 / this.range;
    drawBase(g, v, this.img, ctx.world.size);
    drawTrail(g, v, this.trail, p.x, p.z);
    drawRunways(g, v, ctx.world.meta.airports, guide?.selected ? guide.airport : null);
    if (guide?.selected) { const r = guide.airport.runways[0]; if (Math.max(Math.abs(r.x - p.x), Math.abs(r.z - p.z)) > this.range) drawTarget(g, v, r.x, r.z, ICE); }
    const t = ctx.mission?.target;
    if (t) drawTarget(g, v, t.x, t.z, AMBER);
    for (const m of this.markers) drawPlane(g, sx(v, m.x), sy(v, m.z), m.heading || 0, 6, m.color || ICE);
    drawPlane(g, SIZE / 2, SIZE / 2, guide?.att.heading ?? s.heading, 8.5);
    g.fillStyle = '#fff'; g.font = '700 10px -apple-system,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', SIZE / 2, 11);
  }

  _trail(dt, p) {
    const t = this.trail;
    if ((t.t -= dt) > 0) return;
    t.t = 0.5;
    const last = (t.head - 1 + TRAIL) % TRAIL;
    if (t.n && Math.hypot(p.x - t.x[last], p.z - t.z[last]) < 60) return;
    t.x[t.head] = p.x; t.z[t.head] = p.z; t.head = (t.head + 1) % TRAIL; t.n = Math.min(TRAIL, t.n + 1);
  }
}
