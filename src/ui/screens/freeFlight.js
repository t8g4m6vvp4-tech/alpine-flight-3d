import { SPECS } from '../../physics/aircraftSpecs.js';
import { WEATHERS } from '../../weather/presets.js';
import { h, svg } from '../dom.js';
import { ICON, SILHOUETTE } from '../icons.js';
import { button, iconButton, segmented, slider } from '../widgets.js';
import { RUNWAY_NEED, sunTimes } from '../nav.js';
import { AIRPORT_TYPES, SURFACES, clock, int } from '../format.js';

const SUN = sunTimes();
const TIMES = [['Aube', SUN.rise + 0.15], ['Matin', 9.5], ['Midi', 13], ['Coucher', SUN.set - 0.4], ['Nuit', 23.25]].map(([label, t]) => [label, Math.round(t * 12) / 12]);

/** L'avion est présenté dans la moitié gauche, au-dessus de sa fiche. */
const stage = () => (innerWidth < 760 ? { x: -0.5, y: 0.58, distance: 1.75 } : { x: -0.45, y: 0.44, distance: 1.35 });

export function freeFlight(menu) {
  const { ctx } = menu, { settings, bus } = ctx;
  let id = menu.aircraft;

  // ---- avion ----
  const spec = h('div.spec'), bars = {};
  const drawSpec = () => {
    const s = SPECS[id];
    spec.replaceChildren(h('h3', null, s.name), h('p', null, s.description), h('div.bars', null,
      [['Vitesse', 'speed'], ['Maniabilité', 'agility'], ['Facilité', 'ease']].map(([label, k]) => [h('span', null, label), h('div.bar', null, (bars[k] = h('i')))])));
    for (const k in bars) bars[k].style.transform = `scaleX(${s.stats[k]})`;
  };
  const planes = segmented(Object.values(SPECS).map((s) => ({ id: s.id, label: s.name, aria: s.name })), id, (v) => {
    id = v; settings.set('lastAircraft', v); drawSpec(); drawStart(); ctx.cam?.showcase?.(v, stage()); bus.emit('ui:select', v);
  }, 'Avion', 'planes', (it) => [svg(SILHOUETTE[it.id], 'si'), h('span', null, it.label)]);

  // ---- départ ----
  const startLabel = h('span'), startIcon = h('span.ic', { 'aria-hidden': 'true' });
  const short = (a) => Math.max(...a.runways.map((r) => r.length)) < RUNWAY_NEED[id];
  const drawStart = () => {
    const air = menu.prefs.get('startKind') === 'air', a = menu.airport, r = a.runways[0];
    startIcon.innerHTML = air ? ICON.sky : ICON.runway;
    const warn = !air && short(a);
    startLabel.replaceChildren(h('b', null, air ? menu.place.name : a.name),
      h(`small${warn ? '.warn' : ''}`, null, air ? 'Départ en vol' : warn ? `Piste courte pour cet avion (${int(r.length)} m)` : `Piste de ${int(r.length)} m, ${SURFACES[r.surface]}`));
  };
  const list = h('div.list', { role: 'dialog', 'aria-label': 'Choix du départ' });
  const choose = (kind, key, value) => { menu.prefs.set('startKind', kind); menu.prefs.set(key, value); drawStart(); list.classList.remove('on'); };
  const openList = () => {
    const air = menu.prefs.get('startKind') === 'air';
    const row = (icon, name, detail, on, warn, fn) => h('button.row', { role: 'radio', 'aria-checked': String(on), onclick: fn }, svg(icon), h('span', null, h('b', null, name), h(`small${warn ? '.warn' : ''}`, null, detail)), on && svg(ICON.check));
    list.replaceChildren(
      h('div.head', null, iconButton('back', 'Retour', () => list.classList.remove('on')), h('span.t2', null, 'Départ')),
      h('div.scroll', { role: 'radiogroup' },
        h('div.grp', null, 'Sur une piste'),
        ctx.world.meta.airports.map((a) => { const r = a.runways[0]; return row(ICON.runway, a.name, short(a) ? `Piste courte pour cet avion : ${int(r.length)} m, ${SURFACES[r.surface]}` : `${AIRPORT_TYPES[a.type]}, ${int(r.length)} m, ${SURFACES[r.surface]}`, !air && a === menu.airport, short(a), () => choose('runway', 'airportId', a.id)); }),
        h('div.grp', null, 'En altitude'),
        menu.places.map((p) => row(ICON.sky, p.name, p.detail, air && p === menu.place, false, () => choose('air', 'placeId', p.id)))));
    list.classList.add('on');
    list.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'center' });
  };

  // ---- météo et heure : la vue 3D suit aussitôt ----
  const weather = segmented(WEATHERS.map((w) => ({ ...w, aria: `${w.label} : ${w.description}` })), menu.weather, (v) => {
    settings.set('lastWeather', v); ctx.systems.weather?.setWeather?.(v, false); wxName.textContent = WEATHERS.find((w) => w.id === v).label; bus.emit('ui:select', v);
  }, 'Météo', 'wx', (w) => [svg(ICON.weather[w.id]), h('span', null, w.id === 'clear' ? 'Beau' : w.label)]);
  const wxName = h('b', null, WEATHERS.find((w) => w.id === menu.weather).label);
  const timeText = h('b.num'), chips = TIMES.map(([label, t]) => h('button', { onclick: () => { time.set(t); setTime(t); } }, label));
  const setTime = (t) => {
    settings.set('lastTime', t); ctx.env.timeOfDay = t; timeText.textContent = clock(t);
    TIMES.forEach(([, v], i) => chips[i].setAttribute('aria-pressed', String(Math.abs(v - t) < 0.01)));
  };
  const time = slider({ min: 0, max: 23 + 11 / 12, step: 1 / 12, value: settings.get('lastTime'), label: 'Heure du vol', format: clock, onInput: setTime });
  const day = h('div.day'); day.style.left = `${(SUN.rise / 24) * 100}%`; day.style.right = `${100 - (SUN.set / 24) * 100}%`;
  time.fill.replaceWith(day);
  time.title = `Lever ${clock(SUN.rise)}, coucher ${clock(SUN.set)}`;

  const mode = segmented([{ id: 'assisted', label: 'Assisté' }, { id: 'simulation', label: 'Simulation' }], settings.get('flightMode'), (v) => settings.set('flightMode', v), 'Mode de pilotage');

  const el = h('div.free', null,
    h('div.stage', null, h('div.head', null, iconButton('back', 'Retour', () => menu.back()), h('span.t1', null, 'Vol libre')), h('div.sp'), spec, planes),
    h('div.cfg.panel', null,
      h('div.body.scroll', null,
        h('button.pick', { onclick: openList, 'aria-label': 'Choisir le départ' }, startIcon, startLabel, svg(ICON.next)),
        h('div', null, h('div.lbl', null, 'Météo', wxName), weather),
        h('div', null, h('div.lbl', null, h('span', null, `Heure · jour de ${clock(SUN.rise)} à ${clock(SUN.set)}`), timeText), time, h('div.chips', null, chips)),
        mode),
      h('div.foot', null, button('Décoller', () => { bus.emit('ui:start'); menu.flyFree(); }, { cls: 'go' })),
      list));
  drawSpec(); drawStart(); setTime(settings.get('lastTime')); menu.preview();
  ctx.cam?.showcase?.(id, stage());
  return {
    el,
    leave() { ctx.cam?.showcase?.(null); },
    back() { if (!list.classList.contains('on')) return false; list.classList.remove('on'); return true; },
  };
}
