import { Hull, Wing, planform, curve, tube, lathe, blob } from './geom.js';
import { Kit, LightGlow, makePropDisc } from './kit.js';
import { Atlas, HullRegion, PlaneRegion } from './livery.js';
import { Canopy, tub, sill, pilot, seat, stick, dashboard, inlet, propeller, lens, bladeAntenna, both } from './common.js';
import { wingPair, finWithRudder, FixedLeg, PropAnim, exhaustPipe } from './parts.js';
import { kitElevator } from './trainer.js';
import { Instruments } from './instruments.js';

const PI2 = Math.PI / 2;
const YEL = '#ffc20a', INK = '#12141a', RED = '#e01a2b', WHITE = '#f6f7f8';

/** Vrille 330 : monoplan de voltige à aile médiane, saumons droits et très grandes gouvernes. */
export function buildAero(spec, ctx, texSize) {
  const kit = new Kit(), body = kit.part('body');
  const G = spec.geometry, eye = [spec.cockpitEye.x, spec.cockpitEye.y, spec.cockpitEye.z];

  const hull = new Hull([
    [-1.99, 0.19, 0.24, -0.14, 0.05, 2, 2], [-1.98, 0.275, 0.285, -0.22, 0.05, 2.1, 2.1], [-1.94, 0.34, 0.325, -0.31, 0.04, 2.2, 2.2], [-1.84, 0.385, 0.36, -0.385, 0.03, 2.3, 2.3],
    [-1.5, 0.41, 0.41, -0.46, 0.0, 2.4, 2.4], [-0.9, 0.41, 0.465, -0.5, 0, 2.4, 2.5], [-0.1, 0.41, 0.53, -0.5, 0, 2.35, 2.6], [0.6, 0.405, 0.58, -0.485, 0.01, 2.3, 2.6], [1.3, 0.385, 0.645, -0.45, 0.02, 2.2, 2.5],
    [2.0, 0.32, 0.66, -0.385, 0.03, 2.1, 2.4], [2.7, 0.23, 0.53, -0.30, 0.04, 2.05, 2.3], [3.4, 0.14, 0.385, -0.215, 0.05, 2, 2.2], [3.85, 0.075, 0.29, -0.16, 0.05, 2, 2], [3.98, 0.025, 0.26, -0.145, 0.05, 2, 2],
  ], { perSeg: 4, cols: 48 });
  const ck = hull.cut(0.02, 2.0, 0.5, Math.PI - 0.5);
  const canopy = new Canopy(hull, ck, [[0.35, 0.77], [0.7, 0.98], [1.05, 1.05], [1.45, 0.985]], { n: 2.15, blend: [0.25, 0.5], bulge: 0.12 });

  const atlas = new Atlas(texSize, WHITE, 0.2);
  const rf = new HullRegion(atlas, hull, 0, 0, 2048, 860);
  const W0 = [-4.05, -0.68, 4.05, 1.42], xz = (x, y, z) => [x, z];
  const top = new PlaneRegion(atlas, 0, 864, 2048, 440, W0, xz), bot = new PlaneRegion(atlas, 0, 1308, 2048, 440, W0, xz, { flip: -1 });
  const T0 = [-1.65, 3.28, 1.65, 4.45];
  const ht = new PlaneRegion(atlas, 0, 1752, 600, 292, T0, xz), hb = new PlaneRegion(atlas, 604, 1752, 600, 292, T0, xz, { flip: -1 });
  const F0 = [3.0, -1.4, 4.62, 0.2], zy = (x, y, z) => [z, -y];
  const fr = new PlaneRegion(atlas, 1208, 1752, 416, 292, F0, zy, { flip: -1 }), fl = new PlaneRegion(atlas, 1628, 1752, 416, 292, F0, zy);
  paint(atlas, { rf, top, bot, ht, hb, fr, fl });

  body.add('paint', hull.mesh(rf.uv, { holes: [ck] }));

  /* --- voilure --- */
  const w = G.wing, sx = spec.wingtip.x, wrow = (s, t) => { const k = s / sx, l = w.rootLE + (w.tipLE - w.rootLE) * k; return [s, l, l + w.rootChord + (w.tipChord - w.rootChord) * k, w.rootY + (w.tipY - w.rootY) * k, t]; };
  const plan = planform([wrow(0.37, 0.165), wrow(sx, 0.125)]);
  const A = G.ailerons, hinge = (s) => { const q = plan(s); return 1 - Math.min(A.chord, 0.36 * (q.te - q.le)) / (q.te - q.le); };
  const surf = wingPair(kit, body, (side) => new Wing({ span: [side, 0, 0], s0: 0.37, filletAt: 0.385, s1: sx, plan, tip: 0.075, tipShape: [0.12, 0.03], fillet: 0.14, uv: (x, y, z, s) => (s > 0 ? top : bot).uv(x, y, z) }), [{ a: A.from, b: 3.91, hinge }], ['ail']);

  /* --- empennage --- */
  const H = G.tailplane, hs = H.span / 2, hrow = (s, t) => { const k = s / hs, l = H.rootLE + (H.tipLE - H.rootLE) * k; return [s, l, l + H.rootChord + (H.tipChord - H.rootChord) * k, H.y, t]; };
  const hplan = planform([hrow(0.08, 0.11), hrow(hs, 0.09)]), hz = (z) => (s) => { const q = hplan(s); return (z - q.le) / (q.te - q.le); };
  const elev = kitElevator(kit, body, (side) => new Wing({ span: [side, 0, 0], s0: 0.08, s1: hs, plan: hplan, tip: 0.07, tipShape: [0.2, 0.05], fillet: 0.07, nc: 11, uv: (x, y, z, s) => (s > 0 ? ht : hb).uv(x, y, z) }), [{ a: 0.2, b: hs - 0.08, hinge: hz(3.82) }]);
  const F = G.fin, frow = (y, t) => { const k = (y - F.baseY) / (F.tipY - F.baseY), l = F.baseLE + (F.tipLE - F.baseLE) * k, e = F.baseLE + F.baseChord + (F.tipLE + F.tipChord - F.baseLE - F.baseChord) * k; return [y, l, e, 0, t]; };
  const fplan = planform([[-0.15, 3.55, 4.5, 0, 0.1], frow(0.12, 0.1), frow(F.tipY, 0.085)]);
  const rudder = finWithRudder(kit, body, new Wing({ span: [0, 1, 0], up: [1, 0, 0], s0: -0.15, s1: F.tipY, plan: fplan, tip: 0.09, tipShape: [0.3, 0.05], nc: 12, uv: (x, y, z, s) => (s > 0 ? fr : fl).uv(x, y, z) }), [{ a: -0.145, b: 1.25, hinge: (s) => { const q = fplan(s); return (4.02 - q.le) / (q.te - q.le); } }]);
  body.add('detail:steel', both(tube([[0.55, 0.13, 3.72], [0.045, -0.12, 3.62]], 0.008, { seg: 6 })), both(tube([[0.62, 0.17, 3.72], [0.02, 0.72, 3.72]], 0.004, { seg: 5 })));

  /* --- verrière monobloc --- */
  body.add('glass', canopy.mesh(null, undefined, undefined, { off: 0.002 }));
  body.add('paint', canopy.arch(ck.z0 + 0.012, 0.045, rf.uv), canopy.arch(ck.z1 - 0.014, 0.05, rf.uv), canopy.rail(0.004, ck.z0, ck.z1, 0.045, rf.uv), canopy.rail(0.996, ck.z0, ck.z1, 0.045, rf.uv));
  body.add('detail:carbon', canopy.arch(0.44, 0.024, null, { lean: 0.06, h: 0.008 }));

  /* --- habitacle --- */
  body.add('detail:interior', tub(hull, ck, -0.4)); body.add('detail:rubber', sill(hull, ck, 0.011));
  dashboard(kit, body, canopy, { z: 0.28, w: 0.33, y0: 0.2, y1: 0.5, zFront: ck.z0 + 0.01, yFront: 0.51, hood: 0.06, tilt: 0.05, arch: 0.045 });
  seat(body, [0, -0.02, 1.34], { w: 0.21, h: 0.66, tintName: 'fabricRed', shell: 'carbon', recline: 0.32 });
  const head = Object.assign(kit.part('head', [eye[0], eye[1] - 0.14, eye[2] + 0.1]), { noShadow: true }), base = [0, -0.34, 0.62], grip = [0, 0.17, 0.6];
  pilot(body, head, eye, { suit: 'suit', helmet: 'yellowPaint', stripe: 'black', hand: [0.015, 0.13, 0.63], thr: [-0.27, 0.12, 0.62], foot: [0.12, -1.02, -0.78], elbow: 0.015 });
  const stk = Object.assign(kit.part('stick', base), { noShadow: true }); stick(stk, base, grip);
  body.add('detail:steel', tube([[-0.31, 0.0, 0.7], [-0.28, 0.1, 0.62]], 0.008, { seg: 6 })); body.add('detail:yellowPaint', blob([-0.28, 0.115, 0.61], [0.018, 0.018, 0.018], { seg: 8, rings: 6 }));
  for (const s of [-1, 1]) body.add('detail:steel', tube([[s * 0.27, -0.3, 0.1], [s * 0.3, 0.2, 0.24], [s * 0.3, 0.28, 1.6]], 0.012, { seg: 7 }));

  /* --- moteur --- */
  const P = spec.propeller;
  for (const s of [-1, 1]) inlet(body, [s * 0.262, 0.09, -2.02], 0.07, 0.085, [s * 0.18, 0, -1], { uv: rf.uvAt, back: 0.09, lip: 0.016 });
  inlet(body, [0, -0.22, -2.015], 0.1, 0.05, [0, -0.25, -1], { uv: rf.uvAt, back: 0.08, lip: 0.014 });
  body.add('detail:burnt', both(exhaustPipe([[0.12, -0.38, -1.25], [0.135, -0.49, -1.15], [0.14, -0.55, -0.98], [0.14, -0.575, -0.84]], 0.034)));
  body.add('detail:void', both(lathe([[0.028, 0], [0.0001, 0.001]], { origin: [0.14, -0.57, -0.87], axis: [0, -0.15, 1], seg: 12 })));
  const prop = kit.part('prop', [0, P.y, P.z]), blades = kit.part('blades', [0, P.y, P.z], prop);
  propeller(prop, blades, P.z, P.y, P.diameter / 2, P.blades, { chord: 0.19, pitch: 1.9, cone: 0.19, coneL: 0.29, coneTint: 'yellowPaint', bladeTint: 'whitePaint', tipTint: 'redPaint', shape: 'scimitar' });
  const disc = makePropDisc(P.diameter / 2, 0.19, P.blades, [215, 40, 45]);

  /* --- train classique : lames galbées et roulette --- */
  const [tw, l, r] = spec.wheels, legs = [];
  for (const q of [l, r]) {
    const s = Math.sign(q.x), y = q.y + q.radius;
    legs.push(new FixedLeg(kit, q.name, q, { pant: { front: 1.45, back: 2.6, up: 1.12 }, width: 0.125, tints: ['yellowPaint'], legTop: [[q.x, y + 0.05, q.z], [s * 0.74, y + 0.2, q.z - 0.005], [s * 0.4, -0.55, q.z - 0.01], [s * 0.14, -0.33, q.z - 0.01]], legR: 0.021, legFlat: [0.75, 3.2] }));
  }
  const tail = new FixedLeg(kit, 'tail', tw, { width: 0.055, tints: ['darkMetal'], legTop: [[0.045, tw.y + 0.09, tw.z], [0.045, tw.y + 0.17, tw.z - 0.03], [0, tw.y + 0.2, tw.z - 0.09], [0, -0.22, 3.72], [0, -0.14, 3.55]], legR: 0.013, legFlat: [1, 1.2] });

  /* --- visée de voltige en bout d'aile gauche, feux, antennes --- */
  const q0 = [-3.99, 0, 0.35], tri = [[q0[0] - 0.02, 0.38, 0.15], [q0[0] - 0.02, -0.38, 0.15], [q0[0] - 0.02, 0, 0.72], [q0[0] - 0.02, 0.38, 0.15]];
  for (let i = 0; i < 3; i++) body.add('detail:carbon', tube([tri[i], tri[i + 1]], 0.0065, { seg: 6 }));
  body.add('detail:carbon', tube([q0, [q0[0] - 0.02, 0, 0.72]], 0.0065, { seg: 6 }), tube([[q0[0] - 0.02, 0.38, 0.15], [q0[0] - 0.02, -0.38, 0.15]], 0.0065, { seg: 6 }));
  body.add('detail:steel', tube([[2.9, -0.02, -0.12], [2.9, -0.02, -0.36]], 0.007, { seg: 6 })); body.add('detail:whitePaint', bladeAntenna([0, -0.4, 1.7], 0.13, 0.09, true));
  const nt = [4.0, 0.0, 0.05];
  body.add('detail:navGreen', lens(nt, 0.026, 2)); body.add('detail:navRed', lens([-nt[0], nt[1], nt[2]], 0.026, 2)); body.add('detail:lensClear', lens([0, 1.3, 4.52], 0.018)); body.add('detail:navRed', blob([0, -0.505, 0.4], [0.03, 0.02, 0.04], { seg: 10 }));
  const lights = new LightGlow([
    { p: nt, color: 0x20ff80, size: 0.42, kind: 'nav', dir: [0.8, 0, -0.6] }, { p: [-nt[0], nt[1], nt[2]], color: 0xff2414, size: 0.42, kind: 'nav', dir: [-0.8, 0, -0.6] },
    { p: [0, 1.3, 4.53], color: 0xfff4e0, size: 0.35, kind: 'nav', dir: [0, 0, 1] }, { p: [4.02, 0, 0.3], color: 0xf2f6ff, size: 1.4, kind: 'strobe' }, { p: [-4.02, 0, 0.3], color: 0xf2f6ff, size: 1.4, kind: 'strobe' }, { p: [0, -0.53, 0.4], color: 0xff2a18, size: 0.7, kind: 'beacon' },
  ]);

  const anim = new PropAnim(prop, blades, disc, P.z, P.y);
  return {
    kit, atlas, lights, disc, head, instruments: new Instruments('aero'), paint: { clearcoat: 1, clearcoatRoughness: 0.03 }, glass: { color: 0x8fa9ad, opacity: 0.14 },
    anchors: { exhausts: [[0.14, -0.575, -0.82], [-0.14, -0.575, -0.82]], prop: [0, P.y, P.z], cockpitEye: eye },
    animate(dt, s, c) {
      surf.ailR.turn(-s.aileron * 0.46); surf.ailL.turn(s.aileron * 0.46);
      elev.turn(-s.elevator * 0.46); rudder.turn(s.rudder * 0.52);
      stk.node.rotation.set(s.elevator * 0.24, 0, -s.aileron * 0.26);
      anim.update(dt, s.rpm || 0);
      const wh = s.wheels;
      legs[0].update(dt, wh && wh[1]); legs[1].update(dt, wh && wh[2]); tail.update(dt, wh && wh[0], -(c?.yaw || 0));
    },
  };
}

function paint(a, { rf, top, bot, ht, hb, fr, fl }) {
  /* fuselage : nez jaune, éclats noirs et rouges filant vers l'arrière */
  const S = (p, c) => rf.side(0, p, c);
  rf.band(-2.0, 0.9, YEL);
  S([[0.2, 9], [0.9, 9], [0.9, -9], [-0.7, -9]], WHITE); 
  S([[-0.7, -9], [0.25, 0.1], [-0.25, 0.16], [1.2, 0.34], [0.5, 0.42], [2.3, 0.62], [2.3, 9], [4.1, 9], [4.1, 0.2], [3.4, -0.02], [2.9, -0.06], [3.3, -0.13], [2.6, -0.24], [2.9, -9]], INK);
  S([[-0.55, 0.0], [1.0, 0.16], [0.7, 0.2], [2.5, 0.36], [2.1, 0.39], [4.1, 0.52], [4.1, 0.06], [2.7, 0.1], [2.95, 0.05], [1.2, -0.03], [1.5, -0.08]], RED);
  S([[0.3, 0.03], [1.9, 0.17], [1.7, 0.2], [3.6, 0.3], [3.6, 0.2], [2.3, 0.13], [2.45, 0.1]], WHITE);
  rf.side(0, [[-2.1, 0.33], [-1.6, 0.36], [0.02, 0.46], [0.02, 0.9], [-2.1, 0.9]], '#1b1d22', 0.85);
  rf.text('F-WVRL', 2.05, -0.15, 0.135, WHITE);
  rf.text('330', -1.35, 0.08, 0.3, INK, { italic: true, font: '900' });
  rf.text('VRILLE', -0.78, 0.04, 0.12, INK, { italic: true, font: '900' });
  rf.frame(-1.86, -PI2, 3 * PI2, false); rf.frame(-0.86); for (const z of [2.3, 2.9, 3.4]) rf.frame(z, -PI2, 3 * PI2, false, 0.5);
  rf.stringer(-0.02, -1.86, -0.86); rf.panel(-1.6, -1.25, 0.6, 1.05); rf.panel(-0.7, -0.05, -0.75, -0.35, true, 0.7); rf.panel(2.1, 2.5, -0.35, 0.0, true, 0.6);
  for (const p of [rf.px(-0.4, -PI2 + 0.3), rf.px(-0.4, 3 * PI2 - 0.3)]) a.smudge(p[0], p[1], 430, 46, '14,10,8', 0.45);
  a.grime(0, 0, 2048, 860, 60, 5, { alpha: 0.025 });

  /* extrados : soleil d'éclats jaune / noir / rouge — intrados : damier noir et blanc */
  top.clip((R) => {
    R.poly([[-5, -1], [5, -1], [5, 2], [-5, 2]], YEL);
    for (const s of [-1, 1]) {
      R.poly([[s * 0.3, -0.7], [s * 1.5, -0.7], [s * 4.2, 0.55], [s * 4.2, 0.95], [s * 0.3, 0.05]], INK);
      R.poly([[s * 0.3, -0.45], [s * 4.2, 0.72], [s * 4.2, 0.86], [s * 0.3, -0.12]], WHITE);
      R.poly([[s * 0.3, 0.28], [s * 3.3, 1.5], [s * 2.3, 1.5], [s * 0.3, 0.62]], RED);
      R.poly([[s * 0.3, 0.9], [s * 1.7, 1.5], [s * 0.3, 1.5]], INK);
    }
  });
  bot.clip((R) => {
    R.poly([[-5, -1], [5, -1], [5, 2], [-5, 2]], WHITE);
    const k = 0.42; for (let i = -10; i < 10; i++) for (let j = -2; j < 4; j++) if ((i + j) & 1) R.poly([[i * k, j * k], [(i + 1) * k, j * k], [(i + 1) * k, (j + 1) * k], [i * k, (j + 1) * k]], INK);
    for (const s of [-1, 1]) R.poly([[s * 3.36, -1], [s * 5, -1], [s * 5, 2], [s * 3.36, 2]], RED);
    R.poly([[-0.62, -1], [0.62, -1], [0.62, 2], [-0.62, 2]], YEL);
  });
  for (const R of [top, bot]) R.clip(() => { for (const s of [-1, 1]) { for (const x of [0.6, 1.4, 2.2, 3.0]) R.line([[s * x, -0.7], [s * x, 0.9]], 0.4); R.line([[s * 0.5, 0.0], [s * 3.95, 0.12]], 0.4); } });
  for (const [R, t] of [[ht, true], [hb, false]]) R.clip(() => {
    if (t) { R.poly([[-2, 3], [2, 3], [2, 5], [-2, 5]], YEL); for (const s of [-1, 1]) { R.poly([[0, 3.2], [s * 0.6, 3.2], [s * 1.7, 4.0], [s * 1.7, 4.25], [0, 3.7]], INK); R.poly([[0, 3.95], [s * 1.2, 4.5], [0, 4.5]], RED); } }
    else { const k = 0.3; for (let i = -6; i < 6; i++) for (let j = 10; j < 16; j++) R.poly([[i * k, j * k], [(i + 1) * k, j * k], [(i + 1) * k, (j + 1) * k], [i * k, (j + 1) * k]], (i + j) & 1 ? INK : WHITE); }
  });
  for (const R of [fr, fl]) R.clip(() => {
    R.poly([[2.9, 0.3], [4.7, 0.3], [4.7, -1.5], [2.9, -1.5]], INK);
    R.poly([[3.2, 0.2], [4.7, -1.05], [4.7, -0.62], [3.8, 0.2]], RED); R.poly([[3.0, 0.1], [4.7, -1.42], [4.7, -1.2], [3.2, 0.12]], YEL);
    R.poly([[4.0, 0.2], [4.7, -0.42], [4.7, 0.2]], INK);
  });
  a.grime(0, 864, 2048, 880, 60, 8, { vertical: true, alpha: 0.02 });
}
