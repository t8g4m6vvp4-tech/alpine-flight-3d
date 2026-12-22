import { Hull, Wing, planform, range, tube, curve, lathe, blob, merge } from './geom.js';
import { Kit, LightGlow, makePropDisc } from './kit.js';
import { Atlas, HullRegion, PlaneRegion } from './livery.js';
import { Canopy, tub, sill, pilot, seat, stick, dashboard, inlet, propeller, lens, bladeAntenna, both } from './common.js';
import { wingPair, finWithRudder, FixedLeg, PropAnim, exhaustPipe, pitot } from './parts.js';
import { Instruments } from './instruments.js';

const PI2 = Math.PI / 2;
const RED = '#cf1626', NAVY = '#0c1c46', WHITE = '#f3f5f7';

/** Mistral 180 : quadriplace école à aile basse et bouts d'aile relevés. */
export function buildTrainer(spec, ctx, texSize) {
  const kit = new Kit(), body = kit.part('body');
  const G = spec.geometry, eye = [spec.cockpitEye.x, spec.cockpitEye.y, spec.cockpitEye.z];

  /* --- fuselage --- */
  const hull = new Hull([
    [-2.03, 0.16, 0.245, -0.09, 0.08, 2, 2], [-2.02, 0.27, 0.30, -0.18, 0.08, 2.1, 2.1], [-1.985, 0.37, 0.335, -0.27, 0.07, 2.2, 2.3], [-1.9, 0.445, 0.365, -0.35, 0.05, 2.35, 2.5],
    [-1.7, 0.50, 0.395, -0.42, 0.03, 2.5, 2.7], [-1.25, 0.535, 0.43, -0.49, 0.02, 2.6, 2.9], [-0.95, 0.55, 0.455, -0.525, 0.02, 2.6, 2.95], [0, 0.56, 0.56, -0.55, 0.03, 2.5, 3], [0.8, 0.55, 0.69, -0.54, 0.05, 2.4, 2.9],
    [1.55, 0.50, 0.75, -0.46, 0.08, 2.3, 2.7], [2.3, 0.39, 0.64, -0.30, 0.10, 2.2, 2.5], [3.1, 0.255, 0.49, -0.12, 0.13, 2.1, 2.3], [3.9, 0.135, 0.375, 0.02, 0.17, 2, 2.1], [4.4, 0.06, 0.30, 0.10, 0.2, 2, 2], [4.5, 0.012, 0.235, 0.17, 0.2, 2, 2],
  ], { perSeg: 3, cols: 48 });
  const ck = hull.cut(-0.95, 1.55, 0.29, Math.PI - 0.29);
  const canopy = new Canopy(hull, ck, [[-0.6, 0.665], [-0.2, 0.825], [0.35, 0.875], [0.85, 0.865]], { n: 2.35, blend: [0.25, 0.35] });

  const atlas = new Atlas(texSize, WHITE, 0.26);
  const rf = new HullRegion(atlas, hull, 0, 0, 2048, 900);
  const W0 = [-4.4, -0.62, 4.4, 1.62], xz = (x, y, z) => [x, z];
  const top = new PlaneRegion(atlas, 0, 904, 2048, 430, W0, xz), bot = new PlaneRegion(atlas, 0, 1338, 2048, 430, W0, xz, { flip: -1 });
  const T0 = [-1.65, 3.45, 1.65, 4.7];
  const ht = new PlaneRegion(atlas, 0, 1772, 640, 272, T0, xz), hb = new PlaneRegion(atlas, 644, 1772, 640, 272, T0, xz, { flip: -1 });
  const F0 = [2.7, -1.25, 4.7, -0.2], zy = (x, y, z) => [z, -y];
  const fr = new PlaneRegion(atlas, 1288, 1772, 376, 272, F0, zy, { flip: -1 }), fl = new PlaneRegion(atlas, 1668, 1772, 376, 272, F0, zy);
  paint(atlas, { rf, top, bot, ht, hb, fr, fl }, G);

  body.add('paint', hull.mesh(rf.uv, { holes: [ck] }));

  /* --- voilure : panneau central plat, extrémités relevées --- */
  const w = G.wing, le = (s) => w.rootLE + (w.tipLE - w.rootLE) * (s / spec.wingtip.x), te = (s) => le(s) + w.rootChord + (w.tipChord - w.rootChord) * (s / spec.wingtip.x);
  const row = (s, n, t) => [s, le(s), te(s), n, t, 0.02];
  // Talon noyé dans le ventre, sous le plancher de la cabine.
  const inner = (s) => [s, le(s) + 0.22, te(s) - 0.02, w.rootY - 0.085, 0.045, 0];
  const makeWing = (side) => new Wing({ span: [side, 0, 0], s0: 0.14, filletAt: 0.44, s1: spec.wingtip.x, plan: planform([inner(0.14), inner(0.425), row(0.44, w.rootY + 0.02, 0.15), row(2.62, -0.34, 0.145), row(spec.wingtip.x, w.tipY, 0.125)]), tip: 0.26, tipShape: [0.55, 0.05], fillet: 0.2, filletLow: 0.12, uv: (x, y, z, s) => (s > 0 ? top : bot).uv(x, y, z) });
  const F = G.flaps, A = G.ailerons, hinge = (c) => (s) => 1 - c / (te(s) - le(s));
  const surf = wingPair(kit, body, makeWing, [{ a: 0.68, b: F.to, hinge: hinge(F.chord) }, { a: A.from, b: 4.08, hinge: hinge(A.chord) }], ['flap', 'ail']);

  /* --- empennage --- */
  const H = G.tailplane, hs = H.span / 2, hrow = (s, t) => { const k = s / hs, l = H.rootLE + (H.tipLE - H.rootLE) * k; return [s, l, l + H.rootChord + (H.tipChord - H.rootChord) * k, H.y, t]; };
  const elev = kitElevator(kit, body, (side) => new Wing({ span: [side, 0, 0], s0: 0.09, s1: hs, plan: planform([hrow(0.09, 0.11), hrow(hs, 0.09)]), tip: 0.13, fillet: 0.1, nc: 11, uv: (x, y, z, s) => (s > 0 ? ht : hb).uv(x, y, z) }), [{ a: 0.24, b: hs - 0.14, hinge: 0.56 }]);
  const V = G.fin, vs1 = V.tipY, vrow = (y, t) => { const k = (y - V.baseY) / (V.tipY - V.baseY), l = V.baseLE + (V.tipLE - V.baseLE) * k, e = V.baseLE + V.baseChord + (V.tipLE + V.tipChord - V.baseLE - V.baseChord) * k; return [y, l, e, 0, t]; };
  const rudder = finWithRudder(kit, body, new Wing({ span: [0, 1, 0], up: [1, 0, 0], s0: 0.25, s1: vs1, plan: planform([vrow(0.25, 0.085), vrow(vs1, 0.08)]), tip: 0.12, tipShape: [0.6, 0.06], fillet: 0.13, nc: 12, uv: (x, y, z, s) => (s > 0 ? fr : fl).uv(x, y, z) }), [{ a: 0.38, b: 1.08, hinge: 0.58 }]);

  /* --- verrière --- */
  body.add('glass', canopy.mesh(null, undefined, undefined, { off: 0.002 }));
  body.add('paint', canopy.arch(-0.1, 0.04, rf.uv, { lean: 0.03 }), canopy.arch(1.0, 0.075, rf.uv), canopy.arch(ck.z0 + 0.012, 0.05, rf.uv), canopy.arch(ck.z1 - 0.012, 0.06, rf.uv), canopy.rail(0.004, ck.z0, ck.z1, 0.055, rf.uv), canopy.rail(0.996, ck.z0, ck.z1, 0.055, rf.uv), canopy.rail(0.5, -0.07, 1.0, 0.035, rf.uv));

  /* --- habitacle --- */
  body.add('detail:interior', tub(hull, ck, -0.43));
  body.add('detail:rubber', sill(hull, ck));
  dashboard(kit, body, canopy, { z: -0.55, w: 0.47, y0: 0.03, y1: 0.415, zFront: ck.z0 + 0.01, yFront: 0.4, hood: 0.07, tilt: 0.05, arch: 0.02 });
  for (const s of [-1, 1]) { seat(body, [s * 0.27, -0.17, 0.44], { w: 0.21, h: 0.6, tintName: 'leather' }); seat(body, [s * 0.25, -0.12, 1.28], { w: 0.22, h: 0.52, tintName: 'leather', head: false }); }
  body.add('detail:interiorLight', blob([0, -0.32, -0.1], [0.07, 0.12, 0.4], { n: 4 }));
  body.add('detail:black', tube([[0, 0.0, -0.58], [0, 0.02, -0.45]], 0.01, { seg: 8 })); body.add('detail:redPaint', blob([0.05, 0.0, -0.46], [0.02, 0.02, 0.015], { seg: 10 })); body.add('detail:black', blob([0, 0.02, -0.455], [0.025, 0.025, 0.015], { seg: 10 }));
  const head = kit.part('head', [eye[0], eye[1] - 0.14, eye[2] + 0.1]); head.noShadow = true;
  const grip = [eye[0] + 0.02, 0.06, -0.2], base = [eye[0], -0.38, -0.2];
  pilot(body, head, eye, { suit: 'suitBlue', helmet: 'helmetWhite', stripe: 'redPaint', hand: [grip[0] + 0.01, grip[1] - 0.03, grip[2] + 0.03], thr: [eye[0] - 0.16, -0.04, -0.12], foot: [0.1, -0.93, -0.5], elbow: -0.005 });
  const stk = Object.assign(kit.part('stick', base), { noShadow: true }); stick(stk, base, grip); stick(stk, [0.27, -0.38, -0.2], [0.27, 0.06, -0.2]);

  /* --- moteur --- */
  const P = spec.propeller;
  for (const s of [-1, 1]) inlet(body, [s * 0.285, 0.085, -2.045], 0.1, 0.07, [s * 0.12, 0, -1], { uv: rf.uvAt, back: 0.09, lip: 0.018 });
  inlet(body, [0, -0.225, -2.04], 0.13, 0.045, [0, -0.15, -1], { uv: rf.uvAt, back: 0.08, lip: 0.015 });
  body.add('detail:burnt', both(exhaustPipe([[0.2, -0.38, -1.42], [0.205, -0.52, -1.36], [0.21, -0.6, -1.22], [0.21, -0.63, -1.1]], 0.032)));
  body.add('detail:void', both(lathe([[0.026, 0], [0.0001, 0.001]], { origin: [0.21, -0.624, -1.13], axis: [0, -0.2, 1], seg: 12 })));
  const prop = kit.part('prop', [0, P.y, P.z]), blades = kit.part('blades', [0, P.y, P.z], prop);
  propeller(prop, blades, P.z, P.y, P.diameter / 2, P.blades, { chord: 0.155, pitch: 1.45, cone: 0.165, coneL: 0.24, coneTint: 'redPaint', bladeTint: 'carbon', tipTint: 'yellowPaint' });
  const disc = makePropDisc(P.diameter / 2, 0.16, P.blades, [235, 180, 30]);

  /* --- train --- */
  const [n, l, r] = spec.wheels, legs = [n, l, r].map((q, i) => {
    const y = q.y + q.radius, tp = i ? [[q.x, y + 0.12, q.z], [q.x, y + 0.28, q.z], [q.x * 0.985, -0.44, q.z]] : [[0, y + 0.12, q.z], [0, y + 0.3, q.z + 0.03], [0, -0.38, q.z + 0.05]];
    return new FixedLeg(kit, q.name, q, { pant: { front: 1.5, back: i ? 2.75 : 2.5 }, width: 0.135, legTop: tp, legR: i ? 0.042 : 0.036, legFlat: [0.6, 1.8], tints: ['whitePaint'] });
  });

  /* --- accessoires et feux --- */
  body.add('detail:steel', pitot([-3.35, -0.31, -0.27], 0.17));
  body.add('detail:whitePaint', bladeAntenna([0, 0.68, 1.95], 0.2, 0.12), bladeAntenna([0, -0.46, 1.4], 0.14, 0.1, true), blob([0, 0.62, 2.35], [0.05, 0.03, 0.09], { n: 2.4 }));
  body.add('detail:black', tube(curve([[0, 0.62, 2.5], [0, 0.9, 3.0], [0, 1.16, 3.72]], 4), 0.0025, { seg: 4 }));
  body.add('detail:interior', both(merge(blob([0.25, -0.49, 0.15], [0.12, 0.012, 0.2], { n: 4 }))));
  const wt = [4.33, 0.03, 0.3];
  body.add('detail:navGreen', lens(wt, 0.032, 2.2)); body.add('detail:navRed', lens([-wt[0], wt[1], wt[2]], 0.032, 2.2));
  body.add('detail:lensClear', lens([0, 0.21, 4.51], 0.026), both(blob([3.1, -0.235, -0.31], [0.09, 0.034, 0.03], { n: 2.6 })));
  body.add('detail:navRed', blob([0, 1.215, 4.1], [0.022, 0.03, 0.035], { seg: 10 }));
  const lights = new LightGlow([
    { p: wt, color: 0x20ff80, size: 0.5, kind: 'nav', dir: [0.8, 0, -0.6] }, { p: [-wt[0], wt[1], wt[2]], color: 0xff2414, size: 0.5, kind: 'nav', dir: [-0.8, 0, -0.6] },
    { p: [0, 0.21, 4.53], color: 0xfff4e0, size: 0.4, kind: 'nav', dir: [0, 0, 1] }, { p: [wt[0], wt[1], 0.5], color: 0xf2f6ff, size: 1.5, kind: 'strobe' }, { p: [-wt[0], wt[1], 0.5], color: 0xf2f6ff, size: 1.5, kind: 'strobe' },
    { p: [0, 1.25, 4.1], color: 0xff2a18, size: 0.55, kind: 'beacon' }, { p: [3.1, -0.235, -0.34], color: 0xfff2d8, size: 0.6, kind: 'landing', dir: [0, 0, -1] }, { p: [-3.1, -0.235, -0.34], color: 0xfff2d8, size: 0.6, kind: 'landing', dir: [0, 0, -1] },
  ]);

  const anim = new PropAnim(prop, blades, disc, P.z, P.y);
  return {
    kit, atlas, lights, disc, head, instruments: new Instruments('trainer'), paint: { clearcoat: 1, clearcoatRoughness: 0.04 }, glass: { color: 0xa9c4cf, opacity: 0.13 },
    anchors: { exhausts: [[0.21, -0.63, -1.08], [-0.21, -0.63, -1.08]], prop: [0, P.y, P.z], cockpitEye: eye },
    animate(dt, s, c) {
      surf.ailR.turn(-s.aileron * (s.aileron > 0 ? 0.38 : 0.28)); surf.ailL.turn(s.aileron * (s.aileron > 0 ? 0.28 : 0.38));
      surf.flapR.turn(s.flaps * 0.72); surf.flapL.turn(s.flaps * 0.72);
      elev.turn(-s.elevator * 0.4); rudder.turn(s.rudder * 0.45);
      stk.node.rotation.set(s.elevator * 0.2, 0, -s.aileron * 0.22);
      anim.update(dt, s.rpm || 0);
      const w = s.wheels;
      for (let i = 0; i < 3; i++) legs[i].update(dt, w && w[i], i === 0 ? c?.yaw || 0 : 0);
    },
  };
}

/** Profondeur : les deux demi-gouvernes partagent un même nœud. */
export function kitElevator(kit, body, make, cuts) {
  const R = make(1).build(cuts), L = make(-1).build(cuts);
  body.add('paint', R.body, L.body);
  const h = kit.hinge('elevator', L.controls[0].a, R.controls[0].a);
  h.add('paint', R.controls[0].geo, L.controls[0].geo);
  return h;
}

function paint(a, { rf, top, bot, ht, hb, fr, fl }, G) {
  /* fuselage : ventre bleu nuit balayé, filet rouge */
  const low = [[-2.1, -0.02], [-1.2, -0.06], [0, -0.13], [1.6, -0.13], [2.75, -0.02], [3.7, 0.42], [3.7, 9]], end = [[4.7, 9], [4.7, -9], [-2.1, -9]];
  const shift = (d, e = d) => low.map(([z, y]) => [z + (z > 2.5 ? e : 0), y > 5 ? y : y + d]);
  rf.side(0, [...shift(0.115, -0.24), ...end], RED); rf.side(0, [...shift(0.05, -0.11), ...end], WHITE); rf.side(0, [...low, ...end], NAVY);
  rf.side(0, [[-2.1, 0.36], [-1.4, 0.36], [-0.97, 0.41], [-0.97, 0.9], [-2.1, 0.9]], '#1b2027', 0.8); // antireflet
  rf.text('F-HMTL', 2.28, 0.31, 0.21, NAVY, { font: '800' });
  rf.text('MISTRAL 180', -1.42, 0.19, 0.105, NAVY, { italic: true });
  rf.text('AÉRO-ÉCOLE DES CIMES', 0.55, 0.075, 0.075, NAVY, { font: '700' });
  rf.text('DANGER HÉLICE', -1.6, -0.17, 0.045, '#ffffff', { font: '700' });
  rf.text('100LL', 1.75, 0.55, 0.045, '#444', { font: '700' });
  /* tôles */
  rf.frame(-0.97); rf.frame(-1.9, -PI2, 3 * PI2, false); for (const z of [1.62, 2.15, 2.7, 3.2, 3.7]) rf.frame(z, -PI2, 3 * PI2, true, 0.7);
  rf.stringer(0.02, -1.9, -0.97); rf.stringer(-0.75, -0.74, 3.7, 0.7); rf.stringer(0.75, 1.6, 3.7, 0.7);
  rf.panel(-1.65, -1.3, 0.55, 1.0); rf.panel(1.72, 2.1, 0.12, 0.5, false);
  rf.panel(-0.62, 0.95, -0.35, 0.27, true, 0.8);
  for (const s of [0, 1]) { const p = rf.px(-0.95, s ? Math.PI + 0.55 : -0.55); a.smudge(p[0], p[1], 200, 36, '18,14,12', 0.5); }
  const sm = rf.px(-0.4, -PI2 + 0.35), sm2 = rf.px(-0.4, 3 * PI2 - 0.35); a.smudge(sm[0], sm[1], 420, 40, '10,8,6', 0.4); a.smudge(sm2[0], sm2[1], 420, 40, '10,8,6', 0.4);
  a.grime(0, 0, 2048, 900, 110, 3, { alpha: 0.035 });

  /* voilure */
  const wing = (R, under) => R.clip(() => {
    R.poly([[-0.63, -1], [0.63, -1], [0.63, 2], [-0.63, 2]], NAVY);
    for (const s of [-1, 1]) {
      R.poly([[s * 3.28, -1], [s * 5, -1], [s * 5, 2], [s * 3.62, 2]], RED); R.poly([[s * 3.42, -1], [s * 3.52, -1], [s * 3.86, 2], [s * 3.76, 2]], WHITE); R.poly([[s * 3.62, -1], [s * 5, -1], [s * 5, 2], [s * 3.96, 2]], NAVY);
      if (!under) R.poly([[s * 0.5, -0.05], [s * 0.86, -0.05], [s * 0.86, 0.8], [s * 0.5, 0.8]], '#2b2f34', 0.95);
      R.line([[s * 0.6, 0.02], [s * 4.3, 0.02]], 0.8, true); R.line([[s * 0.6, 0.62], [s * 4.3, 0.62]], 0.6, true);
      for (const x of [1.1, 1.7, 2.3, 2.62, 3.2, 3.8]) R.line([[s * x, -0.6], [s * x, 0.88]], x === 2.62 ? 1 : 0.6, true);
      R.line([[s * 0.68, 0.87], [s * 4.1, 0.87]], 1.6);
      if (!under) { R.poly([[s * 1.35, 0.2], [s * 1.5, 0.2], [s * 1.5, 0.35], [s * 1.35, 0.35]], '#c9ced3'); R.text('CARB', s * 1.42, 0.43, 0.07, '#333'); }
      R.text('NE PAS MARCHER', s * 1.6, 0.98, 0.075, RED, { font: '700' });
    }
    if (under) R.text('F-HMTL', 1.95, 0.32, 0.62, NAVY);
  });
  wing(top, false); wing(bot, true);
  a.grime(0, 904, 2048, 864, 120, 9, { vertical: true, alpha: 0.03 });
  /* empennages */
  for (const R of [ht, hb]) R.clip(() => { for (const s of [-1, 1]) { R.poly([[s * 1.12, 3], [s * 2, 3], [s * 2, 5], [s * 1.3, 5]], RED); R.poly([[s * 1.26, 3], [s * 2, 3], [s * 2, 5], [s * 1.44, 5]], NAVY); R.line([[s * 0.2, 4.13], [s * 1.5, 4.13]], 1.4); R.line([[s * 0.7, 3.5], [s * 0.7, 4.1]], 0.6, true); } });
  for (const R of [fr, fl]) R.clip(() => {
    R.poly([[2.6, 0], [4.8, 0], [4.8, -1.4], [2.6, -1.4]], NAVY); R.poly([[3.2, 0], [3.56, 0], [4.8, -1.02], [4.8, -1.3]], RED); R.poly([[3.62, 0], [3.7, 0], [4.8, -0.9], [4.8, -0.97]], WHITE);
    R.line([[3.9, -0.3], [4.2, -1.15]], 1.2); R.text('07', 3.88, -0.9, 0.24, WHITE, { italic: true });
  });
}
