/**
 * Préchauffe : dessine une fois TOUT ce qui pourra apparaître en vol (avions, météo, éclair, portes, effets, ombres).
 * Compiler les programmes ne suffit pas : sur iPhone, ANGLE ne crée les pipelines Metal et n'envoie les textures
 * qu'au premier dessin. L'état de la scène est rendu tel quel, même en cas d'erreur.
 */
export function warmUp(ctx, render) {
  const { scene, renderer, systems } = ctx, saved = [];
  const visit = (o) => {
    if (o.isLight) return;                                           // le nombre de lampes ferait tout recompiler
    const g = o.geometry, inst = g?.isInstancedBufferGeometry && g.instanceCount === 0 ? g : null, count = o.isInstancedMesh && o.count === 0;
    const range = g && g.drawRange.count === 0 ? g : null;
    saved.push(o, o.visible, o.frustumCulled, inst, count, range);
    o.visible = true; o.frustumCulled = false; if (inst) inst.instanceCount = 1; if (count) o.count = 1; if (range) range.drawRange.count = 3;
  };
  const clouds = systems.clouds, sprites = clouds?.sprites?.object, volume = clouds?.volumetric?.object, before = [sprites?.visible, volume?.visible];
  try {
    scene.traverse(visit);
    const fx = systems.fx?.group; if (fx && !fx.parent) fx.traverse(visit);
    // un seul mode de nuages à la fois : celui du préréglage
    if (sprites) sprites.visible = before[0]; if (volume) volume.visible = before[1];
    render();
  } finally {
    for (let i = 0; i < saved.length; i += 6) {
      const o = saved[i]; o.visible = saved[i + 1]; o.frustumCulled = saved[i + 2];
      if (saved[i + 3]) saved[i + 3].instanceCount = 0; if (saved[i + 4]) o.count = 0; if (saved[i + 5]) saved[i + 5].drawRange.count = 0;
    }
  }
  renderer.getContext().flush();
}

const texturesOf = (root) => {
  const s = new Set(), add = (v) => { if (v?.isTexture && !v.isRenderTargetTexture) s.add(v); };
  root.traverse((o) => { for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) { for (const k in m) add(m[k]); if (m.uniforms) for (const k in m.uniforms) add(m.uniforms[k]?.value); } });
  return s;
};
/** Libère la mémoire GPU des livrées qui ne servent plus ; three les renvoie d'elles-mêmes au prochain affichage. */
export function releaseOthers(visuals, keep) {
  const used = texturesOf(keep.group), others = [];
  for (const v of visuals) if (v !== keep) others.push(texturesOf(v.group));
  for (let i = 0; i < others.length; i++) for (const t of others[i]) if (!used.has(t) && !others.some((s, j) => j !== i && s.has(t))) t.dispose();
}
