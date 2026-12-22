/** Mesures de sensations de pilotage (sans rendu), en mode assisté ou simulation. Rend des objets simples, utilisés par playtest.mjs. */
import { makeSim } from '../../test/physics.helpers.mjs';

const R = 57.29578;
export function measure(id, mode = 'assisted') {
  const m = makeSim(id, { mode }), { c, s } = m, out = { id, mode };
  const zero = () => { c.pitch = c.roll = c.yaw = 0; c.afterburner = false; };
  const air = (o = {}) => { zero(); m.air({ y: 3000, throttle: 0.65, ...o }); m.run(2); return s.position.y; };
  // manche latéral à fond : délai pour 63 % du taux établi, taux maximal
  air(); let max = 0, log = []; c.roll = 1; m.run(2, (t) => { const p = -s.angularVelocity.z * R; log.push([t, p]); if (p > max) max = p; });
  out.roulisMax = Math.round(max); out.roulisDelai = +log.find((x) => x[1] > 0.63 * max)[0].toFixed(3);
  // demi-manche : inclinaison tenue, délai pour 45°, perte d'altitude sur un virage de 180°
  let y0 = air(); c.roll = 0.73; let t45 = null, h0 = s.heading, turn = 0, prev = h0, low = 0, t180 = null;
  m.run(60, (t) => { if (t45 === null && s.rollDeg > 40) t45 = t; let d = s.heading - prev; if (d > 180) d -= 360; if (d < -180) d += 360; turn += d; prev = s.heading; low = Math.min(low, s.position.y - y0); if (turn > 180) { t180 = t; return true; } });
  out.t45 = t45 && +t45.toFixed(2); out.t180 = t180 && +t180.toFixed(1); out.pertVirage = Math.round(low); out.bankVirage = Math.round(s.rollDeg);
  // relâcher : retour à plat
  zero(); out.tPlat = +m.run(8, () => Math.abs(s.rollDeg) < 3).toFixed(2); m.run(4); out.rouliResiduel = +s.rollDeg.toFixed(1);
  // tangage : manche tiré à fond, g et délai
  air(); let g = 0; log = []; c.pitch = 1; m.run(1.5, (t) => { log.push([t, s.gForce]); g = Math.max(g, s.gForce); });
  out.gMax = +g.toFixed(1); out.gDelai = +log.find((x) => x[1] > 1 + 0.63 * (g - 1))[0].toFixed(3);
  // mains libres, une minute
  y0 = air(); m.run(60); out.libreAlt = Math.round(s.position.y - y0); out.libreRoulis = +s.rollDeg.toFixed(1);
  // tonneau manche à fond, puis lâché après un tour
  for (const [k, v] of [['', 1], ['Vite', 1.2]]) { y0 = air({ speed: m.spec.cruiseSpeed * v, throttle: 1 }); let r = 0; low = 1e9; c.roll = 1; const t = m.run(12, () => { r -= s.angularVelocity.z / 120 * R; low = Math.min(low, s.position.y); if (r > 345) return true; }); zero(); m.run(4, () => { low = Math.min(low, s.position.y); }); out[`tonneau${k}`] = { t: +t.toFixed(1), perte: Math.round(low - y0), fin: Math.round(s.rollDeg), vz: Math.round(s.verticalSpeed) }; }
  // looping manche tiré à fond, plein gaz
  y0 = air({ speed: m.spec.cruiseSpeed * 1.1, throttle: 1 }); let a = 0, hi = -1e9, vmin = 1e9; low = 1e9; c.pitch = 1; const t = m.run(30, () => { a += s.angularVelocity.x / 120 * R; hi = Math.max(hi, s.position.y); low = Math.min(low, s.position.y); vmin = Math.min(vmin, s.ias); return a > 355; }); zero(); m.run(4, () => { low = Math.min(low, s.position.y); });
  out.looping = { t: +t.toFixed(1), tour: Math.round(a), haut: Math.round(hi - y0), perte: Math.round(low - y0), vmin: Math.round(vmin), roulis: Math.round(s.rollDeg) };
  // décrochage : gaz réduits, manche tiré
  y0 = air({ speed: m.spec.vs * 1.25, throttle: 0 }); c.throttle = 0; c.pitch = 1; let st = 0; vmin = 1e9; let maxRoll = 0; m.run(14, () => { st = Math.max(st, s.stall); vmin = Math.min(vmin, s.ias); maxRoll = Math.max(maxRoll, Math.abs(s.rollDeg)); }); out.decrochage = { stall: +st.toFixed(2), vmin: Math.round(vmin), roulis: Math.round(maxRoll), perte: Math.round(s.position.y - y0) }; const yr = s.position.y; zero(); c.throttle = 1; m.run(10); out.recuperation = { perte: Math.round(s.position.y - yr), ias: Math.round(s.ias), vz: +s.verticalSpeed.toFixed(1) };
  // vrille
  y0 = air({ speed: m.spec.vs * 1.15, throttle: 0 }); c.throttle = 0; m.run(1.5, () => { c.pitch = 1; }); c.yaw = 1; let yaw = 0; m.run(10, () => { yaw -= s.angularVelocity.y / 120 * R; }); out.vrille = { tours: +(yaw / 360).toFixed(1), stall: +s.stall.toFixed(2), perte: Math.round(s.position.y - y0) }; c.pitch = -0.4; c.yaw = -1; m.run(3); zero(); m.run(5); out.sortieVrille = { taux: Math.round(Math.hypot(s.angularVelocity.y, s.angularVelocity.z) * R), stall: +s.stall.toFixed(2) };
  // décollage plein gaz, un seul geste
  zero(); m.runway(); c.throttle = 1; const td = m.run(60, () => s.agl > 15); out.decollage = { t: +td.toFixed(1), dist: Math.round(-s.position.z), ias: Math.round(s.ias), pitch: Math.round(s.pitchDeg) };
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) { const o = process.argv.slice(2); for (const id of ['trainer', 'aero', 'fighter']) for (const mode of ['assisted', 'simulation']) if (!o.length || o.includes(id) || o.includes(mode)) console.log(JSON.stringify(measure(id, mode))); }
