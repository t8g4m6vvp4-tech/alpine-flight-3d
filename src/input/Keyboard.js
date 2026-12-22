/** Clavier : touches physiques (KeyboardEvent.code), donc identique en AZERTY et QWERTY. */
import { approach } from './curves.js';

export const KEY_HELP = [
  ['Flèches ou WASD (ZQSD en AZERTY)', 'Manche : bas = cabrer'],
  ['Q / E (A / E en AZERTY)', 'Palonnier'],
  ['Maj / Ctrl ou Page haut / bas', 'Gaz + / −, tenir à 100 % : postcombustion'],
  ['B ou Espace', 'Frein (double appui : parking)'],
  ['F', 'Volets'], ['G', 'Train'], ['V', 'Aérofreins'], ['T', 'Fumigènes (voltige)'], ['C', 'Caméra'],
  ['Tab', 'Instruments'], ['I', 'Moteur'], ['R (maintenir)', 'Réinitialiser'], ['P ou Échap', 'Pause'],
];
const AXIS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyQ: 'yl', KeyE: 'yr', ShiftLeft: 'more', ShiftRight: 'more', PageUp: 'more', ControlLeft: 'less', ControlRight: 'less', PageDown: 'less',
};
const ONCE = { KeyF: 'flaps', KeyG: 'gear', KeyV: 'airbrake', KeyT: 'smoke', KeyC: 'camera', Tab: 'hud', KeyI: 'engine', KeyP: 'pause', Escape: 'pause' };
const HOLD_RESET = 0.8;

export class Keyboard {
  constructor(input) {
    this.input = input;
    this.down = new Set();
    this.pitch = this.roll = this.yaw = 0;
    this.resetT = -1;
    addEventListener('keydown', (e) => this._key(e, true), true);
    addEventListener('keyup', (e) => this._key(e, false), true);
  }

  _key(e, down) {
    const { input } = this, code = e.code;
    if (!down) {
      this.down.delete(code);
      if ((code === 'KeyB' || code === 'Space') && this.brake) { this.brake = false; input.brakeUp(); }
      if (code === 'KeyR') { if (this.resetT >= 0) input.toast('Maintiens R pour réinitialiser'); this.resetT = -1; }
      return;
    }
    if (!input.flying || input.editing || e.metaKey || e.altKey) return;
    const brake = code === 'KeyB' || code === 'Space';
    if (!AXIS[code] && !ONCE[code] && !brake && code !== 'KeyR') return;
    // Consommée ici : le menu ne doit pas recevoir la même touche et annuler la pause aussitôt.
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    input.setMode('keys');
    this.down.add(code);
    if (brake) { if (!this.brake) { this.brake = true; input.brakeDown(); } }
    else if (code === 'KeyR') this.resetT = 0;
    else if (ONCE[code]) input.command(ONCE[code]);
  }

  release() {
    this.down.clear(); this.resetT = -1;
    if (this.brake) { this.brake = false; this.input.brakeUp(); }
  }

  poll(dt) {
    let x = 0, y = 0, z = 0, t = 0;
    for (const code of this.down) switch (AXIS[code]) {
      case 'up': y = -1; break; case 'down': y = 1; break;
      case 'left': x = -1; break; case 'right': x = 1; break;
      case 'yl': z = -1; break; case 'yr': z = 1; break;
      case 'more': t = 1; break; case 'less': t = -1; break;
    }
    // Une touche est tout ou rien : montée progressive pour pouvoir doser par petits appuis.
    this.pitch = approach(this.pitch, y, dt, y ? 0.22 : 0.07);
    this.roll = approach(this.roll, x, dt, x ? 0.2 : 0.07);
    this.yaw = approach(this.yaw, z, dt, z ? 0.2 : 0.08);
    if (t) this.input.moveThrottle(t * 0.55 * dt);
    if (this.resetT >= 0 && (this.resetT += dt) > HOLD_RESET) { this.resetT = -1; this.input.command('reset'); }
  }
}
