/** Cadence et charge : logique pure, sans navigateur ni rendu (testée par test/perf.test.mjs). */

const COMMON = [1000 / 144, 1000 / 120, 1000 / 90, 1000 / 60, 1000 / 30];
/** Rapproche une durée mesurée d'une cadence d'écran connue (Safari arrondit les horodatages à 1 ms). */
export const snapPeriod = (ms) => { let b = ms; for (const c of COMMON) if (Math.abs(ms - c) < c * 0.07) b = c; return b; };

/**
 * Limiteur d'images. `accept(now)` est appelé à chaque requestAnimationFrame et dit s'il faut produire une image.
 * Période d'écran `period` : raccourcie dès que des intervalles plus courts apparaissent (preuve suffisante) ;
 * rallongée seulement après un sondage : deux rappels passés sans rien dessiner. Si l'intervalle à vide reste long,
 * c'est le système qui plafonne (mode économie d'énergie à 30 i/s), pas le jeu qui est lent.
 */
export class Pacer {
  constructor(target = 60) {
    this.target = target; this.period = 1000 / 60; this.capped = false;
    this.last = 0; this.shown = 0; this.due = 0; this.err = 0; this.first = true;
    this.short = 0; this.shortSum = 0; this.slow = 0; this.probe = 0; this.wait = 20000; this.nextProbe = 0; this.ring = new Float64Array(9); this.n = 0;
  }
  /** Oublie le passé récent (pause, reprise, retour au premier plan). */
  restart() { this.last = this.shown = this.due = 0; this.err = 0; this.first = true; this.slow = this.short = this.probe = 0; }
  /** Rappels sans dessin : la cadence réelle de l'écran. À nourrir avant la première image. */
  idle(now) {
    if (this.last) { this.ring[this.n++ % 9] = now - this.last; if (this.n >= 9) { const s = this.ring.slice().sort(); this.#set(s[4]); this.n = 0; this.last = 0; return true; } }
    this.last = now; return false;
  }
  #set(ms) { this.period = snapPeriod(Math.min(50, Math.max(4, ms))); this.capped = this.period > 25; }
  /** Durée visée d'une image : multiple de la période quand c'est possible. */
  get budget() { const T = 1000 / this.target, r = T / this.period; return r <= 1.2 ? this.period : Math.abs(r - Math.round(r)) < 0.12 ? Math.round(r) * this.period : T; }

  accept(now) {
    const gap = this.last ? now - this.last : 0; this.last = now;
    if (gap > 0) this.#watch(gap, now);
    if (this.probe > 0) { this.probe--; return false; }
    if (!this.shown) { this.shown = this.due = now; return true; }
    const T = 1000 / this.target, P = this.period, r = T / P;
    if (r > 1.2) {
      const n = Math.round(r);
      // une image toutes les n synchronisations, avec une demi-période de tolérance : pas de battement
      if (Math.abs(r - n) < 0.12) { if (now - this.shown < (n - 0.5) * P) return false; }
      else { if (now + P * 0.5 < this.due + T) return false; this.due = Math.max(this.due + T, now - T); }
    }
    return true;
  }
  #watch(gap, now) {
    const P = this.period;
    if (this.probe === 1) {                                    // second rappel à vide
      if (gap > P * 1.7 && gap < 60) this.#set(gap); else this.wait = Math.min(300000, this.wait * 2);
      this.nextProbe = now + this.wait; this.slow = 0; return;
    }
    if (gap < P * 0.75 && gap > 3) { this.shortSum = this.short ? this.shortSum + gap : gap; if (++this.short >= 12) { this.#set(this.shortSum / this.short); this.short = 0; } } else if (gap < P * 1.3 && this.short) this.short--;
    if (gap > P * 1.7 && gap < P * 2.4) this.slow++; else this.slow = 0;
    if (this.slow >= 50 && now > this.nextProbe && P < 25) this.probe = 2;
  }
  /** Pas de temps de l'image acceptée (s), calé sur les synchronisations : l'arrondi de Safari ne fait plus trembler l'image. */
  delta(now) {
    const raw = this.first ? this.period : now - this.shown; this.shown = now;
    if (this.first) { this.first = false; this.err = 0; return Math.max(this.period, Math.min(this.budget, 34)) / 1000; }
    if (raw > 100) { this.err = 0; return 0.1; }
    const k = Math.max(1, Math.round(raw / this.period)), ideal = k * this.period;
    if (Math.abs(raw - ideal) > this.period * 0.2 + 1) { this.err = 0; return Math.max(raw, 0) / 1000; }
    // l'écart accumulé est rendu petit à petit : l'horloge du jeu ne dérive pas
    this.err += raw - ideal; const fix = Math.max(-0.4, Math.min(0.4, this.err * 0.08)); this.err -= fix;
    return (ideal + fix) / 1000;
  }
}

/**
 * Régulateur : une seule variable `level` 1 → 0. De 1 à SPLIT la résolution baisse, au-delà c'est la charge
 * (portée des arbres, pas des nuages). Descente rapide, remontée lente, avec un délai doublé à chaque remontée ratée :
 * l'appareil qui chauffe se stabilise au lieu d'osciller.
 */
const SPLIT = 0.4;
export class Governor {
  constructor() { this.reset(); }
  reset() { this.level = 1; this.miss = 0; this.cpu = 0; this.t = 0; this.calm = 0; this.hold = 6; this.lastUp = -1e9; this.lastMove = 0; this.skip = 30; this.big = 0; }
  /** Ignore les prochaines images (apparition, reprise, changement de réglage). */
  settle(n = 30) { this.skip = n; this.miss = 0; this.calm = 0; }
  /** interval et cpu en ms, budget visé, période d'écran. Rend vrai si `level` a changé. */
  push(interval, cpu, budget, period) {
    // une longue interruption isolée ne compte pas ; répétée, c'est une vraie lenteur
    if (interval > 250) { if (++this.big < 4) { this.settle(3); return false; } } else this.big = 0;
    this.t += interval / 1000; this.cpu += (cpu - this.cpu) * 0.05;
    if (this.skip > 0) { this.skip--; return false; }
    const late = interval > budget + period * 0.5;
    this.miss += ((late ? 1 : 0) - this.miss) * Math.min(1, Math.max(1 / 18, interval / 1000)); this.calm = this.miss < 0.04 ? this.calm + interval / 1000 : 0;
    const since = this.t - this.lastMove;
    if (this.miss > 0.25 && since > 0.45 && this.level > 0) {
      if (this.t - this.lastUp < 12) this.hold = Math.min(90, this.hold * 2);
      let d = this.miss > 0.6 ? 0.2 : 0.1;
      // limité par le processeur : réduire les pixels ne sert à rien
      if (this.cpu > budget * 0.8 && this.level > SPLIT) d = this.level - SPLIT + 0.1;
      this.level = Math.max(0, this.level - d); this.lastMove = this.t; this.miss *= 0.4; this.lastUp = -1e9; return true;
    }
    if (this.level < 1 && this.calm > this.hold && since > this.hold) {
      this.level = Math.min(1, this.level + 0.06); this.lastMove = this.lastUp = this.t; this.calm = 0;
      if (this.level === 1) this.hold = Math.max(6, this.hold * 0.5);
      return true;
    }
    return false;
  }
  get resolution() { return Math.max(0, (this.level - SPLIT) / (1 - SPLIT)); }
  get adapt() { return Math.min(1, this.level / SPLIT); }
}
