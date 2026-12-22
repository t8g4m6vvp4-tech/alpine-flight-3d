/** Préférences propres à l'interface (complètent core/Settings.js, dont les clés sont fixées). */
const KEY = 'alpineflight.ui.v1';
export const PREFS = {
  startKind: 'runway',        // runway | air
  airportId: '',              // '' : premier aérodrome
  placeId: '',
  missionAircraft: {},        // { missionId: aircraftId }
  tutorialSeen: false,
  flightVector: true,         // vecteur vitesse du chasseur
};
export class Prefs {
  constructor(storage = safeStorage()) {
    this.storage = storage; this.data = structuredClone(PREFS);
    try {
      const saved = JSON.parse(storage?.getItem(KEY) || '{}') || {};
      for (const k in PREFS) if (typeof saved[k] === typeof PREFS[k] && saved[k] !== null) this.data[k] = saved[k];
    } catch { /* stockage indisponible ou abîmé */ }
  }
  get(k) { return this.data[k]; }
  set(k, v) { this.data[k] = v; try { this.storage?.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignoré */ } }
  reset() { this.data = structuredClone(PREFS); try { this.storage?.removeItem(KEY); } catch { /* ignoré */ } }
}

/** Lire `localStorage` lève une exception dans une iframe en bac à sable. */
function safeStorage() { try { return globalThis.localStorage || null; } catch { return null; } }
