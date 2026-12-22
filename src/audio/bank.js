import { PROFILES } from './profiles.js';
import * as L from './loops.js';
import * as S from './oneshots.js';
import { toPeak } from './dsp.js';
import { AUDIO_CHUNK, heavy } from '../core/workers/pool.js';

const HI = 44100, LO = 22050;
const list = [];
const loop = (name, sr, make) => list.push({ name, sr, loop: true, make });
const shot = (name, sr, make) => list.push({ name, sr, loop: false, make });
const mono = (data) => ({ ch: [data] });
const stereo = (a, b) => ({ ch: [a, b] });

for (const id of ['trainer', 'aero']) {
  const p = PROFILES[id], base = { cyl: p.cyl, cycles: p.cycles, sr: HI };
  p.layers.forEach((rpm, i) => loop(`${id}.ex${i}`, HI, () => {
    const o = L.pistonLoop({ ...base, rpm, seed: 7 * p.cyl + i, irregular: p.irregular[i], rasp: p.rasp[i], pipes: p.pipes, tone: p.tone });
    return { ch: [o.data], rpm: o.rpm };
  }));
  const top = p.layers[2];
  loop(`${id}.prop`, LO, () => { const o = L.propLoop({ blades: p.blades, rpm: top, cycles: p.cycles, seed: 3 * p.cyl, hard: 0, sr: LO }); return { ch: [o.data], rpm: o.rpm }; });
  loop(`${id}.propHard`, HI, () => { const o = L.propLoop({ blades: p.blades, rpm: top, cycles: p.cycles, seed: 5 * p.cyl, hard: 1, sr: HI }); return { ch: [o.data], rpm: o.rpm }; });
  loop(`${id}.mech`, HI, () => { const o = L.mechLoop({ cyl: p.cyl, rpm: top, cycles: p.cycles, seed: 9 * p.cyl, sr: HI }); return { ch: [o.data], rpm: o.rpm }; });
}
const J = PROFILES.fighter;
loop('jet.whine', HI, () => mono(L.whineLoop({ dur: 3.1, sr: HI, seed: 201, partials: J.partials, shaft: J.shaft }).data));
loop('jet.roar', HI, () => stereo(L.roarLoop({ dur: 4.3, sr: HI, seed: 211 }), L.roarLoop({ dur: 4.3, sr: HI, seed: 221 })));
loop('jet.crackle', HI, () => stereo(L.crackleLoop({ dur: 3.7, sr: HI, seed: 231 }), L.crackleLoop({ dur: 3.7, sr: HI, seed: 241 })));
loop('jet.bass', LO, () => mono(L.bassLoop({ dur: 3.9, sr: LO, seed: 251 })));

loop('pink', HI, () => stereo(L.pinkLoop(5.3, HI, 301, 0.2), L.pinkLoop(5.3, HI, 302, 0.2)));
loop('white', HI, () => mono(L.noiseLoop(3.3, HI, 311, 0.2, ['hp', 300, 0.7])));
loop('rumble', LO, () => mono(L.bassLoop({ dur: 5.9, sr: LO, seed: 321, f: 48 })));
loop('buffet', LO, () => mono(L.buffetLoop({ dur: 3.4, sr: LO, seed: 331 })));
loop('rollHard', LO, () => mono(L.rollLoop({ dur: 3.2, sr: LO, seed: 341, hard: true })));
loop('rollSoft', LO, () => mono(L.rollLoop({ dur: 3.5, sr: LO, seed: 351, hard: false })));
loop('squeal', LO, () => mono(L.squealLoop({ dur: 2.3, sr: LO, seed: 361 })));
loop('rain', HI, () => stereo(L.rainLoop({ dur: 2.9, sr: HI, seed: 371 }), L.rainLoop({ dur: 2.9, sr: HI, seed: 381 })));
loop('canopy', LO, () => mono(L.rainLoop({ dur: 3.3, sr: LO, seed: 391, canopy: true })));
loop('water', LO, () => mono(L.waterLoop({ dur: 4.1, sr: LO, seed: 401 })));
loop('hydraulic', LO, () => mono(L.motorLoop({ dur: 1.9, sr: LO, seed: 411, f: 205, gear: 7, hiss: 1.1 })));
loop('flapMotor', LO, () => mono(L.motorLoop({ dur: 1.7, sr: LO, seed: 421, f: 148, gear: 9, hiss: 0.35 })));
loop('starter', LO, () => mono(L.starterLoop({ dur: 1.86, sr: LO, seed: 431 })));

const tone = (o) => mono(toPeak(L.toneLoop({ sr: LO, ...o }), 0.5));
const REED = [1, 0.75, 0.62, 0.5, 0.36, 0.3, 0.2, 0.14, 0.1];
loop('horn', LO, () => tone({ dur: 1, seq: [[0, 1, 415]], harm: REED, vib: 0.35 }));
loop('hornHigh', LO, () => tone({ dur: 1, seq: [[0, 1, 620]], harm: REED.slice(0, 7), vib: 0.3 }));
loop('aoa', LO, () => tone({ dur: 0.5, seq: [[0, 0.085, 880], [0.125, 0.085, 880], [0.25, 0.085, 880], [0.375, 0.085, 880]], harm: [1, 0.3, 0.3, 0.1] }));
loop('terrain', LO, () => tone({ dur: 0.9, seq: [[0, 0.11, 1180], [0.15, 0.11, 1180], [0.3, 0.2, 790]], harm: [1, 0.35, 0.25, 0.1] }));
loop('overspeed', LO, () => tone({ dur: 0.4, seq: [[0, 0.05, 1480], [0.1, 0.05, 1480], [0.2, 0.05, 1480], [0.3, 0.05, 1480]], harm: [1, 0.2, 0.3] }));
loop('overG', LO, () => tone({ dur: 0.5, seq: [[0, 0.3, 520]], harm: [1, 0.5, 0.45, 0.2, 0.15] }));
loop('gearWarn', LO, () => tone({ dur: 0.8, seq: [[0, 0.4, 330]], harm: REED }));

shot('clunk', LO, () => mono(S.clunk(LO)));
shot('chirp0', LO, () => mono(S.chirp(LO, 1)));
shot('chirp1', LO, () => mono(S.chirp(LO, 2)));
shot('thump', LO, () => mono(S.thump(LO)));
shot('crash', HI, () => mono(S.crash(HI)));
shot('splash', LO, () => mono(S.splash(LO)));
shot('thunderNear', LO, () => mono(S.thunder(LO, true)));
shot('thunderFar', LO, () => mono(S.thunder(LO, false)));
shot('boom', LO, () => mono(S.boom(LO)));
shot('abLight', LO, () => mono(S.abLight(LO)));
shot('cough', LO, () => mono(S.cough(LO)));
shot('bird0', LO, () => mono(S.bird(LO, 0)));
shot('bird1', LO, () => mono(S.bird(LO, 1)));
shot('uiClick', LO, () => mono(S.click(LO, 1250)));
shot('uiBack', LO, () => mono(S.click(LO, 820)));
shot('checkpoint', LO, () => mono(S.chime(LO, 0.8, [[0, 880, 0.12, 0.8], [0.09, 1318.5, 0.16, 1]])));
shot('success', LO, () => mono(S.chime(LO, 2.2, [[0, 523.25, 0.2, 0.8], [0.14, 659.25, 0.2, 0.8], [0.28, 783.99, 0.25, 0.9], [0.44, 1046.5, 0.42, 1], [0.44, 783.99, 0.42, 0.5]])));
shot('fail', LO, () => mono(S.chime(LO, 1.5, [[0, 392, 0.2, 0.9], [0.2, 329.6, 0.2, 0.9], [0.4, 246.9, 0.35, 1]], 0.4)));
shot('start', LO, () => mono(S.chime(LO, 1.1, [[0, 587.3, 0.15, 0.8], [0.13, 880, 0.25, 1]])));
shot('count', LO, () => mono(S.chime(LO, 0.35, [[0, 660, 0.05, 1]], 0.2)));
shot('go', LO, () => mono(S.chime(LO, 0.9, [[0, 1320, 0.18, 1]], 0.2)));
shot('warn', LO, () => mono(S.chime(LO, 0.6, [[0, 466, 0.07, 1], [0.13, 466, 0.09, 1]], 0.5)));

export const SOUNDS = list;

/** Synthèse complète : dans les workers si possible, sinon ici en rendant la main au navigateur entre les sons (≤ ~12 ms par tranche). */
export async function buildBank(ac, onProgress) {
  const bank = new Map();
  let t = performance.now(), part = null;
  for (let i = 0; i < list.length; i++) {
    if (i % AUDIO_CHUNK === 0) { try { part = await heavy('audio', { from: i, to: i + AUDIO_CHUNK }); } catch { part = null; } }
    const d = list[i], o = part?.[i % AUDIO_CHUNK] || d.make(), b = ac.createBuffer(o.ch.length, o.ch[0].length, d.sr);
    for (let c = 0; c < o.ch.length; c++) b.getChannelData(c).set(o.ch[c]);
    bank.set(d.name, { buffer: b, loop: d.loop, rpm: o.rpm || 0 });
    if (performance.now() - t > 12) { onProgress?.((i + 1) / list.length); await new Promise((r) => setTimeout(r, 0)); t = performance.now(); }
  }
  onProgress?.(1);
  return bank;
}
