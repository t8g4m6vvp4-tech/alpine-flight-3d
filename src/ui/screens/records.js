import { SPECS } from '../../physics/aircraftSpecs.js';
import { h } from '../dom.js';
import { iconButton } from '../widgets.js';
import { MEDALS, date, result } from '../format.js';
import { medalEl, noMissions } from './missions.js';

export function records(menu) {
  const sys = menu.ctx.systems.missions, all = sys?.list || [];
  const count = { gold: 0, silver: 0, bronze: 0 };
  const done = [];
  for (const m of all) {
    const k = sys.bestMedal?.(m.id), r = sys.getRecords?.(m.id)?.[0];
    if (k in count) count[k]++;
    if (r) done.push([m, r, k]);
  }
  const label = (id) => sys.categories?.find((c) => c.id === id)?.label || '';
  const el = h('div.shade', null,
    h('div.head', null, iconButton('back', 'Retour', () => menu.back()), h('span.t1', null, 'Records'),
      h('div.tally', { 'aria-label': `${count.gold} or, ${count.silver} argent, ${count.bronze} bronze` }, Object.keys(MEDALS).map((k) => h('span', null, medalEl(k), h('span.num', null, String(count[k])))))),
    h('div.split', { style: { gridTemplateColumns: '1fr' } }, h('div.panel', null,
      done.length ? h('div.mlist.scroll', null, done.map(([m, r, k]) => h('button.row', { onclick: () => menu.show('missions', { id: m.id }) }, medalEl(k),
        h('span', null, h('b', null, m.title), h('small', null, `${label(m.category)}${SPECS[r.aircraftId] ? `, ${SPECS[r.aircraftId].name}` : ''}${r.date ? `, ${date(r.date)}` : ''}`)), h('span.num.t2', null, result(r.value, m.unit)))))
        : noMissions(all.length ? 'Tes meilleurs résultats apparaîtront ici après ta première mission réussie.' : undefined))));
  return { el };
}
