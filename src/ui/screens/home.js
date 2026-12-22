import { SPECS } from '../../physics/aircraftSpecs.js';
import { WEATHERS } from '../../weather/presets.js';
import { h, svg } from '../dom.js';
import { ICON } from '../icons.js';
import { button } from '../widgets.js';
import { clock } from '../format.js';

export function home(menu) {
  const { ctx } = menu, pwa = ctx.systems.pwa;
  const where = menu.prefs.get('startKind') === 'air' ? menu.place.name : menu.airport.name;
  const install = pwa?.showInstallHelp && !pwa.status?.standalone && button('Installer', () => pwa.showInstallHelp(), { icon: 'install' });
  const el = h('div.home', null,
    h('h1.brand', null, h('span', null, 'ALPINE'), h('span', null, 'FLIGHT ', h('em', null, '3D'))),
    h('button.cta', { onclick: () => menu.show('freeFlight') }, svg(ICON.plane),
      h('span', null, h('b', null, 'Vol libre'), h('small', null, `${SPECS[menu.aircraft].name}, ${where}`), h('small', null, `${WEATHERS.find((w) => w.id === menu.weather).label}, ${clock(ctx.settings.get('lastTime'))}`)), svg(ICON.next)),
    h('div.dock', null,
      button('Missions', () => menu.show('missions'), { icon: 'missions' }),
      button('Records', () => menu.show('records'), { icon: 'records' }),
      ctx.systems.minimap && button('Carte', () => ctx.systems.minimap.open(), { icon: 'map' }),
      button('Réglages', () => menu.show('settings'), { icon: 'settings' }),
      install));
  return { el };
}
