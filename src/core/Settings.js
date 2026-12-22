const KEY = 'alpineflight.settings.v1';

export const DEFAULTS = {
  // graphismes
  quality: 'high',            // eco | balanced | high | ultra
  autoQuality: true,          // vrai tant que ni le joueur ni la mesure du premier lancement n'ont fixé la qualité
  targetFps: 60,              // 30 | 60 | 120
  dynamicResolution: true,
  showFps: false,
  // pilotage
  flightMode: 'assisted',     // assisted | simulation
  sensitivity: 1.0,           // 0.4 .. 1.8
  expo: 0.2,                  // courbe progressive 0 .. 0.8
  invertPitch: false,         // false : tirer vers le bas = cabrer (manche réel)
  invertRoll: false,
  gyro: false,
  gyroSensitivity: 1.0,
  controlsOpacity: 0.55,
  controlsScale: 1.0,
  controlsLayout: null,       // positions personnalisées { id: {x,y} } en fraction d'écran
  leftHanded: false,
  haptics: true,
  autoRudder: true,
  // caméra
  cameraZoom: 1.0,
  cameraShake: 1.0,
  // interface
  hud: true,
  minimap: true,
  units: 'metric',
  flightTips: true,           // félicitations discrètes en vol libre
  // son
  volume: 0.8,
  engineVolume: 1.0,
  ambientVolume: 1.0,
  muted: false,
  // dernière partie
  lastAircraft: 'trainer',
  lastWeather: 'clear',
  lastTime: 9.5,
  dayCycle: true,
};

const CHOICES = { quality: ['eco', 'balanced', 'high', 'ultra'], targetFps: [30, 60, 120], flightMode: ['assisted', 'simulation'] };
/** Une valeur enregistrée abîmée ou d'une ancienne version ne doit pas bloquer le jeu. */
const valid = (k, v) => {
  if (CHOICES[k]) return CHOICES[k].includes(v);
  if (k === 'controlsLayout') return v === null || (typeof v === 'object' && !Array.isArray(v));
  return typeof v === typeof DEFAULTS[k] && (typeof v !== 'number' || Number.isFinite(v));
};

export class Settings {
  #data; #subs = new Map(); #t = 0;
  constructor() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* stockage indisponible */ }
    // 0.35 était l'ancienne valeur d'origine de la courbe, jugée trop molle
    if (!saved.rev && saved.expo === 0.35) delete saved.expo;
    this.#data = { ...DEFAULTS };
    for (const k in saved) if (Object.hasOwn(DEFAULTS, k) && valid(k, saved[k])) this.#data[k] = saved[k];
  }
  get(k) { return this.#data[k]; }
  /** Modifie sans enregistrer (paramètres d'URL de test). */
  override(k, v) { this.#data[k] = v; this.#fire(k, v); }
  set(k, v) {
    if (this.#data[k] === v) return;
    this.#data[k] = v;
    this.#fire(k, v);
    clearTimeout(this.#t);
    this.#t = setTimeout(() => this.save(), 250);
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ ...this.#data, rev: 2 })); } catch { /* ignoré */ } }
  resetAll() { for (const k in DEFAULTS) this.set(k, DEFAULTS[k]); }
  onChange(k, fn) {
    let s = this.#subs.get(k);
    if (!s) this.#subs.set(k, (s = new Set()));
    s.add(fn);
    return () => s.delete(fn);
  }
  #fire(k, v) { const s = this.#subs.get(k); if (s) for (const f of s) { try { f(v); } catch (e) { console.error(e); } } }
}
