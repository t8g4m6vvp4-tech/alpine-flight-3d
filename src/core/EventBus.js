export class EventBus {
  #m = new Map();
  on(name, fn) {
    let s = this.#m.get(name);
    if (!s) this.#m.set(name, (s = new Set()));
    s.add(fn);
    return () => s.delete(fn);
  }
  emit(name, data) {
    const s = this.#m.get(name);
    if (!s) return;
    for (const fn of s) {
      try { fn(data); } catch (e) { console.error(`[bus:${name}]`, e); }
    }
  }
}
