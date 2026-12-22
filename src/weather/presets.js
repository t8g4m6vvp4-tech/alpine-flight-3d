/** Préréglages exposés au menu. */
export const WEATHERS = [
  { id: 'clear', label: 'Beau temps', description: 'Ciel bleu, petits cumulus et brise légère', icon: '☀️' },
  { id: 'cloudy', label: 'Nuageux', description: 'Grands cumulus à traverser, vent modéré', icon: '⛅' },
  { id: 'rain', label: 'Pluie', description: 'Plafond bas, piste mouillée, neige en altitude', icon: '🌧️' },
  { id: 'fog', label: 'Brouillard', description: 'Mer de nuages dans les vallées, sommets au soleil', icon: '🌫️' },
  { id: 'storm', label: 'Orage', description: 'Cumulonimbus, éclairs et fortes turbulences', icon: '⛈️' },
];

/**
 * Paramètres physiques interpolés d'un temps à l'autre.
 * base/top (m), cover, soft, type, tower, sigma : voir CloudField. rain 0..1 (intensité des averses),
 * showers 0..1 (localisation), fog : densité de brume (1/m) sous la couche, fogHigh : au-dessus.
 * wind (m/s à ~600 m sol), dir (provenance, deg), gust 0..1 (rafales), thermal (m/s), freeze : isotherme 0 °C (m),
 * flashes : éclairs par minute, cirrus 0..1.
 */
export const PARAMS = {
  clear:  { base: 2700, top: 3650, cover: 0.24, soft: 0.26, type: 0,    tower: 0,   sigma: 0.016, rain: 0,    showers: 0,   fog: 2.4e-5, fogHigh: 1.9e-5, wind: 4,  dir: 250, gust: 0.1,  thermal: 1.8, freeze: 3400, flashes: 0, cirrus: 0.55 },
  cloudy: { base: 2100, top: 3700, cover: 0.58, soft: 0.34, type: 0.12, tower: 0,   sigma: 0.017, rain: 0,    showers: 0,   fog: 3.4e-5, fogHigh: 2.4e-5, wind: 9,  dir: 265, gust: 0.32, thermal: 1.2, freeze: 2700, flashes: 0, cirrus: 0.35 },
  rain:   { base: 1750, top: 3500, cover: 1.12, soft: 0.42, type: 0.8,  tower: 0,   sigma: 0.015, rain: 0.7,  showers: 0.3, fog: 1.3e-4, fogHigh: 3.0e-5, wind: 11, dir: 285, gust: 0.45, thermal: 0,   freeze: 2050, flashes: 0, cirrus: 0.2 },
  fog:    { base: 640,  top: 1250, cover: 1.25, soft: 0.35, type: 1,    tower: 0,   sigma: 0.010, rain: 0,    showers: 0,   fog: 1.6e-3, fogHigh: 1.5e-3, wind: 2,  dir: 230, gust: 0.04, thermal: 0,   freeze: 3100, flashes: 0, cirrus: 0.5 },
  storm:  { base: 1600, top: 7200, cover: 1.08, soft: 0.42, type: 0.3,  tower: 1,   sigma: 0.017, rain: 1,    showers: 0.8, fog: 1.0e-4, fogHigh: 2.4e-5, wind: 17, dir: 240, gust: 0.95, thermal: 0,   freeze: 2750, flashes: 8, cirrus: 0.1 },
};
