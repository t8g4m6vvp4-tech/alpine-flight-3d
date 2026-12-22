import { mad, tube, lathe, curve, merge } from './geom.js';
import { wheel, wheelPant } from './common.js';

export const TE_UP = -1, TE_DOWN = 1;

/** Construit une voilure droite et gauche avec gouvernes articulées (axes orientés vers +X : angle > 0 = bord de fuite vers le bas). */
export function wingPair(kit, body, makeWing, cuts, names, opt) {
  const out = {};
  for (const side of [1, -1]) {
    const { body: b, controls } = makeWing(side).build(cuts, opt);
    body.add('paint', b);
    controls.forEach((c, i) => {
      const n = names[i] + (side > 0 ? 'R' : 'L');
      const h = side > 0 ? kit.hinge(n, c.a, c.b) : kit.hinge(n, c.b, c.a);
      h.add('paint', c.geo);
      out[n] = h;
    });
  }
  return out;
}

/** Dérive + gouverne de direction (angle > 0 = bord de fuite à droite). */
export function finWithRudder(kit, body, wing, cuts, opt, name = 'rudder') {
  const { body: b, controls } = wing.build(cuts, opt);
  body.add('paint', b);
  const h = kit.hinge(name, controls[0].a, controls[0].b);
  controls.forEach((c) => h.add('paint', c.geo));
  return h;
}

/** Jambe fixe carénée : nœud d'amortisseur + roue tournante. */
export class FixedLeg {
  constructor(kit, name, w, { pant, width = 0.13, tints = ['whitePaint', 'redPaint'], legTop, legR = 0.03, legFlat = [0.55, 1.5], slide = true, axisTilt = 0 } = {}) {
    this.w = w; this.slide = slide;
    const c = [w.x, w.y + w.radius, w.z];
    this.leg = kit.part(name + 'Leg', c); this.wheel = kit.part(name + 'Wheel', c, this.leg);
    wheel(kit, this.wheel, c, w.radius, width);
    if (pant) this.leg.add(`detail:${tints[0]}`, wheelPant([c[0], c[1] + w.radius * 0.12, c[2]], w.radius, width * 0.5 + 0.035, pant));
    if (legTop) this.leg.add(`detail:${tints[0]}`, tube(curve(legTop, 5), legR, { seg: 12, flat: legFlat, side: [1, 0, 0] }));
    this.leg.add('detail:steel', tube([[c[0] - width * 0.55, c[1], c[2]], [c[0] + width * 0.55, c[1], c[2]]], 0.016, { seg: 8 }));
    this.k = 0;
  }
  update(dt, ws, steer = 0) {
    const c = ws ? ws.compression || 0 : 0;
    this.k += (c - this.k) * Math.min(1, dt * 30);
    this.leg.node.position.y = this.leg.rest.y + this.k * this.w.travel;
    if (ws?.spin) this.wheel.node.rotation.x = (this.wheel.node.rotation.x - ws.spin * dt) % (Math.PI * 2);
    this.leg.node.rotation.y = -steer * this.w.steer;
  }
}

export const exhaustPipe = (pts, r) => merge(
  tube(curve(pts, 5), r, { seg: 12, caps: false }),
  tube(curve(pts, 5), r * 0.84, { seg: 12, caps: false }),
);
export const pitot = (p, len = 0.16, r = 0.007) => tube([p, mad(p, [0, 0, -1], len)], r, { seg: 7 });
export const tieDown = (p) => lathe([[0.02, -0.012], [0.026, 0], [0.02, 0.012]], { origin: p, axis: [1, 0, 0], seg: 10 });

/** Hélice : pales nettes à bas régime, disque flou au-delà. */
export class PropAnim {
  constructor(part, bladesPart, disc, z, y) {
    this.part = part; this.disc = disc; this.bladesPart = bladesPart; this.a = 0; this.v = 0;
    disc.mesh.position.set(0, y, z);
  }
  update(dt, rpm) {
    this.v += (rpm - this.v) * Math.min(1, dt * 4);
    const w = this.v * 283;                                   // rad/s à 2700 tr/min
    const blur = Math.min(1, Math.max(0, (this.v - 0.12) / 0.16));
    this.a = (this.a - Math.min(w, 26) * dt) % (Math.PI * 2);
    this.part.node.rotation.z = this.a;
    this.disc.mesh.rotation.z = this.a * 0.35;
    this.disc.mesh.visible = blur > 0.01;
    this.disc.mat.opacity = blur * (1 - 0.25 * Math.min(1, this.v));
    this.bladesPart.node.visible = blur < 0.98;
  }
}
