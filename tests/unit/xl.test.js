'use strict';
/*
 * Genişletilmiş kütüphane (data/pack/xl*.pak): boyut, bütünlük, parçaların hizası, dışlama kuralları,
 * SMILES; ve arayüzdeki sütunlu yükleyici (js/xl.js).
 */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { ROOT, loadLibrary, packIndex } = require('../helpers/data');

const readPak = (name) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/pack', `${name}.pak`))).toString('utf8'));

describe('Genişletilmiş kütüphane', () => {
  let meta;
  let names; // [[cid, tr, en|0], …] tüm satırlar
  let smiles; // [[cid, smiles], …]
  let coreCount;
  before(() => {
    meta = readPak('xl');
    names = [];
    smiles = [];
    for (let s = 0; s < meta.shards; s++) {
      for (const r of readPak(`xl-n${s}`)) names.push(r);
      for (const r of readPak(`xl-s${s}`)) smiles.push(r);
    }
    coreCount = loadLibrary().reduce((n, c) => n + c.groups.reduce((m, g) => m + g.items.length, 0), 0);
  });

  it('kütüphane toplamı en az 1.000.000; grup ve parça sayıları tutarlı', () => {
    assert.equal(meta.v, 3);
    assert.ok(coreCount + meta.total >= 1000000, `toplam ${coreCount} + ${meta.total}`);
    assert.equal(names.length, meta.total);
    assert.equal(smiles.length, meta.total);
    assert.equal(meta.shards, Math.ceil(meta.total / meta.shard));
    assert.equal(meta.groups.reduce((n, g) => n + g.n, 0), meta.total);
    assert.ok(meta.groups.every((g) => g.n > 0 && g.n <= 1000 && meta.classes[g.k]));
  });

  it('ad ve SMILES parçaları satır satır aynı CID', () => {
    for (let i = 0; i < names.length; i++) if (names[i][0] !== smiles[i][0]) assert.fail(`satır ${i}: ${names[i][0]} ≠ ${smiles[i][0]}`);
  });

  it('sınıflar kütüphanenin ilgili kategorilerine dağıtılmış; başlıklarda marka adı yok', () => {
    const cats = new Set(loadLibrary().map((c) => c.title));
    cats.add('Anorganik Kimya'); // genişletilmiş kütüphanenin karbonsuz bileşiklerle eklediği yeni kategori
    for (const c of meta.classes) {
      assert.ok(cats.has(c.c), `bilinmeyen kategori: ${c.c}`);
      assert.doesNotMatch(`${c.t} ${c.e}`, /pubchem/i);
    }
    const per = {};
    for (const g of meta.groups) per[meta.classes[g.k].c] = (per[meta.classes[g.k].c] || 0) + g.n;
    for (const c of ['Organik Kimya', 'Biyokimya', 'Doğal Ürünler', 'Gıda Kimyası', 'Tarım ve Çevre Kimyası', 'İlaçlar'])
      assert.ok(per[c] > 100, `${c}: ${per[c]}`);
    assert.ok(per['Doğal Ürünler'] > 20000 && per['Biyokimya'] > 20000, JSON.stringify(per));
    // Aynı sınıfta aynı aralık etiketi iki kez yok
    const seen = new Set();
    for (const g of meta.groups) {
      const k = `${g.k}|${g.r}`;
      assert.ok(!seen.has(k), `tekrarlı aralık: ${meta.classes[g.k].t} ${g.r}`);
      seen.add(k);
    }
  });

  it('tekrar yok; çekirdek kütüphaneyle çakışma yok', () => {
    const cids = new Set(names.map((r) => r[0]));
    assert.equal(cids.size, names.length);
    assert.equal(new Set(smiles.map((r) => r[1])).size, smiles.length);
    const core = Object.keys(packIndex().entries).filter((k) => k.startsWith('cid:'));
    assert.equal(core.filter((k) => cids.has(Number(k.slice(4)))).length, 0);
  });

  it('adlar dolu; patlayıcı ve kimyasal silah adları yok', () => {
    const bad = /\b(sarin|soman|tabun|VX|novichok|mustard gas|lewisite|trinitrotoluene|RDX|HMX|PETN|TATP)\b/i;
    for (const [cid, tr, en] of names) {
      if (!(tr && tr.length <= 170)) assert.fail(`ad: ${cid}`);
      if (bad.test(tr) || bad.test(en || '')) assert.fail(`${cid} ${tr}`);
    }
  });

  it('SMILES RDKit ile okunuyor; organikler tek bileşenli (örneklem)', async () => {
    const RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
    const step = Math.floor(smiles.length / 1500);
    for (let i = 0; i < smiles.length; i += step) {
      const smi = smiles[i][1];
      // Anorganik (karbonsuz) tuz/organometalikler uygulamada OpenChemLib ile 3B'ye çevrilir;
      // RDKit MinimalLib bu yapılarda tutarsız (geçerlilik/kanoniklik), bu yüzden katı RDKit
      // kontrolü yalnızca karbonlu (organik) yapılara uygulanır — asıl kalite garantisi oradadır.
      if (!/C(?![a-z])|c/.test(smi)) continue; // gerçek karbon: C+küçük harf (Cl, Ca, Cr…) elenir
      assert.ok(!smi.includes('.'), smi);
      const m = RD.get_mol(smi);
      assert.ok(m && m.is_valid(), smi);
      assert.equal(m.get_smiles(), smi, 'kanonik SMILES');
      m.delete();
    }
  });

  it('arayüz yükleyicisi (js/xl.js): CID → satır, ad → satır, süzgeç, gruplar', async () => {
    require(path.join(ROOT, 'js/xl.js'));
    const normalizeKey = (s) => String(s).toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    // Önceden hesaplanmış ikili dizin (xl-idx.pak) ham baytlarla okunur
    const readBytes = async (n) => zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/pack', `${n}.pak`)));
    const X = await globalThis.M3D.XLData.load({ readPack: async (n) => readPak(n), readBytes, normalizeKey, english: true });
    assert.equal(X.total, meta.total);
    // Gezinme (CID/ad/satır) açılıştan hemen sonra çalışır; ada göre arama dizini arka planda kurulur.
    for (const i of [0, 1, 12345, meta.total - 1]) {
      assert.equal(X.rowOf(names[i][0]), i);
      assert.equal(X.cid(i), names[i][0]);
      assert.equal(X.name(i), names[i][1]);
    }
    assert.equal(X.rowOf(1), -1); // çekirdek kütüphanedeki ya da olmayan CID
    // Arama dizini tamamlanana kadar bekle (ada göre arama/süzgeç için)
    while (!X.searchReady) await new Promise((r) => setTimeout(r, 20));
    const smil = names.findIndex((r) => r[0] === 91439);
    assert.ok(smil >= 0, 'Smilagenin (CID 91439) genişletilmiş kütüphanede');
    assert.equal(X.findName('smilagenin'), smil);
    const s = X.scan('smilagenin', 10);
    assert.ok(s.starts.includes(smil) && s.nStarts >= 1);
    assert.equal(X.groups.length, meta.groups.length);
    assert.equal(X.groups.at(-1).end, meta.total);
    assert.ok(X.groups.some((g) => g.sec), 'çok parçalı sınıflar bölüm başlığı altında');
  });
});
