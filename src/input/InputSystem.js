/**
 * COMMANDES — carte des zones occupées (points CSS, écran 956×440, marges 62/62/21) : [x0,y0 → x1,y1]
 *
 *   ┌───────────┬────────────────────────────────────┬──────────────┐
 *   │ MINI-CARTE│          HUD (haut-centre)         │ HUD  CAM  ‖  │
 *   │  ≈120×120 │                                    │(GYR) RAZ MOT.│
 *   ├───────────┘                                    ├──────────────┤
 *   │ ┌──┐                CENTRE : HUD               │              │
 *   │ │G │[AÉROF.]        (toute surface libre       │   JOYSTICK   │
 *   │ │A │[FREIN][VOLETS][TRAIN]   = regard, zoom)   │   FLOTTANT   │
 *   │ │Z │[    PALONNIER       ]                     │              │
 *   └─┴──┴─────────────────────┴─────────────────────┴──────────────┘
 *
 *   gaz [70,170 → 129,413]   palonnier [143,361 → 307,413]   frein/volets/train [143,300 → 307,350]
 *   aérofreins [143,243 → 194,294]   fumigènes (voltige) [199,243 → 250,294]   rangées du haut [748,8 → 886,98]
 *   zone joystick [616,117 → 956,440], manche au repos [712,239 → 867,394]
 *
 * - Libre pour le HUD : haut-centre (x 195..740), centre (x 315..610), mini-carte en haut à gauche
 *   jusqu'à y = 136, bandeau bas-centre (x 315..610).
 * - Le HUD peut dessiner SOUS la zone joystick (elle est transparente hors du manche) mais ne doit
 *   pas y capter les touches : tout élément de HUD doit rester `pointer-events:none`.
 * - Mode gaucher : bas gauche <-> bas droite ; les boutons du haut à droite et la mini-carte ne bougent pas.
 * - z-index dans uiRoot : HUD < 10, commandes = 10, menus/résultats/toasts >= 20 (éditeur : 1000).
 * - Rectangles réels : ctx.systems.input.occupiedRects() → { id: {x,y,w,h} } ; bus 'input:layout' à chaque changement.
 *
 * API : enableGyro() → Promise<bool>, disableGyro(), recenterGyro(), gyro.active, gyro.available,
 *       openLayoutEditor(onClose), occupiedRects(), mode ('touch'|'keys'), keyHelp.
 * Bus émis : 'input:look' {dx,dy} (points CSS, au plus un par image, objet réutilisé),
 *       'input:zoom' delta (ln du rapport de pincement ; > 0 = se rapprocher), 'input:lookEnd', 'cam:cycle',
 *       'ui:hudVisible', 'toast', 'input:mode', 'input:layout'.
 */
import { TouchControls } from './TouchControls.js';
import { Keyboard, KEY_HELP } from './Keyboard.js';
import { GamepadInput } from './GamepadInput.js';
import { Gyro } from './Gyro.js';
import { LayoutEditor } from './LayoutEditor.js';
import { guardPage } from './PageGuard.js';
import { ThrottleLever, approach, clamp, shapeAxis, squareGain } from './curves.js';

const DOUBLE_TAP = 350;      // ms
const TAU_HELD = 0.014;      // lissage du manche tenu : ≈ 70 % de l'écart dès la première image à 60 Hz
const TAU_FREE = 0.06;       // retour au centre
const LAYOUT_KEYS = ['controlsScale', 'controlsOpacity', 'controlsLayout', 'leftHanded'];

export class InputSystem {
  constructor(ctx) {
    this.ctx = ctx;
    this.settings = ctx.settings;
    this.keyHelp = KEY_HELP;
    this.lever = new ThrottleLever();
    this.gyro = new Gyro();
    this.mode = navigator.maxTouchPoints > 0 ? 'touch' : 'keys';
    this.flying = false; this.parking = false; this.smoking = false; this.braking = false; this.hudOn = ctx.settings.get('hud');
    this.shownRoll = 0; this.shownPitch = 0;     // position lissée du manche, avant inversion d'axes (affichage)
    this._brakeAt = -1e9;
    this._wThrottle = -1; this._wAb = false;     // dernières valeurs écrites, pour repérer un changement extérieur
    this._lookEvt = { dx: 0, dy: 0 };
    this._padLooking = false;
    this._gyroTry = null; this._gyroGen = 0;
  }

  init() {
    const { ctx, settings } = this;
    this.touch = new TouchControls(this);
    this.keyboard = new Keyboard(this);
    this.pad = new GamepadInput(this);
    guardPage(() => this.flying || this.editing, this.touch.root);
    this._mode(this.mode);
    this._relayout();
    this._equip();

    for (const k of LAYOUT_KEYS) settings.onChange(k, () => { if (!this.editing) this._relayout(); });
    settings.onChange('gyro', (v) => { if (v) this.enableGyro(); else this.disableGyro(); });
    settings.onChange('hud', (v) => { this.hudOn = v; });
    ctx.bus.on('ui:hudVisible', (v) => { this.hudOn = !!v; });
    ctx.bus.on('state', (s) => this._state(s));

    const release = () => this.releaseAll();
    addEventListener('blur', release);
    addEventListener('pagehide', release);
    document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
    // iOS met à jour les marges de sécurité un peu après la rotation.
    addEventListener('orientationchange', () => { release(); setTimeout(() => this.resize(), 350); });
    // Gyroscope mémorisé : iOS redemande l'autorisation à chaque session, depuis un geste.
    const first = () => { if (settings.get('gyro') && !this.gyro.active) this.enableGyro(); };
    addEventListener('touchend', first, { once: true });
    addEventListener('click', first, { once: true });
  }

  get editing() { return !!this.touch?.editor; }

  // ---- état et disposition ----
  _state(s) {
    this.flying = s === 'flying';
    this.releaseAll();
    this.touch.root.classList.toggle('on', this.flying);
    if (this.flying) { this._equip(); this.gyro.recenter(); return; }
    // Aucun ordre figé pendant la pause : la reprise se fait manche au neutre.
    this.shownRoll = this.shownPitch = 0;
    if (!this.ctx.controlsOverride) { const c = this.ctx.controls; c.roll = c.pitch = c.yaw = 0; }
  }
  setMode(m) { if (m !== this.mode) this._mode(m); }
  _mode(m) {
    this.mode = m;
    if (!this.editing) this.touch.root.classList.toggle('touch', m === 'touch');
    if (m !== 'touch') this.touch.releaseTouches();
    this.ctx.bus.emit('input:mode', m);
  }
  _relayout() {
    const s = this.settings;
    this.touch.releaseAll();
    this.touch.applyLayout({ scale: s.get('controlsScale'), opacity: s.get('controlsOpacity'), leftHanded: s.get('leftHanded'), custom: s.get('controlsLayout') });
  }
  resize() { if (!this.touch) return; if (this.editing) this.touch.editor.apply(); else this._relayout(); }

  /** Commandes propres à l'avion courant. */
  _equip() {
    const spec = this.ctx.aircraft?.spec, jet = spec?.id === 'fighter';
    this.lever.hasAb = !!(spec?.hasAfterburner ?? jet);
    this.hasGear = !!spec?.retractable;
    this.hasAirbrake = !!(spec?.hasAirbrake ?? jet);
    this.hasFlaps = !spec || !!spec.geometry?.flaps;
    this.hasSmoke = spec?.id === 'aero';
    if (this.editing) return;
    this.touch.setVisible('gear', this.hasGear);
    this.touch.setVisible('flaps', this.hasFlaps);
    this.touch.setVisible('smoke', this.hasSmoke);
    this.touch.setVisible('airbrake', this.hasAirbrake);
    this.touch.setVisible('recenter', this.gyro.active);
    this.ctx.bus.emit('input:layout');
  }

  reset() {
    const c = this.ctx.controls;
    if (this.smoking) { this.smoking = false; this.ctx.bus.emit('fx:smoke', false); }
    this.parking = this.braking = false; this._brakeAt = -1e9;
    this.shownRoll = this.shownPitch = 0;
    this._equip();
    this._syncLever(c);
    this.gyro.recenter();
    this.touch.render();
  }

  releaseAll() {
    this.touch.releaseAll(); this.keyboard.release(); this.pad.release();
    if (this._padLooking) { this._padLooking = false; this.ctx.bus.emit('input:lookEnd'); }
  }

  occupiedRects() { return this.touch.occupied(); }

  openLayoutEditor(onClose) {
    if (this.editing) return;
    this.releaseAll();
    new LayoutEditor(this, onClose);
  }
  editorClosed() { this._mode(this.mode); this._equip(); this._relayout(); }

  // ---- gyroscope ----
  /** À appeler depuis un geste. Met à jour settings.gyro. */
  enableGyro() {
    if (this.gyro.active) return Promise.resolve(true);
    if (this._gyroTry) return this._gyroTry;
    const gen = ++this._gyroGen;
    this._gyroTry = this.gyro.enable().then((r) => {
      this._gyroTry = null;
      if (gen !== this._gyroGen) { this.gyro.disable(); return false; }   // désactivé entre-temps
      const ok = r === 'granted';
      this.settings.set('gyro', ok);
      if (!ok) this.toast(r === 'denied' ? 'Accès au gyroscope refusé : pilotage au joystick' : 'Gyroscope indisponible : pilotage au joystick', 'warn');
      this._equip();
      return ok;
    });
    return this._gyroTry;
  }
  disableGyro() {
    this._gyroGen++;
    this.gyro.disable();
    this.settings.set('gyro', false);
    this._equip();
  }
  recenterGyro() { this.gyro.recenter(); }

  // ---- commandes ponctuelles ----
  toast(text, kind = 'info') { this.ctx.bus.emit('toast', { text, kind, duration: 1.8 }); }
  haptic(ms) { if (this.settings.get('haptics')) navigator.vibrate?.(ms); }

  command(id) {
    const { ctx } = this, c = ctx.controls;
    if (!this.flying) return;
    this.haptic(id === 'reset' ? 30 : 10);
    switch (id) {
      case 'camera': ctx.bus.emit('cam:cycle'); return;
      case 'pause': ctx.game.pause(); return;
      case 'reset': ctx.game.resetAircraft(); return;
      case 'recenter': this.recenterGyro(); this.toast('Gyroscope recentré'); return;
      case 'hud':
        this.hudOn = !this.hudOn;
        this.settings.set('hud', this.hudOn);
        ctx.bus.emit('ui:hudVisible', this.hudOn);
        return;
    }
    if (ctx.controlsOverride) return;
    switch (id) {
      case 'smoke':
        if (!this.hasSmoke) break;
        this.smoking = !this.smoking; ctx.bus.emit('fx:smoke', this.smoking);
        break;
      case 'flaps': if (this.hasFlaps) c.flaps = c.flaps < 0.25 ? 0.5 : c.flaps < 0.75 ? 1 : 0; break;
      case 'airbrake': if (this.hasAirbrake) c.airbrake = c.airbrake > 0.5 ? 0 : 1; break;
      case 'gear':
        if (!this.hasGear) break;
        if (c.gearDown && ctx.aircraft?.state.onGround) { this.toast('Train verrouillé au sol', 'warn'); break; }
        c.gearDown = !c.gearDown;
        break;
      case 'engine':
        c.engineOn = !c.engineOn;
        this.toast(c.engineOn ? 'Moteur en marche' : 'Moteur coupé', c.engineOn ? 'info' : 'warn');
        break;
    }
  }

  brakeDown() {
    if (!this.flying) return;
    const now = performance.now();
    this.braking = true;
    if (this.parking) { this.parking = false; this._brakeAt = -1e9; this.toast('Frein de parking desserré'); }
    else if (now - this._brakeAt < DOUBLE_TAP) { this.parking = true; this._brakeAt = -1e9; this.toast('Frein de parking serré'); this.haptic(20); }
    else { this._brakeAt = now; this.haptic(8); }
  }
  brakeUp() { this.braking = false; }

  moveThrottle(d) {
    if (this.ctx.controlsOverride) return;
    const before = this.lever.value, r = this.lever.move(d), v = this.lever.value;
    if (r) this.haptic(r > 0 ? 25 : 12);
    else if (before !== v && (v === 0 || v === 1)) this.haptic(8);
  }

  _syncLever(c) {
    this.lever.sync(c.throttle, c.afterburner);
    this._wThrottle = c.throttle; this._wAb = c.afterburner;
  }

  // ---- boucle ----
  update(dt) {
    if (!this.flying) return;
    const { ctx, settings, touch, keyboard: kb, pad, gyro, lever } = this;
    const c = ctx.controls;
    if (c.throttle !== this._wThrottle || c.afterburner !== this._wAb) this._syncLever(c);
    const sens = settings.get('sensitivity'), ex = settings.get('expo');
    touch.tickHolds(dt);
    kb.poll(dt); pad.poll(dt, sens, ex);
    if (!this.flying) return;                      // une touche vient de mettre en pause

    if (!ctx.controlsOverride) {
      const s = touch.stick;
      let x = kb.roll + pad.roll, y = kb.pitch + pad.pitch;       // y > 0 = tiré vers soi
      if (gyro.active) gyro.update(dt, settings.get('gyroSensitivity'));
      if (s.active) {                              // le pouce est prioritaire sur l'inclinaison
        const g = squareGain(s.x, s.y);
        x += shapeAxis(s.x * g, 0.06, sens, ex); y += shapeAxis(s.y * g, 0.06, sens, ex);
      } else if (gyro.active) {
        x += shapeAxis(gyro.axes.roll, 0.05, 1, ex); y += shapeAxis(gyro.axes.pitch, 0.05, 1, ex);
      }
      const tau = s.active || gyro.active ? TAU_HELD : TAU_FREE;
      this.shownRoll = approach(this.shownRoll, clamp(x, -1, 1), dt, tau);
      this.shownPitch = approach(this.shownPitch, clamp(y, -1, 1), dt, tau);
      c.roll = settings.get('invertRoll') ? -this.shownRoll : this.shownRoll;
      c.pitch = settings.get('invertPitch') ? -this.shownPitch : this.shownPitch;
      c.yaw = approach(c.yaw, clamp(touch.yaw() + kb.yaw + pad.yaw, -1, 1), dt, 0.045);
      c.brake = approach(c.brake, this.braking || this.parking ? 1 : 0, dt, 0.07);
      c.throttle = this._wThrottle = lever.value;
      c.afterburner = this._wAb = lever.ab;
    }
    this._look(pad);
    touch.render();
  }

  _look(pad) {
    const t = this.touch, e = this._lookEvt, { bus } = this.ctx;
    const moving = pad.lx !== 0 || pad.ly !== 0;
    e.dx = t.lookDx + pad.lx; e.dy = t.lookDy + pad.ly;
    if (e.dx || e.dy) bus.emit('input:look', e);
    if (t.zoom) bus.emit('input:zoom', t.zoom);
    if (t.lookEnded || (this._padLooking && !moving && !t.look.length)) bus.emit('input:lookEnd');
    this._padLooking = moving;
    t.lookDx = t.lookDy = t.zoom = 0; t.lookEnded = false;
  }
}
