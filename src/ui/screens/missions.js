import { SPECS } from '../../physics/aircraftSpecs.js';
import { h, svg } from '../dom.js';
import { ICON, medal } from '../icons.js';
import { button, iconButton, segmented } from '../widgets.js';
import { DIFFICULTY, MEDALS, date, result } from '../format.js';

export const medalEl = (kind, cls = 'md') => svg(medal(kind || 'none'), cls);
export const goals = (m) => h('div.goals', null, Object.keys(MEDALS).filter((k) => m.medals?.[k] != null).map((k) => h('div', { 'aria-label': `${MEDALS[k]} : ${result(m.medals[k], m.unit)}` }, medalEl(k), h('span.num', null, result(m.medals[k], m.unit)))));
export const noMissions = (text = 'Aucune mission n’est disponible pour le moment.') => h('div.empty', null, svg(ICON.missions), text);

export function missions(menu, params = {}) {
  const sys = menu.ctx.systems.missions, all = sys?.list || [];
  const cats = (sys?.categories || []).filter((c) => all.some((m) => m.category === c.id));
  let mission = all.find((m) => m.id === params.id) || null;
  let cat = mission?.category || params.category || cats[0]?.id;
  const list = h('div.mlist.scroll'), detail = h('div.mdet'), tabs = h('div.tabs', { role: 'tablist', 'aria-label': 'Catégories' });

  const drawTabs = () => tabs.replaceChildren(...cats.map((c) => h('button', { role: 'tab', 'aria-selected': String(c.id === cat), onclick: () => { cat = c.id; mission = all.find((m) => m.category === c.id); draw(); } }, c.label)));
  const row = (m) => {
    const best = sys.getRecords?.(m.id)?.[0];
    return h('button.row', { 'aria-checked': String(m === mission), role: 'radio', onclick: () => { mission = m; if (cat !== m.category) { cat = m.category; drawTabs(); } drawList(); drawDetail(); } },
      medalEl(sys.bestMedal?.(m.id)), h('span', null, h('b', null, m.title), h('small', null, DIFFICULTY[m.difficulty] || '')), h('span.val.num', null, best ? result(best.value, m.unit) : ''));
  };
  const drawList = () => {
    const y = list.scrollTop;
    list.replaceChildren(...cats.map((c) => [h('div.grp', { 'data-cat': c.id }, c.label), all.filter((m) => m.category === c.id).map(row)]).flat(2));
    list.scrollTop = y;
  };
  const drawDetail = () => {
    const m = mission; params.id = m.id;
    const planes = (m.aircraft?.length ? m.aircraft : ['trainer']).filter((p) => SPECS[p]);
    const saved = menu.prefs.get('missionAircraft')[m.id];
    let plane = planes.includes(saved) ? saved : planes.includes(menu.aircraft) ? menu.aircraft : planes[0];
    const recs = (sys.getRecords?.(m.id) || []).slice(0, 3);
    detail.replaceChildren(
      h('div.scroll', null,
        h('div.t1', null, m.title),
        h('div.sub', null, h('span.diff', { 'aria-hidden': 'true' }, [1, 2, 3].map((i) => h(`i${i <= m.difficulty ? '.on' : ''}`))), DIFFICULTY[m.difficulty], planes.length === 1 ? `, ${SPECS[plane].name}` : ''),
        h('p', null, m.description), goals(m),
        planes.length > 1 && segmented(planes.map((p) => ({ id: p, label: SPECS[p].name })), plane, (p) => { plane = p; menu.prefs.set('missionAircraft', { ...menu.prefs.get('missionAircraft'), [m.id]: p }); }, 'Avion'),
        recs.length > 0 && h('table.tbl', { style: { marginTop: '10px' } }, recs.map((r) => h('tr', null, h('td', null, h('b.num', null, result(r.value, m.unit))), h('td', null, MEDALS[r.medal] || ''), h('td', null, `${SPECS[r.aircraftId]?.name || ''}${r.date ? `, ${date(r.date)}` : ''}`))))),
      h('div.foot', null, button('Lancer la mission', () => { menu.ctx.bus.emit('ui:start'); menu.flyMission(m.id, plane); }, { cls: 'go' })));
  };
  const draw = () => {
    mission = mission || all.find((m) => m.category === cat); drawTabs(); drawList();
    if (mission) drawDetail();
    // amène la catégorie choisie en haut de la liste et son onglet dans le cadre
    const g = list.querySelector(`[data-cat="${cat}"]`), t = tabs.querySelector('[aria-selected=true]');
    if (g) list.scrollTop = g.offsetTop - list.offsetTop;
    if (t) tabs.scrollLeft = t.offsetLeft - tabs.offsetLeft - 40;
  };
  const el = h('div.shade', null,
    h('div.head', null, iconButton('back', 'Retour', () => menu.back()), h('span.t1', null, 'Missions'), tabs),
    all.length ? h('div.split', null, h('div.panel', null, list), h('div.panel', null, detail)) : h('div.split', { style: { gridTemplateColumns: '1fr' } }, h('div.panel', null, noMissions())));
  if (all.length) { draw(); requestAnimationFrame(draw); }        // seconde passe : positions connues une fois affiché
  return { el };
}
