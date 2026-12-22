/**
 * Libère la copie en mémoire vive d'une grande texture calculée, une fois envoyée au GPU. Après une perte de contexte WebGL,
 * `rebuild()` (→ Promise des mêmes données) la recalcule par tranches ; la texture reste vide entre-temps, sans erreur.
 * Rend une fonction de retrait.
 */
export function releaseSource(tex, canvas, rebuild) {
  const drop = () => { if (!tex.image.data) return; tex.image.data = null; tex.source.dataReady = false; };
  const restore = async () => { if (tex.image.data) return; const d = await rebuild(); tex.image.data = d; tex.source.dataReady = true; tex.needsUpdate = true; };
  tex.onUpdate = drop; canvas.addEventListener('webglcontextrestored', restore);
  return () => canvas.removeEventListener('webglcontextrestored', restore);
}
