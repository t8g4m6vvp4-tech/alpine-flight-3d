import { WEATHERS } from '../../weather/presets.js';
import { h } from '../dom.js';
import { button } from '../widgets.js';
import { clock, duration, int, result } from '../format.js';

export function pause(menu) {
  const { ctx, game } = menu, m = ctx.mission, a = ctx.aircraft, s = a?.state;
  const kv = m
    ? [['Temps', typeof m.time === 'number' ? duration(m.time) : null], ['Progression', m.progress?.total ? `${m.progress.done} sur ${m.progress.total}` : null], ['Score', m.score ? result(m.score, 'score') : null], ['Avion', a?.spec.name]]
    : [['Avion', a?.spec.name], ['Altitude', s && `${int(s.position.y)} m`], ['Vitesse', s && `${int(s.ias * 3.6)} km/h`], ['Météo', WEATHERS.find((w) => w.id === ctx.env.weatherId)?.label], ['Heure', clock(ctx.env.timeOfDay)]];
  const el = h('div.shade.mid.pause', null, h('div.panel.card', { role: 'dialog', 'aria-label': 'Pause' }, h('div.cols', null,
    h('div.btns', null,
      button('Reprendre', () => game.resume(), { icon: 'play', cls: 'go' }),
      button('Recommencer', () => game.restart(), { icon: 'restart' }),
      button('Réglages', () => menu.show('settings'), { icon: 'settings' }),
      ctx.systems.minimap && button('Carte', () => ctx.systems.minimap.open(), { icon: 'map' }),
      button(m ? 'Quitter la mission' : 'Quitter le vol', () => game.quitToMenu(), { icon: 'quit' })),
    h('div.side', null,
      h('div.t1', null, m ? m.title : 'Pause'),
      m && h('p.sub', { style: { margin: '6px 0 0', fontSize: '14px' } }, m.objective),
      h('dl.kv', null, kv.filter(([, v]) => v).map(([k, v]) => [h('dt', null, k), h('dd', null, v)]))))));
  return { el, back() { game.resume(); return true; } };
}
