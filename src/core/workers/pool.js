/**
 * Travaux lourds du chargement confiés à deux ou trois workers, lancés dès le démarrage pendant que le fil principal
 * télécharge et construit le reste.
 *
 *   heavy(task, arg) → Promise ou null. null : pas de worker (node, navigateur bridé) ; l'appelant calcule lui-même.
 *   Une promesse rejetée doit être traitée de même. Un même couple (task, arg) n'est calculé qu'une fois.
 */
const jobs = new Map(), queue = [], free = [];
let started = 0, seq = 0, broken = typeof Worker === 'undefined' || typeof document === 'undefined';
const LIMIT = broken ? 0 : Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1)), PATIENCE = 20000;

function spawn() {
  const w = new Worker(new URL('./heavy.worker.js', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }) => { const j = w.job; w.job = null; clearTimeout(j?.timer); if (j) data.error ? j.no(new Error(data.error)) : j.ok(data.r); next(w); };
  w.onerror = (e) => { e.preventDefault?.(); fail(new Error('worker indisponible')); };
  started++; return w;
}
/** Un worker qui ne démarre pas : tout le monde repasse sur le fil principal. */
function fail(e) { broken = true; for (const j of jobs.values()) { clearTimeout(j.timer); j.no(e); } queue.length = 0; }
function next(w) {
  const j = queue.shift();
  if (!j) { if (jobs.size && !broken) { free.push(w); } return; }
  w.job = j; j.timer = setTimeout(() => fail(new Error('worker sans réponse')), PATIENCE); w.postMessage({ id: j.id, task: j.task, arg: j.arg });
}
export function heavy(task, arg = {}) {
  const key = `${task}${JSON.stringify(arg)}`, had = jobs.get(key); if (had) return had.promise;
  if (broken) return null;
  const j = { id: seq++, task, arg }; j.promise = new Promise((ok, no) => { j.ok = ok; j.no = no; }); j.promise.catch(() => {}); jobs.set(key, j); queue.push(j);
  try { const w = free.pop() || (started < LIMIT ? spawn() : null); if (w) next(w); } catch (e) { fail(e); }
  return j.promise;
}
/** Chargement terminé : arrête les workers et oublie les résultats, déjà remis à leurs propriétaires. */
export function release() { for (const w of free) w.terminate(); free.length = 0; jobs.clear(); broken = true; }

export const AUDIO_CHUNK = 9;
/** À appeler au tout début du chargement, du plus long au plus court. */
export function prefetch(sounds = 60) {
  heavy('cloudVolume', { res: 64 }); heavy('cloudMap', { res: 512 }); heavy('scattering');
  for (let i = 0; i < sounds; i += AUDIO_CHUNK) heavy('audio', { from: i, to: i + AUDIO_CHUNK });
}
