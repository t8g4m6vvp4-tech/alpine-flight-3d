/** Mise en forme française des résultats. */
export const num = (v, n = 0) => v.toFixed(n).replace('.', ',');
export const clock = (t) => { const c = Math.max(0, Math.round(t * 100)), m = Math.floor(c / 6000), s = (c % 6000) / 100; return `${m}:${s < 10 ? '0' : ''}${num(s, 2)}`; };
export const km = (m) => (m >= 1000 ? `${num(m / 1000, 1)} km` : `${Math.round(m)} m`);
export const kmh = (v) => `${Math.round(v * 3.6)} km/h`;
