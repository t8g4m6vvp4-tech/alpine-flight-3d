export function createSplash(root) {
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:#0a1420;z-index:100';
  root.appendChild(el);
  return {
    progress(p, label) { el.textContent = `${label} ${Math.round(p * 100)} %`; },
    done() { el.remove(); },
    error(e) { el.textContent = 'Erreur : ' + (e?.message || e); },
  };
}
