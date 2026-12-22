/** Médailles et meilleurs résultats (5 par mission), conservés sur l'appareil. Toute erreur de stockage est tolérée. */
const KEY = 'alpineflight.records.v1', TOP = 5;

/** a est-il meilleur que b ? Le temps se minimise, le score se maximise. */
export const better = (unit, a, b) => (unit === 'time' ? a < b : a > b);
export function medalFor(def, value) {
  for (const m of ['gold', 'silver', 'bronze']) if (!better(def.unit, def.medals[m], value)) return m;
  return null;
}
const valid = (r) => r && Number.isFinite(r.value) && typeof r.aircraftId === 'string';

export class Records {
  constructor(storage = safeStorage()) { this.storage = storage; this.data = this._read(); }
  _read() {
    try {
      const d = JSON.parse(this.storage?.getItem(KEY) || '{}'), out = {};
      if (d && typeof d === 'object') for (const id in d) if (Array.isArray(d[id])) out[id] = d[id].filter(valid).slice(0, TOP);
      return out;
    } catch { return {}; }
  }
  _write() { try { this.storage?.setItem(KEY, JSON.stringify(this.data)); } catch { /* stockage plein ou interdit : la partie continue */ } }
  get(id) { return Object.hasOwn(this.data, id) ? this.data[id] : []; }
  /** Ajoute un résultat ; rend true s'il devient le meilleur. */
  add(def, value, aircraftId, date = new Date().toISOString()) {
    const list = [...this.get(def.id)], isRecord = !list.length || better(def.unit, value, list[0].value);
    list.push({ value, medal: medalFor(def, value), aircraftId, date });
    list.sort((a, b) => (better(def.unit, a.value, b.value) ? -1 : better(def.unit, b.value, a.value) ? 1 : 0));
    this.data[def.id] = list.slice(0, TOP);
    this._write();
    return isRecord;
  }
  clear() { this.data = {}; try { this.storage?.removeItem(KEY); } catch { /* ignoré */ } }
}
function safeStorage() { try { return globalThis.localStorage || null; } catch { return null; } }
