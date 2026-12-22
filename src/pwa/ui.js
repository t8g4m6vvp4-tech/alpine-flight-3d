/** Éléments d'interface du module PWA : écran « tourne ton iPhone », fenêtres et bandeau. DOM uniquement. */
const CSS = `
.af-turn,.af-modal{position:fixed;inset:0;display:none;color:#fff;touch-action:none}
.af-turn.on,.af-modal.on{display:grid;place-items:center}
.af-turn{z-index:9200;background:linear-gradient(#0d1840,#2f3a7e 45%,#8a5a9c 78%,#ee8372);text-align:center}
.af-turn div{padding:24px;max-width:320px}
.af-turn h2{margin:26px 0 8px;font-size:24px;font-weight:800}
.af-turn p{margin:0;font-size:15px;line-height:1.45;color:#e2e0fa}
.af-turn .af-btn{margin-top:22px}
.af-turn svg{width:120px;height:120px;overflow:visible}
.af-turn .ph{transform-origin:60px 60px;animation:af-turn 2.8s cubic-bezier(.6,0,.3,1) infinite}
@keyframes af-turn{0%,18%{transform:rotate(0)}52%,86%{transform:rotate(-90deg)}100%{transform:rotate(0)}}
.af-modal{z-index:9400;background:rgba(6,10,32,.62)}
.af-card{box-sizing:border-box;max-width:min(680px,calc(100vw - 32px - var(--sal) - var(--sar)));max-height:calc(100vh - 20px - var(--sab));max-height:calc(100dvh - 20px - var(--sab));overflow:auto;touch-action:pan-y;overscroll-behavior:contain;padding:20px 24px;border-radius:24px;background:#16204f;box-shadow:0 18px 60px rgba(0,0,0,.5)}
.af-card.small{max-width:min(420px,calc(100vw - 32px));text-align:center}
.af-card h2{margin:0 0 6px;font-size:20px;font-weight:800}
.af-card>p{margin:0 0 14px;font-size:14px;line-height:1.45;color:#cdd4f7}
.af-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:0 0 14px;padding:0;list-style:none}
.af-steps li{padding:10px 12px 12px;border-radius:16px;background:rgba(255,255,255,.07);font-size:13px;line-height:1.38}
.af-steps svg{display:block;width:100%;height:74px;margin-bottom:8px}
.af-steps b{color:#ffd08f}
.af-acts{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}
.af-btn{min-height:44px;padding:0 22px;border:0;border-radius:22px;font:inherit;font-size:15px;font-weight:700;color:#1b1f50;background:linear-gradient(135deg,#fff1c4,#ffb36b);cursor:pointer;touch-action:manipulation}
.af-btn.alt{color:#fff;background:rgba(255,255,255,.16)}
.af-btn:active{transform:scale(.97)}
.af-btn:focus-visible,.af-chip button:focus-visible{outline:3px solid #fff;outline-offset:2px}
.af-chip{position:fixed;z-index:8000;left:50%;top:calc(var(--sat) + 8px);display:flex;align-items:center;gap:4px;box-sizing:border-box;max-width:calc(100vw - 24px - var(--sal) - var(--sar));padding:0 6px 0 16px;min-height:44px;border-radius:22px;background:rgba(16,24,66,.94);box-shadow:0 6px 24px rgba(0,0,0,.35);color:#fff;font-size:14px;font-weight:600;transform:translate(-50%,-90px);opacity:0;visibility:hidden;transition:transform .4s cubic-bezier(.2,.8,.3,1),opacity .3s,visibility 0s .4s}
.af-chip.on{transform:translate(-50%,0);opacity:1;visibility:visible;transition-delay:0s}
.af-chip span{padding:6px 8px 6px 0}
.af-chip button{min-width:44px;min-height:44px;border:0;background:none;color:#ffd08f;font:inherit;font-weight:700;cursor:pointer;touch-action:manipulation}
.af-chip .x{color:#cdd4f7;font-size:20px;font-weight:400}
@media (orientation:portrait){.af-steps{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.af-turn .ph{animation:none;transform:rotate(-90deg)}.af-chip{transition:none}}
`;

const STEP_ART = [
  // bouton Partager
  '<rect x="4" y="20" width="132" height="36" rx="18" fill="#fff" opacity=".14"/><path d="M26 32l-6 6 6 6M46 32l6 6-6 6" stroke="#fff" opacity=".45"/><circle cx="82" cy="38" r="19" fill="#ffb36b" stroke="none"/><path d="M82 42V27M77 31.500l5-5 5 5M77 35h-3v13h16V35h-3" stroke="#1b1f50"/><path d="M110 34h14M110 38h14M110 42h14" stroke="#fff" opacity=".45"/>',
  // ligne « Sur l'écran d'accueil »
  '<rect x="4" y="6" width="132" height="18" rx="7" fill="#fff" opacity=".1" stroke="none"/><rect x="4" y="50" width="132" height="18" rx="7" fill="#fff" opacity=".1" stroke="none"/><rect x="4" y="27" width="132" height="20" rx="7" fill="#ffb36b" stroke="none"/><rect x="114" y="30" width="14" height="14" rx="4" stroke="#1b1f50"/><path d="M121 33.500v7M117.500 37h7M14 37h58" stroke="#1b1f50"/>',
  // icône posée sur l'écran d'accueil
  '<rect x="8" y="4" width="124" height="66" rx="13" fill="#fff" opacity=".1"/><g fill="#fff" opacity=".22" stroke="none"><rect x="22" y="14" width="18" height="18" rx="5"/><rect x="22" y="42" width="18" height="18" rx="5"/><rect x="100" y="14" width="18" height="18" rx="5"/><rect x="100" y="42" width="18" height="18" rx="5"/></g><rect x="51" y="18" width="38" height="38" rx="9" fill="#4a4a9c" stroke="#ffb36b"/><path d="M53 50l11-16 7 10 5-6 11 12v3H53z" fill="#fff" stroke="none"/><circle cx="79" cy="28" r="4" fill="#ffc77a" stroke="none"/>',
].map((d) => `<svg viewBox="0 0 140 74" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`);

const INSTALL_STEPS = [
  'Touche <b>Partager</b> dans la barre du navigateur. Si tu ne le vois pas, ouvre d’abord le menu <b>•••</b>.',
  'Fais défiler la liste et choisis <b>Sur l’écran d’accueil</b>.',
  'Touche <b>Ajouter</b>, puis lance le jeu depuis sa nouvelle icône.',
];

export class PwaUI {
  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    this.turn = this.#el('div', 'af-turn', `<div role="alertdialog" aria-label="Tourne ton iPhone"><svg viewBox="0 0 120 120" fill="none" aria-hidden="true"><g class="ph"><rect x="35" y="12" width="50" height="96" rx="11" fill="#16204f" stroke="#fff" stroke-width="4"/><rect x="51" y="18" width="18" height="4.500" rx="2.250" fill="#fff"/><path transform="rotate(90 60 60)" d="M36 78l17-28 10 14 7-9 16 23z" fill="#ffc77a"/></g></svg><h2>Tourne ton iPhone</h2><p>Le jeu se pilote à l’horizontale. Si l’écran ne pivote pas, désactive le verrouillage de l’orientation dans le centre de contrôle.</p><button type="button" class="af-btn alt" hidden>Continuer ainsi</button></div>`);
    this.modal = this.#el('div', 'af-modal', '');
    this.chip = this.#el('div', 'af-chip', '');
    this.chip.setAttribute('role', 'status');
    this._chipTimer = 0;
  }

  #el(tag, cls, html) {
    const e = document.createElement(tag);
    e.className = cls;
    e.innerHTML = html;
    document.body.appendChild(e);
    return e;
  }

  showTurn(on, onContinue) {
    this.turn.classList.toggle('on', on);
    const b = this.turn.querySelector('button');
    b.hidden = !onContinue;
    b.onclick = onContinue || null;
  }

  /** Fenêtre modale. actions : [{ label, alt?, run }] ; un appui ferme puis exécute. */
  dialog({ title, text, html = '', actions = [], small = true }) {
    const card = document.createElement('div');
    card.className = small ? 'af-card small' : 'af-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', title);
    const h = document.createElement('h2'); h.textContent = title;
    const p = document.createElement('p'); p.textContent = text;
    card.append(h, p);
    if (html) card.insertAdjacentHTML('beforeend', html);
    const row = document.createElement('div'); row.className = 'af-acts';
    for (const a of actions) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = a.alt ? 'af-btn alt' : 'af-btn'; b.textContent = a.label;
      b.onclick = () => { this.closeDialog(); a.run?.(); };
      row.append(b);
    }
    card.append(row);
    this.modal.replaceChildren(card);
    this.modal.classList.add('on');
    row.querySelector('button')?.focus({ preventScroll: true });
  }
  closeDialog() { this.modal.classList.remove('on'); this.modal.replaceChildren(); }

  installHelp({ intro, onClose }) {
    this.dialog({
      title: 'Installe Alpine Flight sur ton écran d’accueil', text: intro, small: false,
      html: `<ol class="af-steps">${INSTALL_STEPS.map((t, i) => `<li>${STEP_ART[i]}<b>${i + 1}.</b> ${t}</li>`).join('')}</ol>`,
      actions: [{ label: 'Compris', run: onClose }],
    });
  }

  /** Bandeau discret en haut. { text, action?: {label, run}, onClose?, duration? (s) } */
  showChip({ text, action, onClose, duration = 0 }) {
    clearTimeout(this._chipTimer);
    const s = document.createElement('span'); s.textContent = text;
    const kids = [s];
    if (action) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = action.label;
      b.onclick = () => { this.hideChip(); action.run(); };
      kids.push(b);
    }
    if (onClose) {
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Fermer');
      x.onclick = () => { this.hideChip(); onClose(); };
      kids.push(x);
    }
    this.chip.replaceChildren(...kids);
    this.chip.classList.add('on');
    if (duration) this._chipTimer = setTimeout(() => this.hideChip(), duration * 1000);
  }
  hideChip() { clearTimeout(this._chipTimer); this.chip.classList.remove('on'); }
}
