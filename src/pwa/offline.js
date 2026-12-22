import { embedded } from './env.js';

/**
 * Service worker : installation, progression du téléchargement hors connexion, mise à jour.
 * onStatus({ supported, offlineReady, progress (0..1), updateAvailable, justInstalled })
 */
export class Offline {
  constructor(onStatus) {
    this.status = { supported: false, offlineReady: false, progress: 0, updateAvailable: false, justInstalled: false };
    this._notify = (patch) => { Object.assign(this.status, patch); onStatus(this.status); };
    this._reg = null;
    this._lastCheck = 0;
  }

  async register() {
    if (!import.meta.env.PROD || embedded) return;
    try {
      const sw = navigator.serviceWorker;           // lève une exception en bac à sable
      if (!sw || !isSecureContext) return;
      this._sw = sw;
      sw.addEventListener('message', ({ data }) => {
        if (data?.type === 'precache') this._notify({ progress: data.done / data.total });
      });
      const first = !(await sw.getRegistration(document.baseURI))?.active;
      this._notify({ supported: true });
      const reg = await sw.register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' });
      this._reg = reg;
      this._lastCheck = Date.now();
      if (reg.waiting) this._notify({ updateAvailable: true });
      reg.addEventListener('updatefound', () => this._watch(reg.installing));
      this._watch(reg.installing);
      await sw.ready;
      this._notify({ offlineReady: true, progress: 1, justInstalled: first });
    } catch { /* indisponible : le jeu fonctionne simplement en ligne */ }
  }

  _watch(worker) {
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && this._reg.active) this._notify({ updateAvailable: true });
    });
  }

  /** Cherche une nouvelle version, au plus toutes les 30 minutes. */
  check() {
    if (!this._reg || Date.now() - this._lastCheck < 18e5) return;
    this._lastCheck = Date.now();
    this._reg.update().catch(() => {});
  }

  /** Active la version en attente, puis recharge. */
  applyUpdate(beforeReload) {
    const w = this._reg?.waiting;
    let gone = false;
    const reload = () => { if (!gone) { gone = true; beforeReload?.(); location.reload(); } };
    if (!w) { reload(); return; }
    this._sw.addEventListener('controllerchange', reload, { once: true });
    w.postMessage({ type: 'activate' });
    setTimeout(reload, 4000);
  }
}
