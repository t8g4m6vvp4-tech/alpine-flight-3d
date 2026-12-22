/** Atmosphère standard (troposphère + basse stratosphère). Écrit dans `out` : rho, a (célérité), sigma, T. */
export const RHO0 = 1.225;
export function isa(y, out) {
  const h = y < -200 ? -200 : y > 20000 ? 20000 : y;
  let T, sigma;
  if (h < 11000) { T = 288.15 - 0.0065 * h; sigma = Math.pow(T / 288.15, 4.2559); }
  else { T = 216.65; sigma = 0.29708 * Math.exp((11000 - h) / 6341.6); }
  out.T = T; out.sigma = sigma; out.rho = RHO0 * sigma; out.a = Math.sqrt(401.874 * T);
  return out;
}
