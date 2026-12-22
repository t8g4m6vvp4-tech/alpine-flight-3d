import { hasWebGL2 } from './env.js';

/**
 * Écran de chargement. Le visuel est dans index.html (affiché avant tout JavaScript) ;
 * ce module l'anime : progress(p, label), done(), error(e).
 */
const TIPS = [
  'Au décollage : pleine puissance, garde l’axe de la piste, puis tire doucement sur le manche.',
  'L’avion décroche ? Pousse sur le manche, remets les gaz, puis redresse en douceur.',
  'Les volets font voler plus lentement : un cran au décollage, tout sorti à l’atterrissage.',
  'Un virage serré coûte de la vitesse. Ajoute des gaz avant d’incliner l’avion.',
  'En finale, vise le seuil de piste et tiens une pente régulière d’environ 3°.',
  'Juste avant de toucher, réduis les gaz et relève un peu le nez : c’est l’arrondi.',
  'Près des crêtes, le vent crée des turbulences. Prends de la hauteur avant de les franchir.',
  'Ne t’engage dans une vallée étroite que si tu as la place d’y faire demi-tour.',
  'Le train rentré réduit la traînée. Pense à le ressortir avant de te poser !',
  'Pose-toi face au vent : tu touches moins vite et tu freines plus court.',
];

function explain(e) {
  const msg = String(e?.message || e || '');
  if (!hasWebGL2()) {
    return ['WebGL 2 est indisponible', 'Le jeu en a besoin pour afficher la 3D. Mets iOS à jour (16.4 ou plus récent), désactive le mode Isolement pour ce site ou ferme quelques onglets, puis réessaie.'];
  }
  let offline = false;
  try { offline = navigator.onLine === false; } catch { /* inconnu */ }
  if (offline) return ['Pas de connexion', 'La première ouverture du jeu nécessite internet. Reconnecte-toi, puis réessaie.'];
  if (/fetch|import|module|network|load|HTTP|réseau/i.test(msg)) return ['Chargement interrompu', 'Un fichier du jeu n’est pas arrivé. Vérifie ta connexion, puis réessaie.'];
  return ['Le jeu n’a pas pu démarrer', msg ? `Détail : ${msg.slice(0, 160)}` : 'Une erreur inattendue s’est produite.'];
}

export function createSplash() {
  const boot = window.__splash;
  const el = boot?.el || document.getElementById('splash');
  if (!el) return { progress() {}, done() {}, error() {} };
  if (boot) boot.booted = true;
  const label = el.querySelector('.sp-label'), pct = el.querySelector('.sp-pct');
  const bar = el.querySelector('.sp-bar'), tip = el.querySelector('.sp-tip');
  const capture = new URLSearchParams(location.search).has('capture');
  let best = 0, shownPct = -1, closed = false;

  let i = Math.floor(Math.random() * TIPS.length);
  tip.textContent = TIPS[i];
  const tipTimer = setInterval(() => {
    tip.classList.add('off');
    setTimeout(() => { i = (i + 1) % TIPS.length; tip.textContent = TIPS[i]; tip.classList.remove('off'); }, 380);
  }, 5500);

  return {
    progress(p, text) {
      if (closed) return;
      best = Math.max(best, Math.min(1, p || 0));      // la barre ne recule jamais
      const n = Math.round(best * 100);
      if (n !== shownPct) {
        shownPct = n;
        el.style.setProperty('--p', Math.max(0.04, best).toFixed(3));
        pct.textContent = `${n} %`;
        bar.setAttribute('aria-valuenow', n);
      }
      if (text && label.textContent !== text) label.textContent = text;
    },
    done() {
      if (closed) return;
      closed = true;
      clearInterval(tipTimer);
      if (capture) { el.remove(); return; }
      // Laisse la barre se remplir et la première image du jeu s'afficher avant le fondu.
      setTimeout(() => {
        el.classList.add('out');
        setTimeout(() => el.remove(), 950);
      }, 420);
    },
    error(e) {
      closed = true;
      clearInterval(tipTimer);
      el.classList.remove('out');
      const [title, text] = explain(e);
      if (boot) boot.fail(title, text);
      else label.textContent = `${title}. ${text}`;
    },
  };
}
