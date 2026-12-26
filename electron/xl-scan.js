/*
 * Genişletilmiş kütüphanede yapı taraması (ana süreç tarafı): iş parçacığı havuzu.
 * Hazırlık ve bellekte dizin yoktur; SMILES parçaları diskten sırayla açılıp taranır.
 *
 *   const S = createScanner({ dir, meta, worker, log })
 *   S.start({ op: 'sub', query: { kind, text } } | { op: 'sim', smiles, top, min }) → no
 *   await S.next(no, { max })  → { items: [[satır, SMILES, puan?]], done, total, end }
 *        sub: ön elemeden geçenler satır sırasıyla (kesin denetim çağırana ait), sim: sonda en yüksek puanlılar
 *   S.stop(no)
 *   await S.locate(SMILES)     → satır | null
 */
'use strict';
const os = require('os');
const { Worker } = require('worker_threads');

const IDLE_MS = 45000;

function createScanner({ dir, meta, worker, log = console, threads = Math.max(1, Math.min(12, os.cpus().length - 1)) }) {
  const pool = []; // { w, job }
  const scans = new Map();
  let seq = 0;
  let idle = null;

  function spawn() {
    const w = new Worker(worker, { workerData: { dir, meta } });
    const slot = { w, job: null };
    const lost = (e) => {
      const i = pool.indexOf(slot);
      if (i < 0) return;
      pool.splice(i, 1);
      const s = slot.job && scans.get(slot.job.id);
      if (s) fail(s, (e && e.message) || 'Yapı araması durdu.');
      pump();
    };
    w.on('message', (m) => {
      slot.job = null;
      const s = scans.get(m.id);
      if (s) {
        if (m.error) fail(s, m.error);
        else s.take(m);
      }
      pump();
    });
    w.on('error', (e) => { log.error('Yapı araması iş parçacığı:', e); lost(e); });
    w.on('exit', () => lost());
    w.unref();
    pool.push(slot);
  }

  // Boştaki iş parçacıklarına sıradaki parçaları dağıtır (kısa "exact" aramaları önce)
  function pump() {
    const list = [...scans.values()].sort((a, b) => (b.op === 'exact') - (a.op === 'exact') || a.id - b.id);
    const todo = list.reduce((n, s) => n + s.open(), 0);
    while (pool.length < Math.min(threads, todo + pool.filter((p) => p.job).length)) spawn();
    for (const slot of pool) {
      if (slot.job) continue;
      const s = list.find((x) => x.open());
      if (!s) break;
      slot.job = { id: s.id, shard: s.nextShard++, spec: s.spec, lim: s.lim };
      slot.w.postMessage(slot.job);
    }
    clearTimeout(idle);
    if (!scans.size) {
      idle = setTimeout(() => { for (const p of pool.splice(0)) p.w.terminate(); }, IDLE_MS);
      if (idle.unref) idle.unref();
    }
  }
  function fail(s, message) {
    s.error = new Error(message);
    s.wake();
  }

  function make(spec) {
    const s = {
      id: ++seq,
      op: spec.op,
      spec,
      lim: 0,
      nextShard: 0,
      done: 0,
      error: null,
      waiters: [],
      wake() { for (const f of s.waiters.splice(0)) f(); },
      changed: () => new Promise((r) => s.waiters.push(r)),
      open: () => (s.error || s.nextShard >= meta.shards ? 0 : meta.shards - s.nextShard),
    };
    scans.set(s.id, s);
    return s;
  }
  const dec = new TextDecoder('latin1');
  const simCache = new Map(); // son benzerlik taramalarının sonucu (en çok 8)

  function start(spec) {
    // Aynı anda tek alt yapı/benzerlik taraması: yenisi eskisini durdurur
    for (const s of [...scans.values()]) if (s.op !== 'exact') stop(s.id);
    if (spec.op === 'sub') {
      const s = make({ op: 'sub', query: { kind: String(spec.query.kind), text: String(spec.query.text) } });
      s.ready = new Map(); // parça → sonuç (sırası gelince verilir)
      s.at = 0;
      s.pos = 0;
      s.cur = null;
      s.take = (m) => { s.ready.set(m.shard, m); s.done++; s.wake(); };
      // Okunandan en çok birkaç parça ileride olunur: sık bulunan yapılarda boşuna taranmaz, bellek sabit kalır
      s.open = () => (s.error ? 0 : Math.max(0, Math.min(meta.shards, s.at + 3 * threads) - s.nextShard));
    } else if (spec.op === 'sim') {
      const key = `${spec.smiles}|${spec.top || 50}|${spec.min || 0.3}`;
      const hit = simCache.get(key);
      if (hit) { // aynı molekülün benzerleri yeniden taranmaz
        const s = make({ op: 'sim', smiles: String(spec.smiles) });
        s.best = hit;
        s.done = meta.shards;
        s.nextShard = meta.shards;
        s.take = () => {};
        return s.id;
      }
      const s = make({ op: 'sim', smiles: String(spec.smiles) });
      s.key = key;
      s.keep = Math.max(1000, 10 * (spec.top || 50));
      s.top = Math.max(1, spec.top || 50);
      s.sent = 0; // en son gönderilen ara sonuçların zamanı
      s.lim = Math.max(50, Math.round(1000 * (spec.min || 0.3)) - 60); // kaba puan payı; kesin puanı kimya motoru verir
      s.best = [];
      s.take = (m) => {
        if (m.rows.length) {
          const t = dec.decode(m.text).split('\n');
          for (let i = 0; i < t.length; i++) s.best.push([m.rows[i], t[i], m.scores[i] / 1000]);
          s.best.sort((a, b) => b[2] - a[2] || a[0] - b[0]);
          s.best.length = Math.min(s.best.length, s.keep);
          if (s.best.length === s.keep) s.lim = Math.max(s.lim, Math.floor(1000 * s.best[s.keep - 1][2])); // eşik yükselir
        }
        s.done++;
        s.wake();
      };
    } else throw new Error('Bilinmeyen tarama.');
    pump();
    return seq;
  }

  async function next(id, { max = 1000 } = {}) {
    const s = scans.get(id);
    if (!s) return { items: [], done: 0, total: meta.shards, end: true, stopped: true };
    const state = (items, end) => {
      const r = { items, done: s.op === 'sub' ? s.at : s.done, total: meta.shards, end };
      if (end) {
        if (s.op === 'sim' && s.key && !s.error) {
          simCache.set(s.key, items);
          if (simCache.size > 8) simCache.delete(simCache.keys().next().value);
        }
        stop(id);
      }
      return r;
    };
    if (s.op === 'sim') {
      if (!s.error && s.done < meta.shards) {
        await Promise.race([s.changed(), new Promise((r) => setTimeout(r, 250))]);
        await new Promise((r) => setTimeout(r, 60)); // ilerleme bildirimleri seyrek olsun
      }
      if (s.error) { stop(id); throw s.error; }
      if (s.done >= meta.shards) return state(s.best, true);
      // Tarama sürerken de eldeki en iyiler verilir: sonuçlar bulundukça listelenir (en çok 1,2 sn'de bir)
      if (s.best.length && Date.now() - s.sent > 1200) { s.sent = Date.now(); return state(s.best.slice(0, s.top), false); }
      return state([], false);
    }
    const items = [];
    while (items.length < max && s.at < meta.shards) {
      if (s.error) { stop(id); throw s.error; }
      if (!scans.has(id)) return { items: [], done: s.at, total: meta.shards, end: true, stopped: true };
      if (!s.cur) {
        const m = s.ready.get(s.at);
        if (!m) {
          if (items.length) break; // eldekiler hemen denetlensin
          await s.changed();
          continue;
        }
        s.ready.delete(s.at);
        s.cur = { rows: m.rows, text: m.rows.length ? dec.decode(m.text).split('\n') : [] };
        s.pos = 0;
      }
      const n = Math.min(max - items.length, s.cur.text.length - s.pos);
      for (let i = 0; i < n; i++) items.push([s.cur.rows[s.pos + i], s.cur.text[s.pos + i]]);
      s.pos += n;
      if (s.pos >= s.cur.text.length) { s.cur = null; s.at++; pump(); }
      if (!items.length && s.at % 8 === 0) break; // ilerleme bildir
    }
    return state(items, s.at >= meta.shards);
  }

  function stop(id) {
    const s = scans.get(id);
    if (!s) return;
    scans.delete(id);
    s.wake();
    pump();
  }

  async function locate(smiles) {
    const s = make({ op: 'exact', smiles: String(smiles) });
    let row = null;
    s.take = (m) => { if (m.rows.length && row === null) row = m.rows[0]; s.done++; s.wake(); };
    pump();
    while (row === null && !s.error && s.done < meta.shards) await s.changed();
    stop(s.id);
    if (s.error) throw s.error;
    return row;
  }

  return { start, next, stop, locate, close: () => { for (const p of pool.splice(0)) p.w.terminate(); } };
}

module.exports = { createScanner };
