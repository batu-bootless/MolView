#!/usr/bin/env node
/*
 * Güvenlik ve mevzuat paketi: tools/.cache/safety/<başlık>/*.json → data/pack/safety*.pak
 * Yalnızca kütüphanedeki (çekirdek + genişletilmiş) CID'ler tutulur.
 * Çıktı:
 *   safety.pak        dizin: { v, built, total, shard, shards, cids: [sıralı CID], pictos: [kod] }
 *   safety-{i}.pak    kayıtlar: cid sırasına göre [ { pic, sig, h, p, clp, svhc, rest, reg, un, dot, flash, react, store } ]
 * Uygulama CID → satır ikili aramayla bulur (cids dizisi). Piktogram ve kod listeleri js/safety.js'te.
 * Kullanım: node tools/build_safety.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const CACHE = path.join(__dirname, '.cache/safety');
const PACK = path.join(ROOT, 'data/pack');
const SHARD = 50000;

const CLP_SOURCE = 'Regulation (EC) No 1272/2008 of the European Parliament and of the Council';

function libraryCids() {
  const set = new Set();
  const idx = JSON.parse(fs.readFileSync(path.join(PACK, 'index.json'), 'utf8'));
  for (const k of Object.keys(idx.entries)) if (k.startsWith('cid:')) set.add(Number(k.slice(4)));
  // Genişletilmiş kütüphanenin CID'leri (xl-c*.bin: Int32 dizisi)
  const meta = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PACK, 'xl.pak'))).toString('utf8'));
  for (let i = 0; i < meta.cid.length; i++) {
    const b = fs.readFileSync(path.join(PACK, `xl-c${i}.bin`));
    const v = new Int32Array(b.buffer, b.byteOffset, b.length / 4);
    for (const cid of v) set.add(cid);
  }
  return set;
}

function* records(key) {
  const dir = path.join(CACHE, key);
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir).sort()) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const rec of d.Annotations?.Annotation || []) yield rec;
  }
}

const strings = (dd) => (dd?.Value?.StringWithMarkup || []).map((s) => s.String || '');
const field = (rec, name) => rec.Data.find((d) => d.Name === name);
const codesFrom = (dd, re) => {
  const out = [];
  for (const s of dd?.Value?.StringWithMarkup || []) for (const m of s.Markup || []) {
    const u = m.URL || '';
    const mm = u.match(re);
    if (mm) out.push(mm[1]);
  }
  return out;
};

function main() {
  const lib = libraryCids();
  console.log(`Kütüphane CID: ${lib.size}`);
  const rows = new Map(); // cid → kayıt

  const touch = (cid) => {
    if (!lib.has(cid)) return null;
    if (!rows.has(cid)) rows.set(cid, {});
    return rows.get(cid);
  };
  const cidsOf = (rec) => rec.LinkedRecords?.CID || [];

  // GHS: piktogram, uyarı kelimesi, H, P
  for (const rec of records('ghs')) {
    const clp = rec.SourceName === CLP_SOURCE;
    const pic = codesFrom(field(rec, 'Pictogram(s)'), /\/(GHS0[1-9])\.svg/);
    const sig = (strings(field(rec, 'Signal'))[0] || '').trim();
    const h = codesFrom(field(rec, 'GHS Hazard Statements'), /#(H\d{3}[A-Za-z]*|EUH\d{3}[A-Za-z]*)/);
    const pField = field(rec, 'Precautionary Statement Codes');
    // Ham metinde HTML parçaları ve köşeli parantez olabilir; yalnızca P kodu kalıplarını al
    const p = pField ? [...new Set(((strings(pField)[0] || '').match(/P\d{3}(?:\+P\d{3})*/g) || []))] : [];
    for (const cid of cidsOf(rec)) {
      const r = touch(cid);
      if (!r) continue;
      // Uyumlaştırılmış/CLP kaynağı varsa onu tercih et; yoksa ilk kaynağı al
      if (clp || !r.h) {
        if (pic.length) r.pic = pic;
        if (sig) r.sig = /danger/i.test(sig) ? 'D' : 'W';
        if (h.length) r.h = h;
        if (p.length) r.p = p;
        if (clp) r.clp = 1;
      }
    }
  }

  // Mevzuat: SVHC, Ek XVII kısıtlama, REACH kayıt
  for (const rec of records('reg')) {
    const svhcF = field(rec, 'REACH Substances of Very High Concern (SVHC)');
    const restF = field(rec, 'REACH Restricted Substance');
    const regF = field(rec, 'REACH Registered Substance');
    const ecFrom = (txt) => (txt.match(/EC:\s*([\d-]+)/) || [])[1] || null;
    let svhc = null;
    if (svhcF) {
      const t = strings(svhcF).join(' ');
      svhc = {
        ec: ecFrom(t),
        reason: (t.match(/Reason for inclusion:\s*([^|]+)/) || [])[1]?.trim().slice(0, 120) || null,
        date: (t.match(/Date of inclusion:\s*>?([0-9A-Za-z-]+)/) || [])[1] || null,
      };
    }
    const rest = restF ? 1 : 0;
    const reg = regF ? ecFrom(strings(regF).join(' ')) : null;
    if (!svhc && !rest && !reg) continue;
    for (const cid of cidsOf(rec)) {
      const r = touch(cid);
      if (!r) continue;
      if (svhc) r.svhc = svhc;
      if (rest) r.rest = 1;
      if (reg) r.reg = reg;
    }
  }

  // Taşıma: UN numarası, DOT tehlike sınıfı
  for (const rec of records('un')) {
    const un = (strings(rec.Data[0])[0] || '').match(/\b(\d{4})\b/);
    if (!un) continue;
    for (const cid of cidsOf(rec)) {
      const r = touch(cid);
      if (r && !r.un) r.un = Number(un[1]);
    }
  }
  for (const rec of records('dot')) {
    const t = strings(rec.Data[0]).join(' ');
    const cls = t.match(/Hazard Class:?\s*([0-9.]+)/) || t.match(/\bClass\s*([0-9.]+)/);
    if (!cls) continue;
    for (const cid of cidsOf(rec)) {
      const r = touch(cid);
      if (r && !r.dot) r.dot = cls[1];
    }
  }

  // Parlama noktası (°C'ye çevir)
  for (const rec of records('flash')) {
    const t = strings(rec.Data[0])[0] || '';
    let c = null;
    const mc = t.match(/(-?\d+(?:\.\d+)?)\s*°?\s*C/);
    const mf = t.match(/(-?\d+(?:\.\d+)?)\s*°?\s*F/);
    if (mc) c = Math.round(Number(mc[1]));
    else if (mf) c = Math.round(((Number(mf[1]) - 32) * 5) / 9);
    if (c === null) continue;
    for (const cid of cidsOf(rec)) {
      const r = touch(cid);
      if (r && r.flash === undefined) r.flash = c;
    }
  }

  // Reaktif gruplar (CAMEO), boru ile ayrılmış
  for (const rec of records('react')) {
    const groups = (strings(rec.Data[0])[0] || '').split('|').map((x) => x.trim()).filter(Boolean);
    if (!groups.length) continue;
    for (const cid of cidsOf(rec)) {
      const r = touch(cid);
      if (r && !r.react) r.react = groups.slice(0, 12);
    }
  }

  // Güvenli depolama / depolama koşulları (GBF için kısa metin)
  for (const key of ['store', 'storecond']) {
    for (const rec of records(key)) {
      const t = strings(rec.Data[0])[0] || '';
      if (!t) continue;
      for (const cid of cidsOf(rec)) {
        const r = touch(cid);
        if (r && !r.store) r.store = t.slice(0, 300);
      }
    }
  }

  // Boş kayıtları at (yalnızca lib'de olup hiç veri gelmeyenler)
  for (const [cid, r] of rows) if (!Object.keys(r).length) rows.delete(cid);

  const cids = [...rows.keys()].sort((a, b) => a - b);
  console.log(`Güvenlik verisi olan molekül: ${cids.length}`);
  const list = cids.map((c) => rows.get(c));

  for (const f of fs.readdirSync(PACK)) if (/^safety(-\d+)?\.pak$/.test(f)) fs.unlinkSync(path.join(PACK, f));
  const shards = Math.ceil(cids.length / SHARD) || 1;
  const write = (name, obj) => {
    const gz = zlib.gzipSync(JSON.stringify(obj), { level: 9 });
    fs.writeFileSync(path.join(PACK, name), gz);
    return gz.length;
  };
  let bytes = 0;
  for (let s = 0; s < shards; s++) bytes += write(`safety-${s}.pak`, list.slice(s * SHARD, (s + 1) * SHARD));
  bytes += write('safety.pak', { v: 1, built: new Date().toISOString().slice(0, 10), total: cids.length, shard: SHARD, shards, cids });

  // Kapsama istatistikleri
  const stat = (f) => list.filter(f).length;
  console.log(`  GHS sınıflaması: ${stat((r) => r.h)}, SVHC: ${stat((r) => r.svhc)}, Ek XVII kısıtlı: ${stat((r) => r.rest)}, UN no: ${stat((r) => r.un)}, reaktif grup: ${stat((r) => r.react)}`);
  console.log(`safety: ${cids.length} molekül, ${shards} parça · ${(bytes / 1048576).toFixed(1)} MB gzip`);
}

main();
