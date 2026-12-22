import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SPECS } from '../src/physics/aircraftSpecs.js';
import { contrailStrength, draw, groundWash, humidity, makeRandom, plumeLength, prandtlGlauert, tipVortex, wingVapor } from '../src/fx/fxMath.js';
import { InstanceBuffer } from '../src/fx/InstanceBuffer.js';
import { FxSystem } from '../src/fx/FxSystem.js';

const env = (id) => ({ weatherId: id, cloudBase: 2600, cloudTop: 3400, cloudCover: 0.4 });

test('humidité bornée, plus forte en nuage et sous la pluie, sèche en altitude', () => {
  for (const id of ['clear', 'cloudy', 'rain', 'fog', 'storm']) for (let y = 0; y < 16000; y += 250) { const h = humidity(env(id), y); assert.ok(h >= 0 && h <= 1); }
  assert.ok(humidity(env('rain'), 1000) > humidity(env('clear'), 1000));
  assert.equal(humidity(env('clear'), 3000, 1), 1);
  assert.ok(humidity(env('clear'), 9000) < humidity(env('clear'), 1000));
});

test('traînées seulement en air froid', () => {
  assert.equal(contrailStrength(3000), 0); assert.equal(contrailStrength(5000), 0);
  assert.ok(contrailStrength(6500) > 0.2); assert.equal(contrailStrength(9000), 1);
});

test('vapeur et tourbillons : absents en croisière, présents en manœuvre brutale', () => {
  const rh = humidity(env('clear'), 1200);
  for (const s of Object.values(SPECS)) { assert.equal(wingVapor(s, 1, 1200, rh), 0); assert.equal(tipVortex(s, 1, 1200, rh), 0); }
  assert.ok(wingVapor(SPECS.fighter, 8, 1200, rh) > 0.7);
  assert.ok(tipVortex(SPECS.fighter, 5, 1200, rh) > 0.7);
  assert.ok(tipVortex(SPECS.aero, 8, 1200, 0.9) > tipVortex(SPECS.aero, 8, 1200, 0.5));
});

test('cône transsonique dans sa fenêtre', () => {
  assert.equal(prandtlGlauert(0.85, 0.9), 0); assert.equal(prandtlGlauert(1.2, 0.9), 0);
  assert.ok(prandtlGlauert(0.99, 0.9) > 0.9); assert.ok(prandtlGlauert(0.99, 0.3) < 0.05);
});

test('souffle au sol et flamme', () => {
  assert.equal(groundWash(SPECS.trainer, 30, 60, 1), 0);
  assert.ok(groundWash(SPECS.fighter, 3, 180, 1, 1) > groundWash(SPECS.fighter, 8, 180, 1, 1));
  assert.equal(plumeLength(0.4, 0, 0), 0); assert.ok(plumeLength(0.4, 1, 10000) > plumeLength(0.4, 1, 0));
});

test('émission indépendante de la cadence', () => {
  const count = (hz) => { const r = makeRandom(3); let n = 0; for (let i = 0; i < hz * 600; i++) n += draw(12.3 / hz, r); return n / 600; };
  for (const hz of [30, 60, 120]) assert.ok(Math.abs(count(hz) - 12.3) < 0.5, `${hz} Hz : ${count(hz)}`);
});

test('tampon d\'instances : plages fusionnées, débordement, remise à zéro après envoi', () => {
  const b = new InstanceBuffer(200, 2);
  b.touch(3); b.touch(4); b.touch(5);
  assert.equal(b.buffer.updateRanges.length, 1); assert.deepEqual({ ...b.buffer.updateRanges[0] }, { start: 24, count: 24 });
  for (let i = 0; i < 100; i++) b.touch((i * 2 + 7) % 200);
  assert.equal(b.buffer.updateRanges.length, 0, 'trop de plages : envoi complet');
  b.buffer.onUploadCallback(); b.touch(1);
  assert.equal(b.buffer.updateRanges.length, 1);
});

/** Système complet sans GPU : un vol synthétique ne lève rien et reste dans ses tampons. */
function rig(id = 'fighter') {
  const on = {}, spec = SPECS[id];
  const ctx = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), size: { w: 900, h: 400, dpr: 1 }, quality: { particles: 1 }, systems: {}, playing: true, paused: false, mission: null,
    env: { ...env('clear'), wind: new THREE.Vector3(3, 0, 1), night: 0, rain: 0, wetness: 0, snowfall: 0, fogDensity: 3e-5, exposure: 1 },
    world: { meta: { snowLine: 2300 }, heightAt: () => 100, waterHeightAt: (x) => (x > 500 ? 101 : -Infinity), surfaceAt: (x) => (x < 0 ? 'asphalt' : 'grass'), normalAt: (x, z, o) => { o.x = 0; o.y = 1; o.z = 0; } },
    bus: { on: (n, f) => { (on[n] ??= []).push(f); return () => {}; }, emit: (n, d) => on[n]?.forEach((f) => f(d)) },
  };
  const state = { velocity: new THREE.Vector3(80, 0, 0), afterburner: 1, throttle: 1, engineOn: true, gear: 1, agl: 2, gForce: 1, mach: 0.3, crashed: false, onGround: true, wheels: spec.wheels.map(() => ({ contact: true, compression: 0.3, skid: 0.9 })) };
  ctx.aircraft = { id, spec, visual: { anchors: null }, state, render: { position: new THREE.Vector3(-400, 102, 0), quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2) } };
  const fx = new FxSystem(ctx); fx.init(); fx.reset();
  const run = (sec, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) { if (!state.crashed) ctx.aircraft.render.position.addScaledVector(state.velocity, dt); fx.update(dt); } };
  return { ctx, state, fx, run };
}
const finite = (fx) => { for (const s of [fx.particles, fx.ribbons, fx.volumes, fx.lights, fx.decals]) assert.ok(s.data.array.every(Number.isFinite)); };

test('vol synthétique : roulage, eau, accident, remise à zéro', () => {
  const { ctx, state, fx, run } = rig();
  run(4); assert.ok(fx.particles.high > 20 && fx.decals.high > 5 && fx.volumes.n >= 2); finite(fx);
  run(6); assert.ok(ctx.aircraft.render.position.x > 300);
  state.wheels.forEach((w) => { w.contact = false; }); state.onGround = false; state.gear = 0; run(5);
  assert.equal(fx.local.surface, 'water'); assert.ok(fx.ribbons.mesh.visible, 'sillage'); finite(fx);
  ctx.aircraft.render.position.x = 200; state.crashed = true; state.velocity.set(0, 0, 0); ctx.bus.emit('crash', { reason: 'terrain', speed: 70 }); run(3);
  assert.ok(fx.lights.n === 1 && fx.particles.high > 100); finite(fx);
  fx.reset(); assert.equal(fx.particles.high, 0); assert.ok(!fx.ribbons.mesh.visible);
});

test('pause figée, bascule des fumigènes, avion supplémentaire', () => {
  const { ctx, fx, run, state } = rig('aero');
  state.gear = 1; run(0.5);
  const t = fx.kernel.time; ctx.paused = true; run(1); assert.equal(fx.kernel.time, t); ctx.paused = false;
  ctx.bus.emit('fx:smoke'); assert.ok(fx.smoke); ctx.bus.emit('fx:smoke', { on: true, color: 0xff0000 }); assert.ok(fx.local.smokeColor.g < 0.01);
  ctx.bus.emit('fx:smoke'); assert.ok(!fx.smoke);
  ctx.mission = { id: 'voltige-gala' }; ctx.bus.emit('mission:start', ctx.mission); assert.ok(fx.smoke, 'défi de voltige : actifs');
  ctx.mission = null; ctx.bus.emit('spawn', {}); assert.ok(!fx.smoke, 'vol suivant : coupés');
  const other = fx.attach(null, SPECS.fighter, { render: { position: new THREE.Vector3(50, 9000, 0), quaternion: new THREE.Quaternion() }, state: { velocity: new THREE.Vector3(0, 0, -220), throttle: 1, afterburner: 1 } });
  run(1); assert.equal(fx.volumes.n, 2); finite(fx); fx.detach(other); run(0.1); assert.equal(fx.units.length, 1);
});
