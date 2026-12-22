/**
 * Catalogue des missions (données). `mode` choisit la règle du jeu (modes/), `setup(world, aircraft)` fournit tracé et départ.
 *
 * ÉTALONNAGE DES MÉDAILLES (rejoué par test/missions.play.test.mjs)
 *  - Temps : T = chronomètre du pilote de tracé (test/missions.helpers.mjs) sur le vrai relief et le vrai modèle de vol.
 *    Il suit la ligne au milieu des portes et ralentit avant les virages : un bon joueur coupe et freine moins.
 *    Hélices et chasseur, course large : or ≈ 0,95 T, argent ≈ 1,1 T, bronze ≈ 1,4 T. Mistral, presque toujours à fond :
 *    or ≈ 1,02 T, argent ≈ 1,1 T, bronze ≈ 1,3 T.
 *  - Score : S = note du pilote automatique (atterrissage, plané, vol rasant) ou programme volé par un pilote
 *    de voltige scripté. Or ≈ 0,9 S, argent ≈ 0,75 S, bronze ≈ 0,5 S, arrondis.
 */
import { COURSES, circuit, finalApproach } from './courses.js';

export const CATEGORIES = [
  { id: 'ecole', label: 'École de pilotage' },
  { id: 'course', label: 'Courses en montagne' },
  { id: 'anneaux', label: 'Courses d’anneaux' },
  { id: 'rase', label: 'Vol rasant' },
  { id: 'atterrissage', label: 'Atterrissages de précision' },
  { id: 'voltige', label: 'Voltige' },
  { id: 'panne', label: 'Moteur coupé' },
];

const runway = (airportId, reverse = false) => ({ type: 'runway', airportId, reverse });
const course = (id) => (w) => { const c = COURSES[id](w); return { course: c, start: c.start }; };
/** Finale : distance et vitesse de départ adaptées à l'avion. */
const finale = (airport, o) => (w, spec) => {
  const jet = spec.id === 'fighter', a = finalApproach(w, airport, { ...o, dist: o.dist * (jet ? 1.7 : 1), speed: spec.vapp * 1.25 });
  return { landing: a, start: a.start };
};
/**
 * Panne : départ en vol à `dist` m du seuil. L'altitude est déduite de la finesse réelle de l'avion (mesurée par les
 * essais en vol, hélice calée : 8,5 et 7,6) dont on ne demande que la fraction `effort`, plus 60 m pour la prise de décision.
 */
const FINESSE = { trainer: 8.5, aero: 7.6 };
const panne = (airport, o) => (w, spec) => {
  const a = finalApproach(w, airport, { ...o, speed: spec.bestGlideSpeed * 1.25 }), t = a.touch;
  a.start.y = t.y + Math.hypot(a.start.x - t.x, a.start.z - t.z) / (FINESSE[spec.id] * o.effort) + 60;
  Object.assign(a.start, { pitch: 0, throttle: 0.6, flaps: 0, gearDown: !spec.retractable });
  a.guides = a.guides.slice(-2);
  return { landing: a, start: a.start };
};

export const MISSIONS = [
  // ---- école ----
  {
    id: 'ecole-decollage', category: 'ecole', mode: 'takeoff', icon: '🛫', title: 'Premier décollage',
    description: 'Gaz, axe, rotation, montée : un moniteur vous accompagne pas à pas depuis la grande piste de Valmont.',
    aircraft: ['trainer'], difficulty: 1, unit: 'score', medals: { gold: 850, silver: 650, bronze: 400 },
    weather: 'clear', time: 9, setup: (w) => ({ start: runway('valmont'), circuit: circuit(w, 'valmont', {}) }),
  },
  {
    id: 'ecole-circuit', category: 'ecole', mode: 'circuit', icon: '🔁', title: 'Tour de piste',
    description: 'Le grand classique du pilote : décoller, contourner le terrain par la gauche, puis revenir se poser.',
    aircraft: ['trainer'], difficulty: 1, unit: 'score', medals: { gold: 850, silver: 700, bronze: 450 },
    weather: 'clear', time: 10, setup: (w) => ({ start: runway('valmont'), circuit: circuit(w, 'valmont', {}) }),
  },
  // ---- courses en montagne ----
  {
    id: 'course-viaducs', category: 'course', mode: 'race', icon: '🌉', title: 'Sous les viaducs',
    description: 'Descendez les gorges de la Sereine depuis le lac et passez sous le grand pont suspendu, puis sous le viaduc des Gorges.',
    aircraft: ['trainer'], difficulty: 1, unit: 'time', medals: { gold: 240, silver: 260, bronze: 305 },
    weather: 'clear', time: 10.5, setup: course('viaducs'),
  },
  {
    id: 'course-canyon', category: 'course', mode: 'race', icon: '🏜️', title: 'Grand canyon de l’Ourse',
    description: 'Dix-sept kilomètres de virages entre deux parois de trois cents mètres. Gardez de la vitesse, mais pas trop.',
    aircraft: ['aero'], difficulty: 2, unit: 'time', medals: { gold: 194, silver: 225, bronze: 285 },
    weather: 'clear', time: 16.5, setup: course('canyon'),
  },
  {
    id: 'course-massif', category: 'course', mode: 'race', icon: '🏔️', title: 'Le tour de l’Aiguille Blanche',
    description: 'Vallées, cols et glaciers : le tour complet du plus haut massif de la région, au ras des crêtes et à pleine vitesse.',
    aircraft: ['fighter'], difficulty: 3, unit: 'time', medals: { gold: 228, silver: 265, bronze: 360 },
    weather: 'clear', time: 11, setup: course('massif'),
  },
  // ---- anneaux ----
  {
    id: 'anneaux-lac', category: 'anneaux', mode: 'race', icon: '⭕', title: 'Les anneaux du lac',
    description: 'De larges anneaux posés au-dessus du lac de Montsereine : la meilleure façon d’apprendre à viser et à anticiper.',
    aircraft: ['trainer'], difficulty: 1, unit: 'time', medals: { gold: 137, silver: 148, bronze: 175 },
    weather: 'clear', time: 18.2, setup: course('lac'),
  },
  {
    id: 'anneaux-slalom', category: 'anneaux', mode: 'race', icon: '🎢', title: 'Montagnes russes',
    description: 'Un slalom en trois dimensions au-dessus du lac de Tréveil, pour un avion qui aime qu’on le bouscule.',
    aircraft: ['aero'], difficulty: 2, unit: 'time', medals: { gold: 92, silver: 107, bronze: 138 },
    weather: 'clear', time: 9.5, setup: course('slalom'),
  },
  {
    id: 'anneaux-foudre', category: 'anneaux', mode: 'race', icon: '⚡', title: 'Foudre bleue',
    description: 'Soixante kilomètres d’anneaux en chasseur : le lac, la plaine, une montée vers les plateaux, puis le grand plongeon.',
    aircraft: ['fighter'], difficulty: 3, unit: 'time', medals: { gold: 220, silver: 254, bronze: 330 },
    weather: 'clear', time: 15, setup: course('foudre'),
  },
  // ---- vol rasant ----
  {
    id: 'rase-arvane', category: 'rase', mode: 'low', icon: '🌾', title: 'Au ras de l’Arvane',
    description: 'Suivez la rivière sous 80 mètres. Plus vous volez bas, plus les points s’accumulent.',
    aircraft: ['trainer', 'aero'], difficulty: 2, unit: 'score', medals: { gold: 740, silver: 610, bronze: 400 },
    weather: 'clear', time: 7.6, full: 20, limit: 80, corridor: 260, setup: course('arvane'),
  },
  {
    id: 'rase-vallee', category: 'rase', mode: 'low', icon: '📡', title: 'Sous les radars',
    description: 'En chasseur, descendez la haute vallée sans jamais dépasser 160 mètres au-dessus du sol. Au-delà, vous êtes repéré.',
    aircraft: ['fighter'], difficulty: 3, unit: 'score', medals: { gold: 780, silver: 640, bronze: 420 },
    weather: 'cloudy', time: 19, full: 40, limit: 160, corridor: 600, setup: course('vallee'),
  },
  // ---- atterrissages ----
  {
    id: 'atterrissage-valmont', category: 'atterrissage', mode: 'landing', icon: '🛬', title: 'Finale à Valmont',
    description: 'Une longue piste, un temps calme : posez les roues sur la cible, dans l’axe et en douceur.',
    aircraft: ['trainer', 'aero', 'fighter'], difficulty: 1, unit: 'score', medals: { gold: 850, silver: 700, bronze: 480 },
    weather: 'clear', time: 9.5, setup: finale('valmont', { dist: 2800, offset: 160, glide: 3.6 }),
  },
  {
    id: 'atterrissage-ourse', category: 'atterrissage', mode: 'landing', icon: '🌿', title: 'L’herbe du plateau',
    description: 'Le terrain de l’Ourse : 680 mètres d’herbe au bord du vide. L’approche arrive décalée, à vous de vous aligner.',
    aircraft: ['trainer', 'aero'], difficulty: 2, unit: 'score', medals: { gold: 820, silver: 680, bronze: 450 },
    weather: 'cloudy', time: 17.5, setup: finale('ourse', { dist: 2600, offset: -260, glide: 4.6 }),
  },
  {
    id: 'atterrissage-altiport', category: 'atterrissage', mode: 'landing', icon: '🗻', title: 'Altiport des Aiguilles',
    description: 'Quatre cent cinquante mètres de bitume à 12 % de pente, à 1 870 mètres d’altitude. Aucune remise de gaz possible.',
    aircraft: ['trainer', 'aero'], difficulty: 3, unit: 'score', medals: { gold: 760, silver: 620, bronze: 400 },
    weather: 'clear', time: 8.5, setup: finale('aiguilles', { dist: 2400, offset: 120, glide: 4 }),
  },
  // ---- voltige ----
  {
    id: 'voltige-programme', category: 'voltige', mode: 'aerobatics', icon: '🌀', title: 'Programme imposé',
    description: 'Tonneau, looping, Immelmann, retournement et double tonneau : enchaînez les cinq figures en deux minutes et demie.',
    aircraft: ['aero', 'fighter'], difficulty: 2, unit: 'score', medals: { gold: 1200, silver: 1000, bronze: 650 },
    weather: 'clear', time: 16, duration: 150, floor: 150,
    program: ['roll', 'loop', 'immelmann', 'splitS', 'roll'],
    setup: () => ({ start: { type: 'air', x: -1500, y: 1650, z: 4700, heading: 262, throttle: 0.9, gearDown: false }, center: { x: -4700, y: 1400, z: 5000 } }),
  },
  {
    id: 'voltige-gala', category: 'voltige', mode: 'aerobatics', icon: '🎇', title: 'Gala au-dessus du lac',
    description: 'Trois minutes de démonstration libre. Variez les figures et enchaînez-les sans pause pour faire grimper le multiplicateur.',
    aircraft: ['aero', 'fighter'], difficulty: 3, unit: 'score', medals: { gold: 1500, silver: 1100, bronze: 650 },
    weather: 'clear', time: 18.6, duration: 180, floor: 120,
    setup: () => ({ start: { type: 'air', x: -15600, y: 1700, z: -11900, heading: 130, throttle: 0.9, gearDown: false }, center: { x: -13200, y: 1500, z: -9400 } }),
  },
  // ---- moteur coupé ----
  {
    id: 'panne-veronne', category: 'panne', mode: 'landing', engineOut: true, icon: '🪂', title: 'Silence au-dessus de Véronne',
    description: 'Le moteur s’arrête, la piste en herbe de Val Véronne est devant vous. Gérez votre vitesse, vous n’aurez qu’un essai.',
    aircraft: ['trainer', 'aero'], difficulty: 2, unit: 'score', medals: { gold: 780, silver: 620, bronze: 380 },
    weather: 'clear', time: 13, setup: panne('veronne', { dist: 4200, offset: 500, glide: 5, effort: 0.7 }),
  },
  {
    id: 'panne-orsin', category: 'panne', mode: 'landing', engineOut: true, icon: '❄️', title: 'Plané depuis les glaciers',
    description: 'Panne loin de tout : plus de huit kilomètres à planer le long de la haute vallée jusqu’à Saint-Orsin. Chaque mètre compte.',
    aircraft: ['trainer', 'aero'], difficulty: 3, unit: 'score', medals: { gold: 740, silver: 580, bronze: 360 },
    weather: 'clear', time: 17, setup: panne('saint-orsin', { dist: 8000, offset: -900, glide: 5, effort: 0.76 }),
  },
];
