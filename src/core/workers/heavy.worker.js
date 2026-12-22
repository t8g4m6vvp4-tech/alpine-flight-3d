import { TASKS } from './tasks.js';

const buffers = (v, set) => { if (ArrayBuffer.isView(v)) set.add(v.buffer); else if (v && typeof v === 'object') for (const k in v) buffers(v[k], set); return set; };
self.onmessage = async ({ data: { id, task, arg } }) => {
  try { const r = await TASKS[task](arg); self.postMessage({ id, r }, [...buffers(r, new Set())]); } catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
};
