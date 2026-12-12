/*
 * Hacim verisi iş parçacığı: temel fonksiyon değerlendirmesini arayüzü kilitlemeden yapar (js/cube-gen.js kullanır).
 * İleti: {id, basis, grid, whats} → ilerleme {id, progress} ve sonuç {id, done, outs: Float32Array[]} ya da {id, error}.
 */
/* eslint-env worker */
importScripts('gto.js');

self.onmessage = (ev) => {
  const { id, basis, grid, whats } = ev.data || {};
  try {
    let last = -1;
    const outs = self.M3D.GTO.evalGridMany(basis, grid, whats, (f) => {
      const p = Math.floor(f * 50);
      if (p !== last) { last = p; self.postMessage({ id, progress: f }); }
    });
    self.postMessage({ id, done: true, outs }, outs.map((o) => o.buffer));
  } catch (e) {
    self.postMessage({ id, error: String((e && e.message) || e) });
  }
};
