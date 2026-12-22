/**
 * Découpage aérodynamique des avions en éléments de surface et en corps fuselés.
 *
 * Élément : { x,y,z (foyer), S, chord, a (pente de portance /rad), cl0, cm0, inc (calage), dihedral,
 *   as/ds (angle de décrochage et largeur de la transition), cd0, k (traînée induite), cdw (part d'onde),
 *   ail/el/rud (décalage d'incidence pleine gouverne, signé), flap {dcl,dcd}, wash (part de souffle d'hélice),
 *   dw (sensibilité à la déflexion de l'aile), vertical }
 * spin : comportement au-delà du décrochage { cm : recul du centre de poussée, tail/fin : masquage de l'empennage
 *   et perte de stabilité de la dérive, plate : portance résiduelle, shield : perte d'effet dièdre }
 */
const D = Math.PI / 180;

/** Demi-ailes symétriques découpées en panneaux. */
function wing(list, o) {
  const { edges, chord, qc, y, base } = o;
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i], b = edges[i + 1], x = (a + b) / 2, c = chord(x);
    for (const s of [-1, 1]) {
      list.push({
        ...base, x: s * x, y: y(x), z: qc(x), S: c * (b - a), chord: c, wing: true,
        inc: (base.inc || 0) + (o.twist || 0) * (x / edges[edges.length - 1]),
        ail: (o.ail?.[i] || 0) * -s, el: o.el?.[i] || 0,
        flap: o.flap?.[i] || 0, wash: o.wash?.[i] || 0,
      });
    }
  }
}
function pair(list, x, p) { list.push({ ...p, x: -x, S: p.S / 2 }, { ...p, x, S: p.S / 2 }); }

function trainer() {
  const s = [];
  wing(s, {
    edges: [0, 1.2, 2.4, 3.4, 4.36], chord: (x) => 1.72 - 0.05 * x, qc: () => -0.06, y: (x) => -0.42 + 0.1 * x,
    twist: -2.2 * D, ail: [0, 0, 0.085, 0.1], flap: [0.95, 1.0, 0.12, 0], wash: [0.65, 0, 0, 0],
    base: { a: 4.3, cl0: 0.31, cm0: -0.045, inc: 3 * D, dihedral: 5.8 * D, as: 19.8 * D, ds: 1.1 * D, cd0: 0.0085, k: 0.07, cdw: 0.1 },
  });
  pair(s, 0.8, { y: 0.08, z: 3.92, S: 2.9, chord: 0.9, a: 3.7, inc: 1.6 * D, as: 16 * D, ds: 2 * D, cd0: 0.0095, k: 0.11, cdw: 0.1, el: -0.36, dw: 1, wash: 0.55 });
  s.push({ x: 0, y: 0.72, z: 3.95, S: 1.45, chord: 1.05, a: 2.7, as: 19 * D, ds: 3 * D, cd0: 0.0095, k: 0.2, cdw: 0.1, rud: -0.23, vertical: true, wash: 0.55, swirl: 1 });
  return {
    surfaces: s, gearDrag: 0, airbrakeDrag: 0, flapDrag: 0.42, buffetAlpha: 13 * D, spin: { cm: 0.06, tail: 0.3, fin: 0.7, plate: 1.02, shield: 0.9 }, downwash: 0.118, aspect: 5.35,
    bodies: [
      { y: -0.1, z: -1.2, side: 2.3, top: 1.6, kl: 0.5, cdc: 0.8 }, { y: 0, z: 2.0, side: 2.7, top: 2.0, kl: 0.25, cdc: 0.85 },
    ],
    axial: { cda: 0.33, y: -0.12, cdw: 0.5 },
  };
}

function aero() {
  const s = [];
  wing(s, {
    edges: [0, 0.8, 1.7, 2.5, 3.3, 4.0], chord: (x) => 1.8 - 0.23 * x, qc: () => -0.17, y: () => 0,
    ail: [0, 0.23, 0.24, 0.24, 0.24], wash: [0.8, 0.25, 0, 0, 0],
    base: { a: 4.5, cl0: 0, cm0: 0, dihedral: 0.8 * D, as: 20.8 * D, ds: 1.1 * D, cd0: 0.0085, k: 0.066, cdw: 0.1 },
  });
  pair(s, 0.8, { y: 0.15, z: 3.72, S: 2.4, chord: 0.86, a: 3.6, inc: 0, as: 18 * D, ds: 2 * D, cd0: 0.009, k: 0.11, cdw: 0.1, el: -0.31, dw: 1, wash: 0.75 });
  s.push({ x: 0, y: 0.72, z: 3.9, S: 1.6, chord: 1.1, a: 2.9, as: 20 * D, ds: 3 * D, cd0: 0.009, k: 0.2, cdw: 0.1, rud: -0.32, vertical: true, wash: 0.75, swirl: 1 });
  return {
    surfaces: s, gearDrag: 0, airbrakeDrag: 0, flapDrag: 0, buffetAlpha: 14.5 * D, spin: { cm: 0.08, tail: 0.1, fin: 0.7, plate: 1.1, shield: 0.9 }, downwash: 0.11, aspect: 6,
    bodies: [
      { y: 0.1, z: -1.0, side: 2.7, top: 1.2, kl: 1.6, cdc: 1.1 }, { y: 0.15, z: 1.9, side: 2.6, top: 1.5, kl: 1.0, cdc: 1.1 },
    ],
    axial: { cda: 0.16, y: -0.08, cdw: 0.5 },
  };
}

function fighter() {
  const s = [];
  const chord = (x) => 7.6 - (6.7 * x) / 5.4;
  wing(s, {
    edges: [0, 1.35, 2.7, 4.05, 5.4], chord, qc: (x) => -2.68 + 1.111 * x + 0.25 * chord(x), y: () => -0.1,
    ail: [0, 0.05, 0.12, 0.13], el: [0, -0.17, -0.2, -0.2],
    base: { a: 2.95, cl0: 0.02, cm0: 0.004, dihedral: 2.5 * D, as: 31 * D, ds: 3 * D, cd0: 0.0068, k: 0.15, cdw: 0.45, lever: 0.42, acShift: 0.09 },
  });
  pair(s, 1.7, { y: 0.45, z: -3.55, S: 5, chord: 1.2, a: 2.5, inc: 0, as: 27 * D, ds: 4 * D, cd0: 0.007, k: 0.18, cdw: 0.4, el: 0.24 });
  s.push({ x: 0, y: 2.0, z: 4.9, S: 9, chord: 3, a: 2.3, as: 24 * D, ds: 4 * D, cd0: 0.007, k: 0.2, cdw: 0.4, rud: -0.2, vertical: true });
  return {
    surfaces: s, gearDrag: 1.1, airbrakeDrag: 4.4, flapDrag: 0, buffetAlpha: 19 * D, spin: { cm: 0.16, tail: 0, fin: 0.3, plate: 0.95, shield: 0.8 }, downwash: 0, aspect: 2.54,
    bodies: [
      { y: 0, z: -5, side: 6, top: 5, kl: 0.5, cdc: 0.7 }, { y: 0, z: 3, side: 8, top: 4, kl: 0.4, cdc: 0.8 },
    ],
    axial: { cda: 0.36, y: 0, cdw: 0.45 },
  };
}

const BUILD = { trainer, aero, fighter };
export function aeroConfig(id) { return (BUILD[id] || trainer)(); }
