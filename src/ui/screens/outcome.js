import { h } from '../dom.js';
import { button } from '../widgets.js';
import { MEDALS, crashText, duration, result } from '../format.js';
import { goals, medalEl } from './missions.js';

/** Accident en vol libre ou en mission. */
export function crash(menu, { reason } = {}) {
  const { game, ctx } = menu, t = crashText(reason), m = ctx.mission;
  const el = h('div.shade.mid', null, h('div.panel.card', { role: 'alertdialog', 'aria-label': t.title },
    h('div.t1', null, t.title), h('p.sub', { style: { margin: '6px 0 0', fontSize: '14.5px', lineHeight: 1.4 } }, t.advice),
    m && h('p.sub', { style: { margin: '8px 0 0' } }, `Mission « ${m.title} » interrompue${typeof m.time === 'number' ? ` après ${duration(m.time)}` : ''}.`),
    h('div.acts', null,
      button('Recommencer', () => game.restart(), { icon: 'restart', cls: 'go' }),
      !m && button('Repartir en altitude', () => menu.flyAgain(), { icon: 'sky' }),
      button('Menu', () => game.quitToMenu(), { icon: 'quit' }))));
  return { el, back: () => true };
}

/** Fin de mission. d = { id, value, unit, medal, isRecord, details, reason, success }. */
export function results(menu, d = {}) {
  const { game, ctx } = menu, sys = ctx.systems.missions, list = sys?.list || [];
  const i = list.findIndex((m) => m.id === d.id), m = list[i], next = d.success && i >= 0 ? list[i + 1] : null;
  const toMenu = () => { game.quitToMenu(); if (m) menu.show('missions', { id: m.id }); };
  const el = h('div.shade.mid', null, h('div.panel.card', { role: 'dialog', 'aria-label': 'Résultat de la mission' },
    h('div.res', null, medalEl(d.success ? d.medal : 'none', 'big-medal'), h('div', { style: { minWidth: 0 } },
      h('div.sub', null, m?.title || 'Mission'),
      d.success ? h('div.v.num', null, result(d.value, d.unit), d.isRecord && h('span.badge', null, 'Record')) : h('div.t1', null, 'Mission échouée'),
      h('div', { style: { marginTop: '4px', fontWeight: 600 } }, d.success ? (MEDALS[d.medal] ? `Médaille ${{ gold: 'd’or', silver: 'd’argent', bronze: 'de bronze' }[d.medal]}` : 'Terminée, sans médaille') : d.reason || 'Objectif non atteint'))),
    d.details?.length > 0 && h('dl.kv.scroll', { style: { marginTop: '14px', minHeight: 0 } }, d.details.map((x) => [h('dt', null, x.label), h('dd.num', null, String(x.value))])),
    m && h('div', { style: { marginTop: '14px', marginBottom: '-10px' } }, goals(m)),
    h('div.acts', null,
      button('Recommencer', () => game.restart(), { icon: 'restart', cls: next ? '' : 'go' }),
      next && button('Mission suivante', () => menu.flyMission(next.id, (next.aircraft || []).includes(ctx.aircraft?.id) ? ctx.aircraft.id : next.aircraft?.[0] || 'trainer'), { icon: 'next', cls: 'go' }),
      button('Menu', toMenu, { icon: 'quit' }))));
  return { el, back: () => true };
}
