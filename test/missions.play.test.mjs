/**
 * Chaque mission est jouée de bout en bout par un pilote automatique dans le vrai MissionSystem, sur le vrai relief et
 * avec le vrai modèle de vol. Ces essais servent aussi à étalonner les médailles (voir catalog.js) : T ou S est affiché.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { missionSim, CoursePilot, LandingPilot, AcroPilot, SchoolPilot, H } from './missions.helpers.mjs';
import { MISSIONS } from '../src/missions/catalog.js';

const RANK = { gold: 3, silver: 2, bronze: 1, null: 0 };
const PROGRAMS = {
  'voltige-programme': ['roll', 'loop', 'immelmann', 'splitS', 'roll'],
  'voltige-gala': ['loop', 'roll', 'immelmann', 'splitS', 'halfCuban', 'halfCuban', 'roll', 'loop', 'immelmann', 'splitS'],
};
async function play(def, id, mode) {
  const m = await missionSim(id, def.id, { mode }), st = m.sys._setup(def, id);
  const pilot = def.mode === 'landing' ? new LandingPilot(m, st.landing, { dead: def.engineOut })
    : def.mode === 'aerobatics' ? new AcroPilot(m, PROGRAMS[def.id], st.center)
      : def.mode === 'takeoff' || def.mode === 'circuit' ? new SchoolPilot(m, st.circuit, m.sys.mode.gates, def.mode === 'circuit')
        : new CoursePilot(m, st.course);
  m.play(700, () => { pilot.update(H); });
  const r = m.result();
  console.info(`  # ${def.id} ${id} ${mode} : ${r ? (r.ok ? `${r.value.toFixed(r.unit === 'time' ? 2 : 0)} ${r.medal}` : `échec, ${r.reason}`) : 'inachevée'}`);
  return { m, r };
}

for (const def of MISSIONS) for (const id of def.aircraft) test(`${def.id} (${id}) : réalisable et médaille atteignable`, async () => {
  const course = def.mode === 'race' || def.mode === 'low';
  const { m, r } = await play(def, id, course && id !== 'trainer' ? 'simulation' : 'assisted');
  assert.ok(r?.ok, r?.reason || 'inachevée');
  assert.equal(r.id, def.id); assert.equal(r.unit, def.unit); assert.equal(r.isRecord, true);
  assert.ok(RANK[r.medal] >= (def.id === 'voltige-gala' ? 1 : 2), `médaille ${r.medal} pour ${r.value}`);
  assert.ok(r.details.length >= 3 && r.details.every((d) => d.label && typeof d.value === 'string' && !/NaN|undefined|Infinity/.test(d.value)), JSON.stringify(r.details));
  assert.equal(m.sys.getRecords(def.id)[0].value, r.value); assert.equal(m.sys.bestMedal(def.id), r.medal);
  assert.equal(m.ctx.mission.phase, 'complete'); assert.equal(m.count('mission:complete'), 1); assert.equal(m.count('mission:fail'), 0);
  if (course) {
    assert.deepEqual(m.events.filter((e) => e.name === 'mission:countdown').map((e) => e.data), [3, 2, 1, 0]);
    assert.equal(m.count('mission:checkpoint'), m.sys._setup(def, id).course.gates.length);
    if (def.mode === 'race') assert.ok(m.events.every((e) => e.name !== 'mission:checkpoint' || e.data.ok), 'aucune porte manquée');
  }
});

test('voltige du canyon et de la montagne en mode assisté : course terminée malgré un pilote limité à 55° d’inclinaison', async () => {
  for (const [mid, id] of [['course-canyon', 'aero'], ['anneaux-slalom', 'aero'], ['course-massif', 'fighter'], ['anneaux-foudre', 'fighter'], ['rase-arvane', 'aero'], ['rase-vallee', 'fighter']]) {
    const { r } = await play(MISSIONS.find((d) => d.id === mid), id, 'assisted');
    assert.ok(r?.ok, `${mid} : ${r?.reason || 'inachevée'}`);
  }
});

test('le chronomètre ne dépend pas de la cadence d’affichage', async () => {
  const times = [];
  for (const every of [1, 4]) {
    const def = MISSIONS.find((d) => d.id === 'anneaux-lac'), m = await missionSim('trainer', def.id), p = new CoursePilot(m, m.sys._setup(def, 'trainer').course);
    m.play(300, () => { p.update(H); }, every); times.push(m.result().value);
  }
  assert.equal(times[0], times[1]);
});

test('panne : le moteur s’arrête, reste coupé et mission:update reste sobre', async () => {
  const m = await missionSim('trainer', 'panne-veronne'); let n = 0;
  m.ctx.bus.on('mission:update', () => n++);
  m.play(20, (t) => { m.c.engineOn = true; m.c.throttle = 1; if (t > 6) assert.ok(m.s.engineOn === false && m.s.thrust < 60); });
  assert.ok(n > 0 && n <= 101, `${n} mises à jour en 20 s`);
});
