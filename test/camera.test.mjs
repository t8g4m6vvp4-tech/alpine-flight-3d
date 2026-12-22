import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { makeRig, onScreen, angular, DEG } from './camera.helpers.mjs';
import { flatWorld, SPECS } from './physics.helpers.mjs';
import { FreeLook } from '../src/camera/FreeLook.js';
import { MODES } from '../src/camera/CameraRig.js';

const IDS = Object.keys(SPECS), wrap = (d) => ((d + 540) % 360) - 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const FIGURES = {
  virage: (c, s) => { c.roll = s.rollDeg < 60 ? 0.6 : 0; c.pitch = 0.3; },
  looping: (c) => { c.pitch = 0.6; },
  tonneaux: (c) => { c.roll = 1; },
  'tonneau lent': (c) => { c.roll = 0.25; },
  vrille: (c, s) => { c.throttle = 0; c.pitch = 1; c.yaw = s.ias < 40 ? 1 : 0; },
  dos: (c, s, t) => { c.roll = t < 6 ? clamp(wrap(180 - s.rollDeg) * 0.03, -1, 1) : 0; c.pitch = -0.12; },
};

test('voltige : avion toujours cadré, rotation de caméra bornée et continue à 30, 60 et 120 i/s', () => {
  let fastest = 0;
  for (const id of IDS) for (const name in FIGURES) {
    const ends = [];
    for (const fps of [30, 60, 120]) {
      const r = makeRig(id, { fps, mode: 'simulation' }), tag = `${id} ${name} ${fps}`, c = r.ctx.controls;
      r.sim.air({ y: 3500, throttle: 1, speed: r.sim.spec.cruiseSpeed * 1.1 }); r.spawn();
      const m = angular(r); let bad = 0;
      r.run(14, (t) => FIGURES[name](c, r.a.state, t), () => {
        m.sample(1 / fps); const b = onScreen(r);
        if (b.behind || b.x0 < -0.6 || b.x1 > 0.6 || b.y0 < -0.98 || b.y1 > 0.9) bad++;
        fastest = Math.max(fastest, Math.abs(r.a.state.angularVelocity.z) / DEG);
        assert.ok(Number.isFinite(r.ctx.camera.position.x + r.ctx.camera.quaternion.w + r.ctx.camera.fov), tag);
      });
      assert.equal(bad, 0, `${tag} hors cadre`);
      assert.ok(m.rate < 130, `${tag} rotation ${m.rate.toFixed(0)}°/s`);
      assert.ok(m.jerk < 900, `${tag} à-coup ${m.jerk.toFixed(0)}°/s²`);
      ends.push(new Quaternion().copy(r.ctx.camera.quaternion));
    }
    assert.ok(ends[0].angleTo(ends[2]) < 3 * DEG, `${id} ${name} dépend de la cadence (${(ends[0].angleTo(ends[2]) / DEG).toFixed(2)}°)`);
  }
  assert.ok(fastest > 420, `tonneaux réellement rapides (${fastest.toFixed(0)}°/s)`);
});

test('virage établi : roulis de caméra partiel, 35 à 60 %', () => {
  const r = makeRig('trainer'); r.sim.air({ y: 3000 }); r.spawn();
  for (const roll of [0.3, 0.6, -0.6]) {
    r.run(8, () => { r.ctx.controls.roll = roll; });
    const cam = -Math.asin(new Vector3(1, 0, 0).applyQuaternion(r.ctx.camera.quaternion).y) / DEG, k = cam / r.a.state.rollDeg;
    assert.ok(k > 0.35 && k < 0.6, `rapport ${k.toFixed(2)} à ${r.a.state.rollDeg.toFixed(0)}°`);
  }
});

test('cadence irrégulière : l’avion ne tremble pas dans l’image', () => {
  const r = makeRig('trainer'); r.sim.air({ y: 3000 }); r.spawn(); r.run(5);
  let prev = null, worst = 0; const dts = [0.0166, 0.0083, 0.0249, 0.0121, 0.0333, 0.009];
  for (let i = 0; i < 300; i++) { r.frame(dts[i % 6]); const b = onScreen(r), y = (b.y0 + b.y1) / 2; if (prev !== null) worst = Math.max(worst, Math.abs(y - prev)); prev = y; }
  assert.ok(worst < 0.002, `écart ${worst}`);
});

test('changement de vue : ni saut de position ni flash, visuel de cockpit activé puis rendu', () => {
  const r = makeRig('aero'); r.sim.air({ y: 3000 }); r.spawn(); r.run(1);
  const seen = []; r.bus.on('camera', (m) => seen.push(m));
  for (const next of ['cockpit', 'far', 'flyby', 'chase']) {
    const cuts = r.cam.cuts, p = new Vector3().subVectors(r.ctx.camera.position, r.a.render.position), d = new Vector3();
    r.bus.emit('cam:cycle'); assert.equal(r.cam.mode, next); let jump = 0;
    r.run(1.5, null, () => { d.subVectors(r.ctx.camera.position, r.a.render.position); jump = Math.max(jump, d.distanceTo(p)); p.copy(d); });
    if (r.cam.cuts === cuts) assert.ok(jump < (next === 'chase' ? 10 : 4), `${next} saut ${jump.toFixed(2)} m`); else assert.ok(next === 'flyby' || next === 'chase');
    assert.equal(r.a.visual.inside, next === 'cockpit');
    if (next === 'cockpit') { assert.ok(r.ctx.camera.near <= 0.1); assert.ok(p.length() < 1.6); } else assert.ok(r.ctx.camera.near >= 0.3);
  }
  assert.deepEqual(seen, ['cockpit', 'far', 'flyby', 'chase']);
});

test('passage : caméra strictement immobile entre deux coupes, avion suivi et champ optique variable', () => {
  for (const id of IDS) {
    const r = makeRig(id); r.sim.air({ y: 1500 }); r.cam.setMode('flyby'); r.spawn();
    const p = new Vector3().copy(r.ctx.camera.position); let cuts = r.cam.cuts, n = 0, f0 = 99, f1 = 0;
    r.run(30, null, () => {
      if (r.cam.cuts !== cuts) { cuts = r.cam.cuts; n++; p.copy(r.ctx.camera.position); }
      assert.equal(p.distanceTo(r.ctx.camera.position), 0, id);
      const b = onScreen(r); assert.ok(!b.behind && b.x0 > -1 && b.x1 < 1 && b.y0 > -1 && b.y1 < 1, `${id} cadré`);
      f0 = Math.min(f0, r.ctx.camera.fov); f1 = Math.max(f1, r.ctx.camera.fov);
    });
    assert.ok(n >= 2 && n < 12, `${id} ${n} replacements`); assert.ok(f1 / f0 > 1.5, `${id} zoom`);
  }
});

test('relief et eau : jamais sous la surface, y compris au roulage et en piqué vers une crête', () => {
  const hill = (x, z) => 260 * Math.sin(x * 0.006) * Math.cos(z * 0.005) + 30 * Math.sin(x * 0.05 + z * 0.03);
  const world = flatWorld({ heightAt: hill, waterHeightAt: (x, z) => (hill(x, z) < -40 ? -40 : -Infinity) });
  for (const id of ['trainer', 'fighter']) for (const mode of MODES) {
    const r = makeRig(id, { world }), s = r.a.state; r.sim.air({ y: 330, x: 40 }); r.cam.setMode(mode); r.spawn(); let low = 1e9, step = 0, last = null;
    r.run(25, () => { const c = r.ctx.controls; c.pitch = clamp((45 - s.agl) * 0.012 - s.verticalSpeed * 0.02, -0.5, 1); c.throttle = 0.9; }, () => {
      const p = r.ctx.camera.position; low = Math.min(low, p.y - Math.max(hill(p.x, p.z), world.waterHeightAt(p.x, p.z)));
      const y = p.y - r.a.render.position.y; if (last !== null && mode === 'chase' && !s.crashed) step = Math.max(step, Math.abs(y - last)); last = y;
    });
    if (mode !== 'cockpit') assert.ok(low > 0.6, `${id} ${mode} garde ${low.toFixed(2)}`);
    assert.ok(step < 2.5, `${id} remontée brutale ${step.toFixed(2)} m/image`);
  }
  const g = makeRig('trainer'); g.sim.runway(); g.spawn(); g.run(20, () => { g.ctx.controls.throttle = 1; }, () => assert.ok(g.ctx.camera.position.y > 0.9));
});

test('obstacles : la caméra ne traverse pas un tablier de pont que l’avion vient de franchir', () => {
  const r = makeRig('trainer'); r.ctx.colliders.addBox({ x: 0, y: 306, z: -200, hx: 200, hy: 1, hz: 6, kind: 'bridge' });
  r.sim.air({ y: 299 }); r.spawn(); const box = r.ctx.colliders.items[0]; let step = 0; const p = new Vector3(), d = new Vector3();
  r.run(8, () => { r.ctx.controls.pitch = clamp((299 - r.a.state.position.y) * 0.05, -0.3, 0.3); }, (i) => {
    const c = r.ctx.camera.position;
    assert.ok(!(Math.abs(c.z - box.z) < box.hz + 0.5 && Math.abs(c.y - box.y) < box.hy + 0.5), 'dans le tablier');
    d.subVectors(c, r.a.render.position); if (i) step = Math.max(step, d.distanceTo(p)); p.copy(d);
  });
  assert.ok(!r.a.state.crashed && r.a.state.position.z < -300); assert.ok(step < 0.6, `repli ${step.toFixed(2)} m/image`);
});

test('regard libre : tour complet, inertie, recentrage après 1,5 s par le plus court, bornes', () => {
  const l = new FreeLook(), h = 1 / 60;
  for (let i = 0; i < 100; i++) { l.drag({ dx: 14, dy: 0 }); l.update(h, Infinity, -1.3, 1.2); }
  assert.ok(Math.abs(l.yaw) > 2 * Math.PI); l.release();
  const y0 = l.yaw; for (let i = 0; i < 60; i++) l.update(h, Infinity, -1.3, 1.2);
  assert.ok(Math.abs(l.yaw - y0) > 0.3, 'inertie');
  for (let i = 0; i < 25; i++) l.update(h, Infinity, -1.3, 1.2);
  const y1 = l.yaw; l.update(h, Infinity, -1.3, 1.2); assert.ok(Math.abs(l.yaw - y1) < 0.05, 'immobile avant recentrage');
  let step = 0, y = null; for (let i = 0; i < 300; i++) { l.update(h, Infinity, -1.3, 1.2); if (y !== null) { const e = Math.abs(l.yaw - y); step = Math.max(step, Math.abs(e - Math.round(e / (2 * Math.PI)) * 2 * Math.PI)); } y = l.yaw; }
  assert.equal(l.yaw, 0); assert.ok(step < 0.2, `recentrage doux ${step}`);
  for (let i = 0; i < 200; i++) { l.drag({ dx: 14, dy: 14 }); l.update(h, 2.3, -0.8, 1.2); }
  assert.ok(l.yaw === -2.3 && l.pitch === 1.2);
});

test('regard, zoom et pause : avion cadré sous tous les angles, zoom enregistré, image figée', () => {
  const r = makeRig('fighter'); r.sim.air({ y: 3000 }); r.spawn(); r.run(1);
  for (let i = 0; i < 90; i++) { r.bus.emit('input:look', { dx: 15, dy: i % 40 < 20 ? 9 : -9 }); r.frame(); const b = onScreen(r); assert.ok(!b.behind && b.x0 > -1 && b.x1 < 1 && b.y0 > -1 && b.y1 < 1); }
  r.bus.emit('input:lookEnd'); r.run(6);
  const d0 = r.ctx.camera.position.distanceTo(r.a.render.position); r.bus.emit('input:zoom', 0.4); r.run(3);
  assert.ok(r.S.cameraZoom > 1.4); assert.ok(r.ctx.camera.position.distanceTo(r.a.render.position) < d0 * 0.8);
  r.ctx.paused = true; r.frame(); const p = r.ctx.camera.position.clone(), q = r.ctx.camera.quaternion.clone();
  for (let i = 0; i < 60; i++) r.frame(); assert.ok(p.distanceTo(r.ctx.camera.position) < 1e-3 && q.angleTo(r.ctx.camera.quaternion) < 1e-3);
});

test('vibrations : continues, proportionnelles au réglage, nulles à 0', () => {
  const amp = (shake) => {
    const r = makeRig('fighter', { shake }), ref = makeRig('fighter'); for (const x of [r, ref]) { x.sim.air({ y: 2500 }); x.spawn(); x.run(1); x.cam.shake(0.8); }
    const m = angular(r); let a = 0; r.run(0.7, null, () => { ref.frame(); m.sample(1 / 60); a = Math.max(a, r.ctx.camera.quaternion.angleTo(ref.ctx.camera.quaternion) / DEG); }); assert.ok(m.rate < 160, `${m.rate}`); return a;
  };
  const one = amp(1); assert.ok(one > 0.3 && one < 3, `${one}`); assert.ok(amp(0.5) < one * 0.7); assert.ok(amp(0) < 1e-3);
});

test('accident depuis le cockpit : vue extérieure en orbite, sans saut, puis retour au cockpit', () => {
  const r = makeRig('trainer'); r.sim.air({ y: 120, pitch: -30 }); r.cam.setMode('cockpit'); r.spawn(); const p = new Vector3(); let jump = 0, was = false;
  r.run(12, () => { r.ctx.controls.pitch = -0.6; }, () => { const c = r.ctx.camera.position; if (was) jump = Math.max(jump, p.distanceTo(c)); was = r.a.state.crashed; p.copy(c); });
  assert.ok(r.a.state.crashed && r.cam.mode === 'chase' && !r.a.visual.inside); assert.ok(jump < 2.5, `${jump}`);
  assert.ok(p.y > 1 && p.distanceTo(r.a.render.position) > 10);
  r.sim.air({ y: 1000 }); r.spawn(); assert.equal(r.cam.mode, 'cockpit'); r.frame(); assert.ok(r.a.visual.inside);
});

test('menu : plans de démonstration dégagés sur le vrai monde, présentation d’avion propre à la sortie', async () => {
  const { WorldData } = await import('../src/world/WorldData.js');
  const { surfaceY } = await import('../src/camera/Clearance.js');
  const r = makeRig('trainer', { world: await WorldData.load() }), { ctx, cam } = r, seen = new Set();
  ctx.aircraft = null; const p = new Vector3(); let cuts = -1, step = 0;
  for (let i = 0; i < 30 * 200; i++) {
    r.cam.update(1 / 30); const c = ctx.camera.position; assert.ok(c.y - surfaceY(ctx.world, c.x, c.z) > 2.5);
    if (cam.cuts === cuts) step = Math.max(step, p.distanceTo(c)); cuts = cam.cuts; p.copy(c); seen.add(cam.reel.shot);
  }
  assert.ok(seen.size >= 8 && step < 5, `${seen.size} plans, pas ${step.toFixed(2)} m`);
  const { Group } = await import('three'), make = () => ({ group: Object.assign(new Group(), { visible: false }), update() {}, setCockpitView() {} });
  const v = new Map(IDS.map((id) => [id, make()])); ctx.game = { _visuals: v };
  for (const id of IDS) { cam.showcase(id, { x: 0.3, y: 0 }); for (let i = 0; i < 90; i++) cam.update(1 / 60); assert.deepEqual([...v].filter(([, o]) => o.group.visible).map(([k]) => k), [id]); assert.ok(p.copy(v.get(id).group.position).distanceTo(ctx.camera.position) < 40); }
  cam.showcase(null); assert.ok([...v.values()].every((o) => !o.group.visible)); cam.update(1 / 60);
  assert.ok(p.distanceTo(ctx.camera.position) > 100);
});
