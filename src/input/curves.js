/** Fonctions pures : courbes de réponse, filtres, manette des gaz. Testées sous node. */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Zone morte avec remise à l'échelle : continue, atteint toujours ±1. */
export function deadzone(x, dz) {
  const a = Math.abs(x);
  if (a <= dz) return 0;
  return Math.sign(x) * Math.min(1, (a - dz) / (1 - dz));
}

/** Expo cubique : douce au centre, pleine course conservée. */
export const expo = (x, e) => (1 - e) * x + e * x * x * x;

/** Sensibilité : > 1 sature plus tôt ; < 1 adoucit le centre sans perdre la butée. */
export function sensitivity(x, s) {
  if (s >= 1) return clamp(x * s, -1, 1);
  return x * (s + (1 - s) * x * x);
}

/** Réponse complète d'un axe analogique. */
export const shapeAxis = (x, dz, sens, e) => expo(sensitivity(deadzone(clamp(x, -1, 1), dz), sens), e);

/**
 * Le manche est rond : sans correction, une diagonale plafonnerait à 0,71 par axe.
 * Étire à mi-chemin vers le carré (0,84 par axe en diagonale), neutre sur les axes.
 */
export function squareGain(x, y) {
  const m = Math.max(Math.abs(x), Math.abs(y));
  return m < 1e-6 ? 1 : Math.sqrt(Math.hypot(x, y) / m);
}

/** Coefficient de lissage exponentiel indépendant de la fréquence d'images. */
export const smoothK = (dt, tau) => (tau <= 0 ? 1 : 1 - Math.exp(-dt / tau));

export function approach(v, target, dt, tau) {
  const r = v + (target - v) * smoothK(dt, tau);
  return Math.abs(target - r) < 1e-4 ? target : r;
}

/** Filtre « 1 euro » : stable à l'arrêt, sans retard en mouvement rapide. */
export class OneEuro {
  constructor(minCutoff = 1.4, beta = 0.05, dCutoff = 1) {
    this.min = minCutoff; this.beta = beta; this.dc = dCutoff; this.reset();
  }
  reset() { this.x = 0; this.dx = 0; this.first = true; }
  filter(v, dt) {
    if (this.first) { this.first = false; this.x = v; this.dx = 0; return v; }
    if (dt <= 0) return this.x;
    this.dx += ((v - this.x) / dt - this.dx) * smoothK(dt, 1 / (2 * Math.PI * this.dc));
    const fc = this.min + this.beta * Math.abs(this.dx);
    this.x += (v - this.x) * smoothK(dt, 1 / (2 * Math.PI * fc));
    return this.x;
  }
}

/** Surcourse à franchir au-delà de 100 % pour allumer la postcombustion. */
export const AB_DETENT = 0.13;

/**
 * Manette des gaz à course relative. `raw` va de 0 à 1, plus la surcourse PC si l'avion en a une.
 * Le cran a une hystérésis : on l'enclenche en poussant franchement, on le quitte en tirant un peu.
 */
export class ThrottleLever {
  constructor() { this.raw = 0; this.ab = false; this.hasAb = false; }
  get value() { return Math.min(1, this.raw); }
  /** Aligne la manette sur une valeur imposée de l'extérieur (réapparition, mission). */
  sync(value, ab = false) {
    this.ab = !!ab && this.hasAb;
    this.raw = this.ab ? 1 + AB_DETENT : clamp(value, 0, 1);
  }
  /** @returns {number} 1 si la PC vient de s'allumer, -1 si elle vient de s'éteindre, 0 sinon */
  move(delta) {
    this.raw = clamp(this.raw + delta, 0, this.hasAb ? 1 + AB_DETENT : 1);
    if (!this.ab && this.hasAb && this.raw >= 1 + AB_DETENT - 1e-9) { this.ab = true; return 1; }
    if (this.ab && this.raw < 1 + AB_DETENT * 0.45) { this.ab = false; this.raw = 1; return -1; }
    return 0;
  }
  /** Doigt levé dans le cran sans l'avoir franchi : retour franc à 100 %. */
  settle() { if (!this.ab && this.raw > 1) this.raw = 1; }
}

/**
 * Écart latéral du pouce posé sur les gaz → palonnier. Large zone neutre pour ne pas perturber
 * les gaz ; course réduite si le bord de l'écran est proche.
 */
export function lateralRudder(dx, startX, width, dead = 28, range = 62) {
  const a = Math.abs(dx) - dead;
  if (a <= 0) return 0;
  const room = (dx < 0 ? startX : width - startX) - dead - 6;
  return Math.sign(dx) * Math.min(1, a / clamp(room, 26, range));
}

/**
 * Joystick flottant : la base naît sous le pouce et le suit quand il dépasse la course.
 * Près d'un bord d'écran, la course de ce côté est raccourcie : la butée reste toujours atteignable.
 * x, y ∈ [-1, 1] (y > 0 = vers le bas), norme ≤ 1.
 */
export class FloatingStick {
  constructor() { this.bx = 0; this.by = 0; this.x = 0; this.y = 0; this.active = false; }
  down(px, py) { this.bx = px; this.by = py; this.x = this.y = 0; this.active = true; }
  move(px, py, w, h, R) {
    const dx = px - this.bx, dy = py - this.by;
    const rx = clamp((dx < 0 ? this.bx : w - this.bx) - 6, R * 0.45, R);
    const ry = clamp((dy < 0 ? this.by : h - this.by) - 6, R * 0.45, R);
    let nx = dx / rx, ny = dy / ry;
    const m = Math.hypot(nx, ny);
    if (m > 1) {
      nx /= m; ny /= m;
      this.bx = px - nx * rx; this.by = py - ny * ry;
    }
    this.x = nx; this.y = ny;
  }
  up() { this.active = false; this.x = this.y = 0; }
}
