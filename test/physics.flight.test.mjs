import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, SPECS, H, DEG, isFiniteState, rng } from './physics.helpers.mjs';

const IDS = Object.keys(SPECS);
const between = (v, a, b, msg) => assert.ok(v >= a && v <= b, `${msg} : ${Number(v).toFixed(3)} hors de [${a}, ${b}]`);

test('fiches : champs du contrat présents et cohérents', () => {
  for (const id of IDS) {
    const s = SPECS[id];
    for (const k of ['name', 'description', 'category', 'stats', 'mass', 'wingSpan', 'length', 'height', 'wheels', 'wingtip', 'noseZ', 'tailZ', 'cockpitEye', 'nozzles', 'vs', 'vr', 'vapp', 'vne', 'cruiseSpeed', 'ceiling', 'maxG', 'taxiSpeed']) assert.ok(s[k] !== undefined, `${id}.${k}`);
    assert.equal(s.wheels.length, 3);
    assert.ok(Math.abs(s.tailZ - s.noseZ - s.length) < 0.01, `${id} longueur`);
    assert.ok(Math.abs(s.wingtip.x * 2 - s.wingSpan) < 0.01, `${id} envergure`);
    for (const k of ['speed', 'agility', 'stability', 'ease']) between(s.stats[k], 0, 1, `${id}.stats.${k}`);
    if (s.propeller) assert.ok(s.propeller.y - s.propeller.diameter / 2 > s.wheels[1].y + s.wheels[1].travel, `${id} garde d’hélice`);
  }
});

test('décollage assisté mains libres (gaz seuls) : distance plausible puis montée', () => {
  const LIM = { trainer: [180, 480], aero: [120, 450], fighter: [350, 1100] };
  for (const id of IDS) {
    const m = makeSim(id).runway({ flaps: id === 'trainer' ? 0.5 : 0 });
    m.c.throttle = 1;
    let d = 0, x = 0;
    m.run(45, () => { if (m.s.agl > 3 && !d) { d = -m.s.position.z; x = m.s.position.x; } });
    between(d, ...LIM[id], `${id} distance de décollage`);
    assert.ok(m.s.agl > 60, `${id} monte (${m.s.agl.toFixed(0)} m)`);
    assert.ok(!m.s.crashed && !m.s.damaged);
    assert.equal(m.count('liftoff'), 1, `${id} un seul liftoff`);
    assert.ok(Math.abs(x) < 6, `${id} dans l’axe au décollage (${x.toFixed(1)} m)`);
  }
});

test('décollage en simulation avec tirage du pilote', () => {
  for (const id of IDS) {
    const m = makeSim(id, { mode: 'simulation' }).runway({ flaps: id === 'trainer' ? 0.5 : 0 });
    m.c.throttle = 1;
    let d = 0;
    m.run(25, () => { m.c.pitch = m.s.ias > m.spec.vr && m.s.pitchDeg < 9 ? 0.35 : 0; if (m.s.agl > 3 && !d) { d = -m.s.position.z; return true; } });
    between(d, 100, 1200, `${id} distance`);
  }
});

test('vitesse maximale en palier au niveau de la mer', () => {
  const LIM = { trainer: [62, 74], aero: [95, 115], fighter: [310, 345] };
  for (const id of IDS) {
    const m = makeSim(id).air({ y: 300, throttle: 1 });
    m.run(120);
    between(m.s.airspeed, ...LIM[id], `${id} vmax`);
    between(m.s.position.y, 280, 330, `${id} palier`);
  }
});

test('chasseur : supersonique en PC, Mach ~1,8 en altitude, un seul bang par passage', () => {
  const m = makeSim('fighter').air({ y: 11000, speed: 280, throttle: 1 });
  m.run(60);
  assert.ok(m.s.mach < 1.05, `subsonique/transsonique à sec (${m.s.mach.toFixed(2)})`);
  m.c.afterburner = true; m.run(1.2);
  assert.ok(m.s.afterburner > 0.9);
  m.run(240);
  between(m.s.mach, 1.65, 1.95, 'mach max');
  assert.equal(m.count('sonicBoom'), 1);
});

test('réacteur : inertie de turbine ; densité : poussée réduite en altitude', () => {
  const m = makeSim('fighter').air({ throttle: 0 });
  m.c.throttle = 1; m.run(0.5);
  assert.ok(m.s.throttle < 0.4, `montée en régime progressive (${m.s.throttle.toFixed(2)})`);
  m.run(5); assert.ok(m.s.throttle > 0.98);
  const low = makeSim('trainer').air({ y: 0 + 100, throttle: 1 }), high = makeSim('trainer').air({ y: 4000, throttle: 1 });
  low.run(1); high.run(1);
  assert.ok(high.s.thrust < 0.75 * low.s.thrust);
});

test('décrochage en palier (simulation) : vitesse, abattée, événement', () => {
  const LIM = { trainer: [25, 31], aero: [25, 32], fighter: [50, 66] };
  for (const id of IDS) {
    const m = makeSim(id, { mode: 'simulation' }).air({ speed: SPECS[id].vs * 1.35, throttle: 0 });
    let vmin = 99, ceil = 0;
    m.run(25, (t) => { m.c.pitch = Math.min(1, t * 0.07); if (m.s.stall < 0.5 && m.s.gForce > 0.94) vmin = Math.min(vmin, m.s.ias); ceil = Math.max(ceil, m.s.stall); });
    between(vmin, ...LIM[id], `${id} vitesse de décrochage`);
    if (id !== 'fighter') { assert.ok(ceil > 0.6, `${id} décroche`); assert.ok(m.count('stall') >= 1); }
    assert.ok(m.s.position.y < 2000, `${id} perd de l’altitude`);
  }
  // volets : décrochage plus lent
  const v = [0, 1].map((flaps) => { const m = makeSim('trainer', { mode: 'simulation' }).air({ speed: 36, throttle: 0, flaps }); let x = 99; m.run(14, (t) => { m.c.pitch = Math.min(1, t * 0.08); if (m.s.stall < 0.5 && m.s.gForce > 0.94) x = Math.min(x, m.s.ias); }); return x; });
  assert.ok(v[1] < v[0] - 1.5, `volets ${v.map((x) => x.toFixed(1))}`);
});

test('finesse moteur coupé', () => {
  const LIM = { trainer: [8.3, 10.5], aero: [6.5, 11], fighter: [6, 11] };
  for (const id of IDS) {
    let best = 0;
    for (const k of [0.85, 1, 1.15, 1.3]) {
      const m = makeSim(id).air({ y: 3000, speed: SPECS[id].bestGlideSpeed * k, throttle: 0, engineOn: false });
      m.run(12); const e0 = m.energy(), x0 = m.s.position.z; m.run(20);
      best = Math.max(best, (x0 - m.s.position.z) / (e0 - m.energy()));   // distance / énergie perdue
    }
    between(best, ...LIM[id], `${id} finesse`);
  }
});

test('looping complet en assisté, manche maintenu', () => {
  for (const id of IDS) {
    const m = makeSim(id).air({ speed: SPECS[id].cruiseSpeed * (id === 'trainer' ? 1.08 : 1), throttle: 1 });
    m.c.pitch = 1; let a = 0, inverted = false, g = 0;
    const t = m.run(40, () => { a += m.s.angularVelocity.x * H; g = Math.max(g, m.s.gForce); if (Math.abs(m.s.rollDeg) > 170) inverted = true; return a > 2 * Math.PI; });
    assert.ok(t < 30 && inverted, `${id} boucle en ${t.toFixed(1)} s`);
    assert.ok(g < SPECS[id].maxG + 0.3, `${id} limiteur (${g.toFixed(1)} G)`);
    m.c.pitch = 0; m.run(6);
    assert.ok(Math.abs(m.s.rollDeg) < 5 && Math.abs(m.s.pitchDeg) < 20, `${id} sortie propre`);
  }
});

test('tonneau : taux et retour à plat', () => {
  const LIM = { assisted: { trainer: [85, 130], aero: [280, 380], fighter: [230, 310] }, simulation: { trainer: [80, 130], aero: [350, 470], fighter: [170, 280] } };
  for (const mode of ['assisted', 'simulation']) for (const id of IDS) {
    const m = makeSim(id, { mode }).air({ throttle: 0.8 });
    m.c.roll = 1; m.run(1);
    let p = 0; m.run(1.5, () => { p = Math.max(p, -m.s.angularVelocity.z / DEG); });
    between(p, ...LIM[mode][id], `${mode} ${id} taux de roulis °/s`);
    if (mode === 'assisted') { m.c.roll = 0; m.run(7); assert.ok(Math.abs(m.s.rollDeg) < 4, `${id} ailes à plat`); }
  }
});

test('roulis : inertie sensible (pas de réponse instantanée)', () => {
  for (const id of IDS) {
    const m = makeSim(id, { mode: 'simulation' }).air();
    m.c.roll = 1; m.run(1 / 30);
    const early = -m.s.angularVelocity.z; m.run(1);
    assert.ok(early > 0 && early < 0.5 * -m.s.angularVelocity.z, id);
  }
});

test('vrille entretenue puis sortie (pied opposé, manche avant) dans les deux sens', () => {
  for (const id of ['trainer', 'aero']) for (const dir of [1, -1]) {
    const m = makeSim(id, { mode: 'simulation' }).air({ y: 3000, speed: SPECS[id].vs * 1.2, throttle: 0 });
    let turn = 0, n = 0, alpha = 0, v = 0;
    m.run(16, (t) => {
      m.c.pitch = Math.min(1, t); if (t > 1) m.c.yaw = dir;
      if (t > 8) { const s = m.s, w = s.angularVelocity.clone().applyQuaternion(s.quaternion); turn += -w.y * dir * H; alpha += s.alpha / DEG; v += s.airspeed; n++; }
    });
    assert.ok(turn / (2 * Math.PI) > 1.5, `${id} ${dir} : ${(turn / 6.283).toFixed(1)} tours en 8 s`);
    between(alpha / n, 22, 60, `${id} incidence moyenne`);
    assert.ok(v / n < 50, `${id} vitesse de vrille ${(v / n).toFixed(0)}`);
    let out = 0;
    m.run(8, (t) => {
      const turning = m.s.angularVelocity.y * dir < -0.35;
      m.c.yaw = t < 1.6 && (t < 0.4 || turning) ? -dir : 0; m.c.pitch = t < 1.4 ? -0.5 : 0;
      if (t > 0.5 && m.s.angularVelocity.length() < 0.35 && m.s.stall < 0.1) { out = t; return true; }
    });
    assert.ok(out > 0 && out < 6, `${id} sortie de vrille en ${out.toFixed(1)} s`);
  }
});

test('voltige en simulation : vol dos, vol tranche et tenue à l’hélice', () => {
  const inv = makeSim('aero', { mode: 'simulation' }).air({ roll: 180, throttle: 0.85 });
  inv.run(15, () => { const g = Math.atan2(inv.s.velocity.y, inv.s.airspeed); inv.c.pitch = Math.max(-1, Math.min(1, -0.1 + g * 2.5 - inv.s.angularVelocity.x * 0.2)); const r = inv.s.rollDeg; inv.c.roll = (r > 0 ? 180 - r : -180 - r) * 0.01 + inv.s.angularVelocity.z * 0.05; });
  between(inv.s.position.y, 1850, 2150, 'altitude vol dos'); between(inv.s.gForce, -1.4, -0.7, 'charge vol dos');
  const k = makeSim('aero', { mode: 'simulation', autoRudder: false }).air({ roll: 90, throttle: 1 });
  k.run(6, () => {
    const s = k.s, g = s.velocity.y / s.airspeed;
    k.c.roll = Math.max(-1, Math.min(1, (90 - s.rollDeg) * 0.03 + s.angularVelocity.z * 0.1));
    k.c.yaw = Math.max(-1, Math.min(1, g * 6 - 0.35)); k.c.pitch = Math.max(-1, Math.min(1, -s.alpha * 2 - 0.02));
  });
  assert.ok(k.s.position.y > 1940, `vol tranche tenu (${k.s.position.y.toFixed(0)} m)`);
  const h = makeSim('aero', { mode: 'simulation' }).air({ y: 1000, pitch: 89, speed: 12, throttle: 1 });
  h.run(6, () => { const s = h.s; h.c.pitch = Math.max(-1, Math.min(1, -s.angularVelocity.x * 1.5 - s.velocity.z * 0.0)); h.c.yaw = Math.max(-1, Math.min(1, s.angularVelocity.y * 1.5)); });
  assert.ok(h.s.position.y > 985, `suspendu à l’hélice (${h.s.position.y.toFixed(0)} m)`);
});

test('virage serré : le facteur de charge coûte de l’énergie', () => {
  const loss = [0.25, 0.75].map((roll) => { const m = makeSim('trainer').air({ throttle: 0.7 }); m.c.roll = roll; const e = m.energy(); m.run(15); return e - m.energy(); });
  assert.ok(loss[1] > loss[0] + 10, `pertes ${loss.map((x) => x.toFixed(0))}`);
});

test('virage assisté : altitude tenue, symétrie, cadence = g·tan φ / V', () => {
  for (const id of IDS) {
    const m = makeSim(id).air({ throttle: 0.85 });
    m.c.roll = 0.6; m.run(4);
    const y = m.s.position.y, h0 = m.s.heading; let b = 0;
    m.run(8, () => { b = Math.max(b, Math.abs(m.s.beta) / DEG); });
    const rate = (((m.s.heading - h0) + 360) % 360) / 8, ideal = (9.81 * Math.tan(m.s.rollDeg * DEG)) / m.s.airspeed / DEG;
    assert.ok(Math.abs(m.s.position.y - y) < 25, `${id} altitude ${(m.s.position.y - y).toFixed(1)}`);
    assert.ok(b < 2.5, `${id} dérapage ${b.toFixed(1)}°`);
    between(rate / ideal, 0.8, 1.2, `${id} cadence`);
  }
});

test('mains libres en assisté : vol stable, ailes à plat, avec turbulence', () => {
  const wind = (p, t, o) => o.set(5 + 2.5 * Math.sin(p.x * 0.02 + t * 1.1) + 1.5 * Math.sin(t * 4.1), 2 * Math.sin(p.z * 0.03 + t * 1.7) + 1.2 * Math.sin(p.x * 0.4 + t * 3), 2 * Math.sin(t * 0.8 + p.z * 0.01));
  for (const id of IDS) {
    const m = makeSim(id, { wind }).air({ roll: 45, throttle: 0.6 });
    m.run(8); let r = 0; const y = m.s.position.y;
    m.run(112, () => { r = Math.max(r, Math.abs(m.s.rollDeg)); });
    assert.ok(r < 12, `${id} roulis max ${r.toFixed(1)}°`);
    assert.ok(Math.abs(m.s.position.y - y) < 150, `${id} altitude ${(m.s.position.y - y).toFixed(0)}`);
    assert.ok(m.s.turbulence > 0.05);
  }
});

test('mains libres, gaz coupés : plané sans décrocher', () => {
  for (const id of IDS) {
    const m = makeSim(id).air({ y: 3000, throttle: 0 });
    let st = 0; m.run(120, () => { st = Math.max(st, m.s.stall); });
    assert.ok(st < 0.3, `${id} stall ${st.toFixed(2)}`); assert.ok(m.s.ias > SPECS[id].vs * 1.05, `${id} ias ${m.s.ias.toFixed(0)}`);
  }
});

test('assisté : manche arrière maintenu à basse vitesse ne met pas en vrille', () => {
  for (const id of IDS) {
    const m = makeSim(id).air({ speed: SPECS[id].vs * 1.3, throttle: 0 });
    m.c.pitch = 1; let r = 0; m.run(15, () => { r = Math.max(r, Math.abs(m.s.rollDeg)); });
    assert.ok(r < 20, `${id} roulis ${r.toFixed(0)}`);
  }
});

test('manche relâché en simulation : l’avion ne diverge pas', () => {
  for (const id of IDS) {
    const m = makeSim(id, { mode: 'simulation' }).air({ throttle: 0.6 });
    m.c.pitch = 0.3; m.run(0.6); m.c.pitch = 0; m.run(15);
    assert.ok(Math.abs(m.s.angularVelocity.x) < 0.1 && Math.abs(m.s.rollDeg) < 25, `${id} ${m.s.angularVelocity.x.toFixed(2)} ${m.s.rollDeg.toFixed(0)}`);
  }
});

test('indépendance à la fréquence d’images : même trajectoire à 30, 60 et 120 i/s', () => {
  const end = [30, 60, 120].map((fps) => {
    const m = makeSim('aero').air(); let acc = 0; const n = 10 * fps;
    for (let i = 0; i < n; i++) { acc += 1 / fps; m.c.roll = Math.floor(i / fps) % 4 < 2 ? 0.5 : -0.4; while (acc >= H - 1e-9) { m.ctx.time += H; m.model.step(H, m.c); acc -= H; } }
    return m.s.position.clone();
  });
  assert.ok(end[0].distanceTo(end[1]) < 0.01 && end[1].distanceTo(end[2]) < 0.01);
});

test('convergence : pas de 1/240 s ≈ pas de 1/120 s', () => {
  for (const id of IDS) {
    const p = [1, 2].map((k) => { const m = makeSim(id).air(); for (let i = 0; i < 600 * k; i++) { m.c.roll = 0.5; m.c.pitch = i > 200 * k ? 0.2 : 0; m.model.step(H / k, m.c); } return m.s.position.clone(); });
    assert.ok(p[0].distanceTo(p[1]) < 0.02 * SPECS[id].cruiseSpeed * 5, `${id} écart ${p[0].distanceTo(p[1]).toFixed(2)} m`);
  }
});

test('10 minutes d’entrées aléatoires par avion et par mode : aucun NaN', () => {
  for (const mode of ['assisted', 'simulation']) for (const id of IDS) {
    const r = rng(id.length * 7 + mode.length), m = makeSim(id, { mode, wind: (p, t, o) => o.set(8 * Math.sin(t), 5 * Math.sin(t * 2.3), 6 * Math.cos(t * 0.7)) }).air({ y: 1500 });
    let vmax = 0, wmax = 0, crashes = 0, ok = true;
    m.run(600, (t) => {
      const i = Math.round(t / H);
      if (i % 40 === 0) { m.c.pitch = r() * 2 - 1; m.c.roll = r() * 2 - 1; m.c.yaw = r() * 2 - 1; }
      if (i % 400 === 0) { m.c.throttle = r(); m.c.afterburner = r() > 0.5; m.c.flaps = Math.floor(r() * 3) / 2; m.c.gearDown = r() > 0.5; m.c.airbrake = r(); m.c.engineOn = r() > 0.1; m.c.brake = r(); }
      if (m.s.crashed) { crashes++; m.air({ y: 1500, roll: r() * 360, pitch: r() * 120 - 60, speed: r() * SPECS[id].cruiseSpeed * 1.5 }); }
      vmax = Math.max(vmax, m.s.airspeed); wmax = Math.max(wmax, m.s.angularVelocity.length());
      if (i % 10 === 0 && !isFiniteState(m.s)) { ok = false; return true; }
    });
    assert.ok(ok, `${mode} ${id} valeur non finie`);
    assert.equal(m.model.recoveries, 0, `${mode} ${id} garde-fou déclenché`);
    assert.ok(vmax < SPECS[id].vne * 2, `${mode} ${id} vmax ${vmax.toFixed(0)}`);
    assert.ok(wmax < 14.9, `${mode} ${id} rotation ${wmax.toFixed(1)}`);
  }
});

test('coût CPU d’un pas < 30 µs (en vol et au sol)', () => {
  for (const id of IDS) for (const start of ['air', 'runway']) {
    const m = makeSim(id)[start](); m.c.throttle = start === 'air' ? 0.6 : 0.1;
    for (let i = 0; i < 6000; i++) m.model.step(H, m.c);
    const t = process.hrtime.bigint(); for (let i = 0; i < 12000; i++) m.model.step(H, m.c);
    const us = Number(process.hrtime.bigint() - t) / 12000 / 1000;
    console.info(`  # ${id} ${start} : ${us.toFixed(1)} µs/pas`);
    assert.ok(us < 30, `${id} ${start} ${us.toFixed(1)} µs`);
  }
});
