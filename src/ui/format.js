/** Mise en forme française des valeurs affichées (pur, testé). */
const NB = '\u202f';                                // espace fine insécable
const pad = (n) => String(n).padStart(2, '0');

export const int = (v) => {
  const n = Math.round(Math.abs(v)), s = String(n).replace(/\B(?=(\d{3})+$)/g, NB);
  return v < 0 && n ? `−${s}` : s;
};
export const dec = (v, d = 1) => (v < 0 && Math.abs(v) >= 0.5 * 10 ** -d ? '−' : '') + Math.abs(v).toFixed(d).replace('.', ',');
export const signed = (v, d = 1) => (v >= 0.5 * 10 ** -d ? '+' : '') + dec(v, d);
export const heading = (h) => String(Math.round(((h % 360) + 360) % 360) % 360).padStart(3, '0');
export const distance = (m) => (m < 995 ? `${int(Math.round(m / 10) * 10)}${NB}m` : `${dec(m / 1000, m < 99500 ? 1 : 0)}${NB}km`);
/** 9.5 → « 09:30 » */
export const clock = (h) => { const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
/** Durée : 83.42 → « 1:23,4 » */
export const duration = (s, digits = 1) => {
  const k = 10 ** digits, t = Math.max(0, Math.floor(s * k + 1e-6)), sec = Math.floor(t / k);
  const main = sec >= 3600 ? `${Math.floor(sec / 3600)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}` : `${Math.floor(sec / 60)}:${pad(sec % 60)}`;
  return digits ? `${main},${String(t % k).padStart(digits, '0')}` : main;
};
/** Résultat de mission selon son unité. */
export const result = (value, unit) => {
  if (value == null || !Number.isFinite(value)) return '—';
  if (unit === 'time') return duration(value, 2);
  if (unit === 'distance') return value < 10000 ? `${int(value)}${NB}m` : distance(value);
  return `${int(value)}${NB}pts`;
};
export const date = (d) => {
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const MEDALS = { gold: 'Or', silver: 'Argent', bronze: 'Bronze' };
export const DIFFICULTY = ['', 'Facile', 'Intermédiaire', 'Difficile'];
export const SURFACES = { asphalt: 'bitume', grass: 'herbe', snow: 'neige' };
export const AIRPORT_TYPES = { airport: 'Aéroport', airfield: 'Aérodrome', altiport: 'Altiport' };

const CRASH = {
  terrain: ['Collision avec le relief', 'Garde de la marge : surveille la hauteur sol et cabre dès l’alerte « Terrain ».'],
  water: ['Amerrissage forcé', 'L’eau ne porte pas l’avion : reprends de l’altitude avant de survoler un lac.'],
  tree: ['Collision avec la forêt', 'Les arbres dépassent souvent de vingt mètres : passe un peu plus haut.'],
  hardLanding: ['Atterrissage trop dur', 'Vise moins de 3 m/s de descente au toucher : réduis les gaz, puis arrondis doucement.'],
  bridge: ['Collision avec un pont', 'Aligne-toi de loin et vise le milieu de l’arche.'],
  building: ['Collision avec un bâtiment', 'Reste au-dessus des toits en approchant des villes.'],
  pylon: ['Collision avec un pylône', 'Franchis les lignes électriques au niveau des pylônes, là où tu les vois.'],
  cable: ['Collision avec un câble', 'Repère les pylônes : les câbles pendent entre eux.'],
};
CRASH.pole = CRASH.pylon; CRASH.house = CRASH.church = CRASH.hangar = CRASH.tower = CRASH.building;
CRASH.deck = CRASH.pier = CRASH.viaduct = CRASH.bridge; CRASH.wire = CRASH.cable;
/** Cause d'accident → { title, advice }. */
export const crashText = (reason) => {
  const [title, advice] = CRASH[reason] || ['Collision avec un obstacle', 'Écarte-toi des constructions et garde de la vitesse pour manœuvrer.'];
  return { title, advice };
};
