/** Parcours confrontés aux vrais ouvrages (ponts, câbles, bâtiments) et aux vrais arbres. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, missionSim, CoursePilot, LandingPilot, SPECS, H } from './missions.helpers.mjs';
import { MISSIONS } from '../src/missions/catalog.js';
import { clearBridgeGates } from '../src/missions/gates.js';
import { Colliders } from '../src/physics/Colliders.js';
import { assemble } from '../src/world/structures/assemble.js';
import { Placement } from '../src/world/vegetation/Placement.js';

const colliders = new Colliders(), trees = new Placement(world);
await assemble(world, colliders);

test('tracés libres de tout ouvrage et de tout arbre', () => {
  for (const m of MISSIONS.filter((d) => d.mode === 'race' || d.mode === 'low')) {
    const { course: c } = m.setup(world, SPECS[m.aircraft[0]]), p = c.path;
    clearBridgeGates(c.gates, colliders);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], hit = colliders.sweep(a, b, 12);
      assert.equal(hit, null, `${m.id} : ${hit?.kind} vers ${Math.round(a.x)}, ${Math.round(a.z)}`);
      for (let k = 0; k < 8; k++) { const f = k / 8; assert.ok(!trees.hit(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f - 4, a.z + (b.z - a.z) * f, 5), `${m.id} : arbre vers ${Math.round(a.x)}, ${Math.round(a.z)}`); }
    }
  }
});

for (const def of MISSIONS.filter((d) => ['race', 'low', 'landing'].includes(d.mode))) for (const id of def.aircraft) test(`${def.id} (${id}) : jouée avec ouvrages et arbres`, async () => {
  const m = await missionSim(id, def.id, { mode: def.mode === 'landing' || id === 'trainer' ? 'assisted' : 'simulation' }), st = m.sys._setup(def, id);
  m.ctx.colliders = colliders; m.ctx.systems.vegetation = { treeHit: (p, r) => trees.hit(p.x, p.y, p.z, r) };
  const pilot = def.mode === 'landing' ? new LandingPilot(m, st.landing, { dead: def.engineOut }) : new CoursePilot(m, st.course);
  m.play(700, () => { pilot.update(H); });
  assert.ok(m.result()?.ok, `${m.result()?.reason} ${m.first('crash')?.data?.reason || ''}`);
});
