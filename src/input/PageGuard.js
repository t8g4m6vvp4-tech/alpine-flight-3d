/** Neutralise les gestes du navigateur qui gêneraient le vol. Les menus gardent leur défilement. */
export function guardPage(isFlying, root) {
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  const hard = { passive: false };
  for (const n of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(n, stop, hard);
  document.addEventListener('dblclick', stop, hard);
  document.addEventListener('contextmenu', stop);
  document.addEventListener('dragstart', stop);
  document.addEventListener('selectstart', (e) => { if (!e.target.closest?.('input,textarea')) stop(e); });
  // Bloque loupe, sélection, double-tap, retour par le bord ; n'empêche pas les Pointer Events.
  root.addEventListener('touchstart', (e) => { if (!e.target.closest?.('.afi-ed')) stop(e); }, hard);
  document.addEventListener('touchmove', (e) => { if (isFlying() || e.touches.length > 1) stop(e); }, hard);
  // Ctrl + molette = zoom de page
  addEventListener('wheel', (e) => { if (e.ctrlKey) stop(e); }, hard);
}
