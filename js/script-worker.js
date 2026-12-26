/*
 * Betik iş parçacığı: kullanıcının betiği yalnız burada çalışır.
 *   - DOM yok, Node yok, dosya yok; ağ çağrıları kapatılır (importScripts, fetch, XMLHttpRequest…).
 *   - Uygulamaya tek yol donmuş "api" nesnesidir; her çağrı arayüzde ayrıca denetlenir.
 *   - Arayüz iş parçacığını her an sonlandırabilir (Durdur, zaman aşımı).
 * Bu dosya molview:// sunucusunda kendi güvenlik ilkesiyle verilir: kod üretimine yalnız burada izin var.
 */
'use strict';

let seq = 0;
const waiting = new Map();
let stopped = false;

function callHost(path, args) {
  if (stopped) return Promise.reject(new Error('Betik durduruldu.'));
  const id = (seq += 1);
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    self.postMessage({ t: 'call', id, path, args });
  });
}

/** Yüzey ağacından donmuş api nesnesi kurar. */
function build(tree, prefix = '') {
  const obj = {};
  for (const [key, val] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    obj[key] = Array.isArray(val) ? (...args) => callHost(path, args) : build(val, path);
  }
  return Object.freeze(obj);
}

function out(kind, parts) {
  const text = parts.map((p) => {
    if (typeof p === 'string') return p;
    try { return JSON.stringify(p); } catch { return String(p); }
  }).join(' ');
  self.postMessage({ t: 'out', kind, text });
}

self.onmessage = async (ev) => {
  const m = ev.data || {};
  if (m.t === 'result') {
    const w = waiting.get(m.id);
    if (!w) return;
    waiting.delete(m.id);
    if (m.error) w.reject(new Error(m.error));
    else w.resolve(m.value);
    return;
  }
  if (m.t !== 'run') return;

  // Ağ ve kod yükleme yolları kapatılır (betikten ulaşılamaz)
  for (const name of m.blocked || []) {
    try { Object.defineProperty(self, name, { value: undefined, configurable: false, writable: false }); } catch { /* silinemiyorsa üstüne yazılamaz zaten */ }
  }
  const api = build(m.surface || {});
  const con = Object.freeze({
    log: (...a) => out('log', a), info: (...a) => out('log', a),
    warn: (...a) => out('warn', a), error: (...a) => out('error', a),
  });
  const t0 = Date.now();
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function('api', 'console', 'yaz', `"use strict";\nreturn (async () => {\n${m.code}\n})();`);
    const value = await fn(api, con, (...a) => out('log', a));
    self.postMessage({ t: 'done', ms: Date.now() - t0, value: value === undefined ? undefined : safe(value) });
  } catch (err) {
    self.postMessage({ t: 'error', ms: Date.now() - t0, error: String((err && err.message) || err), line: lineOf(err) });
  }
};

/** Sonucu aktarılabilir biçime indirger (işlev, döngüsel başvuru vb. geçmez). */
function safe(v) {
  try { return JSON.parse(JSON.stringify(v)); } catch { return String(v); }
}
/** Hata yığınından betik satır numarası. Sarmalayıcı dört satır ekler:
 *  1 "function anonymous(...", 2 ") {", 3 '"use strict";', 4 "return (async () => {". */
const WRAP_LINES = 4;
function lineOf(err) {
  const m = /<anonymous>:(\d+):/.exec(String((err && err.stack) || ''));
  return m ? Math.max(1, Number(m[1]) - WRAP_LINES) : 0;
}

self.postMessage({ t: 'ready' });
