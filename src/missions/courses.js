/**
 * Tracés des missions, déduits des données du monde (rivières, canyons, lacs, ponts, pistes) puis lissés au rayon de
 * virage de l'avion et calés sur le relief réel. Rien n'est saisi « à la main » en altitude : si le monde est recuit,
 * les parcours suivent, et test/missions.courses.test.mjs vérifie leur faisabilité.
 *
 * Un tracé : { path:[{x,y,z,tx,tz,s}], ds, gates:[{x,y,z,nx,ny,nz,radius,shape,s,bridge?}], start, length, bridges }
 *  - shape 0 = anneau, 1 = porte (cadre arrondi).
 */
import { DEG, clamp, findRunway, fromRunway, headingOf, runwayFrame, surfaceY } from './geo.js';
import { altitudeProfile, placeGates, pointAt, smoothToRadius } from './path.js';

const DS = 40;
const xz = (a) => a.map(([x, z]) => ({ x, z }));
const byId = (list, id) => { const o = list.find((e) => e.id === id); if (!o) throw new Error(`Élément du monde absent : ${id}`); return o; };
const canyon = (m, id, i0 = 0, i1 = 1e9) => byId(m.canyons, id).points.slice(i0, i1).map((p) => ({ x: p[0], z: p[2] }));

/** Portion de rivière entre ses points les plus proches de deux repères [x,z]. */
function river(m, name, from, to) {
  const pts = m.rivers.filter((r) => r.name === name).sort((a, b) => b.points.length - a.points.length)[0].points;
  const near = ([x, z]) => pts.reduce((b, p, i) => { const d = Math.hypot(p[0] - x, p[2] - z); return d < b.d ? { d, i } : b; }, { d: Infinity, i: 0 }).i;
  const a = near(from), b = near(to), out = pts.slice(Math.min(a, b), Math.max(a, b) + 1).map((p) => ({ x: p[0], z: p[2] }));
  return a > b ? out.reverse() : out;
}

/** Ponts franchis par le tracé (vue de dessus) : abscisse et hauteur du tablier. */
export function crossings(meta, p, ds, minClear = 25) {
  const out = [];
  for (const b of meta.bridges) {
    if (b.clearance < minClear) continue;
    const ax = b.a[0], az = b.a[2], ex = b.b[0] - ax, ez = b.b[2] - az;
    for (let i = 1; i < p.length; i++) {
      const o = p[i - 1], dx = p[i].x - o.x, dz = p[i].z - o.z, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((ax - o.x) * ez - (az - o.z) * ex) / den, u = ((ax - o.x) * dz - (az - o.z) * dx) / den;
      if (t < 0 || t >= 1 || u < 0 || u > 1) continue;
      out.push({ s: (i - 1 + t) * ds, name: b.name, u, deck: b.a[1] + (b.b[1] - b.a[1]) * u, type: b.type });
    }
  }
  return out.sort((a, b) => a.s - b.s);
}

/** Construit un parcours complet à partir d'une ligne d'intention. */
function track(world, line, o) {
  const p = smoothToRadius(line, DS, o.rMin);
  altitudeProfile(world, p, DS, { radius: o.radius, margin: o.margin ?? 16, maxSlope: o.maxSlope ?? 0.12, minAgl: o.minAgl || 0, target: o.target, relax: o.relax, vRadius: o.vRadius });
  const under = crossings(world.meta, p, DS).filter((b) => pointAt(p, DS, b.s).y < b.deck - o.radius - 8);
  const lead = o.speed * 4.6;                      // compte à rebours en vol, puis première porte
  const gates = placeGates(world, p, DS, { spacing: o.spacing, radius: o.radius, shape: o.shape || 0, maxTurn: o.maxTurn, first: lead, fixed: under.filter((b) => b.s > lead + 60).map((b) => ({ s: b.s, name: b.name })) });
  return { path: p, ds: DS, gates, bridges: under, length: gates[gates.length - 1].s - lead, start: startOn(p, o.speed), rMin: o.rMin };
}
function startOn(p, speed) {
  const a = p[0], b = p[2];
  return { type: 'air', x: a.x, y: a.y, z: a.z, heading: headingOf(b.x - a.x, b.z - a.z), pitch: Math.atan2(b.y - a.y, 2 * DS) / DEG, speed, throttle: 0.75, gearDown: false };
}

const lakeRef = (world, id) => byId(world.meta.lakes, id);

export const COURSES = {
  /** Gorges de la Sereine : du lac jusqu'à la plaine, sous le pont de la Sereine et le viaduc des Gorges. */
  viaducs: (w) => track(w, [...xz([[-10100, -6100], [-9500, -5300]]), ...canyon(w.meta, 'sereine'), ...xz([[-7900, 4700]])],
    { rMin: 300, radius: 25, margin: 16, spacing: 560, speed: 60, shape: 1 }),
  /** Grand canyon de l'Ourse, d'amont en aval. */
  canyon: (w) => track(w, [...canyon(w.meta, 'ourse', 2), ...xz([[-300, 4300]])],
    { rMin: 300, radius: 24, margin: 16, spacing: 720, speed: 85, shape: 1 }),
  /** Grand tour du massif de l'Aiguille Blanche au ras des vallées et des cols. */
  massif: (w) => track(w, xz([[-7600, 5200], [-4600, 2600], [-1900, -1800], [-3900, -6300], [-6100, -9300], [-6700, -12000], [-5600, -14900], [-2500, -16300], [1300, -15200], [4800, -15600], [8000, -14500], [9900, -12500], [11700, -10700], [12800, -8400], [13500, -5900], [14200, -3700], [13300, -1200], [11900, 900], [9800, 2700], [7000, 2950], [4300, 3000]]),
    { rMin: 1750, radius: 64, margin: 45, minAgl: 150, spacing: 2300, vRadius: 6500, relax: 900, speed: 230, maxSlope: 0.2, shape: 1, maxTurn: 1.1 }),
  /** Anneaux d'école au-dessus du lac de Montsereine. */
  lac: (w) => {
    const level = lakeRef(w, w.meta.lakes[0].id).level;
    return track(w, xz([[-17300, -12900], [-16300, -12000], [-15100, -11350], [-14300, -10200], [-12900, -9600], [-12250, -8300], [-11100, -7300]]),
      { rMin: 600, radius: 34, margin: 40, spacing: 780, speed: 58, maxSlope: 0.07, target: (s) => level + 170 + 45 * Math.sin(s / 1150) });
  },
  /** Slalom de voltige en montagnes russes, au-dessus du lac de Tréveil. */
  slalom: (w) => {
    const line = [], a = { x: 11350, z: 5600 }, b = { x: 10250, z: 13000 }, l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
    for (let s = 0; s <= l; s += 60) { const e = Math.min(1, s / 900), o = 150 * e * Math.sin((s - 500) / 300); line.push({ x: a.x + ux * s - uz * o, z: a.z + uz * s + ux * o }); }
    return track(w, line, { rMin: 400, radius: 32, margin: 30, spacing: 470, speed: 88, maxSlope: 0.42, relax: 6, target: (s) => 880 + 75 * Math.sin(s / 290) });
  },
  /** Anneaux du chasseur : lac, plaine puis montée vers les plateaux et plongeon final. */
  foudre: (w) => track(w, xz([[-19300, -17800], [-18200, -14300], [-15500, -11200], [-12300, -8000], [-9600, -4300], [-8300, 100], [-5200, 4200], [-600, 6800], [2300, 10300], [900, 14600], [-3400, 16300], [-7900, 14600], [-11500, 11200], [-12900, 7600], [-16500, 6900]]),
    { rMin: 1900, radius: 58, margin: 60, spacing: 2500, vRadius: 6500, relax: 900, speed: 250, maxSlope: 0.3, maxTurn: 1.1, target: (s, p) => surfaceY(w, p.x, p.z) + 240 + 420 * Math.max(0, Math.sin((s - 21000) / 4200)) }),
  /** Rase-mottes sur l'Arvane, en aval de l'aéroport. */
  arvane: (w) => corridor(w, river(w.meta, "L'Arvane", [-5200, 5900], [-16600, 8400]), { rMin: 520, speed: 58, radius: 45, spacing: 1100, height: 37 }),
  /** Pénétration à très basse altitude dans la haute vallée. */
  vallee: (w) => corridor(w, [...river(w.meta, 'La Clarée-Haute', [13100, -19200], [13200, -8900]), ...river(w.meta, "L'Arvane", [13400, -6200], [7500, 2903])], { rMin: 1800, speed: 220, radius: 90, spacing: 2200, height: 65, vRadius: 4500, maxSlope: 0.1 }),
};

/** Couloir de vol rasant : une ligne à suivre, quelques repères, et une porte d'arrivée. */
function corridor(world, line, o) {
  const p = smoothToRadius(line, DS, o.rMin);
  altitudeProfile(world, p, DS, { radius: 8, margin: 6, maxSlope: o.maxSlope ?? 0.08, minAgl: o.height, relax: 60, vRadius: o.vRadius });
  const lead = o.speed * 4.6, end = (p.length - 1) * DS;
  const gates = placeGates(world, p, DS, { spacing: o.spacing, radius: o.radius, shape: 1, first: lead });
  for (const g of gates) g.y = Math.max(g.y, surfaceY(world, g.x, g.z) + o.radius * 0.82);
  return { path: p, ds: DS, gates, bridges: [], length: end - lead, start: { ...startOn(p, o.speed), y: p[0].y + 25 }, rMin: o.rMin };
}

/** Point visé à l'atterrissage : assez loin du seuil pour arrondir, assez près pour s'arrêter. */
export const aimAlong = (length) => clamp(length * 0.2, 90, 320);

/** Départ en finale : `dist` m avant le seuil, décalé de `offset` m, sur un plan de `glide`°. */
export function finalApproach(world, airportId, { reverse = false, dist, offset = 0, glide = 4, speed, skew = 0 }) {
  const { airport, runway } = findRunway(world.meta, airportId), f = runwayFrame(runway, reverse), aim = aimAlong(f.length);
  const at = fromRunway(f, -dist, offset), y = f.y + f.slope * aim + (dist + aim) * Math.tan(glide * DEG);
  const guides = [];
  for (let d = Math.min(dist * 0.72, 2600); d > 250; d *= 0.6) {
    const q = fromRunway(f, -d), r = clamp(d * 0.03, 16, 40);
    guides.push({ x: q.x, y: f.y + f.slope * aim + (d + aim) * Math.tan(glide * DEG), z: q.z, nx: f.sx, ny: -Math.tan(glide * DEG), nz: f.sz, radius: r, shape: 1 });
  }
  const t = fromRunway(f, aim);
  return { airport, frame: f, aim, glide, guides, touch: t, start: { type: 'air', x: at.x, y, z: at.z, heading: (f.heading + skew + 360) % 360, pitch: -glide * 0.6, speed, throttle: 0.4, gearDown: true, flaps: 0.5 } };
}

/** Circuit d'aérodrome main gauche ou droite : repères des quatre branches, à hauteur constante. */
export function circuit(world, airportId, { height = 260, leg = 1350, side = -1, reverse = false, final = 2300 }) {
  const { airport, runway } = findRunway(world.meta, airportId), f = runwayFrame(runway, reverse), L = f.length, y = f.y + height;
  const g = (along, cross, dirA, dirC, extra) => { const q = fromRunway(f, along, cross * side); return { x: q.x, y, z: q.z, nx: f.sx * dirA - f.sz * dirC * side, ny: 0, nz: f.sz * dirA + f.sx * dirC * side, radius: 60, shape: 0, ...extra }; };
  return {
    airport, frame: f, aim: aimAlong(L),
    gates: [g(L + 900, 0, 1, 0, { y: f.y + 150 }), g(L + 1500, leg * 0.5, 0, 1), g(L * 0.5, leg, -1, 0), g(-final * 0.75, leg, -1, 0), g(-final, leg * 0.45, 0, -1, { y: f.y + 215 }), g(-final * 0.62, 0, 1, 0, { y: f.y + 125 })],
  };
}
