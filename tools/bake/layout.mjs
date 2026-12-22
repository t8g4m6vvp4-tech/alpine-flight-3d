/** Géographie dessinée à la main (km → m) : grandes vallées, massifs, lacs, canyons, sites souhaités. */
export const SIZE = 40960, RES = 2048, CELL = SIZE / RES, HALF = SIZE / 2;
export const OUT_SIZE = SIZE * 4, OUT_RES = 1024, OUT_CELL = OUT_SIZE / OUT_RES, OUT_HALF = OUT_SIZE / 2;
const km = (P) => P.map(([x, z, ...r]) => [x * 1000, z * 1000, ...r]);
const vk = (P) => P.map(([x, z, y, w]) => [x * 1000, z * 1000, y, w * 1000]);

/** Vallées glaciaires principales, aval → amont : [x, z, altitude du fond, demi-largeur du plat]. */
export const VALLEYS = [
  { id: 'arvane', pts: vk([[-82, 26, 210, 3], [-60, 14, 285, 2.4], [-42, 17, 335, 1.9], [-30, 11.5, 370, 1.6], [-20.6, 8.6, 398, 1.25], [-16, 7.0, 408, 1.15], [-11, 5.6, 418, 1.3], [-5, 5.0, 430, 1.45], [0.5, 4.6, 445, 1.3], [4.5, 3.4, 465, 1.05], [8.5, 3.6, 500, 0.85], [12.3, 1.2, 560, 0.7], [14.6, -3.5, 680, 0.68], [13.2, -8.5, 830, 0.62], [14.8, -13, 1000, 0.45], [12.5, -17, 1180, 0.35], [13.5, -21, 1330, 0.3], [18, -28, 1650, 0.2]]) },
  { id: 'lac', pts: vk([[-9.4, -5.4, 645, 0.7], [-11.5, -7.8, 646, 0.8], [-14, -10.6, 647, 0.85], [-17.2, -12.6, 652, 0.75], [-19.2, -15.6, 676, 0.55], [-21, -20, 800, 0.35], [-27, -27, 1050, 0.25]]) },
  { id: 'dorane', pts: vk([[8.5, 3.9, 503, 0.6], [10.9, 7.0, 588, 0.62], [10.8, 8.35, 670, 0.5], [10.0, 11.4, 672, 0.6], [10.3, 12.5, 680, 0.6], [12.2, 15.2, 780, 0.6], [12.4, 21, 960, 0.5], [17, 29, 1300, 0.25]]) },
  { id: 'veronne', pts: vk([[-13, 6.4, 415, 0.55], [-12.2, 10.6, 545, 0.5], [-15.4, 14.6, 740, 0.45], [-14.4, 21, 960, 0.4], [-19, 29, 1350, 0.25]]) },
  { id: 'glace', pts: vk([[4.6, 2.9, 480, 0.32], [5.6, 0.2, 760, 0.3], [4.3, -2.6, 1060, 0.28], [5.4, -5.2, 1420, 0.24]]) },
  { id: 'nant', pts: vk([[-14.2, -11, 640, 0.3], [-10.6, -13.6, 830, 0.33], [-7.9, -14.3, 1080, 0.34], [-6.2, -14.6, 1086, 0.46], [-4.2, -15.4, 1092, 0.42], [-2.4, -16.2, 1130, 0.32], [1.4, -15.2, 1480, 0.22]]) },
];
/** Massifs : [x km, z km, altitude sommitale visée, rayon km]. */
export const MASSIFS = [
  [1.6, -7.2, 5000, 4.4], [8.6, -9.6, 4300, 4.2], [7.2, -16.8, 3750, 4.5], [18.6, -9.5, 3300, 4.5], [18.2, 6.4, 4050, 4.6], [17.5, 15.5, 3100, 4.5],
  [5.4, 15.2, 2650, 4.5], [-6.8, 13.6, 2850, 4.6], [-19, 12.6, 2650, 4], [-9, 19, 2700, 4], [-15.6, -2.2, 2550, 4.8], [-5.2, -9.4, 3150, 4.4], [-13, -18, 2900, 5], [-3, -20, 3100, 4.5],
  [-1.4, -1.2, 2300, 3.6], [9.8, -3.2, 3300, 3.6],
  [-34, -10, 2500, 9], [-30, 24, 2400, 9], [0, 34, 3000, 10], [28, 26, 3300, 10], [36, 0, 3600, 11], [30, -24, 3800, 11], [4, -36, 3400, 11], [-30, -34, 2900, 10], [-58, -4, 1700, 14], [-52, 36, 1700, 13], [58, 20, 3000, 15], [60, -26, 3100, 15], [10, 62, 2300, 16], [8, -64, 2400, 16], [-60, -48, 1800, 16], [62, 62, 2200, 16], [-56, 66, 1300, 14], [58, -66, 2400, 15],
];
/** Plateaux calcaires entaillés par les canyons : [x, z, altitude, rayon] km. */
export const PLATEAUX = [[0.6, 11.2, 1230, 3.9], [-7.6, -0.6, 930, 2.7], [18.4, -3.4, 1420, 3.0]];
/** Canyons, amont → aval : [x, z, y du fond]. */
export const CANYONS = [
  { id: 'ourse', name: "Grand canyon de l'Ourse", width: 190, river: true, pts: vk([[1.7, 15.6, 930, 0], [0.6, 14.7, 905, 0], [1.5, 13.7, 875, 0], [0.2, 12.9, 850, 0], [-0.9, 12.0, 825, 0], [0.3, 11.2, 795, 0], [1.6, 10.7, 760, 0], [1.3, 9.6, 725, 0], [-0.1, 9.3, 690, 0], [-0.9, 8.5, 640, 0], [0.1, 7.7, 580, 0], [0.5, 6.9, 520, 0], [0.2, 5.9, 470, 0], [-0.1, 5.1, 446, 0]]).map((p) => p.slice(0, 3)) },
  { id: 'sereine', name: 'Gorges de la Sereine', width: 170, river: true, pts: vk([[-9.0, -4.7, 637, 0], [-8.1, -3.9, 632, 0], [-8.5, -3.0, 624, 0], [-7.5, -2.3, 612, 0], [-6.7, -1.6, 598, 0], [-7.4, -0.7, 580, 0], [-8.5, -0.2, 560, 0], [-8.2, 0.8, 535, 0], [-7.0, 1.2, 508, 0], [-6.8, 2.2, 474, 0], [-7.4, 3.0, 445, 0], [-7.6, 3.7, 436, 0], [-7.8, 4.3, 426, 0]]).map((p) => p.slice(0, 3)) },
  { id: 'aigle', name: "Couloir de l'Aigle", width: 150, river: true, pts: vk([[19.6, -4.25, 1112, 0], [19.2, -4.0, 1095, 0], [18.8, -3.1, 1055, 0], [17.9, -2.7, 1010, 0], [17.4, -3.5, 960, 0], [16.6, -3.9, 895, 0], [16.1, -3.1, 825, 0], [15.4, -2.9, 740, 0], [14.9, -3.2, 690, 0]]).map((p) => p.slice(0, 3)) },
];
/** Lacs : axe [x, z, demi-largeur] km, niveau en m (null : posé sur le relief local). */
export const LAKES = [
  { id: 'lac-long', name: 'Lac de Montsereine', level: 640, bridge: 1750, bridgeName: 'Grand pont de Montsereine', axis: km([[-9.6, -5.6, 480], [-10.7, -6.9, 700], [-12.2, -8.4, 640], [-13.4, -10.0, 820], [-15.0, -11.3, 690], [-16.6, -12.2, 540], [-17.5, -13.0, 300]]) },
  { id: 'lac-dorane', name: 'Lac de Tréveil', level: 678, bridge: 1300, bridgeName: 'Pont suspendu de Tréveil', axis: km([[10.75, 8.7, 250], [10.3, 9.8, 430], [10.0, 11.0, 480], [10.25, 12.1, 300]]) },
  { id: 'lac-nant', name: 'Lac des Nants', level: 1092, axis: km([[-7.5, -14.35, 180], [-6.6, -14.5, 380], [-5.5, -14.75, 400], [-4.5, -15.25, 230]]) },
];
/** Petits lacs d'altitude : recherche automatique du meilleur replat autour du point. */
export const TARNS = [
  { id: 'lac-bleu', name: 'Lac Bleu', x: 14500, z: 7600, r: 170, min: 1700, max: 2500 },
  { id: 'lac-noir', name: 'Lac Noir', x: -4200, z: 15200, r: 150, min: 1500, max: 2300 },
  { id: 'lac-gele', name: 'Lac Gelé', x: 9000, z: -13200, r: 160, min: 2000, max: 2900 },
];

/** Aérodromes : zone de recherche, longueur, largeur, revêtement. */
export const AIRPORTS = [
  { id: 'valmont', name: 'Valmont-Arvane International', icao: 'LFVA', type: 'airport', x: -4800, z: 5050, r: 900, length: 2800, width: 45, surface: 'asphalt', hdg: [82, 100], elev: [400, 460], left: 130, right: 470, apron: { off: 250, w: 230, d: 620 }, level: true },
  { id: 'saint-orsin', name: 'Saint-Orsin', icao: 'LFSO', type: 'airfield', x: 13800, z: -8200, r: 3200, length: 1200, width: 30, surface: 'asphalt', hdg: [0, 180], elev: [600, 1000], left: 115, right: 210, apron: { off: 95, w: 70, d: 160 } },
  { id: 'treveil', name: 'Tréveil-Dorane', icao: 'LFTD', type: 'airfield', x: 11600, z: 15300, r: 1500, length: 900, width: 23, surface: 'asphalt', hdg: [0, 180], elev: [650, 900], left: 115, right: 200, apron: { off: 85, w: 60, d: 130 } },
  { id: 'veronne', name: 'Val Véronne', icao: 'LFVV', type: 'airfield', x: -12700, z: 9800, r: 1700, length: 800, width: 40, surface: 'grass', hdg: [0, 180], elev: [400, 650], left: 120, right: 205, apron: { off: 95, w: 60, d: 110 } },
  { id: 'montsereine', name: 'Montsereine-le-Lac', icao: 'LFMS', type: 'airfield', x: -19000, z: -15000, r: 1500, length: 760, width: 40, surface: 'grass', hdg: [100, 200], elev: [640, 800], left: 120, right: 205, apron: { off: 95, w: 60, d: 110 } },
  { id: 'ourse', name: "Plateau de l'Ourse", icao: 'LFPO', type: 'airfield', x: 1500, z: 11500, r: 3300, length: 680, width: 36, surface: 'grass', hdg: [0, 180], elev: [900, 1500], left: 115, right: 200, grade: 0.04, apron: { off: 90, w: 55, d: 100 } },
];
export const ALTIPORT = { id: 'aiguilles', name: 'Altiport des Aiguilles', icao: 'LFLG', type: 'altiport', length: 450, width: 25, surface: 'asphalt', elev: [1820, 2160], left: 105, right: 165, apron: { off: 62, w: 50, d: 80, along: 170 } };

export const TOWNS = [
  { id: 'valmont-ville', name: 'Valmont', type: 'city', x: 3400, z: 3000, r: 700, radius: 1150, population: 64000 },
  { id: 'montsereine-bains', name: 'Montsereine-les-Bains', type: 'town', x: -9100, z: -6500, r: 1500, radius: 480, population: 8600 },
  { id: 'saint-orsin-ville', name: 'Saint-Orsin', type: 'town', x: 14300, z: -3900, r: 1300, radius: 430, population: 6100 },
  { id: 'rochefort', name: 'Rochefort-en-Arvane', type: 'town', x: -16000, z: 6900, r: 1300, radius: 450, population: 7400 },
  { id: 'treveil-ville', name: 'Tréveil', type: 'town', x: 10500, z: 13100, r: 900, radius: 360, population: 4300 },
];
export const VILLAGES = ['Les Houchères', 'Argençon', 'Praz-Nant', 'La Clusette', "Bourg-d'Ourse", 'Villard-Rion', 'Le Bessey', 'Champfleuri', 'Notre-Dame-du-Glacier', 'Les Contaminières', 'Pralognard', 'Vaujourd', 'La Giétraz', 'Montroc-le-Haut', 'Séez-les-Praz', 'Le Reposoir-Blanc', 'Entremonts', 'Le Tour-Noir', 'Saint-Véran-la-Combe', 'Les Allamandes'];
export const PEAKS = ['Aiguille Blanche de Valmont', 'Grand Pic de la Sereine', 'Dent du Nant', 'La Grande Rousse', 'Pointe des Aiguilles', 'Mont Orsin', 'Aiguille du Tour-Noir', 'Le Grand Bec', 'Pic de la Dorane', 'Dôme des Neiges', 'Tête de l’Ourse', 'Roc des Aigles', 'Les Trois Évêques', 'Pointe de Tréveil', 'Mont Véronne', 'Dent de Rochefort', 'Pic Gelé', 'La Meijère', 'Aiguille des Houchères', 'Rocher de Praz-Nant', 'Le Buet d’Arvane', 'Crête des Chamois', 'Pointe Percée du Lac', 'Mont Clusaz-Noir'];
export const RIVER_NAMES = { edge: "L'Arvane", others: ['La Sereine', 'La Dorane', 'La Véronne', "Torrent de l'Ourse", 'Nant de la Glace', "Torrent de l'Aigle", 'Nant Blanc', 'La Giétraz', 'Le Bonnant', 'La Valloire', 'Torrent des Aiguilles', 'Le Flon', 'La Neuvache', 'Nant Noir', 'Le Giffre-Vert', 'La Clarée-Haute', 'Torrent du Bessey', 'La Diosaz-Froide', 'Le Foron', 'Nant du Villard'] };
/** Apports venus de l'amont hors carte : [x, z, km²]. */
export const INFLOWS = [[13450, -20000, 90], [12420, 20000, 70], [-14450, 20000, 70], [-20050, -17800, 60], [1660, 15350, 26], [19350, -4080, 18]];
