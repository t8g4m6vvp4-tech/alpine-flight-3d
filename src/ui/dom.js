/** Création DOM minimale. h('button.cls', { onclick, 'aria-label': … }, enfants…) ; les chaînes deviennent du texte. */
export function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  if (tag === 'button') e.type = 'button';
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'html') e.innerHTML = v;                    // réservé à nos SVG
    else if (k === 'style') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c);
  return e;
}
/** Icône SVG (chaîne) → élément. */
export const svg = (markup, cls = 'ic') => { const s = h(`span.${cls}`, { 'aria-hidden': 'true' }); s.innerHTML = markup; return s; };
export function addStyle(id, css) {
  if (document.getElementById(id)) return;
  const s = document.createElement('style'); s.id = id; s.textContent = css; document.head.append(s);
}
/** Marges de sécurité en points, lues dans les variables --sat… de la page. */
export function readInsets(probe) {
  const s = getComputedStyle(probe), f = (v) => parseFloat(v) || 0;
  return { t: f(s.paddingTop), r: f(s.paddingRight), b: f(s.paddingBottom), l: f(s.paddingLeft) };
}
export const makeProbe = (parent) => { const p = h('div', { style: { position: 'absolute', visibility: 'hidden', width: 0, height: 0, padding: 'var(--sat,0px) var(--sar,0px) var(--sab,0px) var(--sal,0px)' } }); parent.append(p); return p; };
