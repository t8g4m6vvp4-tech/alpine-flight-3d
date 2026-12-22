/** Tracés vérifiés contre le vrai relief : hauteur, rayons de virage, pentes, visibilité entre portes, approches. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, SPECS } from './missions.helpers.mjs';
import { COURSES, circuit } from '../src/missions/courses.js';
import { MISSIONS } from '../src/missions/catalog.js';
import { radiusAt, lineOfSight, pointAt } from '../src/missions/path.js';
import { surfaceY, fromRunway } from '../src/missions/geo.js';

/** Vitesse de course et facteur de charge soutenable retenus pour juger qu'un virage est à la portée de l'avion. */
const ABILITY = { trainer: { v: 58, n: 1.9 }, aero: { v: 85, n: 3.5 }, fighter: { v: 230, n: 4 } };
const radius = (id) => { const { v, n } = ABILITY[id]; return (v * v) / (9.81 * Math.sqrt(n * n - 1)); };

for (const m of MISSIONS.filter((x) => x.mode === 'race' || x.mode === 'low')) for (const id of m.aircraft) test(`tracé ${m.id} (${id})`, () => {
  const { course: c, start } = m.setup(world, SPECS[id]), p = c.path, need = radius(id);
  let rMin = Infinity, slope = 0;
  for (let i = 2; i < p.length - 2; i++) { rMin = Math.min(rMin, radiusAt(p, i)); slope = Math.max(slope, Math.abs(p[i].y - p[i - 1].y) / c.ds); }
  assert.ok(rMin >= need, `rayon ${rMin.toFixed(0)} m pour ${need.toFixed(0)} m nécessaires`);
  assert.ok(slope <= 0.43, `pente ${slope.toFixed(2)}`);
  assert.ok(p.every((q) => q.y - surfaceY(world, q.x, q.z) > 24), 'le tracé reste à plus de 24 m du sol');
  assert.ok(c.gates.length >= 7 && c.gates.length <= 48, `${c.gates.length} portes`);
  c.gates.forEach((g, i) => {
    // tout le disque utile est dégagé, à 6 m près
    if (m.mode === 'race') for (let a = 0; a < 6.28; a += 0.4) { const l = Math.hypot(g.nx, g.nz), u = Math.cos(a) * g.radius, y = g.y + Math.sin(a) * g.radius; assert.ok(y > surfaceY(world, g.x - (g.nz / l) * u, g.z + (g.nx / l) * u) + 6, `porte ${i} dans le relief`); }
    if (!i) return;
    const b = c.gates[i - 1];
    assert.ok(g.s - b.s > 150, `portes ${i - 1}-${i} trop proches (${(g.s - b.s).toFixed(0)} m)`);
    assert.ok(lineOfSight(world, b, g, 0), `porte ${i} masquée depuis la ${i - 1}`);
  });
  assert.ok(Math.hypot(start.x - c.gates[0].x, start.z - c.gates[0].z) / start.speed > 3.2, 'compte à rebours terminé avant la première porte');
  for (const b of c.bridges) { const y = pointAt(p, c.ds, b.s).y; assert.ok(y + c.gates[0].radius < b.deck - 6, `${b.name} : porte sous le tablier`); assert.ok(c.gates.some((g) => g.bridge === b.name), `porte sous ${b.name}`); }
});

test('les parcours passent bien sous les grands ouvrages', () => {
  assert.deepEqual(COURSES.viaducs(world).bridges.map((b) => b.name), ['Pont de la Sereine', 'Viaduc des Gorges']);
  assert.deepEqual(COURSES.canyon(world).bridges.map((b) => b.name), ['Pont de l\'Ourse', 'Viaduc de Combe-Perdue']);
});

test('le canyon se vole vraiment entre ses parois', () => {
  const c = COURSES.canyon(world); let inside = 0;
  for (const q of c.path) { const h = (o) => surfaceY(world, q.x - q.tz * o, q.z + q.tx * o); if (Math.max(h(-260), h(-200)) > q.y + 40 && Math.max(h(260), h(200)) > q.y + 40) inside++; }
  assert.ok(inside / c.path.length > 0.75, `${((100 * inside) / c.path.length).toFixed(0)} % du parcours encaissé`);
});

test('approches et planés : trajectoire directe dégagée jusqu’au seuil', () => {
  for (const m of MISSIONS.filter((x) => x.mode === 'landing')) for (const id of m.aircraft) {
    const { landing: a, start } = m.setup(world, SPECS[id]), t = a.touch;
    for (let k = 0; k <= 0.9; k += 0.01) {
      const x = start.x + (t.x - start.x) * k, z = start.z + (t.z - start.z) * k, y = start.y + (t.y - start.y) * k, d = Math.hypot(x - t.x, z - t.z);
      const gap = y - surfaceY(world, x, z);
      assert.ok(gap > Math.min(25, d * 0.03), `${m.id} ${id} à ${d.toFixed(0)} m : ${gap.toFixed(0)} m`);
    }
  }
});

test('circuit de Valmont : anneaux et branches dégagés', () => {
  const c = circuit(world, 'valmont', {}), last = fromRunway(c.frame, 100), pts = [...c.gates, { ...last, y: last.y + 20 }];
  for (const g of c.gates) assert.ok(g.y - g.radius > surfaceY(world, g.x, g.z) + 15);
  for (let i = 1; i < c.gates.length; i++) assert.ok(lineOfSight(world, pts[i - 1], pts[i], 60), `branche ${i}`);
});

test('génération rapide : chaque tracé en moins de 400 ms', () => {
  for (const [k, f] of Object.entries(COURSES)) { const t = performance.now(); f(world); assert.ok(performance.now() - t < 400, k); }
});
