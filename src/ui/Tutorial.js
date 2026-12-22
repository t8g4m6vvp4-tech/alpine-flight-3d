import { h } from './dom.js';

/** Aide du premier vol : quatre cartes courtes, commande désignée par un cadre ; le jeu continue. */
const STEPS = [
  { on: ['throttle'], title: 'Mets les gaz', text: 'Glisse la manette de gauche vers le haut. L’avion accélère et décolle presque seul.', keys: 'Maintiens Maj pour pousser les gaz, Ctrl pour les réduire.', done: (c, s) => c.throttle > 0.85 },
  { on: ['stick'], title: 'Dirige l’avion', text: 'Pose le pouce à droite : tire vers le bas pour monter, incline à gauche ou à droite pour virer.', keys: 'Flèches : bas pour monter, gauche et droite pour virer.', done: (c, s) => !s.onGround && s.agl > 60 },
  { on: ['camera', 'hud', 'pause'], title: 'Regarde autour de toi', text: 'Glisse le doigt au centre pour tourner la vue, pince pour zoomer. Touche la mini-carte pour choisir où aller.', keys: 'C change de caméra, P met en pause. Clique la mini-carte pour choisir où aller.' },
  { on: ['flaps', 'brake'], title: 'Pour atterrir', text: 'Sors les volets, réduis les gaz et garde les losanges bleus centrés. Arrondis au ras du sol, puis freine.', keys: 'F sort les volets, B freine. Garde les losanges bleus centrés, puis arrondis au ras du sol.' },
];

export class Tutorial {
  constructor(menu) {
    this.menu = menu; this.ctx = menu.ctx; this.i = -1; this.hold = 0;
    this.root = h('div.af-tuto'); this.root.style.display = 'none';
    this.ctx.uiRoot.append(this.root);
    this.ctx.bus.on('state', (s) => { if (this.i >= 0) this.root.style.display = s === 'flying' ? '' : 'none'; });
    this.ctx.bus.on('input:layout', () => { if (this.i >= 0) this._draw(); });
  }
  maybeStart() {
    const d = this.ctx.game.debug;
    if (this.i >= 0 || this.menu.prefs.get('tutorialSeen') || d.auto || this.ctx.game.lastStart?.missionId) return;
    this.start();
  }
  start() { this.i = 0; this.root.style.display = ''; this._draw(); }
  stop() { this.i = -1; this.root.style.display = 'none'; this.root.replaceChildren(); }
  finish() { this.menu.prefs.set('tutorialSeen', true); this.stop(); }
  next() { if (this.i >= STEPS.length - 1) this.finish(); else { this.i++; this.hold = 0; this._draw(); } }
  update(dt) {
    if (this.i < 0 || this.ctx.state !== 'flying') return;
    const st = STEPS[this.i], a = this.ctx.aircraft;
    if (st.done && a && st.done(this.ctx.controls, a.state)) { if ((this.hold += dt) > 1.2) this.next(); } else this.hold = 0;
  }
  _draw() {
    const st = STEPS[this.i], input = this.ctx.systems.input, touch = input?.mode !== 'keys', rects = touch ? input?.occupiedRects?.() || {} : {};
    const rings = [];
    for (const id of st.on) {
      const r = rects[id]; if (!r) continue;
      const e = h('div.ring'); e.style.cssText = `width:${(r.w + 10).toFixed(1)}px;height:${(r.h + 10).toFixed(1)}px;transform:translate(${(r.x - 5).toFixed(1)}px,${(r.y - 5).toFixed(1)}px);${id === 'stick' ? 'border-radius:50%' : ''}`;
      rings.push(e);
    }
    const last = this.i === STEPS.length - 1;
    this.root.replaceChildren(...rings, h('div.tc', { role: 'dialog', 'aria-label': 'Aide de pilotage' },
      h('b', null, st.title), h('p', null, touch ? st.text : st.keys),
      h('div.nav', null, h('button', { onclick: () => this.finish() }, last ? '' : 'Passer'), h('div.dots', null, STEPS.map((_, i) => h(`i${i === this.i ? '.on' : ''}`))), h('button', { onclick: () => this.next() }, last ? 'Compris' : 'Suivant'))));
  }
}
