/** Personnalisation des commandes : glisser chaque élément, taille, opacité, mode gaucher. */
import { SIZE, toFraction } from './layout.js';
import { clamp } from './curves.js';

const RANGES = { scale: [0.8, 1.3], opacity: [0.2, 1] };

export class LayoutEditor {
  constructor(input, onClose) {
    this.input = input; this.touch = input.touch; this.onClose = onClose;
    const s = input.settings;
    this.d = {
      scale: s.get('controlsScale'), opacity: s.get('controlsOpacity'), leftHanded: s.get('leftHanded'),
      custom: structuredClone(s.get('controlsLayout')) || {},
    };
    this.drag = null;
    this._panel();
    this.touch.editor = this;
    this.touch.root.classList.add('edit', 'touch');
    for (const id in SIZE) this.touch.setVisible(id, true);
    this._key = (e) => { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(false); } };
    addEventListener('keydown', this._key, true);
    this.apply();
  }

  _panel() {
    const root = this.touch.root;
    this.map = document.createElement('div'); this.map.className = 'afi-map'; this.map.textContent = 'Mini-carte';
    const p = this.el = document.createElement('div');
    p.className = 'afi-ed'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Disposition des commandes');
    p.innerHTML = `<p>Fais glisser chaque commande où tu veux.</p>
      <div class="afi-row"><span>Taille</span><div class="afi-sl" data-k="scale"><i></i></div><output></output></div>
      <div class="afi-row"><span>Opacité</span><div class="afi-sl" data-k="opacity"><i></i></div><output></output></div>
      <div class="afi-row"><button data-a="left">Gaucher</button><button data-a="reset">Par défaut</button></div>
      <div class="afi-row" style="margin-top:8px"><button data-a="cancel">Annuler</button><button data-a="save" class="ok">Enregistrer</button></div>`;
    // Sous les commandes : une commande posée devant le panneau reste saisissable.
    root.insertBefore(p, this.touch.zone); root.insertBefore(this.map, p);
    p.addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'left') { this.d.leftHanded = !this.d.leftHanded; this.apply(); }
      if (a === 'reset') { Object.assign(this.d, { scale: 1, opacity: 0.55, leftHanded: false, custom: {} }); this.apply(); }
      if (a === 'cancel') this.close(false);
      if (a === 'save') this.close(true);
    });
    this.sliders = [...p.querySelectorAll('.afi-sl')].map((el) => {
      const k = el.dataset.k, [a, b] = RANGES[k];
      el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', k === 'scale' ? 'Taille' : 'Opacité');
      const set = (v) => { this.d[k] = Math.round(clamp(v, a, b) * 100) / 100; this.apply(); };
      const at = (e) => { const r = el.getBoundingClientRect(); set(a + ((e.clientX - r.left - 11) / (r.width - 22)) * (b - a)); };
      el.addEventListener('pointerdown', (e) => { e.stopPropagation(); el.setPointerCapture(e.pointerId); at(e); });
      el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture(e.pointerId)) { e.stopPropagation(); at(e); } });
      el.addEventListener('keydown', (e) => {
        const s = { ArrowLeft: -0.05, ArrowDown: -0.05, ArrowRight: 0.05, ArrowUp: 0.05 }[e.code];
        if (s) { e.preventDefault(); set(this.d[k] + s); }
      });
      return { el, k, a, b, knob: el.firstElementChild, out: el.nextElementSibling };
    });
    this.leftBtn = p.querySelector('[data-a=left]');
  }

  apply() {
    this.touch.applyLayout(this.d);
    const ins = this.touch.insets(), h = this.touch.h;
    this.map.style.cssText = `left:${ins.l + 8}px;top:${ins.t + 8}px;width:120px;height:120px`;
    this.el.style.top = `${Math.max(8, (h - this.el.offsetHeight) / 2)}px`;
    for (const s of this.sliders) {
      const v = this.d[s.k], t = (v - s.a) / (s.b - s.a);
      s.knob.style.transform = `translateX(${t * (s.el.clientWidth - 22)}px)`;
      s.out.textContent = `${Math.round(v * 100)}%`;
      s.el.setAttribute('aria-valuenow', Math.round(v * 100));
    }
    this.leftBtn.setAttribute('aria-pressed', !!this.d.leftHanded);
  }

  down(id, e) {
    if (this.drag || !SIZE[id]) return;
    const el = this.touch.c[id].el, q = this.touch.layout[id];
    this.drag = { id, pid: e.pointerId, ox: q.x - e.clientX, oy: q.y - e.clientY };
    el.setPointerCapture(e.pointerId); el.classList.add('act');
  }
  move(e) {
    const g = this.drag;
    if (!g || e.pointerId !== g.pid) return;
    const { w, h } = this.touch;
    this.d.custom[g.id] = toFraction(g.id, clamp(e.clientX + g.ox, 0, w), clamp(e.clientY + g.oy, 0, h), w, h, this.d.leftHanded);
    this.apply();
  }
  up(e) {
    if (!this.drag || e.pointerId !== this.drag.pid) return;
    this.touch.c[this.drag.id].el.classList.remove('act');
    this.drag = null;
  }

  close(save) {
    const s = this.input.settings, d = this.d;
    if (this.drag) this.up({ pointerId: this.drag.pid });
    removeEventListener('keydown', this._key, true);
    this.touch.editor = null;
    this.touch.root.classList.remove('edit');
    this.el.remove(); this.map.remove();
    if (save) {
      s.set('controlsLayout', Object.keys(d.custom).length ? d.custom : null);
      s.set('controlsScale', d.scale); s.set('controlsOpacity', d.opacity); s.set('leftHanded', !!d.leftHanded);
    }
    this.input.editorClosed();
    this.onClose?.(save);
  }
}
