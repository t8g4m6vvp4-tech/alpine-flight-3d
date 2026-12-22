import { QUALITY } from '../../core/Quality.js';
import { BUILD } from '../../diag/journal.js';
import { h, svg } from '../dom.js';
import { ICON } from '../icons.js';
import { button, iconButton, segmented, slider, toggle } from '../widgets.js';

const QUALITY_NOTE = {
  eco: 'Fluidité et autonomie avant tout : ni ombres ni effets, forêts allégées.',
  balanced: 'Ombres et nuages en volume, décor un peu allégé. Bon choix pour jouer longtemps.',
  high: 'Forêts denses, rayons de soleil et textures fines. Recommandé sur iPhone 16 Pro Max.',
  ultra: 'Tous les effets, portée maximale. L’appareil chauffe et la batterie baisse plus vite.',
};
const TABS = [['graphics', 'Graphismes'], ['controls', 'Pilotage'], ['camera', 'Caméra'], ['sound', 'Son'], ['ui', 'Interface'], ['data', 'Données']];
const pct = (v) => `${Math.round(v * 100)} %`;
let lastTab = 'graphics';

export function settings(menu, params = {}) {
  const { ctx } = menu, s = ctx.settings, input = ctx.systems.input;
  let tab = params.tab || lastTab;
  const body = h('div.scroll'), nav = h('nav', { role: 'tablist', 'aria-label': 'Rubriques' });

  const opt = (title, note, control, col) => h(`div.opt${col ? '.col' : ''}`, null, h('div', null, h('b', null, title), note && h('small', null, note)), control);
  const sw = (key, title, note) => opt(title, note, toggle(s.get(key), (v) => { s.set(key, v); ctx.bus.emit('ui:toggle', key); }, title));
  const range = (key, title, note, min, max, step = 0.05, format = pct) => {
    const out = h('output', null, format(s.get(key)));
    return opt(title, note, h('div.slw', null, slider({ min, max, step, value: s.get(key), label: title, format, onInput: (v) => { s.set(key, v); out.textContent = format(v); } }), out));
  };

  const pages = {
    graphics() {
      const note = h('small', null, QUALITY_NOTE[s.get('quality')]);
      return [
        h('div.opt.col', null, h('div', null, h('b', null, 'Qualité'), note), segmented(Object.values(QUALITY).map((q) => ({ id: q.id, label: q.label })), s.get('quality'), (v) => { note.textContent = QUALITY_NOTE[v]; s.set('quality', v); }, 'Qualité graphique')),
        opt('Images par seconde', '120 exige un écran ProMotion et une qualité modérée', segmented([30, 60, 120].map((v) => ({ id: v, label: String(v) })), s.get('targetFps'), (v) => s.set('targetFps', v), 'Images par seconde')),
        sw('dynamicResolution', 'Résolution dynamique', 'Baisse la netteté un instant plutôt que la fluidité'),
        sw('showFps', 'Compteur d’images', 'Affiché en vol, près de la mini-carte'),
      ];
    },
    controls() {
      const gyro = toggle(s.get('gyro'), (v) => {
        if (!v) { input?.disableGyro(); return; }
        const p = input?.enableGyro();            // doit rester dans le geste : iOS demande l'autorisation
        if (!p) { gyro.set(false); return; }
        p.then((ok) => { gyro.set(ok); });
      }, 'Gyroscope');
      return [
        opt('Mode', 'Assisté : l’avion se stabilise tout seul. Simulation : commandes directes.', segmented([{ id: 'assisted', label: 'Assisté' }, { id: 'simulation', label: 'Simulation' }], s.get('flightMode'), (v) => s.set('flightMode', v), 'Mode de pilotage')),
        range('sensitivity', 'Sensibilité du manche', null, 0.4, 1.8),
        range('expo', 'Courbe progressive', 'Plus de finesse autour du centre', 0, 0.8),
        sw('invertPitch', 'Inverser le tangage', 'Pousser vers le haut fait monter l’avion'),
        sw('invertRoll', 'Inverser le roulis'),
        sw('autoRudder', 'Palonnier automatique', 'Garde les virages symétriques'),
        opt('Gyroscope', 'Pilote en inclinant l’iPhone', gyro),
        range('gyroSensitivity', 'Sensibilité du gyroscope', null, 0.4, 2),
        opt('Position neutre', 'Tiens l’iPhone comme en vol, puis recentre', button('Recentrer', () => { input?.recenterGyro(); ctx.bus.emit('toast', { text: 'Position neutre enregistrée', kind: 'success' }); }, { icon: 'locate' })),
        opt('Commandes à l’écran', 'Déplace chaque commande où tu veux', button('Personnaliser', () => input?.openLayoutEditor(() => draw()), { icon: 'controls' })),
        range('controlsScale', 'Taille des commandes', null, 0.8, 1.3),
        range('controlsOpacity', 'Opacité des commandes', null, 0.2, 1),
        sw('leftHanded', 'Mode gaucher', 'Manche à gauche, gaz à droite'),
        sw('haptics', 'Vibrations', 'Sur les appareils qui le permettent'),
      ];
    },
    camera: () => [
      range('cameraZoom', 'Distance de la caméra', null, 0.6, 1.6),
      range('cameraShake', 'Secousses', 'Turbulences, postcombustion, atterrissages', 0, 1.5),
    ],
    sound: () => [
      opt('Son', null, toggle(!s.get('muted'), (v) => s.set('muted', !v), 'Son')),
      range('volume', 'Volume général', null, 0, 1),
      range('engineVolume', 'Moteur', null, 0, 1.5),
      range('ambientVolume', 'Vent et ambiance', null, 0, 1.5),
    ],
    ui: () => [
      opt('Instruments de vol', 'Le bouton du haut les masque aussi en vol', toggle(s.get('hud'), (v) => { s.set('hud', v); ctx.bus.emit('ui:hudVisible', v); }, 'Instruments de vol')),
      sw('minimap', 'Mini-carte'),
      opt('Vecteur vitesse', 'Chasseur : montre où va réellement l’avion', toggle(menu.prefs.get('flightVector'), (v) => menu.prefs.set('flightVector', v), 'Vecteur vitesse')),
      sw('dayCycle', 'Cycle du jour', 'L’heure avance pendant le vol'),
      sw('flightTips', 'Félicitations en vol', 'Figures, passages sous les ponts et beaux atterrissages'),
      opt('Aide de pilotage', 'Quatre conseils au prochain vol libre', button('Revoir', () => { menu.prefs.set('tutorialSeen', false); ctx.bus.emit('toast', { text: 'L’aide s’affichera au prochain vol', kind: 'info' }); })),
    ],
    data() {
      const danger = (label, done, run) => { const b = button(label, () => { if (b.dataset.sure) { run(); delete b.dataset.sure; b.textContent = label; ctx.bus.emit('toast', { text: done, kind: 'success' }); } else { b.dataset.sure = '1'; b.textContent = 'Confirmer'; } }, { cls: 'bad' }); return b; };
      const missions = ctx.systems.missions;
      return [
        opt('Réglages', 'Graphismes, commandes, son et derniers choix reviennent à leur valeur d’origine', danger('Réinitialiser', 'Réglages réinitialisés', () => { input?.disableGyro(); s.resetAll(); menu.prefs.reset(); ctx.bus.emit('ui:hudVisible', s.get('hud')); })),
        missions?.clearRecords && opt('Records', 'Efface les médailles et les meilleurs résultats', danger('Effacer', 'Records effacés', () => missions.clearRecords())),
        opt('Version', BUILD, ctx.game.diag && button('Diagnostic', () => ctx.game.diag.open())),
      ];
    },
  };

  const draw = () => {
    lastTab = tab;
    nav.replaceChildren(...TABS.map(([id, label]) => h('button', { role: 'tab', 'aria-selected': String(id === tab), onclick: () => { tab = id; draw(); body.scrollTop = 0; } }, svg(ICON[id]), label)));
    body.replaceChildren(...pages[tab]().filter(Boolean));
  };
  draw();
  const el = h('div.shade', null,
    h('div.head', null, iconButton('back', 'Retour', () => menu.back()), h('span.t1', null, 'Réglages')),
    h('div.set', null, nav, h('div.panel', null, body)));
  return { el };
}
