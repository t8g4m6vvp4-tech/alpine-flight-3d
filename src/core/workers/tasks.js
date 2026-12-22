/** Calculs purs du chargement, exécutables dans un worker ou, à défaut, sur le fil principal. Import à la demande. */
export const TASKS = {
  /** Synthèse des sons [from, to[ de la banque. */
  async audio({ from, to }) { const { SOUNDS } = await import('../../audio/bank.js'); const out = []; for (let i = from; i < Math.min(to, SOUNDS.length); i++) { const o = SOUNDS[i].make(); out.push({ i, ch: o.ch, rpm: o.rpm || 0 }); } return out; },
  async cloudMap({ res }) { const n = await import('../../weather/noise.js'); return n.runSliced(n.weatherMap(res)); },
  async cloudVolume({ res }) { const n = await import('../../weather/noise.js'); return n.runSliced(n.cloudVolume(res)); },
  async scattering() { const { buildScattering } = await import('../../render/scattering.js'); return buildScattering(async () => {}); },
};
