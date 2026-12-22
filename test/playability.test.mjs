/** Aides du mode Assisté et confort de jeu : comportements trouvés en jouant (tools/playtest.mjs), figés ici. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, SPECS } from './physics.helpers.mjs';
import { evalAlerts } from '../src/audio/Alerts.js';
import { PROFILES } from '../src/audio/profiles.js';
import { Bounds } from '../src/missions/Bounds.js';

test('manche tiré sans relâche au décollage : l’avion monte au lieu de rester accroché', () => {
  for (const id of ['trainer', 'aero', 'fighter']) for (const pull of [0.12, 0.5]) {
    const m = makeSim(id); m.runway({ flaps: id === 'trainer' ? 0.5 : 0 }); m.c.throttle = 1; let low = 1e9;
    m.run(60, () => { m.c.pitch = m.s.ias > m.spec.vr ? pull : m.s.onGround ? 0 : pull; if (m.s.agl > 20) low = Math.min(low, m.s.ias); });
    assert.ok(!m.s.crashed && m.s.agl > 90 && low > m.spec.vs * 0.98, `${id} ${pull} : ${m.s.agl.toFixed(0)} m, ${low.toFixed(0)} m/s`);
  }
});
test('arrondi : toucher doux manche lâché ou tiré, mais pas en poussant', () => {
  for (const id of ['trainer', 'aero', 'fighter']) for (const p of [0, 0.15, -0.3]) {
    const m = makeSim(id), v = SPECS[id].vapp; m.air({ y: 30, speed: v, pitch: -4, gearDown: true, flaps: 1, throttle: 0.3 });
    m.run(60, () => { m.c.throttle = m.s.agl < 20 ? 0 : 0.3; m.c.pitch = m.s.agl < 8 ? p : 0; return m.s.crashed || m.s.onGround; }); m.run(0.1);
    const vz = Math.abs(m.first('touchdown')?.data.verticalSpeed ?? 99);
    assert.ok(p < 0 ? vz > 5 : vz < 2.2, `${id} ${p} : ${vz.toFixed(1)} m/s`);
  }
});
test('voltige : freinage à fond sans piquer du nez en Assisté', () => {
  const m = makeSim('aero'); m.runway({ speed: 37 }); m.c.brake = 1; m.run(30, () => m.s.velocity.length() < 0.5);
  assert.ok(!m.s.damaged && m.s.velocity.length() < 0.5);
});
test('avion-école : manche à fond près du sol = virage serré, pas de tonneau', () => {
  const m = makeSim('trainer'); m.air({ y: 45, throttle: 1 }); m.c.roll = 1; let r = 0; m.run(5, () => { r = Math.max(r, Math.abs(m.s.rollDeg)); });
  assert.ok(!m.s.crashed && r < 75, `${r.toFixed(0)}°`);
});
test('alerte de relief : vol bas voulu et virage pris en compte', () => {
  const m = makeSim('trainer'); m.air({ y: 120 }); const wall = (x, z) => (z < -230 ? 900 : 0), at = (low, roll) => { m.s.rollDeg = roll; return evalAlerts({}, m.s, m.spec, PROFILES.trainer, m.c, wall, low).terrain; };
  assert.equal(at(false, 0), true); assert.equal(at(true, 0), false);
  m.s.velocity.multiplyScalar(2.2); assert.equal(at(true, 0), true);
});
test('limites de la région : avertissement unique puis retour', () => {
  const toasts = [], ctx = { bus: { emit: (n, d) => toasts.push(d.text) }, world: { size: 40960, heightAt: () => 500 }, env: {}, aircraft: { id: 'trainer', state: { crashed: false, position: { x: 21000, y: 1500, z: 0 } } } }, starts = []; ctx.game = { lastStart: {}, start: (o) => starts.push(o) };
  const b = new Bounds(ctx); b.update(1, null); b.update(1, null); assert.equal(toasts.length, 1); assert.equal(ctx.outside, true);
  ctx.aircraft.state.position.x = 36000; b.update(1, null); assert.equal(starts.length, 1); assert.ok(starts[0].start.x < 20480 && starts[0].start.heading === 270);
  ctx.aircraft.state.position.x = 0; b.update(1, null); assert.equal(ctx.outside, false);
});
