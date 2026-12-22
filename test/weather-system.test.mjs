import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { WeatherSystem } from '../src/weather/WeatherSystem.js';
import { PARAMS } from '../src/weather/presets.js';

async function makeCtx() {
  const events = [];
  const ctx = {
    bus: { emit: (n, d) => events.push([n, d]), on: () => () => {} }, settings: { get: () => undefined },
    world: { size: 40960, heightAt: () => 450, meta: { airports: [{ elevation: 450 }] } },
    env: { sunDir: new Vector3(0.3, 0.8, 0.2), wind: new Vector3(), wetness: 0, lightning: 0 },
    camera: { position: new Vector3(0, 900, 0) }, aircraft: { state: { position: new Vector3(0, 900, 0), inCloud: 0 } },
    systems: {}, time: 0, paused: false, events,
  };
  const w = new WeatherSystem(ctx);
  await w.init();
  return { ctx, w };
}
const { ctx, w } = await makeCtx();
const run = (s, each) => { for (let i = 0; i < s * 60; i++) { ctx.time += 1 / 60; w.fixedUpdate(1 / 60); w.update(1 / 60); each?.(); } };

test('transition douce entre deux temps', () => {
  w.setWeather('clear', true);
  assert.equal(ctx.env.weatherId, 'clear');
  let last = ctx.env.cloudBase, step = 0;
  w.setWeather('rain');
  run(20, () => { step = Math.max(step, Math.abs(ctx.env.cloudBase - last)); last = ctx.env.cloudBase; });
  assert.ok(step < 1.5, `saut de plafond ${step} m`);
  assert.ok(last > PARAMS.rain.base && last < PARAMS.clear.base);
  run(40);
  assert.ok(Math.abs(ctx.env.cloudBase - PARAMS.rain.base) < 1e-6);
});

test('mouillage progressif puis séchage', () => {
  w.setWeather('clear', true);
  assert.equal(ctx.env.wetness, 0);
  w.setWeather('rain'); run(30); const a = ctx.env.wetness; run(90); const b = ctx.env.wetness;
  assert.ok(a > 0 && a < b && b > 0.6 && b <= 1);
  w.setWeather('clear'); run(60); assert.ok(ctx.env.wetness > 0.2); run(500); assert.equal(ctx.env.wetness, 0);
});

test('pluie sous les nuages, neige au-dessus de l\'isotherme, rien au-dessus de la couche', () => {
  w.setWeather('rain', true);
  const p = ctx.camera.position;
  p.y = 900; run(1); assert.ok(ctx.env.rain > 0.3 && ctx.env.snowfall === 0);
  p.y = 2250; run(1); assert.ok(ctx.env.snowfall > 0.1 && ctx.env.rain === 0);
  p.y = 4000; run(1); assert.ok(ctx.env.rain === 0 && ctx.env.snowfall === 0);
  p.y = 900;
});

test('brouillard : plafond décollable au-dessus de l\'aérodrome', () => {
  w.setWeather('fog', true); run(1);
  assert.ok(ctx.env.cloudBase - 450 > 120 && ctx.env.cloudBase - 450 < 400);
});

test('orage : éclairs réguliers, distance juste, flash borné qui s\'éteint', () => {
  w.setWeather('storm', true); ctx.events.length = 0;
  let max = 0, dark = 0;
  run(120, () => { const l = ctx.env.lightning; assert.ok(l >= 0 && l <= 1); max = Math.max(max, l); if (l === 0) dark++; });
  const hits = ctx.events.filter((e) => e[0] === 'lightning');
  assert.ok(hits.length >= 6 && hits.length <= 40, `${hits.length}`);
  assert.ok(max > 0.2 && dark > 60);
  for (const [, d] of hits) assert.ok(Math.abs(d.position.distanceTo(ctx.camera.position) - d.distance) < 1);
  w.setWeather('clear', true); ctx.events.length = 0; run(30);
  assert.equal(ctx.events.length, 0);
});

test('inCloud suit la densité du champ, windAt utilisable détaché', () => {
  w.setWeather('fog', true);
  const s = ctx.aircraft.state; s.position.set(1000, 900, 1000); run(4);
  assert.ok(Math.abs(s.inCloud - w.field.density(1000, 900, 1000)) < 0.15);
  s.position.y = 6000; run(4); assert.ok(s.inCloud < 0.01);
  const { windAt } = ctx.env, o = windAt(s.position, ctx.time, new Vector3());
  assert.ok(Number.isFinite(o.length()));
});
