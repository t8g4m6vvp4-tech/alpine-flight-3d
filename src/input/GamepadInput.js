/** Manette de jeu (disposition standard). Aucune interrogation tant qu'aucune manette n'est branchée. */
import { shapeAxis } from './curves.js';
const ONCE = { 1: 'airbrake', 2: 'flaps', 3: 'gear', 8: 'camera', 9: 'pause', 12: 'hud' };

export class GamepadInput {
  constructor(input) {
    this.input = input;
    this.count = 0; this.prev = new Array(17).fill(false);
    this.pitch = this.roll = this.yaw = 0; this.lx = this.ly = 0; this.looking = false; this.brake = false;
    addEventListener('gamepadconnected', () => { this.count++; });
    addEventListener('gamepaddisconnected', () => { this.count = Math.max(0, this.count - 1); this.release(); });
  }
  release() {
    this.pitch = this.roll = this.yaw = this.lx = this.ly = 0;
    if (this.brake) { this.brake = false; this.input.brakeUp(); }
  }
  poll(dt, sens, expo) {
    if (!this.count) return;
    let g = null;
    for (const q of navigator.getGamepads()) if (q?.connected && q.mapping === 'standard') { g = q; break; }
    if (!g) return;
    const { input } = this, a = g.axes, b = g.buttons;
    this.roll = shapeAxis(a[0], 0.1, sens, expo);
    this.pitch = shapeAxis(a[1], 0.1, sens, expo);
    this.yaw = (b[5]?.pressed ? 1 : 0) - (b[4]?.pressed ? 1 : 0);
    this.lx = shapeAxis(a[2] || 0, 0.14, 1, 0.4) * 520 * dt; this.ly = shapeAxis(a[3] || 0, 0.14, 1, 0.4) * 380 * dt;
    const t = (b[7]?.value || 0) - (b[6]?.value || 0);
    if (Math.abs(t) > 0.05) input.moveThrottle(t * 0.7 * dt);
    let any = Math.abs(this.roll) + Math.abs(this.pitch) + Math.abs(t) > 0.05;
    const br = !!b[0]?.pressed;
    if (br !== this.brake) { this.brake = br; any = true; if (br) input.brakeDown(); else input.brakeUp(); }
    for (let i = 0; i < this.prev.length; i++) {
      const d = !!b[i]?.pressed;
      if (d && !this.prev[i]) { any = true; if (ONCE[i]) input.command(ONCE[i]); }
      this.prev[i] = d;
    }
    if (any) input.setMode('keys');
  }
}
