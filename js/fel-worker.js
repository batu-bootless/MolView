/*
 * Serbest enerji iş parçacığı (Web Worker): büyük yörüngeler arayüzü dondurmadan okunur ve çözümlenir.
 * İleti: { id, op, args } → { id, result } | { id, error, code } | { id, progress, text }; { cancel: true } çalışan işi durdurur.
 */
'use strict';
importScripts('selection.js', 'map.js', 'fel-io.js', 'fel-cv.js', 'fel-core.js', 'fel-analysis.js', 'fel-session.js', 'mini-md.js', 'fel-sample.js');

const OPS = new Set(['open', 'attach', 'series', 'analyze', 'frames', 'structure', 'profile', 'hash', 'remove', 'rename', 'info', 'count', 'sample']);
let current = null;
const ch = new MessageChannel(); let wake = null; ch.port1.onmessage = () => { const f = wake; wake = null; if (f) f(); };
const pause = () => new Promise((r) => { wake = r; ch.port2.postMessage(0); }); // iptal iletisi bu arada işlenir
const session = new self.M3D.FelSession({
  onProgress: (progress, text) => { if (current != null) self.postMessage({ id: current, progress, text }); },
  pause,
});
/** Sahnedeki molekülden kare üretimi (js/fel-sample.js); durdurulunca o ana kadarki kareler döner. */
const sample = ({ mol, o }) => self.M3D.FelSample.collect(mol, o, { tick: (p, i, n) => self.postMessage({ id: current, progress: p, text: `Örnekleniyor: ${i} / ${n} kare` }), pause, stopped: () => session.ctl.cancelled });
let chain = Promise.resolve();

self.onmessage = (e) => {
  const { id, op, args, cancel } = e.data || {};
  if (cancel) { session.ctl.cancelled = true; return; }
  chain = chain.then(async () => {
    current = id; session.ctl = { cancelled: false };
    try {
      if (!OPS.has(op)) throw new Error(`Bilinmeyen işlem: ${op}`);
      const r = op === 'info' ? session.info(args.id) : op === 'sample' ? await sample(args) : await session[op](args);
      self.postMessage({ id, result: r === undefined ? null : r });
    } catch (x) { self.postMessage({ id, error: String((x && x.message) || x), code: (x && x.code) || null }); }
    current = null;
  });
};
