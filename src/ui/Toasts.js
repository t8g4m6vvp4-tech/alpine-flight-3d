import { h, svg } from './dom.js';
import { ICON } from './icons.js';

const MAX = 3;
/** Messages brefs : bus 'toast' { text, kind: info|success|warn, duration (s) }. Un même texte est prolongé, pas répété. */
export class Toasts {
  constructor(ctx) {
    this.items = [];
    this.root = h('div.af-toasts', { role: 'status', 'aria-live': 'polite' });
    ctx.uiRoot.append(this.root);
    ctx.bus.on('toast', (t) => this.push(t || {}));
    ctx.bus.on('state', (s) => { this.root.classList.toggle('menu', s !== 'flying'); if (s === 'results') while (this.items.length) this._remove(this.items[0]); });
  }
  push({ text, kind = 'info', duration = 2.4 }) {
    if (!text) return;
    const same = this.items.find((i) => i.text === text);
    if (same) { same.t = duration; return; }
    while (this.items.length >= MAX) this._remove(this.items[0]);
    const el = h(`div.toast.${kind}`, null, svg(kind === 'warn' ? ICON.warn : kind === 'success' ? ICON.check : ICON.info), h('span', null, text));
    this.items.push({ text, t: duration, el });
    this.root.append(el);
    requestAnimationFrame(() => el.classList.add('on'));
  }
  _remove(it) { this.items.splice(this.items.indexOf(it), 1); it.el.classList.remove('on'); setTimeout(() => it.el.remove(), 220); }
  update(dt) { for (let i = this.items.length - 1; i >= 0; i--) { const it = this.items[i]; if ((it.t -= dt) <= 0) this._remove(it); } }
}
