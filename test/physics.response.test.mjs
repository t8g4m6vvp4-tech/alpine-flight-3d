/** Réactivité du manche et absence de battement des gouvernes (mode assisté). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim } from './physics.helpers.mjs';
import { SPECS } from '../src/physics/aircraftSpecs.js';

const DEG = 180 / Math.PI;
for (const id of Object.keys(SPECS)) {
  test(`${id} : réponse vive au manche`, () => {
    const m = makeSim(id).air({ y: 3000, throttle: 0.65 }), { c, s } = m; m.run(2);
    c.roll = 0.73; const t45 = m.run(3, () => s.rollDeg > 40);
    assert.ok(t45 < 0.7, `40° d'inclinaison en ${t45} s`);
    c.roll = 0; m.run(6);
    assert.ok(Math.abs(s.rollDeg) < 3, `ailes à plat : ${s.rollDeg}`);
    c.pitch = 1; let g = 0; m.run(0.4, () => { g = Math.max(g, s.gForce); });
    assert.ok(g > 1.9, `g après 0,4 s : ${g}`);
  });
  test(`${id} : gouvernes stables après une secousse, à toutes les vitesses`, () => {
    for (const mode of ['assisted', 'simulation']) for (const k of [1.35, 1.6, 2, 3]) {
      if (k * SPECS[id].vs > SPECS[id].maxLevelSpeed) continue;
      const m = makeSim(id, { mode }).air({ y: 3000, speed: k * SPECS[id].vs, throttle: 0.6 }), { c, s } = m; m.run(1);
      c.roll = 0.4; c.pitch = 0.2; m.run(0.4); c.roll = c.pitch = 0; m.run(3);
      let e = s.elevator, a = s.aileron, sum = 0, n = 0, w = 0;
      m.run(2, () => { sum += Math.abs(s.elevator - e) + Math.abs(s.aileron - a); e = s.elevator; a = s.aileron; n++; w = Math.max(w, Math.abs(s.angularVelocity.z) * DEG); });
      assert.ok(sum / n < 0.004, `${mode} ${k} Vs : battement ${sum / n}`);
    }
  });
}
