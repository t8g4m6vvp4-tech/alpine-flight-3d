import { clamp } from './math.js';

/** Voile noir pour les changements de plan ; n'écrit dans le DOM que lorsque sa valeur change. */
export class Fade {
  constructor(root) { this.root = root; this.el = null; this.v = 0; this.rate = 0; this.shown = 0; }
  /** Part du noir et s'éclaircit en `time` secondes. */
  from(time) { this.v = 1; this.rate = 1 / time; }
  update(dt, floor = 0) {
    this.v = Math.max(0, this.v - this.rate * dt);
    const o = Math.round(clamp(Math.max(this.v, floor), 0, 1) * 100) / 100;
    if (o === this.shown) return;
    this.shown = o;
    if (!this.el) {
      if (!this.root || typeof document === 'undefined') return;
      this.el = document.createElement('div');
      this.el.setAttribute('aria-hidden', 'true');
      this.el.style.cssText = 'position:absolute;inset:0;background:#000;pointer-events:none;z-index:0;opacity:0';
      this.root.prepend(this.el);
    }
    this.el.style.visibility = o ? 'visible' : 'hidden'; this.el.style.opacity = o;
  }
  dispose() { this.el?.remove(); this.el = null; }
}
