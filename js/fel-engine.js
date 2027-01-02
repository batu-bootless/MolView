/*
 * Serbest enerji motoru (arayüz tarafı): js/fel-worker.js iş parçacığına söz tabanlı erişim.
 *
 *   FelEngine.call(op, args, onProgress)   open, attach, series, analyze, frames, structure, profile, hash, remove, rename, sample
 *   FelEngine.cancel()                     çalışan işi durdurur: önce nazikçe; 1,5 s içinde durmazsa iş parçacığı yeniden
 *                                          başlatılır ve yüklü veri kümeleri aynı dosyalardan yeniden açılır
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const KEEP = new Set(['open', 'attach', 'rename']); // yeniden başlatınca yinelenecek işlemler
  let worker = null; let seq = 0; let log = []; let ready = Promise.resolve(); let killer = null;
  const pending = new Map();

  function spawn() {
    worker = new Worker('js/fel-worker.js');
    worker.onmessage = (e) => {
      const m = e.data || {}; const p = pending.get(m.id); if (!p) return;
      if (m.progress != null) { if (p.onProgress) p.onProgress(m.progress, m.text); return; }
      pending.delete(m.id); if (!pending.size && killer) { clearTimeout(killer); killer = null; }
      if (m.error) { const x = new Error(m.error); x.code = m.code; p.reject(x); } else p.resolve(m.result);
    };
    worker.onerror = (e) => { e.preventDefault(); kill(`Çözümleme iş parçacığı durdu${e.message ? `: ${e.message}` : '.'}`, 'E_WORKER'); };
  }
  function kill(msg, code) {
    if (killer) { clearTimeout(killer); killer = null; }
    if (worker) worker.terminate(); worker = null; const old = [...pending.values()]; pending.clear();
    for (const p of old) { const x = new Error(msg); x.code = code; p.reject(x); }
    const redo = log; ready = (async () => { for (const [op, args] of redo) { try { await send(op, args); } catch { /* ilk seferinde de hata vermiş olabilir */ } } })();
  }
  function send(op, args, onProgress) { if (!worker) spawn(); const id = ++seq; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject, onProgress }); worker.postMessage({ id, op, args }); }); }

  async function call(op, args = {}, onProgress = null) {
    await ready; const r = await send(op, args, onProgress);
    if (op === 'remove') log = log.filter(([, a]) => a.id !== args.id);
    else if (KEEP.has(op)) { if (op === 'open') log = log.filter(([, a]) => a.id !== args.id); log.push([op, args]); }
    return r;
  }
  function cancel() { if (!worker || !pending.size) return false; worker.postMessage({ cancel: true }); if (!killer) killer = setTimeout(() => kill('İşlem iptal edildi.', 'E_CANCEL'), 1500); return true; }

  M3D.FelEngine = { available: () => typeof Worker !== 'undefined' && typeof location !== 'undefined' && /^(molview|https?):$/.test(location.protocol), call, cancel, busy: () => pending.size > 0, reset() { if (worker) worker.terminate(); worker = null; pending.clear(); log = []; ready = Promise.resolve(); } };
})(typeof window !== 'undefined' ? window : globalThis);
