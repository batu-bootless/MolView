/*
 * Genişletilmiş kütüphanenin ana süreç tarafı: iş parçacığını ilk çağrıda başlatır, istekleri iletir.
 * Paket dosyaları ve iş parçacığı kurulu uygulamada app.asar.unpacked altındadır (dosyadan konumla okuma).
 */
'use strict';
const path = require('path');
const { Worker } = require('worker_threads');
const { createScanner } = require('./xl-scan');

const real = (p) => p.replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked');

function createXlHost({ root, log = console }) {
  let worker = null;
  let seq = 0;
  const pending = new Map();
  function fail(message) {
    worker = null;
    for (const p of pending.values()) p.reject(new Error(message));
    pending.clear();
  }
  function start() {
    const w = new Worker(real(path.join(__dirname, 'xl-worker.js')), { workerData: { dir: real(path.join(root, 'data', 'pack')) } });
    w.on('message', ({ id, result, error }) => {
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (error) p.reject(new Error(error));
      else p.resolve(result);
    });
    w.on('error', (e) => {
      log.error('Kütüphane iş parçacığı:', e);
      if (worker === w) fail('Genişletilmiş kütüphane okunamadı.');
    });
    w.on('exit', () => { if (worker === w) fail('Genişletilmiş kütüphane kapandı.'); });
    w.unref();
    return w;
  }
  // Yapı taraması: ayrı iş parçacığı havuzu, ilk aramada kurulur
  let scanner = null;
  function scan() {
    if (!scanner) {
      scanner = host.call('meta').then((meta) => createScanner({ dir: real(path.join(root, 'data', 'pack')), meta, worker: real(path.join(__dirname, 'xl-scan-worker.js')), log }));
      scanner.catch(() => { scanner = null; });
    }
    return scanner;
  }
  const SCAN = {
    scanStart: (S, a) => S.start(a),
    scanNext: (S, a) => S.next(a.id, a),
    scanStop: (S, a) => S.stop(a.id),
    locate: (S, a) => S.locate(a.smiles),
  };

  const host = {
    real,
    call(op, args) {
      if (Object.hasOwn(SCAN, op)) return scan().then((S) => SCAN[op](S, args || {}));
      if (!worker) worker = start();
      const id = ++seq;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({ id, op, args });
      });
    },
  };
  return host;
}

module.exports = { createXlHost, real };
