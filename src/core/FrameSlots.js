/**
 * Ordonnanceur partagé des travaux étalés (ombres de relief, ciel, reflets, peuplement…) : au plus UNE tranche
 * lourde par image, tous systèmes confondus. ctx.slots.claim('nom') rend vrai si la tranche peut s'exécuter
 * maintenant ; refusée, elle passe devant les autres à l'image suivante. Aucune allocation.
 */
const MAX = 16;

export class FrameSlots {
  constructor() {
    this.frame = 0; this.taken = null; this.n = 0;
    this.ids = new Array(MAX).fill(null); this.wait = new Int32Array(MAX); this.seen = new Int32Array(MAX).fill(-9);
  }
  /** Début d'image (appelé par Game). */
  begin() { this.frame++; this.taken = null; }
  /** Vrai si une tranche lourde a déjà été exécutée dans cette image. */
  get busy() { return this.taken !== null; }

  claim(id) {
    let k = this.ids.indexOf(id);
    if (k < 0) { k = this.n < MAX ? this.n++ : 0; this.ids[k] = id; this.wait[k] = 0; }
    if (this.seen[k] < this.frame - 1) this.wait[k] = 0;            // demande abandonnée entre-temps
    this.seen[k] = this.frame;
    let ok = this.taken === null;
    // priorité à qui attend depuis plus longtemps, s'il demandait encore à l'image précédente
    if (ok) for (let i = 0; i < this.n; i++) if (i !== k && this.wait[i] > this.wait[k] && this.seen[i] >= this.frame - 1) { ok = false; break; }
    if (!ok) { this.wait[k]++; return false; }
    this.wait[k] = 0; this.taken = id; return true;
  }
}
