import * as THREE from 'three';
import { Hull, Wing, planform, range, curve, tube, lathe, blob, box, grid, fan, merge, mirrorX, thicken, setUV, flipSides, quad, smooth, lerp, mad, TAU } from './geom.js';
import { Kit, LightGlow } from './kit.js';
import { Atlas, HullRegion, PlaneRegion, roundel } from './livery.js';
import { Canopy, tub, sill, pilot, stick, dashboard, wheel, lens, bladeAntenna, both } from './common.js';
import { wingPair, finWithRudder } from './parts.js';
import { Instruments } from './instruments.js';

const PI2 = Math.PI / 2;
const LIGHT = '#8f9ca6', DARK = '#56636e', DEEP = '#3f4b55', BELLY = '#a3aeb6';

/** Épervier M2 : biréacteur delta-canard. */
export function buildFighter(spec, ctx, texSize) {
  const kit = new Kit(), body = kit.part('body');
  const G = spec.geometry, eye = [spec.cockpitEye.x, spec.cockpitEye.y, spec.cockpitEye.z];

  /* --- fuselage central --- */
  const hull = new Hull([
    [-8.3, 0.008, -0.052, -0.068, -0.06, 2, 2], [-8.27, 0.03, -0.03, -0.09, -0.06, 2, 2], [-8.18, 0.068, 0.008, -0.128, -0.06, 2, 2], [-7.95, 0.142, 0.08, -0.198, -0.06, 2, 2], [-7.6, 0.228, 0.168, -0.28, -0.055, 2, 2],
    [-7.0, 0.345, 0.285, -0.385, -0.05, 2.05, 2.05], [-6.4, 0.44, 0.38, -0.47, -0.04, 2.1, 2.1], [-5.75, 0.53, 0.47, -0.54, -0.03, 2.15, 2.15], [-5.0, 0.605, 0.6, -0.6, -0.01, 2.2, 2.2], [-4.0, 0.66, 0.78, -0.66, 0, 2.2, 2.2],
    [-3.1, 0.71, 0.9, -0.71, 0, 2.2, 2.3], [-2.0, 0.8, 0.94, -0.76, 0, 2.2, 2.5], [-0.6, 0.93, 0.94, -0.8, 0, 2.2, 2.9], [1.4, 1.04, 0.92, -0.8, 0, 2.25, 3], [3.2, 1.09, 0.85, -0.74, 0, 2.35, 2.9], [4.8, 1.07, 0.7, -0.6, 0, 2.5, 2.7], [6.1, 1.0, 0.5, -0.48, 0, 2.7, 2.7],
  ], { perSeg: 3, cols: 50 });
  const ck = hull.cut(-5.95, -3.2, 0.84, Math.PI - 0.84);
  const aN = 0.33, bayN = [hull.cut(-4.82, -3.25, -PI2, -PI2 + aN), hull.cut(-4.82, -3.25, 3 * PI2 - aN, 3 * PI2)];
  const mainR = hull.cut(-0.75, 1.3, -1.42, -0.82), mainL = hull.cut(-0.75, 1.3, Math.PI + 0.82, Math.PI + 1.42);
  const abR = hull.cut(2.9, 4.1, 0.88, 1.28), abL = hull.cut(2.9, 4.1, Math.PI - 1.28, Math.PI - 0.88);
  const canopy = new Canopy(hull, ck, [[-5.6, 0.68], [-5.2, 0.985], [-4.75, 1.235], [-4.35, 1.285], [-3.85, 1.17]], { n: 2.1, blend: [0.4, 0.9], bulge: 0.08 });

  const atlas = new Atlas(texSize, LIGHT, 0.5);
  const rf = new HullRegion(atlas, hull, 0, 0, 2048, 690);
  const xz = (x, y, z) => [x, z], axz = (x, y, z) => [Math.abs(x), z], zy = (x, y, z) => [z, -y];
  const top = new PlaneRegion(atlas, 0, 694, 1396, 1010, [-5.5, -2.65, 5.5, 5.35], xz), bot = new PlaneRegion(atlas, 1400, 694, 646, 1010, [0.4, -2.65, 5.5, 5.35], axz, { flip: -1 });
  const F0 = [2.0, -3.55, 6.95, -0.65], fr = new PlaneRegion(atlas, 0, 1708, 620, 338, F0, zy, { flip: -1 }), fl = new PlaneRegion(atlas, 624, 1708, 620, 338, F0, zy);
  const C0 = [0.4, -4.7, 2.55, -2.45], ct = new PlaneRegion(atlas, 1248, 1708, 396, 338, C0, axz), cb = new PlaneRegion(atlas, 1648, 1708, 396, 338, C0, axz);
  paint(atlas, { rf, top, bot, fr, fl, ct, cb });

  const holes = [ck, ...bayN, mainR, mainL, abR, abL];
  body.add('paint', hull.mesh(rf.uv, { holes }));
  body.add('detail:darkMetal', rearPlate(hull, 6.1, spec.nozzles, 0.4));

  /* --- entrées d'air latérales et gaines --- */
  const nac = new Hull([
    [-3.55, 0.335, 0.2, -0.6, -0.2, 2.5, 2.4, 0.795], [-3.2, 0.36, 0.235, -0.65, -0.2, 2.5, 2.4, 0.80], [-2.4, 0.40, 0.27, -0.71, -0.2, 2.5, 2.5, 0.80], [-1.2, 0.43, 0.26, -0.715, -0.2, 2.5, 2.6, 0.80], [0, 0.44, 0.23, -0.63, -0.18, 2.5, 2.6, 0.775], [1.6, 0.40, 0.2, -0.5, -0.12, 2.4, 2.5, 0.75], [3.4, 0.30, 0.14, -0.32, -0.08, 2.3, 2.3, 0.72], [4.6, 0.2, 0.08, -0.2, -0.05, 2, 2, 0.7],
  ], { perSeg: 3, cols: 30 });
  const rake = (g) => { for (let i = 0; i < g.pos.length; i += 3) { const k = 1 - smooth(-3.55, -2.2, g.pos[i + 2]); g.pos[i + 2] -= k * 0.42 * (g.pos[i + 1] + 0.2); } return g; };
  const nacG = rake(setUV(nac.mesh((z) => [z, 0]), rf.uvAt));
  const ring = (z, k, dz = 0) => nac.phis().map((p) => { const q = nac.point(z, p), s = nac.sec(z); return [s.xc + (q[0] - s.xc) * k, s.yc + (q[1] - s.yc) * k, z + dz]; });
  const lip = rake(setUV(grid([ring(-3.55, 1), ring(-3.55, 0.985, -0.014), ring(-3.55, 0.96, -0.012), ring(-3.55, 0.94, 0.01)], { closed: true, center: (i) => [0.795, -0.2, -3.55 + (i < 2 ? 0.02 : 0)] }), rf.uvAt));
  const duct = rake(grid([-3.54, -3.2, -2.7, -2.2].map((z) => ring(z, 0.94)), { closed: true, invert: true }));
  const nacUV = (x, y, z) => rf.uvAt(x, y, z);
  body.add('paint', nacG, lip, mirrorX(merge(nacG, lip), nacUV));
  body.add('detail:interiorLight', both(duct)); body.add('detail:void', both(fan(ring(-2.22, 0.95).slice(0, -1), [0, 0, -1])));

  /* --- voilure delta --- */
  const w = G.wing, le = (s) => lerp(w.rootLE, w.tipLE, s / 5.4), te = (s) => lerp(w.rootLE + w.rootChord, w.tipLE + w.tipChord, s / 5.4);
  const wp = planform([[0.8, -2.6, te(0.8), w.rootY, 0.052], [1.12, -1.95, te(1.12), w.rootY, 0.05], [1.6, le(1.6), te(1.6), w.rootY, 0.05], [5.24, le(5.24), te(5.24), w.tipY, 0.05]]);
  const E = G.elevons, hinge = (s) => { const q = wp(s), c = q.te - q.le; return 1 - Math.min(E.chord, 0.4 * c) / c; };
  const surf = wingPair(kit, body, (side) => new Wing({ span: [side, 0, 0], s0: 0.8, filletAt: 0.93, s1: 5.24, plan: wp, tip: 0.04, tipShape: [0.02, 0.01], fillet: 0.28, filletLow: 0.5, nc: 16, uv: (x, y, z, s) => (s > 0 ? top : bot).uv(x, y, z) }), [{ a: 1.3, b: 5.12, hinge }], ['elv'], { rows: 0.4 });

  /* --- plans canard monoblocs --- */
  const K = G.canard, ks = K.span / 2, can = {};
  for (const s of [1, -1]) {
    const x0 = 0.56, wg = new Wing({ span: [s, 0, 0], s0: x0, s1: ks, plan: planform([[x0, K.rootLE, K.rootLE + K.rootChord, K.y, 0.05], [ks, K.tipLE, K.tipLE + K.tipChord, K.y, 0.045]]), tip: 0.1, tipShape: [0.35, 0.05], nc: 12, uv: (x, y, z, q) => (q > 0 ? ct : cb).uv(x, y, z) });
    const h = can[s] = s > 0 ? kit.hinge('canardR', [0.5, K.y, -3.35], [2.4, K.y, -3.35]) : kit.hinge('canardL', [-2.4, K.y, -3.35], [-0.5, K.y, -3.35]);
    h.add('paint', wg.segment(x0, ks, { rows: 7 }));
    body.add('detail:greyPaint', lathe([[0.17, -0.02], [0.16, 0.05], [0.13, 0.075], [0.0001, 0.08]], { origin: [s * 0.55, K.y, -3.35], axis: [s, 0, 0], seg: 20 }));
  }

  /* --- dérive --- */
  const F = G.fin, frow = (y, t) => { const k = (y - F.baseY) / (F.tipY - F.baseY); return [y, lerp(F.baseLE, F.tipLE, k), lerp(F.baseLE + F.baseChord, F.tipLE + F.tipChord, k), 0, t]; };
  const rudder = finWithRudder(kit, body, new Wing({ span: [0, 1, 0], up: [1, 0, 0], s0: 0.68, s1: F.tipY, plan: planform([frow(0.68, 0.052), frow(F.tipY, 0.045)]), tip: 0.09, tipShape: [0.5, 0.05], fillet: 0.26, nc: 13, uv: (x, y, z, s) => (s > 0 ? fr : fl).uv(x, y, z) }), [{ a: 1.12, b: 2.86, hinge: 0.73 }]);
  const pod = (y, z0, z1, r) => new Hull([[z0, r * 0.05, y + r * 0.05, y - r * 0.05, y, 2, 2], [z0 + 0.06, r * 0.55, y + r * 0.55, y - r * 0.55, y, 2, 2], [z0 + 0.3, r, y + r, y - r, y, 2, 2], [z1 - 0.35, r, y + r, y - r, y, 2, 2], [z1 - 0.02, r * 0.55, y + r * 0.55, y - r * 0.55, y, 2, 2], [z1, r * 0.1, y + r * 0.1, y - r * 0.1, y, 2, 2]], { perSeg: 2, cols: 12 }).mesh((a, b) => [a, b]);
  body.add('detail:greyPaint', pod(2.97, 5.0, 6.98, 0.085), pod(0.78, 5.0, 6.6, 0.15), pod(2.72, 4.35, 5.3, 0.045));

  /* --- aérofreins dorsaux --- */
  const bh = hull.point(abR.z0, (abR.p0 + abR.p1) / 2), brakes = kit.hinge('airbrakes', [-bh[0], bh[1], bh[2]], bh);
  for (const h of [abR, abL]) { brakes.add('paint', thicken(hull.mesh(rf.uv, { only: h }), 0.03)); body.add('detail:interior', hull.bay(h, 0.14)); }

  /* --- verrière et poste de pilotage --- */
  body.add('glass', canopy.mesh(null, undefined, undefined, { off: 0.002 }));
  body.add('paint', canopy.arch(-5.3, 0.042, rf.uv, { lean: 0.2, h: 0.009 }), canopy.arch(ck.z0 + 0.012, 0.05, rf.uv), canopy.arch(ck.z1 - 0.02, 0.08, rf.uv), canopy.arch(-3.95, 0.05, rf.uv), canopy.rail(0.004, ck.z0, ck.z1, 0.07, rf.uv), canopy.rail(0.996, ck.z0, ck.z1, 0.07, rf.uv));
  body.add('detail:interior', tub(hull, ck, -0.3)); body.add('detail:rubber', sill(hull, ck));
  dashboard(kit, body, canopy, { z: -5.42, w: 0.36, y0: 0.3, y1: 0.64, zFront: ck.z0 + 0.03, yFront: 0.425, hood: 0.07, tilt: 0.07, arch: 0.045 });
  for (const s of [-1, 1]) {
    body.add('detail:interiorLight', blob([s * 0.36, 0.2, -4.75], [0.1, 0.12, 0.62], { n: 7, m: 6, seg: 14, rings: 6 })); body.add('detail:black', blob([s * 0.35, 0.315, -4.85], [0.075, 0.012, 0.42], { n: 7, seg: 16, rings: 6 }));
    for (let i = 0; i < 6; i++) body.add(i % 3 ? 'detail:whitePaint' : 'detail:yellowPaint', blob([s * (0.32 + (i % 2) * 0.05), 0.332, -5.15 + i * 0.12], [0.009, 0.012, 0.009], { seg: 6, rings: 4 }));
    body.add('detail:darkMetal', tube([[s * 0.13, 0.66, -5.36], [s * 0.115, 0.95, -5.27]], 0.005, { seg: 6 }));
  }
  body.add('detail:darkMetal', blob([0, 0.675, -5.42], [0.085, 0.022, 0.09], { n: 4, seg: 14 }), tube([[-0.115, 0.95, -5.27], [0.115, 0.95, -5.27]], 0.005, { seg: 6 }));
  body.add('glass', quad([-0.11, 0.73, -5.345], [0.11, 0.73, -5.345], [0.11, 0.945, -5.275], [-0.11, 0.945, -5.275]));
  // Siège éjectable.
  body.add('detail:black', blob([0, 0.62, -4.38], [0.2, 0.48, 0.09], { n: 6, m: 6, seg: 20 }), blob([0, 0.2, -4.66], [0.2, 0.09, 0.26], { n: 5, seg: 18 })); body.add('detail:suit', blob([0, 0.96, -4.49], [0.13, 0.11, 0.05], { n: 4, seg: 16 }));
  for (const s of [-1, 1]) { body.add('detail:darkMetal', tube([[s * 0.17, 0.1, -4.3], [s * 0.17, 1.12, -4.27]], 0.022, { seg: 8 })); body.add('detail:yellowPaint', tube(curve([[s * 0.05, 1.12, -4.42], [s * 0.09, 1.15, -4.46], [s * 0.05, 1.1, -4.49]], 3), 0.007, { seg: 5 })); }
  const head = Object.assign(kit.part('head', [eye[0], eye[1] - 0.14, eye[2] + 0.1]), { noShadow: true }), base = [0.3, 0.3, -4.97], grip = [0.29, 0.48, -5.0];
  pilot(body, head, eye, { suit: 'suit', helmet: 'helmetWhite', stripes: true, stripe: 'bandBlue', mask: true, hand: [0.29, 0.45, -4.97], thr: [-0.3, 0.42, -5.0], foot: [0.13, -0.98, -0.85], elbow: 0.0 });
  stick(body, base, grip); body.add('detail:black', blob([-0.3, 0.38, -5.0], [0.03, 0.05, 0.05], { n: 3, seg: 10 }));

  /* --- tuyères convergentes-divergentes --- */
  const N = spec.nozzles, noz = kit.part('nozzles');
  const petals = (open) => merge(N.map((n) => {
    const S = 64, exit = n.radius * (open ? 1 : 0.74), z1 = n.z, shape = (r, z, deep) => range(0, TAU, S).map((a) => { const f = Math.abs(((a / TAU) * 16) % 1 - 0.5) * 2, k = r - deep * smooth(0.6, 1, f); return [n.x + Math.cos(a) * k, n.y + Math.sin(a) * k, z]; });
    const out = [[0.475, 5.9, 0], [0.478, 6.12, 0], [0.47, 6.18, 0.012], [lerp(0.47, exit, 0.42) + 0.012, 6.46, 0.014], [exit + 0.006, z1 - 0.01, 0.014], [exit - 0.008, z1, 0.012]];
    const inn = [[exit - 0.008, z1, 0.012], [exit - 0.02, z1 - 0.012, 0.008], [lerp(exit, open ? 0.35 : 0.27, 0.6), 6.5, 0.008], [open ? 0.34 : 0.26, 6.3, 0.004], [0.36, 6.1, 0], [0.38, 5.55, 0]];
    return merge(grid(out.map(([r, z, d]) => shape(r, z, d)), { closed: true, center: (i) => [n.x, n.y, out[i][1] - (i === 5 ? 0.3 : 0)] }), grid(inn.map(([r, z, d]) => shape(r, z, d)), { closed: true, invert: true }));
  }));
  const pOpen = petals(true), pClosed = petals(false);
  noz.add('detail:titanium', pOpen);
  for (const n of N) {
    body.add('detail:burnt', lathe([[0.5, -0.24], [0.505, -0.02], [0.485, 0.0], [0.47, 0.0]], { origin: [n.x, n.y, 6.12], seg: 40 }));
    body.add('detail:void', lathe([[0.385, 0], [0.0001, 0.001]], { origin: [n.x, n.y, 5.56], seg: 28 }));
    for (const r of [0.12, 0.22, 0.31]) body.add('detail:ceramic', lathe([[r - 0.012, 0], [r, -0.03], [r + 0.012, 0], [r, 0.02], [r - 0.012, 0]], { origin: [n.x, n.y, 5.72], seg: 18 }));
    body.add('detail:ceramic', lathe([[0.09, -0.12], [0.085, 0], [0.05, 0.12], [0.0001, 0.19]], { origin: [n.x, n.y, 5.68], seg: 18 }));
  }
  // Incandescence interne : fond + paroi, additifs.
  const glow = kit.part('glow'), gUV = (r, z) => [0.5, Math.min(0.99, (z - 5.6) / 1.2)];
  for (const n of N) {
    const wall = [[0.0001, 5.62], [0.2, 5.62], [0.355, 5.63], [0.352, 5.9], [0.338, 6.1], [0.255, 6.32], [0.27, 6.55], [0.29, 6.72]];
    glow.add('glow', lathe(wall.map(([r, z]) => [r, z]), { origin: [n.x, n.y, 0], seg: 22, inside: true, uv: (i) => gUV(...wall[i]) }));
  }
  const glowTex = gradientTexture(), glowMat = new THREE.MeshBasicMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0x000000 });
  glowMat.forceSinglePass = true; glowMat.userData.noAtmos = true;

  /* --- rails et missiles d'exercice (inertes, bande bleue) --- */
  for (const s of [-1, 1]) {
    const x = s * 5.255, m = s * 5.335, y = -0.1;
    body.add('detail:greyPaint', blob([x, y, 4.0], [0.035, 0.055, 0.95], { n: 5, m: 5, seg: 16 }));
    body.add('detail:whitePaint', lathe([[0.0001, 0], [0.02, 0.012], [0.042, 0.08], [0.058, 0.22], [0.064, 0.4], [0.064, 2.75], [0.05, 2.78], [0.0001, 2.78]], { origin: [m, y, 2.3], seg: 16 }));
    for (const z of [2.82, 3.7]) body.add('detail:bandBlue', lathe([[0.0655, 0], [0.0655, 0.14]], { origin: [m, y, z], seg: 16 }));
    body.add('detail:black', lathe([[0.02, -0.002], [0.0435, 0.078]], { origin: [m, y, 2.3], seg: 14 }));
    for (let k = 0; k < 4; k++) { const a = PI2 / 2 + k * PI2, d = [Math.cos(a), Math.sin(a), 0]; for (const [z, c, h] of [[4.72, 0.3, 0.13], [2.95, 0.16, 0.09]]) body.add('detail:greyPaint', finlet(mad([m, y, z], d, 0.055), d, c, h)); }
  }

  /* --- train escamotable --- */
  const gear = buildGear(kit, body, hull, rf, spec, { bayN, mainR, mainL, aN });

  /* --- perche, sondes, antennes, feux --- */
  body.add('detail:greyPaint', tube(curve([[0.26, 0.26, -5.95], [0.36, 0.42, -6.25], [0.4, 0.52, -6.7], [0.4, 0.55, -7.35]], 6), 0.032, { seg: 10 })); body.add('detail:darkMetal', lathe([[0.034, 0], [0.045, -0.06], [0.03, -0.12], [0.0001, -0.14]], { origin: [0.4, 0.55, -7.33], seg: 12 }));
  body.add('detail:steel', tube([[0, -0.06, -8.2], [0, -0.06, -8.3], [0, -0.06, -8.62]], [0.016, 0.011, 0.007], { seg: 8 }), both(tube([[0.33, -0.2, -6.92], [0.4, -0.23, -6.95], [0.41, -0.23, -7.1]], 0.009, { seg: 6 })));
  body.add('detail:greyPaint', bladeAntenna([0, 0.9, -1.6], 0.24, 0.24), bladeAntenna([0, -0.74, -2.4], 0.18, 0.2, true));
  body.add('detail:visor', blob([0.0, 0.47, -6.2], [0.06, 0.07, 0.13], { seg: 14 })); body.add('detail:greyPaint', blob([0.0, 0.42, -6.12], [0.08, 0.07, 0.2], { n: 2.4, seg: 14 }));
  const nt = [5.27, -0.03, 3.25];
  body.add('detail:navGreen', lens(nt, 0.035, 2.2)); body.add('detail:navRed', lens([-nt[0], nt[1], nt[2]], 0.035, 2.2)); body.add('detail:lensClear', lens([0, 0.78, 6.6], 0.05));
  const lights = new LightGlow([
    { p: nt, color: 0x20ff80, size: 0.55, kind: 'nav', dir: [0.8, 0, -0.6] }, { p: [-nt[0], nt[1], nt[2]], color: 0xff2414, size: 0.55, kind: 'nav', dir: [-0.8, 0, -0.6] }, { p: [0, 0.78, 6.64], color: 0xfff4e0, size: 0.45, kind: 'nav', dir: [0, 0, 1] },
    { p: [0, 2.97, 7.0], color: 0xf2f6ff, size: 1.7, kind: 'strobe' }, { p: [0, -0.82, 1.6], color: 0xff2a18, size: 0.9, kind: 'beacon' }, { p: [0, -1.12, -4.78], color: 0xfff2d8, size: 0.95, kind: 'landing', dir: [0, 0, -1] },
  ]);

  let nozzle = 0.4, heat = 0, morphMesh = null;
  return {
    kit, atlas, lights, head, instruments: new Instruments('fighter'), paint: { clearcoat: 0.35, clearcoatRoughness: 0.35 }, glass: { color: 0xb9ad8c, opacity: 0.13 },
    extraMaterials: { glow: glowMat },
    anchors: { exhausts: N.map((n) => [n.x, n.y, n.z]), cockpitEye: eye },
    onBuilt() {
      body.meshes.panel.visible = false;
      morphMesh = noz.meshes.detail;
      const g = morphMesh.geometry, d = new Float32Array(pOpen.pos.length); for (let i = 0; i < d.length; i++) d[i] = pClosed.pos[i] - pOpen.pos[i];
      g.morphAttributes.position = [new THREE.BufferAttribute(d, 3)]; g.morphTargetsRelative = true; morphMesh.updateMorphTargets();
      morphMesh.material = morphMesh.material.clone(); // matériau à part : partagé, three changerait de programme deux fois par image
    },
    animate(dt, s, c) {
      const el = -s.elevator * 0.34, ro = s.aileron * 0.36;
      surf.elvR.turn(el - ro); surf.elvL.turn(el + ro);
      const brk = s.airbrake || 0, k = s.elevator * 0.32 + brk * 0.45;
      can[1].turn(k - ro * 0.12); can[-1].turn(k + ro * 0.12);
      rudder.turn(s.rudder * 0.42);
      brakes.turn(-brk * 0.95);
      const ab = s.afterburner || 0, th = s.engineOn === false ? 0 : s.throttle || 0;
      const want = ab > 0.02 ? 0.25 * (1 - ab) : smooth(0, 0.6, th);
      nozzle += (want - nozzle) * Math.min(1, dt * 3);
      if (morphMesh) morphMesh.morphTargetInfluences[0] = nozzle;
      heat += ((s.engineOn === false ? 0 : 0.05 + th * th * 0.4 + ab * 2.3) - heat) * Math.min(1, dt * 3.5);
      const f = ab > 0.05 ? 1 + Math.sin(lights.t * 71) * 0.05 + Math.sin(lights.t * 113) * 0.04 : 1;
      glowMat.color.setRGB(heat * f * 1.7, heat * f * (0.48 + ab * 0.3), heat * f * (0.12 + ab * 0.3));
      gear.update(dt, s, c);
    },
    setCockpit(on) { body.meshes.panel.visible = on; },
    dispose() { glowTex.dispose(); glowMat.dispose(); },
  };
}

function gradientTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d'), G = g.createLinearGradient(0, 0, 0, 128);
  G.addColorStop(0, '#fff'); G.addColorStop(0.12, '#f4f4f4'); G.addColorStop(0.45, '#8a8a8a'); G.addColorStop(0.85, '#1c1c1c'); G.addColorStop(1, '#000');
  g.fillStyle = G; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Plaque arrière plane, percée autour des tuyères. */
function rearPlate(hull, z, holes, r) {
  const V = (p) => new THREE.Vector2(p[0], p[1]);
  const contour = hull.phis().slice(0, -1).map((p) => V(hull.point(z, p))), rings = holes.map((n) => range(0, TAU, 28).slice(0, -1).map((a) => V([n.x + Math.cos(a) * r, n.y + Math.sin(a) * r])));
  const g = { pos: [], nor: [], uv: [], idx: [] };
  for (const p of [contour, ...rings].flat()) { g.pos.push(p.x, p.y, z); g.nor.push(0, 0, 1); g.uv.push(0, 0); }
  const all = [contour, ...rings].flat();
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, rings)) { const A = all[a], B = all[b], C = all[c]; if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0) g.idx.push(a, b, c); else g.idx.push(a, c, b); }
  return g;
}

/** Petite ailette trapézoïdale mince. */
function finlet(p, d, c, h) {
  const n = [d[1], -d[0], 0], P = (z, r, t) => mad(mad([p[0], p[1], p[2] + z], d, r), n, t), g = [];
  for (const s of [-1, 1]) { const q = quad(P(0, 0, s * 0.006), P(c, 0, s * 0.006), P(c, h, s * 0.003), P(c * 0.55, h, s * 0.003)); if (q.nor[0] * n[0] * s + q.nor[1] * n[1] * s < 0) flipSides(q); g.push(q); }
  return merge(g);
}

/* ------------------------------------------------------------------ train */
function buildGear(kit, body, hull, rf, spec, { bayN, mainR, mainL, aN }) {
  const [wn, wl, wr] = spec.wheels;
  body.add('detail:interiorLight', hull.bay({ z0: -4.82, z1: -3.25, p0: -PI2 - aN, p1: -PI2 + aN }, 0.42), hull.bay(mainR, 0.5), hull.bay(mainL, 0.5));

  /* train avant : jambe, amortisseur coulissant, diabolo, phare */
  const ny = wn.y + wn.radius, nz = kit.part('noseGear', [0, -0.42, wn.z]), ns = nz, nw = kit.part('noseWheels', [0, ny, wn.z], nz);
  nz.add('detail:whitePaint', tube([[0, -0.36, wn.z], [0, -0.42, wn.z], [0, ny + 0.42, wn.z]], [0.062, 0.062, 0.056], { seg: 14 }), tube([[0, -0.62, wn.z], [0, -0.42, wn.z + 0.42]], 0.028, { seg: 8 }), lathe([[0.075, 0], [0.075, 0.05], [0.056, 0.06]], { origin: [0, ny + 0.42, wn.z], axis: [0, 1, 0], seg: 14 }));
  nz.add('detail:darkMetal', blob([0, -1.12, wn.z - 0.09], [0.085, 0.085, 0.06], { n: 2.2, seg: 16 })); nz.add('detail:lensClear', blob([0, -1.12, wn.z - 0.125], [0.07, 0.07, 0.035], { seg: 14 }));
  ns.add('detail:chrome', tube([[0, ny + 0.72, wn.z], [0, ny + 0.04, wn.z]], 0.041, { seg: 14 })); ns.add('detail:steel', tube([[-0.17, ny, wn.z], [0.17, ny, wn.z]], 0.03, { seg: 10 }), tube(curve([[0, ny + 0.06, wn.z + 0.05], [0, ny + 0.2, wn.z + 0.17], [0, ny + 0.4, wn.z + 0.06]], 3), 0.014, { seg: 6 }));
  for (const s of [-1, 1]) wheel(kit, nw, [s * 0.115, ny, wn.z], wn.radius, 0.12, { hub: 'whitePaint' });

  /* atterrisseurs principaux */
  const mains = [[wl, -1, mainL], [wr, 1, mainR]].map(([q, s, bay]) => {
    const ay = q.y + q.radius, piv = [s * 0.84, -0.44, q.z], ax = [q.x, ay, q.z], inner = [q.x - s * 0.16, ay, q.z];
    const leg = kit.part('main' + s, piv), sl = kit.part('mainSlide' + s, inner, leg), wh = kit.part('mainWheel' + s, ax, sl);
    const L = [0, 1, 2].map((i) => inner[i] - piv[i]), at = (t) => mad(piv, L, t);
    leg.add('detail:whitePaint', tube([at(-0.06), at(0), at(0.55)], [0.085, 0.085, 0.072], { seg: 16 }), tube([mad(at(0.42), [0, 0, 1], 0), [s * 0.72, -0.5, q.z - 0.5]], 0.034, { seg: 8 }), tube([at(0.36), [s * 0.5, -0.5, q.z + 0.05]], 0.03, { seg: 8 }));
    leg.add('detail:black', tube(curve([[at(0.05)[0] + s * 0.07, at(0.05)[1], q.z + 0.05], [at(0.4)[0] + s * 0.09, at(0.4)[1], q.z + 0.08], [at(0.9)[0], at(0.9)[1], q.z + 0.07]], 4), 0.01, { seg: 5 }));
    sl.add('detail:chrome', tube([at(0.3), at(0.97)], 0.052, { seg: 14 })); sl.add('detail:steel', blob(inner, [0.075, 0.085, 0.085], { n: 2.6, seg: 14 }), tube([inner, [q.x + s * 0.12, ay, q.z]], 0.045, { seg: 12 }), tube(curve([mad(at(0.94), [0, 0, 1], 0.06), mad(at(0.72), [0, 0, 1], 0.24), mad(at(0.5), [0, 0, 1], 0.07)], 3), 0.02, { seg: 6 }));
    wheel(kit, wh, ax, q.radius, 0.25, { hub: 'whitePaint' });
    // Repli : la jambe bascule vers l'avant et l'intérieur.
    const v0 = new THREE.Vector3(ax[0] - piv[0], ax[1] - piv[1], 0).normalize(), v1 = new THREE.Vector3(s * -0.36, 0.0, -1.12).normalize();
    return { leg, sl, wh, q, up: new THREE.Quaternion().setFromUnitVectors(v0, v1), axis: new THREE.Vector3(L[0], L[1], L[2]).normalize().multiplyScalar(-1), k: 0 };
  });

  /* trappes découpées dans la peau, charnière sur le bord extérieur */
  const door = (name, h, phi) => { const d = kit.hinge(name, hull.point(h.z0, phi), hull.point(h.z1, phi)); d.add('paint', thicken(hull.mesh(rf.uv, { only: h }), 0.022)); return d; };
  const dNR = door('doorNR', bayN[0], -PI2 + aN), dNL = door('doorNL', bayN[1], 3 * PI2 - aN), dR = door('doorR', mainR, -1.42), dL = door('doorL', mainL, Math.PI + 1.42);
  const Q0 = new THREE.Quaternion();
  let kn = 0;
  return {
    update(dt, s, c) {
      const g = s.gear ?? 1, open = Math.min(1, g / 0.3), down = smooth(0.22, 1, g), out = g > 0.01, w = s.wheels;
      dNR.turn(open * 1.55); dNL.turn(-open * 1.55); dR.turn(-open * 1.5); dL.turn(open * 1.5);
      nz.node.visible = mains[0].leg.node.visible = mains[1].leg.node.visible = out;
      if (!out) return;
      const f = Math.min(1, dt * 30), w0 = w && w[0];
      nz.node.rotation.x = -(1 - down) * 1.56;
      kn += ((w0?.compression || 0) - kn) * f;
      nz.node.position.y = nz.rest.y + kn * wn.travel; nz.node.rotation.y = -(s.onGround ? c?.yaw || 0 : 0) * wn.steer;
      if (w0?.spin) nw.node.rotation.x = (nw.node.rotation.x - w0.spin * dt) % TAU;
      for (let i = 0; i < 2; i++) {
        const m = mains[i], ws = w && w[i + 1];
        m.leg.node.quaternion.slerpQuaternions(m.up, Q0, down);
        m.k += ((ws?.compression || 0) - m.k) * f;
        // La course est verticale : on la projette sur l'axe de la jambe.
        m.sl.node.position.copy(m.sl.rest).addScaledVector(m.axis, (m.k * m.q.travel) / Math.max(0.5, m.axis.y));
        if (ws?.spin) m.wh.node.rotation.x = (m.wh.node.rotation.x - ws.spin * dt) % TAU;
      }
    },
  };
}

/* ---------------------------------------------------------------- livrée */
function paint(a, { rf, top, bot, fr, fl, ct, cb }) {
  const S = (p, c, r) => rf.side(0, p, c, r);
  /* camouflage : crêtes anguleuses sombres sur gris clair, ventre pâle */
  S([[-8.4, -0.12], [-6, -0.2], [-3.5, -0.34], [0, -0.42], [4, -0.35], [6.2, -0.25], [6.2, -9], [-8.4, -9]], BELLY);
  S([[-7.1, 9], [-6.9, 0.2], [-6.3, 0.02], [-5.9, 0.16], [-5.2, -0.12], [-4.6, 0.1], [-4.1, 0.06], [-3.7, 0.3], [-3.3, 9]], DARK);
  S([[-2.9, 9], [-2.6, 0.4], [-1.9, -0.05], [-1.2, -0.3], [-0.5, 0.0], [0.2, -0.16], [0.7, 0.3], [1.1, 9]], DARK);
  S([[2.0, 9], [2.3, 0.2], [2.9, -0.2], [3.6, -0.02], [4.4, -0.28], [5.1, 0.0], [5.5, 0.35], [5.7, 9]], DARK);
  S([[-0.9, 9], [-0.7, 0.55], [-0.2, 0.35], [0.4, 0.62], [0.5, 9]], DEEP); S([[3.2, 9], [3.4, 0.5], [4.1, 0.3], [4.7, 0.52], [4.8, 9]], DEEP);
  rf.band(-8.4, -7.15, '#4a545c', 0.6); rf.band(-7.16, -7.1, '#39434b');
  S([[-7.1, 0.2], [-6.6, 0.27], [-5.9, 0.36], [-5.9, 9], [-7.1, 9]], '#23292e', 0.9);
  /* tôles et trappes */
  for (const z of [-6.45, -5.98, -5.1, -4.2, -3.2, -2.3, -1.4, -0.4, 0.6, 1.6, 2.6, 3.6, 4.6, 5.4]) rf.frame(z, -PI2, 3 * PI2, true, 0.8);
  for (const p of [0.62, 0.15, -0.35, -0.9]) rf.stringer(p, -6.4, 5.9, 0.7); rf.stringer(1.25, -3.1, 5.9, 0.7);
  for (const [z0, z1, p0, p1] of [[-6.3, -6.05, -0.3, 0.2], [-5.8, -5.3, -0.25, 0.1], [-5.0, -4.5, 0.2, 0.5], [-4.05, -3.6, -0.8, -0.45], [-2.1, -1.6, 0.7, 1.1], [-1.2, -0.6, 0.75, 1.1], [0.8, 1.4, 0.7, 1.05], [1.8, 2.4, 0.2, 0.55], [3.8, 4.4, 0.2, 0.55], [4.7, 5.3, -0.7, -0.4]]) rf.panel(z0, z1, p0, p1, true, 0.9);
  for (const s of [1, -1]) {
    const reg = { circle: (z, y, r, c) => { const P = []; for (let i = 0; i < 40; i++) { const q = (i / 40) * TAU; P.push(rf.pt(z + Math.cos(q) * r, y + Math.sin(q) * r, s)); } a.fill(P, c); }, poly: (p, c) => a.fill(p.map(([z, y]) => rf.pt(z, y, s)), c) };
    roundel(reg, -5.45, 0.12, 0.17);
  }
  rf.text('ARMÉE DE L’AIR DES ALPES', -6.35, -0.13, 0.075, '#262d33', { font: '700' });
  rf.text('F-ZAPM', -6.35, -0.27, 0.12, '#262d33'); rf.text('DANGER', -3.9, -0.02, 0.07, '#b3202a', { font: '800' }); rf.text('CPT. A. VALMY', -5.0, 0.36, 0.055, '#e6ebee', { font: '700' });
  for (const p of [rf.px(5.9, 0), rf.px(5.9, Math.PI), rf.px(5.9, -PI2 + 0.4), rf.px(5.9, 3 * PI2 - 0.4), rf.px(5.9, PI2)]) a.smudge(p[0], p[1], 150, 150, '30,26,22', 0.5);
  a.grime(0, 0, 2048, 690, 260, 21, { alpha: 0.05 });

  /* ailes */
  top.clip((R) => {
    for (const s of [-1, 1]) {
      const o = s > 0 ? 0 : 0.35;
      R.poly([[s * 0.3, -2.8], [s * 1.2, -2.8], [s * 1.9, 0.2 + o], [s * 2.5, 0.0 + o], [s * 2.2, 1.0], [s * 1.5, 0.8 + o], [s * 0.3, 1.5]], DARK);
      R.poly([[s * 0.3, 2.7], [s * 1.3, 2.3 + o], [s * 2.0, 2.9], [s * 2.8, 1.7 + o], [s * 3.4, 2.2], [s * 4.2, 1.6], [s * 4.4, 3.0 + o], [s * 3.5, 3.6], [s * 2.9, 3.1 + o], [s * 2.2, 4.2], [s * 1.3, 3.7], [s * 0.3, 4.3]], DARK);
      R.poly([[s * 4.3, 4.0 + o * 0.5], [s * 4.9, 3.4], [s * 5.6, 3.7], [s * 5.6, 5.4], [s * 4.0, 5.4]], DARK);
      R.poly([[s * 1.5, 2.75], [s * 2.0, 3.2], [s * 2.8, 2.3], [s * 3.2, 2.6], [s * 2.2, 3.9], [s * 1.4, 3.4]], DEEP);
    }
    roundel(R, -3.5, 2.75, 0.5); roundel(R, 3.5, 2.75, 0.5);
  });
  bot.clip((R) => { R.poly([[0, -3], [6, -3], [6, 6], [0, 6]], BELLY); roundel(R, 3.5, 2.9, 0.42, true); });
  for (const R of [top, bot]) R.clip(() => { for (const s of R === top ? [-1, 1] : [1]) {
    for (const x of [1.3, 2.1, 3.0, 3.9, 4.7]) R.line([[s * x, -2.4 + 1.11 * x + 0.12], [s * x, 5.0 - 0.13 * x - 0.8]], 0.9, true);
    R.line([[s * 1.0, 4.12], [s * 5.2, 3.6]], 0.9, true); R.line([[s * 1.0, 2.0], [s * 3.9, 2.4]], 0.7, true); R.line([[s * 1.0, 0.2], [s * 2.3, 0.35]], 0.7, true);
    R.line([[s * 1.25, -0.75], [s * 5.2, 3.62]], 0.8, true); R.poly([[s * 4.95, 3.55], [s * 5.02, 3.55], [s * 5.02, 4.05], [s * 4.95, 4.05]], '#cfe3a8');
  } });
  a.grime(0, 694, 2048, 1010, 260, 33, { vertical: true, alpha: 0.05 });
  /* canards */
  ct.clip((R) => { R.poly([[0, -5], [1.2, -5], [1.9, -3.6], [1.3, -2.3], [0, -2.3]], DARK); R.line([[0.8, -4.2], [0.8, -2.9]], 0.8, true); R.line([[1.6, -3.7], [1.6, -2.8]], 0.8, true); });
  cb.clip((R) => R.poly([[0, -5], [3, -5], [3, -2], [0, -2]], BELLY));
  /* dérive : crête enneigée */
  for (const R of [fr, fl]) R.clip(() => {
    R.poly([[1, 0], [8, 0], [8, -4], [1, -4]], DARK);
    R.poly([[2.0, -0.6], [3.9, -1.75], [4.25, -1.6], [4.9, -2.4], [5.3, -2.05], [5.9, -2.75], [7.2, -1.9], [7.2, -0.6]], '#2b353e');
    R.poly([[3.45, -1.48], [3.9, -1.75], [4.25, -1.6], [4.9, -2.4], [5.3, -2.05], [5.9, -2.75], [7.2, -1.9], [7.2, -1.72], [6.2, -2.35], [5.95, -2.2], [5.75, -2.4], [5.35, -1.8], [5.1, -1.95], [4.9, -1.85], [4.4, -1.38], [4.15, -1.45], [3.95, -1.35]], '#e9eef1');
    R.poly([[1, -3.12], [8, -3.12], [8, -3.2], [1, -3.2]], '#c62432');
    R.text('2-AF', 5.05, -1.28, 0.42, '#dfe5e9', { font: '800' });
    R.line([[3.6, -1.1], [6.2, -1.1]], 0.8, true); R.line([[4.4, -1.8], [6.3, -1.8]], 0.7, true); R.line([[4.5, -0.9], [5.6, -3.0]], 0.7, true);
  });
  a.grime(0, 1708, 1244, 338, 60, 44, { alpha: 0.05 });
}
