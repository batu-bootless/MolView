/*
 * Serbest enerji iş parçacığı (Web Worker): büyük yörüngeler arayüzü dondurmadan okunur ve çözümlenir.
 * İleti: { id, op, args } → { id, result } | { id, error, code } | { id, progress, text }; { cancel: true } çalışan işi durdurur.
 */
'use strict';
importScripts('selection.js', 'map.js', 'fel-io.js', 'fel-cv.js', 'fel-core.js', 'fel-analysis.js', 'fel-session.js');

const OPS = new Set(['open', 'attach', 'series', 'analyze', 'frames', 'structure', 'profile', 'hash', 'remove', 'rename', 'info', 'count']);
let current = null;
const ch = new MessageChannel(); let wake = null; ch.port1.onmessage = () => { const f = wake; wake = null; if (f) f(); };
const session = new self.M3D.FelSession({
  onProgress: (progress, text) => { if (current != null) self.postMessage({ id: current, progress, text }); },
  pause: () => new Promise((r) => { wake = r; ch.port2.postMessage(0); }), // iptal iletisi bu arada işlenir
});
let chain = Promise.resolve();

self.onmessage = (e) => {
  const { id, op, args, cancel } = e.data || {};
  if (cancel) { session.ctl.cancelled = true; return; }
  chain = chain.then(async () => {
    current = id; session.ctl = { cancelled: false };
    try {
      if (!OPS.has(op)) throw new Error(`Bilinmeyen işlem: ${op}`);
      const r = op === 'info' ? session.info(args.id) : await session[op](args);
      self.postMessage({ id, result: r === undefined ? null : r });
    } catch (x) { self.postMessage({ id, error: String((x && x.message) || x), code: (x && x.code) || null }); }
    current = null;
  });
};
