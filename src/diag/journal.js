/* global __BUILD__ */
/**
 * Journal des incidents : erreurs récentes de cette session et de la précédente, conservées sur l'appareil.
 * Rien n'est envoyé : le joueur copie lui-même le rapport (voir DiagPanel).
 */
export const BUILD = typeof __BUILD__ === 'undefined' ? 'développement' : __BUILD__;

const KEY = 'alpineflight.journal.v1', MAX = 24, LEN = 700;

/** Texte lisible d'une valeur quelconque reçue par console.error ou une promesse rejetée. */
export function describe(x) {
  if (x instanceof Error || (x && typeof x === 'object' && 'stack' in x)) {
    const head = `${x.name || 'Error'}: ${x.message}`, stack = String(x.stack || '');
    return stack.includes(String(x.message)) ? stack : `${head}\n${stack}`;       // la pile de Safari ne répète pas le message
  }
  if (typeof x === 'string') return x;
  try { return JSON.stringify(x) ?? String(x); } catch { return String(x); }
}

export class Journal {
  constructor(storage = safeStorage(), now = () => Date.now()) {
    this.storage = storage; this.now = now; this.items = []; this.phase = 'chargement'; this.closed = false;
    const last = this.#read();
    this.previous = Array.isArray(last.items) ? last.items.filter((i) => i && typeof i.text === 'string').slice(-MAX) : [];
    // Page tuée au premier plan (mémoire, plantage) : aucune fermeture n'a été enregistrée.
    this.unexpected = last.closed === false ? { phase: String(last.phase || '?'), t: +last.t || 0, build: String(last.build || '?') } : null;
    this.save();
  }
  add(kind, ...parts) {
    const text = parts.map(describe).join(' ').slice(0, LEN), last = this.items[this.items.length - 1];
    if (last && last.kind === kind && last.text === text) { last.n++; last.t = this.now(); } else this.items.push({ t: this.now(), kind, text, n: 1 });
    if (this.items.length > MAX) this.items.splice(0, this.items.length - MAX);
    if (!last || last.n < 4) this.save();          // une erreur répétée à chaque image n'écrit pas sans cesse
  }
  mark(phase, closed = false) { this.phase = phase; this.closed = closed; this.save(); }
  save() { try { this.storage?.setItem(KEY, JSON.stringify({ build: BUILD, t: this.now(), phase: this.phase, closed: this.closed, items: this.items })); } catch { /* stockage plein ou interdit */ } }
  #read() { try { return JSON.parse(this.storage?.getItem(KEY) || '{}') || {}; } catch { return {}; } }
}
function safeStorage() { try { return globalThis.localStorage || null; } catch { return null; } }

const hour = (t) => { const d = new Date(t); return Number.isFinite(+d) ? d.toTimeString().slice(0, 8) : '?'; };
const entry = (i) => `${hour(i.t)} [${i.kind}]${i.n > 1 ? ` ×${i.n}` : ''} ${i.text}`;

/** Rapport en texte brut. sections : [[titre, [[nom, valeur]…]]…] */
export function formatReport(sections, journal) {
  const out = [`Alpine Flight 3D — diagnostic (version ${BUILD})`];
  for (const [title, rows] of sections) {
    out.push('', `# ${title}`);
    for (const [k, v] of rows) if (v !== null && v !== undefined && v !== '') out.push(`${k} : ${v}`);
  }
  out.push('', `# Incidents de cette session (${journal.items.length})`, ...(journal.items.length ? journal.items.map(entry) : ['aucun']));
  if (journal.unexpected) out.push('', `Session précédente interrompue sans fermeture normale (${journal.unexpected.phase}, ${hour(journal.unexpected.t)}, version ${journal.unexpected.build})`);
  if (journal.previous.length) out.push('', `# Incidents de la session précédente (${journal.previous.length})`, ...journal.previous.map(entry));
  return out.join('\n');
}
