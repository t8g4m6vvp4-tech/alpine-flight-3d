import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Quaternion } from 'three';
import { SOUNDS } from '../src/audio/bank.js';
import { PROFILES } from '../src/audio/profiles.js';
import { SPECS } from '../src/physics/aircraftSpecs.js';
import { SourceTracker } from '../src/audio/SourceTracker.js';
import { pistonMix, jetMix } from '../src/audio/EngineVoice.js';
import { evalAlerts } from '../src/audio/Alerts.js';
import { AudioSystem } from '../src/audio/AudioSystem.js';
import { EventBus } from '../src/core/EventBus.js';
import { DEFAULTS } from '../src/core/Settings.js';

const rendered = new Map(SOUNDS.map((d) => [d.name, { ...d, ...d.make() }]));
/** Amplitude d'une fréquence dans un signal (Goertzel). */
function tone(x, sr, f) {
  let a = 0, b = 0;
  for (let i = 0; i < x.length; i++) { a += x[i] * Math.cos(2 * Math.PI * f * i / sr); b += x[i] * Math.sin(2 * Math.PI * f * i / sr); }
  return 2 * Math.hypot(a, b) / x.length;
}

test('tous les sons sont finis, sans écrêtage, et les boucles se raccordent', () => {
  for (const [name, s] of rendered) for (const x of s.ch) {
    let peak = 0, jump = 0;
    for (let i = 0; i < x.length; i++) { assert.ok(Number.isFinite(x[i]), name); peak = Math.max(peak, Math.abs(x[i])); if (i) jump = Math.max(jump, Math.abs(x[i] - x[i - 1])); }
    assert.ok(peak > 0.05 && peak <= 1, `${name} crête ${peak}`);
    if (s.loop) assert.ok(Math.abs(x[0] - x.at(-1)) <= jump * 1.001, `${name} : raccord`);
    else assert.ok(Math.abs(x[0]) < 0.01 && Math.abs(x.at(-1)) < 0.01, `${name} : bords`);
  }
});

test('fréquence d’allumage et de passage de pales : cylindres/2 et pales × tr/min / 60', () => {
  for (const id of ['trainer', 'aero']) {
    const p = PROFILES[id];
    for (const layer of ['ex2', 'prop', 'propHard']) {
      const s = rendered.get(`${id}.${layer}`), f = (layer === 'ex2' ? p.cyl / 2 : p.blades) * s.rpm / 60, a = tone(s.ch[0], s.sr, f);
      for (const k of [0.83, 0.91, 1.09, 1.21]) assert.ok(a > 4 * tone(s.ch[0], s.sr, f * k), `${id}.${layer} raie à ${f.toFixed(1)} Hz`);
    }
  }
});

test('couches de piston : somme constante, puissance croissante, pales dures seulement près de Mach 1', () => {
  const f = { rpm: 0, load: 0, fire: 1, front: 0, speed: 0 };
  let last = 0;
  for (let r = 0.25; r <= 1.05; r += 0.05) {
    f.rpm = r; f.load = r;
    const m = pistonMix(PROFILES.aero, SPECS.aero, f, {});
    assert.ok(Math.abs(m.w0 + m.w1 + m.w2 - 1) < 1e-9 && m.w0 >= 0 && m.w1 >= -1e-9 && m.w2 >= 0);
    assert.ok(m.exhaust + m.prop > last); last = m.exhaust + m.prop;
  }
  Object.assign(f, { rpm: 1, load: 1, speed: 90 });
  assert.ok(pistonMix(PROFILES.aero, SPECS.aero, f, {}).hard > 0.8);
  assert.ok(pistonMix(PROFILES.trainer, SPECS.trainer, { ...f, speed: 55 }, {}).hard < 0.15);
  assert.equal(pistonMix(PROFILES.aero, SPECS.aero, { ...f, fire: 0 }, {}).exhaust, 0);
});

test('réacteur : compresseur devant, souffle derrière, postcombustion dominante', () => {
  const f = { rpm: 1, load: 1, fire: 1, ab: 0, speed: 200, front: 1 }, p = PROFILES.fighter;
  const front = jetMix(p, f, {}), rear = jetMix(p, { ...f, front: -0.7 }, {}), ab = jetMix(p, { ...f, front: -0.7, ab: 1 }, {});
  assert.ok(front.whine > 2 * rear.whine && rear.roar > 2 * front.roar);
  assert.ok(ab.crackle > 5 * rear.crackle && ab.roar > rear.roar && ab.bass > 3 * rear.bass);
});

function fly(speed, seconds, cam, from = 2000) {
  const tr = new SourceTracker(), log = [], v = new Vector3(0, 0, -speed), fwd = new Vector3(0, 0, -1), p = new Vector3(), zero = new Vector3();
  for (let t = 0; t <= seconds; t += 1 / 30) { p.set(0, 0, from - speed * t); tr.push(t, p, fwd, v, 1, 1, 0, 1); log.push({ t, plane: p.z, ...tr.solve(t, cam, zero, {}) }); }
  return log;
}
test('passage subsonique : retard d/c et Doppler exacts', () => {
  const log = fly(170, 24, new Vector3(20, 0, 0)), at = (t) => log.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  assert.ok(Math.abs(at(9).doppler - 2) < 0.02, `approche ${at(9).doppler}`);
  assert.ok(Math.abs(at(22).doppler - 1 / 1.5) < 0.01, `éloignement ${at(22).doppler}`);
  const a = at(22); assert.ok(Math.abs(a.delay - a.distance / 340) < 1e-9 && a.distance < Math.abs(a.plane));
  assert.ok(at(9).front > 0.99 && at(22).front < -0.99);
});
test('passage supersonique : silence jusqu’à l’arrivée du cône de Mach', () => {
  const M = 1.4, h = 300, log = fly(340 * M, 12, new Vector3(0, h, 0)), first = log.find((l) => l.audible);
  const expected = 2000 / (340 * M) + (h / (340 * M)) * Math.sqrt(M * M - 1);     // le cône touche l'observateur APRÈS le passage
  assert.ok(Math.abs(first.t - expected) < 0.06, `${first.t} / ${expected}`);
  assert.ok(first.plane < 0 && log.every((l) => l.t < first.t || l.audible));
});

const baseState = (id) => ({
  position: new Vector3(0, 600, 0), quaternion: new Quaternion(), velocity: new Vector3(0, 0, -60), angularVelocity: new Vector3(), airspeed: 60, ias: 60, mach: 0.18, alpha: 0.04, beta: 0, gForce: 1, gLat: 0,
  throttle: 0.7, rpm: 0.8, thrust: 0, afterburner: 0, engineOn: true, flaps: 0, gear: SPECS[id].retractable ? 0 : 1, airbrake: 0, elevator: 0, aileron: 0, rudder: 0, stall: 0, buffet: 0, turbulence: 0,
  onGround: false, wheels: [], agl: 600, verticalSpeed: 0, heading: 0, pitchDeg: 0, rollDeg: 0, crashed: false, damaged: false, inCloud: 0,
});
test('alertes : décrochage, relief, train oublié, survitesse — silence en approche normale', () => {
  const run = (id, patch, ground = () => 0, controls = { gearDown: true, throttle: 0.3 }) => evalAlerts({}, { ...baseState(id), ...patch }, SPECS[id], PROFILES[id], controls, ground);
  const quiet = (a) => !a.stall && !a.terrain && !a.gear && !a.overspeed && !a.overG;
  assert.ok(quiet(run('trainer', {})));
  assert.ok(quiet(run('trainer', { position: new Vector3(0, 12, 0), agl: 12, ias: 34, airspeed: 34, velocity: new Vector3(0, -1.8, -34), verticalSpeed: -1.8, flaps: 1 })), 'approche');
  assert.ok(quiet(run('fighter', { position: new Vector3(0, 40, 0), agl: 40, ias: 75, airspeed: 75, velocity: new Vector3(0, -4, -75), verticalSpeed: -4, gear: 1 })), 'approche chasseur');
  assert.ok(run('trainer', { ias: 29, alpha: 0.22 }).stall); assert.ok(run('fighter', { stall: 0.4 }).stall);
  assert.ok(run('trainer', { velocity: new Vector3(0, -40, -60), verticalSpeed: -40, position: new Vector3(0, 150, 0), agl: 150 }).terrain);
  assert.ok(run('fighter', { ias: 200, airspeed: 200, velocity: new Vector3(0, 0, -200) }, (x, z) => (z < -700 ? 900 : 0)).terrain, 'paroi devant');
  assert.ok(run('fighter', { ias: 85, agl: 100 }, undefined, { gearDown: false, throttle: 0.3 }).gear);
  assert.ok(run('trainer', { ias: 80 }).overspeed && run('fighter', { gForce: 9 }).overG);
});

// ---- graphe complet sur un faux AudioContext ----
function fakeContext() {
  const live = { sources: 0, nodes: 0, bad: 0, events: 0 };
  const param = () => { let v = 0; const chk = (x) => { live.events++; if (!Number.isFinite(x)) live.bad++; }; return { get value() { return v; }, set value(x) { chk(x); v = x; }, setTargetAtTime(x, t, k) { chk(x); chk(t); if (!(k > 0)) live.bad++; v = x; }, setValueAtTime(x) { chk(x); v = x; }, cancelScheduledValues() {} }; };
  const node = (names) => () => { live.nodes++; const n = { connect(d) { return d; }, disconnect() { live.nodes--; } }; for (const p of names) n[p] = param(); return n; };
  return {
    live, currentTime: 0, sampleRate: 48000, state: 'running', destination: {},
    createGain: node(['gain']), createBiquadFilter: node(['frequency', 'Q', 'gain']), createStereoPanner: node(['pan']), createWaveShaper: node([]), createDynamicsCompressor: node(['threshold', 'knee', 'ratio', 'attack', 'release']),
    createBufferSource() { live.nodes++; live.sources++; const self = this, n = { playbackRate: param(), connect() {}, disconnect() { live.nodes--; }, start(t) { this.end = t + (this.loop ? Infinity : this.buffer.duration); self.playing.add(this); }, stop() { live.sources--; self.playing.delete(this); } }; return n; },
    createBuffer: (c, n, sr) => ({ duration: n / sr, getChannelData: () => ({ set() {} }) }),
    playing: new Set(),
    tick(dt) { this.currentTime += dt; for (const s of this.playing) if (this.currentTime > s.end) { this.playing.delete(s); live.sources--; s.onended?.(); } },
  };
}
test('système complet : vols enchaînés, valeurs finies, aucun nœud perdu', async () => {
  const ac = fakeContext(), set = { ...DEFAULTS }, bus = new EventBus(), cam = { position: new Vector3(0, 603, 15), quaternion: new Quaternion() };
  const world = { meta: { rivers: [{ points: [[0, 600, 50, 8]] }], waterfalls: [{ x: 10, z: 0, top: 650, bottom: 600 }] }, heightAt: () => 0, waterHeightAt: () => -Infinity, surfaceAt: () => 'asphalt' };
  const ctx = { bus, settings: { get: (k) => set[k], onChange: () => () => {} }, camera: cam, world, env: { wind: new Vector3(3, 0, 1), rain: 0.5, night: 0, cloudBase: 2000, cloudTop: 3000 }, controls: { gearDown: false, throttle: 0.5 }, cam: { mode: 'chase' }, state: 'menu', aircraft: null, paused: false };
  const sys = new AudioSystem(ctx, { audioContext: ac });
  await sys.init();
  let settled = 0;
  for (let round = 0; round < 9; round++) {
    const id = ['trainer', 'aero', 'fighter'][round % 3], s = baseState(id);
    ctx.aircraft = { id, spec: SPECS[id], state: s, render: { position: s.position, quaternion: s.quaternion } };
    bus.emit('spawn', { aircraftId: id }); bus.emit('state', 'flying');
    for (let i = 0; i < 1500; i++) {
      const t = i / 60, w = (k) => 0.5 + 0.5 * Math.sin(t * k + round);
      ctx.cam.mode = ['chase', 'cockpit', 'far', 'flyby'][Math.floor(t / 6) % 4];
      Object.assign(s, { rpm: w(1), throttle: w(0.9), afterburner: id === 'fighter' ? w(0.5) : 0, ias: 150 * w(0.3), airspeed: 150 * w(0.3), buffet: w(2), stall: w(1.3), turbulence: w(0.4), airbrake: w(0.7), flaps: w(0.2), gear: w(0.25), alpha: 0.3 * w(1.1), gForce: 9 * w(0.6), onGround: t > 20, engineOn: t < 22 });
      s.velocity.set(0, 0, -s.airspeed); s.position.z -= s.airspeed / 60;
      if (ctx.cam.mode !== 'flyby') cam.position.copy(s.position).add({ x: 0, y: 3, z: 15 });
      if (i % 200 === 0) { bus.emit('lightning', { distance: 1500 }); bus.emit('touchdown', { verticalSpeed: -2, speed: 50, position: s.position }); bus.emit('sonicBoom', { position: s.position }); bus.emit('mission:checkpoint'); }
      sys.update(1 / 60); ac.tick(1 / 60);
    }
    bus.emit('crash', { reason: 'relief', position: s.position }); s.crashed = true;
    ctx.aircraft = null; bus.emit('state', 'menu');
    for (let i = 0; i < 1200; i++) { sys.update(1 / 60); ac.tick(1 / 60); }
    if (round === 2) settled = ac.live.nodes;
  }
  assert.equal(ac.live.bad, 0, 'paramètre non fini');
  assert.ok(ac.live.sources < 45, `${ac.live.sources} sources`);
  assert.ok(Math.abs(ac.live.nodes - settled) < 14, `nœuds ${settled} → ${ac.live.nodes}`);
  sys.dispose();
});
test('iOS : horloge audio figée alors que l’état est « running » → suspension puis reprise', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { Mixer } = await import('../src/audio/Mixer.js');
  const ac = fakeContext(), calls = [], set = { ...DEFAULTS };
  ac.suspend = async () => { calls.push('suspend'); ac.state = 'suspended'; }; ac.resume = async () => { calls.push('resume'); ac.state = 'running'; };
  const m = new Mixer({ get: (k) => set[k], onChange: () => () => {} }, ac); m.offline = false;
  m._probe(); ac.currentTime += 0.4; t.mock.timers.tick(400); t.mock.timers.tick(400);
  assert.deepEqual(calls, [], 'horloge vivante : rien à faire');
  m.unlock(); t.mock.timers.tick(400); assert.deepEqual(calls, ['suspend']);
  t.mock.timers.tick(300); assert.deepEqual(calls, ['suspend', 'resume']); assert.equal(m.probing, 0);
  m._probe(); m.hidden = true; t.mock.timers.tick(800); assert.equal(calls.length, 2, 'app masquée : on n’insiste pas');
});
