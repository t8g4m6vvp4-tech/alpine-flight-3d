/**
 * Caractéristiques des trois avions — SOURCE DE VÉRITÉ des cotes (modélisation, caméra, fx, physique).
 *
 * Repère avion : avant = -Z, droite = +X, haut = +Y, origine = centre de gravité. Mètres, kg, m/s, radians.
 *  - wheels[i].y : altitude (repère avion) du POINT DE CONTACT, amortisseur détendu ; axe de roue = y + radius.
 *    wheels[0] = roulette avant ou de queue, [1] = gauche, [2] = droite. `travel` = course de l'amortisseur :
 *    au dessin, la roue remonte de compression * travel. `retractAxis` indicatif.
 *  - wingtip : saumon DROIT (gauche = symétrique en x).
 *  - noseZ / tailZ : extrémités avant (cône d'hélice compris) et arrière. length = tailZ - noseZ.
 *  - height : hauteur totale au parking. finTopY : sommet de dérive.
 *  - geometry : cotes de construction (corde d'emplanture au plan de symétrie, bords d'attaque « LE » en z).
 *  - aero, engine, inertia… : réservés à la physique.
 */
const D = Math.PI / 180;

export const SPECS = {
  trainer: {
    id: 'trainer', name: 'Mistral 180', category: 'Avion de tourisme',
    description: 'Quadriplace à aile basse, stable et indulgent. Idéal pour découvrir les vallées et apprendre à se poser.',
    stats: { speed: 0.25, agility: 0.35, stability: 0.95, ease: 1 },
    mass: 1100,
    inertia: { x: 1850, y: 2750, z: 1500 },      // tangage, lacet, roulis
    // --- cotes ---
    wingSpan: 8.72, length: 6.96, height: 2.25, wingArea: 14.2, meanChord: 1.63,
    noseZ: -2.35, tailZ: 4.61, finTopY: 1.2,
    wingtip: { x: 4.36, y: 0.02, z: 0.15 },
    cockpitEye: { x: -0.27, y: 0.62, z: 0.1 },
    fuselage: { width: 1.12, height: 1.25, topY: 0.85, bottomY: -0.55 },
    propeller: { z: -2.2, y: 0.08, diameter: 1.84, blades: 2 },
    nozzles: [],
    wheels: [
      { name: 'nose', x: 0, y: -1.14, z: -1.5, radius: 0.18, travel: 0.2, steer: 28 * D, brake: 0 },
      { name: 'left', x: -1.32, y: -1.14, z: 0.34, radius: 0.2, travel: 0.2, steer: 0, brake: 1 },
      { name: 'right', x: 1.32, y: -1.14, z: 0.34, radius: 0.2, travel: 0.2, steer: 0, brake: 1 },
    ],
    gearType: 'tricycle',
    geometry: {
      wing: { rootLE: -0.48, rootChord: 1.72, tipLE: -0.28, tipChord: 1.5, rootY: -0.42, tipY: 0.02, incidence: 3 * D },
      tailplane: { span: 3.2, rootLE: 3.62, rootChord: 0.95, tipLE: 3.68, tipChord: 0.85, y: 0.08 },
      fin: { baseLE: 3.0, baseChord: 1.5, tipLE: 3.75, tipChord: 0.8, baseY: 0.3, tipY: 1.2 },
      flaps: { from: 0.55, to: 2.6, chord: 0.36 }, ailerons: { from: 2.6, to: 4.25, chord: 0.34 },
    },
    // --- vitesses caractéristiques (vitesse indiquée, m/s) ---
    vs: 28, vs0: 25, vr: 29, vapp: 34, vne: 78, vfe: 48, vle: 200, cruiseSpeed: 58, maxLevelSpeed: 68,
    ceiling: 4600, maxG: 4.4, minG: -2.2, taxiSpeed: 8, bestGlideSpeed: 38,
    retractable: false, hasAfterburner: false, hasAirbrake: false,
    engine: { type: 'prop', power: 134000, efficiency: 0.8, staticEfficiency: 0.62, idle: 0.02, rpmMax: 2700, constantSpeed: false, spool: 0.45, discDrag: 0.055, inertia: 1.1, torque: 0.55, pFactor: 0.45, swirl: 0.05 },
  },

  aero: {
    id: 'aero', name: 'Vrille 330', category: 'Voltige',
    description: 'Monoplan de voltige de 315 ch : roulis fulgurant, vol tranche, vol dos et figures tenues à l’hélice.',
    stats: { speed: 0.45, agility: 1, stability: 0.4, ease: 0.6 },
    mass: 850,
    inertia: { x: 1250, y: 1750, z: 640 },
    wingSpan: 8.0, length: 6.9, height: 2.6, wingArea: 10.7, meanChord: 1.36,
    noseZ: -2.35, tailZ: 4.55, finTopY: 1.35,
    wingtip: { x: 4.0, y: 0.0, z: 0.2 },
    cockpitEye: { x: 0, y: 0.78, z: 0.95 },
    fuselage: { width: 0.82, height: 1.15, topY: 0.92, bottomY: -0.5 },
    propeller: { z: -2.15, y: 0.05, diameter: 2.08, blades: 3 },
    nozzles: [],
    wheels: [
      { name: 'tail', x: 0, y: -0.52, z: 4.05, radius: 0.09, travel: 0.1, steer: 25 * D, brake: 0 },
      { name: 'left', x: -0.92, y: -1.42, z: -0.78, radius: 0.2, travel: 0.18, steer: 0, brake: 1 },
      { name: 'right', x: 0.92, y: -1.42, z: -0.78, radius: 0.2, travel: 0.18, steer: 0, brake: 1 },
    ],
    gearType: 'taildragger',
    geometry: {
      wing: { rootLE: -0.5, rootChord: 1.8, tipLE: -0.12, tipChord: 0.88, rootY: -0.05, tipY: 0.0, incidence: 0 },
      tailplane: { span: 3.2, rootLE: 3.35, rootChord: 1.0, tipLE: 3.55, tipChord: 0.7, y: 0.15 },
      fin: { baseLE: 3.1, baseChord: 1.45, tipLE: 3.7, tipChord: 0.8, baseY: 0.15, tipY: 1.35 },
      flaps: null, ailerons: { from: 0.6, to: 3.92, chord: 0.42 },
    },
    vs: 28, vs0: 28, vr: 32, vapp: 40, vne: 118, vfe: 200, vle: 200, cruiseSpeed: 88, maxLevelSpeed: 104,
    ceiling: 5000, maxG: 10, minG: -10, taxiSpeed: 8, bestGlideSpeed: 44,
    retractable: false, hasAfterburner: false, hasAirbrake: false,
    engine: { type: 'prop', power: 235000, efficiency: 0.84, staticEfficiency: 1.16, idle: 0.02, rpmMax: 2700, constantSpeed: true, spool: 0.28, discDrag: 0.09, inertia: 1.5, torque: 0.6, pFactor: 0.4, swirl: 0.05 },
  },

  fighter: {
    id: 'fighter', name: 'Épervier M2', category: 'Chasseur',
    description: 'Biréacteur delta-canard à commandes électriques. Supersonique avec postcombustion : il lui faut de l’espace et une longue piste.',
    stats: { speed: 1, agility: 0.8, stability: 0.7, ease: 0.45 },
    mass: 14000,
    inertia: { x: 92000, y: 105000, z: 21000 },
    wingSpan: 10.8, length: 15.3, height: 5.2, wingArea: 45.9, meanChord: 5.13,
    noseZ: -8.3, tailZ: 7.0, finTopY: 3.4,
    wingtip: { x: 5.4, y: -0.1, z: 4.0 },
    cockpitEye: { x: 0, y: 1.02, z: -4.75 },
    fuselage: { width: 2.3, height: 1.7, topY: 0.95, bottomY: -0.85 },
    propeller: null,
    nozzles: [{ x: -0.56, y: 0, z: 6.85, radius: 0.43 }, { x: 0.56, y: 0, z: 6.85, radius: 0.43 }],
    wheels: [
      { name: 'nose', x: 0, y: -2.0, z: -4.6, radius: 0.28, travel: 0.32, steer: 40 * D, brake: 0 },
      { name: 'left', x: -1.5, y: -2.0, z: 1.0, radius: 0.4, travel: 0.34, steer: 0, brake: 1 },
      { name: 'right', x: 1.5, y: -2.0, z: 1.0, radius: 0.4, travel: 0.34, steer: 0, brake: 1 },
    ],
    gearType: 'tricycle',
    geometry: {
      wing: { rootLE: -2.4, rootChord: 7.6, tipLE: 3.6, tipChord: 0.9, rootY: -0.1, tipY: -0.1, incidence: 0 },
      canard: { span: 4.9, rootLE: -4.5, rootChord: 1.75, tipLE: -3.2, tipChord: 0.6, y: 0.45 },
      fin: { baseLE: 2.4, baseChord: 3.9, tipLE: 5.4, tipChord: 1.3, baseY: 0.8, tipY: 3.4 },
      flaps: null, elevons: { from: 1.2, to: 5.2, chord: 0.95 },
    },
    vs: 60, vs0: 60, vr: 76, vapp: 82, vne: 410, vfe: 400, vle: 150, cruiseSpeed: 210, maxLevelSpeed: 395, maxMach: 1.8,
    ceiling: 16000, maxG: 9, minG: -3.5, taxiSpeed: 10, bestGlideSpeed: 110,
    retractable: true, hasAfterburner: true, hasAirbrake: true,
    engine: { type: 'jet', count: 2, dryThrust: 100000, abThrust: 150000, idle: 0.045, spoolUp: 0.55, spoolDown: 0.7 },
  },
};
