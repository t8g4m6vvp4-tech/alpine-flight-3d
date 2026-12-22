/** Composants tactiles des menus : interrupteur, choix, curseur. Cibles ≥ 44 pt, clavier géré. */
import { h, svg } from './dom.js';
import { ICON } from './icons.js';
import { clamp } from './nav.js';

export const iconButton = (icon, label, onclick, cls = 'ib') => h(`button.${cls}`, { 'aria-label': label, onclick }, svg(ICON[icon]));
export const button = (label, onclick, { icon, cls = '', ...props } = {}) => h(`button.btn${cls ? `.${cls}` : ''}`, { onclick, ...props }, icon && svg(ICON[icon]), label);

export function toggle(value, onChange, label) {
  const b = h('button.sw', { role: 'switch', 'aria-label': label, 'aria-checked': String(!!value), onclick: () => { b.set(b.getAttribute('aria-checked') !== 'true'); onChange(b.getAttribute('aria-checked') === 'true', b); } });
  b.set = (v) => b.setAttribute('aria-checked', String(!!v));
  return b;
}

/** items : [{ id, label }]. */
export function segmented(items, value, onChange, label, cls = 'seg', render = (it) => it.label) {
  const box = h(`div.${cls}`, { role: 'radiogroup', 'aria-label': label });
  const btns = items.map((it) => h('button', { role: 'radio', 'aria-label': it.aria, onclick: () => { box.set(it.id); onChange(it.id); } }, render(it)));
  box.append(...btns);
  box.set = (v) => btns.forEach((b, i) => b.setAttribute('aria-checked', String(items[i].id === v)));
  box.set(value);
  return box;
}

/** Curseur continu : le doigt peut partir de n'importe où sur la piste ; un défilement vertical reste possible. */
export function slider({ min, max, step, value, onInput, label, format = (v) => String(v) }) {
  const fill = h('div.fill'), th = h('div.th');
  const el = h('div.sl', { role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max }, fill, th);
  let v = value, w = 0;
  const draw = () => {
    const t = (v - min) / (max - min);
    th.style.transform = `translateX(${(t * Math.max(0, w - 26)).toFixed(1)}px)`;
    fill.style.transform = `scaleX(${t.toFixed(4)})`;
    el.setAttribute('aria-valuenow', v); el.setAttribute('aria-valuetext', format(v));
  };
  const put = (x, user) => {
    const n = clamp(Math.round(x / step) * step, min, max);
    if (Math.abs(n - v) < 1e-9 && user) return;
    v = +n.toFixed(4); draw();
    if (user) onInput(v);
  };
  const at = (e) => { const r = el.getBoundingClientRect(); w = r.width; put(min + ((e.clientX - r.left - 13) / (r.width - 26)) * (max - min), true); };
  let id = null, x0 = 0, y0 = 0, live = false;
  el.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; live = false; });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    if (!live && Math.abs(e.clientX - x0) > 4 && Math.abs(e.clientX - x0) >= Math.abs(e.clientY - y0)) { live = true; el.setPointerCapture(id); }
    if (live) at(e);
  });
  el.addEventListener('pointerup', (e) => { if (e.pointerId !== id) return; id = null; at(e); });
  el.addEventListener('pointercancel', (e) => { if (e.pointerId === id) id = null; });
  el.addEventListener('keydown', (e) => {
    const s = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (s) { e.preventDefault(); e.stopPropagation(); put(v + s * step, true); }
  });
  el.set = (n) => put(n, false);
  el.fill = fill;
  new ResizeObserver(() => { w = el.clientWidth; draw(); }).observe(el);
  draw();
  return el;
}
