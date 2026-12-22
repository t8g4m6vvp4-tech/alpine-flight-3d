/** Détection de plateforme. Tout accès qui peut lever une exception (iframe en bac à sable) est protégé. */
const attempt = (fn, fallback) => { try { return fn() ?? fallback; } catch { return fallback; } };

const ua = attempt(() => navigator.userAgent, '');
/** Page affichée dans une iframe (claude.ai, portail de jeux…). */
export const embedded = attempt(() => window.self !== window.top, true);
export const isIPhone = /iPhone|iPod/.test(ua);
/** iPadOS se présente comme un Mac : seul le tactile le trahit. */
export const isIOS = isIPhone || /iPad/.test(ua) || (/Macintosh/.test(ua) && attempt(() => navigator.maxTouchPoints, 0) > 1);
export const isTouch = attempt(() => matchMedia('(pointer: coarse)').matches, false);

export function isStandalone() {
  return attempt(() => navigator.standalone === true, false)
    || attempt(() => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement, false);
}

export function hasWebGL2() {
  return attempt(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  }, false);
}

export const store = {
  get: (k) => attempt(() => localStorage.getItem(k), null),
  set: (k, v) => attempt(() => localStorage.setItem(k, v), undefined),
};
