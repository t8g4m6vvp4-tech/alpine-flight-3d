import * as THREE from 'three';
import { SPECS } from '../physics/aircraftSpecs.js';
import { makeMaterials } from './kit.js';
import { buildTrainer } from './trainer.js';
import { buildAero } from './aero.js';
import { buildFighter } from './fighter.js';

const BUILD = { trainer: buildTrainer, aero: buildAero, fighter: buildFighter };
const V = (p) => new THREE.Vector3(p[0], p[1], p[2]);
const pause = () => new Promise((r) => setTimeout(r, 0));

/**
 * Construit le modèle complet d'un avion.
 * → { group, anchors, update(dt, state, controls), setCockpitView(bool), dispose() }
 * anchors : nozzles[], wingtips[gauche, droite], cockpitEye, gear[] (points de contact), prop, exhausts[],
 *           navLights { left, right, tail, beacon }, landingLights[].
 */
export async function createAircraftVisual(id, ctx) {
  const spec = SPECS[id] || SPECS.trainer;
  const q = ctx.quality || {};
  const texSize = (q.textureSize || 1024) < 1024 ? 1024 : 2048;
  const m = BUILD[spec.id](spec, ctx, texSize);
  await pause();
  const M = makeMaterials(m.atlas, ctx, { paint: m.paint, glass: m.glass });
  M.mats.panel = m.instruments.mat;
  Object.assign(M.mats, m.extraMaterials);
  const group = m.kit.build(M.mats);
  group.name = 'aircraft:' + spec.id;
  group.add(m.lights.points);
  if (m.disc) group.add(m.disc.mesh);
  await pause();
  m.onBuilt?.();

  const tip = spec.wingtip, L = m.lights.lights.filter((l) => l.kind === 'nav');
  const anchors = {
    nozzles: (spec.nozzles || []).map((n) => new THREE.Vector3(n.x, n.y, n.z)),
    wingtips: [new THREE.Vector3(-tip.x, tip.y, tip.z), new THREE.Vector3(tip.x, tip.y, tip.z)],
    cockpitEye: V(m.anchors.cockpitEye),
    gear: spec.wheels.map((w) => new THREE.Vector3(w.x, w.y, w.z)),
    prop: m.anchors.prop ? V(m.anchors.prop) : null,
    exhausts: (m.anchors.exhausts || []).map(V),
    navLights: { right: V(L[0].p), left: V(L[1].p), tail: V(L[2].p), beacon: V(m.lights.lights.find((l) => l.kind === 'beacon').p) },
    landingLights: m.lights.lights.filter((l) => l.kind === 'landing').map((l) => V(l.p)),
  };

  let cockpit = false, landing = 0;
  const light = { night: 0, landing: 0 };
  const offQuality = ctx.bus?.on?.('quality', (p) => M.setQuality(p));
  const head = m.head.node;
  return {
    group, anchors, triangles: m.kit.tris,
    update(dt, state, controls) {
      m.animate(dt, state, controls);
      const gearOut = (state.gear ?? 1) > 0.9 ? 1 : 0;
      landing += ((gearOut && state.engineOn !== false ? 1 : 0) - landing) * Math.min(1, dt * 4);
      light.night = ctx.env?.night || 0; light.landing = landing;
      m.lights.update(dt, light);
      const av = state.angularVelocity;
      if (av && !cockpit) {
        // La tête du pilote accompagne la manœuvre.
        const k = Math.min(1, dt * 6), g = (state.gForce ?? 1) - 1;
        head.rotation.x += (Math.max(-0.3, Math.min(0.25, av.x * 0.25 - g * 0.025)) - head.rotation.x) * k;
        head.rotation.y += (Math.max(-0.5, Math.min(0.5, av.y * 0.8 + av.z * 0.12)) - head.rotation.y) * k;
        head.rotation.z += (Math.max(-0.3, Math.min(0.3, -av.z * 0.12)) - head.rotation.z) * k;
      }
      if (cockpit) m.instruments.update(dt, state);
    },
    setCockpitView(on) {
      cockpit = !!on;
      head.visible = !cockpit;
      for (const p of m.kit.parts) if (p.meshes?.glass) p.meshes.glass.visible = !cockpit;
      for (const p of m.cockpitHide || []) p.node.visible = !cockpit;
      if (m.setCockpit) m.setCockpit(cockpit);
    },
    dispose() {
      offQuality?.();
      M.dispose(); m.kit.dispose(); m.disc?.dispose(); m.instruments.dispose(); m.lights.points.geometry.dispose(); m.lights.mat.dispose(); m.dispose?.();
    },
  };
}
