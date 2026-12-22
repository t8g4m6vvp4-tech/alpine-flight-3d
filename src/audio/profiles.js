/**
 * Caractère sonore de chaque avion. Les régimes sont en tr/min pour rpm = 1.
 * `level` calibre la sonie entre avions ; `ref` : distance (m) où le niveau vaut 1 en vue extérieure.
 */
export const PROFILES = {
  trainer: {
    kind: 'piston', cyl: 4, blades: 2, maxRpm: 2700, level: 0.8, ref: 15,
    layers: [850, 1550, 2600], cycles: 44, irregular: [1.5, 1, 0.7], rasp: [0.35, 0.3, 0.32],
    pipes: [0.0062, 0.0079], tone: [['pk', 200, 0.9, 3], ['pk', 480, 0.9, 7], ['pk', 1050, 1, 5], ['lp', 3400, 0.6]],
    exhaust: 1.05, prop: 0.58, propHard: 0.45, mech: 0.10,
    cabin: { cut: 850, boom: 118, boomDb: 5, gain: 0.95, mech: 3.4, hiss: 0.02, wind: 0.8 },
    stallHorn: 'horn',
  },
  aero: {
    kind: 'piston', cyl: 6, blades: 3, maxRpm: 2700, level: 1, ref: 17,
    layers: [900, 1650, 2600], cycles: 44, irregular: [1.8, 1.25, 0.95], rasp: [0.6, 0.75, 0.95],
    pipes: [0.0036, 0.0049], tone: [['pk', 150, 0.9, 3], ['pk', 480, 0.9, 7], ['pk', 1350, 1, 7], ['lp', 5200, 0.6]],
    exhaust: 1.25, prop: 0.55, propHard: 1.25, mech: 0.10,
    cabin: { cut: 1300, boom: 135, boomDb: 4, gain: 1, mech: 3, hiss: 0.03, wind: 1 },
    stallHorn: 'hornHigh',
  },
  fighter: {
    kind: 'jet', level: 1.1, ref: 34,
    partials: [[2480, 1], [2610, 0.55], [3720, 0.6], [4980, 0.34], [1240, 0.32], [6900, 0.2]], shaft: 236,
    cabin: { cut: 620, boom: 95, boomDb: 5, gain: 0.62, mech: 1, hiss: 0.2, wind: 0.75 },
    stallHorn: 'aoa',
  },
};
