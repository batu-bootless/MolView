'use strict';
/*
 * Genişletilmiş kütüphane (data/pack/xl*): paket bütünlüğü, dışlama kuralları, SMILES; diskten okuyan
 * motor (electron/xl-db.js), yapı araması sorgu planı (electron/xl-query.js) ve tarayıcı (xl-scan.wasm).
 */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { ROOT, loadLibrary, packIndex } = require('../helpers/data');

const PACK = path.join(ROOT, 'data/pack');
const DB = require('../../electron/xl-db');
const Q = require('../../electron/xl-query');

describe('Genişletilmiş kütüphane', () => {
  let meta;
  let db;
  let coreCount;
  let sample; // [[satır, cid, tr, en], …] eşit aralıklı örneklem
  before(() => {
    meta = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PACK, 'xl.pak'))).toString('utf8'));
    db = DB.open(PACK);
    coreCount = loadLibrary().reduce((n, c) => n + c.groups.reduce((m, g) => m + g.items.length, 0), 0);
    const step = Math.floor(meta.total / 4000);
    sample = [];
    for (let r = 0; r < meta.total; r += step) sample.push(db.item(r));
  });

  it('kütüphane toplamı en az 25.000.000; grup ve parça sayıları tutarlı', () => {
    assert.equal(meta.v, 5);
    assert.ok(coreCount + meta.total >= 25000000, `toplam ${coreCount} + ${meta.total}`);
    assert.equal(meta.shards, Math.ceil(meta.total / meta.shard));
    assert.equal(meta.smiLen.length, meta.shards);
    assert.equal(meta.groups.reduce((n, g) => n + g.n, 0), meta.total);
    assert.ok(meta.groups.every((g) => g.n > 0 && g.n <= 1000 && meta.classes[g.k]));
    // Parça boyları dosyalarla birebir; CID dizisi satır sayısı kadar
    for (const [pre, sizes] of [['xl-t', meta.tok], ['xl-p', meta.post], ['xl-c', meta.cid], ['xl-s', meta.smi]])
      sizes.forEach((n, i) => assert.equal(fs.statSync(path.join(PACK, `${pre}${i}.bin`)).size, n, `${pre}${i}.bin`));
    assert.equal(meta.cid.reduce((a, b) => a + b, 0), meta.total * 4);
    assert.equal(meta.smi.reduce((a, b) => a + b, 0), meta.smiLen.reduce((a, b) => a + b, 0));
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

  it('adlar dolu ve sıralı; patlayıcı ve kimyasal silah adları yok; çekirdek kütüphaneyle çakışma yok', () => {
    const bad = /\b(sarin|soman|tabun|VX|novichok|mustard gas|lewisite|trinitrotoluene|RDX|HMX|PETN|TATP)\b/i;
    for (const [row, cid, tr, en] of sample) {
      if (!(tr && tr.length <= 170 && en)) assert.fail(`ad: satır ${row}`);
      if (bad.test(tr) || bad.test(en)) assert.fail(`${cid} ${tr}`);
      assert.ok(cid > 0);
    }
    const core = new Set(Object.keys(packIndex().entries).filter((k) => k.startsWith('cid:')).map((k) => Number(k.slice(4))));
    for (const [, cid] of sample) assert.ok(!core.has(cid), `çekirdekte de var: ${cid}`);
  });

  it('SMILES RDKit ile okunuyor; organikler tek bileşenli (örneklem)', async () => {
    const RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
    const step = Math.floor(meta.total / 1200);
    for (let r = 0; r < meta.total; r += step) {
      const smi = db.smiles(r);
      // Anorganik (karbonsuz) yapılar uygulamada OpenChemLib ile 3B'ye çevrilir; katı RDKit
      // denetimi yalnız karbonlu yapılara uygulanır (iki harfli element simgeleri çıkarılır).
      if (!/[Cc]/.test(smi.replace(/[A-Z][a-z]/g, ''))) continue;
      assert.ok(!smi.includes('.'), smi);
      const m = RD.get_mol(smi);
      assert.ok(m && m.is_valid(), smi);
      assert.equal(m.get_smiles(), smi, 'kanonik SMILES');
      m.delete();
    }
  });

  it('motor (electron/xl-db.js): satır, CID, tam ad, arama, SMILES', () => {
    assert.equal(db.total, meta.total);
    // Satır ↔ CID
    for (const [row, cid] of sample.slice(0, 20)) assert.equal(db.rowOf(cid), row);
    assert.equal(db.rowOf(1), -1); // çekirdek kütüphanedeki ya da olmayan CID
    assert.equal(db.byCid([sample[5][1]])[0][3], sample[5][3]);
    // Tam ad (Türkçe ve İngilizce yazım)
    for (const [row, , tr, en] of sample.slice(0, 60)) {
      assert.equal((db.find(en) || [])[0], row, `İngilizce ad: ${en}`);
      const t = db.find(tr);
      assert.ok(t, `Türkçe ad: ${tr}`);
      assert.equal(DB.normalizeKey(t[2]), DB.normalizeKey(tr));
    }
    assert.equal(db.find('yok-böyle-bir-molekül-adı'), null);
    // Arama: başı eşleşenler ve içinde geçenler
    const r = db.search('metil', 20);
    assert.ok(r.nStarts > 100 && r.starts.length === 20);
    assert.ok(r.starts.every((x) => DB.normalizeKey(x[2]).startsWith('metil') || DB.normalizeKey(x[3]).startsWith('metil')));
    assert.ok(r.contains.every((x) => DB.normalizeKey(x[2]).includes('metil') || DB.normalizeKey(x[3]).includes('metil')));
    const one = db.search(DB.normalizeKey(sample[7][3]), 5);
    assert.ok(one.starts.some((x) => x[0] === sample[7][0]), 'tam ad aramada da bulunur');
    assert.deepEqual(db.search('xyzzyq-yok', 5).starts, []);
    // SMILES satıra bağlı
    assert.equal(typeof db.smiles(sample[3][0]), 'string');
  });

  it('yapı araması planı (electron/xl-query.js) ve tarayıcı (xl-scan.wasm): eşleşen asla elenmez', async () => {
    const RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
    const x = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(path.join(ROOT, 'electron/xl-scan.wasm')))).exports;
    x.init();
    const rows = [];
    for (let i = 0; i < 4000; i++) rows.push(db.smiles((i * 7919) % meta.total));
    const text = Buffer.from(`${rows.join('\n')}\n`);
    const scan = (kind, q) => {
      const plan = Q.compile({ kind, text: q });
      if (!plan) return null;
      Q.write(plan, x);
      const at = x.input(text.length + 16 * rows.length);
      new Uint8Array(x.memory.buffer).set(text, at);
      const out = (at + text.length + 15) & ~15;
      const n = x.sub(at, text.length, out, rows.length);
      const v = new Uint32Array(x.memory.buffer, out, 3 * n);
      const list = new Set();
      for (let i = 0; i < n; i++) list.add(v[3 * i + 2]);
      return list;
    };
    const QUERIES = [
      ['smiles', 'c1ccccc1'], ['smiles', 'CC(=O)O'], ['smiles', 'C1CCNCC1'], ['smiles', 'c1ccc2[nH]ccc2c1'], ['smiles', 'FC(F)(F)c1ccncc1'],
      ['smarts', '[CX3](=O)[OX2H1,OX1-]'], ['smarts', '[$([NX3](=O)=O),$([NX3+](=O)[O-])]'], ['smarts', '[F,Cl,Br,I]'], ['smarts', '[#6][SX2H]'],
      ['smarts', 'S(=O)(=O)N'], ['smarts', '[nX3;H1]'], ['smarts', '[CX4][OX2H]'], ['smarts', 'a1aaaaa1'], ['smarts', '[N+;!$(N=O)]'],
    ];
    const mols = rows.map((s) => RD.get_mol(s));
    try {
      for (const [kind, q] of QUERIES) {
        const got = scan(kind, q);
        assert.ok(got, `plan çıkarılamadı: ${q}`);
        const qm = kind === 'smiles' ? RD.get_mol(q) : RD.get_qmol(q);
        let real = 0;
        for (let i = 0; i < mols.length; i++) {
          if (!mols[i] || !mols[i].is_valid()) continue;
          if (mols[i].get_substruct_match(qm) === '{}') continue;
          real++;
          assert.ok(got.has(i), `eşleşen elendi: ${q} · ${rows[i]}`);
        }
        qm.delete();
        assert.ok(real > 0 || got.size < rows.length, `örneklemde eşleşme yok: ${q}`);
      }
      // Benzerlik taraması: kaba puan kesin Tanimoto'ya yakın ve onu aşmaz (üst sınır)
      const self = rows[11];
      const at = x.input(self.length + 64);
      new Uint8Array(x.memory.buffer).set(Buffer.from(`${self}\n`), at);
      assert.ok(x.simq(at) > 0, 'sorgu okunamadı');
      const t2 = Buffer.from(`${rows.join('\n')}\n`);
      const a2 = x.input(t2.length + 20 * rows.length);
      new Uint8Array(x.memory.buffer).set(t2, a2);
      const o2 = (a2 + t2.length + 15) & ~15;
      const n = x.sim(a2, t2.length, o2, rows.length, 300);
      const v = new Uint32Array(x.memory.buffer, o2, 4 * n);
      const hits = new Map();
      for (let i = 0; i < n; i++) hits.set(v[4 * i + 2], v[4 * i + 3] / 1000);
      assert.ok(hits.get(11) >= 0.999, `kendisi: ${hits.get(11)}`);
      const fpOf = (m) => new Uint8Array(m.get_morgan_fp_as_uint8array(JSON.stringify({ radius: 2, nBits: 2048 })));
      const qfp = fpOf(mols[11]);
      const POP = Uint8Array.from({ length: 256 }, (_, i) => i.toString(2).replace(/0/g, '').length);
      const tan = (a, b) => {
        let i = 0;
        let u = 0;
        for (let k = 0; k < a.length; k++) { i += POP[a[k] & b[k]]; u += POP[a[k] | b[k]]; }
        return u ? i / u : 0;
      };
      let miss = 0;
      for (let i = 0; i < mols.length; i++) {
        if (!mols[i] || !mols[i].is_valid()) continue;
        const t = tan(qfp, fpOf(mols[i]));
        if (t >= 0.45 && !hits.has(i)) miss++;
      }
      assert.equal(miss, 0, 'benzerlik taraması %45 ve üstünü atlamamalı');
    } finally {
      for (const m of mols) if (m) m.delete();
    }
  });

  it('arayüz katmanı (js/xl.js): gruplar, kayıtlar, arama', async () => {
    require(path.join(ROOT, 'js/xl.js'));
    const call = async (op, args = {}) => {
      if (op === 'meta') return db.meta;
      if (op === 'rows') return db.rows(args.from, args.to);
      if (op === 'byRow') return db.byRow(args.rows);
      if (op === 'byCid') return db.byCid(args.cids);
      if (op === 'find') return db.find(args.q);
      if (op === 'search') return db.search(args.q, args.limit, args);
      if (op === 'smiles') return db.smiles(args.row);
      throw new Error(op);
    };
    const X = await globalThis.M3D.XLData.load({ call, english: false });
    assert.equal(X.total, meta.total);
    assert.equal(X.groups.length, meta.groups.length);
    assert.equal(X.groups.at(-1).end, meta.total);
    assert.ok(X.groups.some((g) => g.sec), 'çok parçalı sınıflar bölüm başlığı altında');
    const [first] = await X.rows(sample[9][0], sample[9][0] + 1);
    assert.equal(first.cid, sample[9][1]);
    assert.equal(first.display, first.name); // Türkçe arayüz
    assert.equal(X.peek(first.cid).cid, first.cid);
    assert.equal((await X.get(first.cid)).row, first.row);
    const f = await X.find(sample[2][3]);
    assert.equal(f.row, sample[2][0]);
    const s = await X.search('metil', 10);
    assert.ok(s.starts.length === 10 && s.nStarts > 100);
    // latest(): beklerken yazılan aramalardan yalnız sonuncusu sonuç döndürür
    const [a, b] = await Promise.all([X.latest('metil', 5), X.latest('etil', 5)]);
    assert.equal(a, null);
    assert.ok(b && b.starts.length);
    const en = await globalThis.M3D.XLData.load({ call, english: true });
    const [e1] = await en.rows(sample[9][0], sample[9][0] + 1);
    assert.equal(e1.display, e1.en);
  });

  it('benzerlik taraması: sonuçlar tarama bitmeden listeye gelir', async () => {
    const { createScanner } = require('../../electron/xl-scan');
    const meta = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PACK, 'xl.pak'))).toString('utf8'));
    const S = createScanner({ dir: PACK, meta, worker: path.join(ROOT, 'electron/xl-scan-worker.js') });
    const id = await S.start({ op: 'sim', smiles: 'CC(=O)Oc1ccccc1C(=O)O', top: 50, min: 0.3 });
    try {
      let early = null;
      for (let i = 0; i < 30 && !early; i++) {
        const r = await S.next(id, { max: 500 });
        if (r.end) break;
        if (r.items.length) early = r;
      }
      assert.ok(early, 'tarama sürerken ara sonuç gelmedi');
      assert.ok(early.done < meta.shards, 'ara sonuç tarama bitmeden gelir');
      assert.ok(early.items.length > 0 && early.items.length <= 50, 'ara sonuçta en çok istenen kadar molekül var');
      assert.ok(
        early.items.every((x) => Number.isInteger(x[0]) && typeof x[1] === 'string' && x[2] > 0.3),
        'her ara sonuç satır, SMILES ve eşiğin üstünde kaba puan taşır',
      );
    } finally {
      await S.stop(id);
    }
  });

  it('parmak izi süzgeci: ayrıştırmadan elenen satır gerçekten eşiğin altında', async () => {
    const meta = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PACK, 'xl.pak'))).toString('utf8'));
    assert.ok(Array.isArray(meta.fp) && meta.fp.length, 'pakette parmak izi var');
    const smiles = DB.openSmiles(PACK, meta);
    const fps = DB.openFp(PACK, meta);
    const x = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(path.join(ROOT, 'electron/xl-scan.wasm')))).exports;
    x.init();
    const N = meta.shard;
    const OUT = 16 * N;
    const Q = ['CC(=O)Oc1ccccc1C(=O)O', 'Cn1c(=O)c2c(ncn2C)n(C)c1=O', 'c1ccc(-c2ccccc2)cc1', 'CCO', 'NC(=O)c1ccccc1O'];
    let eslesme = 0;
    for (const shard of [0, (meta.smiLen.length / 2) | 0]) {
      const text = smiles.read(shard);
      const fp = fps.read(shard);
      const put = () => {
        const at = x.input(text.length + 64 + OUT + fp.length + 8);
        const m = new Uint8Array(x.memory.buffer);
        m.set(text, at);
        m[at + text.length] = 10;
        const out = (at + text.length + 1 + 15) & ~15;
        const fpAt = (out + OUT + 7) & ~7;
        m.set(fp, fpAt);
        return { at, out, fpAt };
      };
      for (const q of Q) {
        // Sorgu tarayıcıya ayrı yazılır, sonra parça metni yerine konur
        const qb = Buffer.from(q);
        const qat = x.input(qb.length + 64);
        new Uint8Array(x.memory.buffer).set(qb, qat);
        new Uint8Array(x.memory.buffer)[qat + qb.length] = 10;
        assert.ok(x.simq(qat) > 0, `sorgu okundu: ${q}`);
        const { at, out, fpAt } = put();
        for (const lim of [300, 600]) {
          const n1 = x.sim(at, text.length + 1, out, N, lim, 0);
          const a1 = Array.from(new Uint32Array(x.memory.buffer, out, 4 * n1));
          const n2 = x.sim(at, text.length + 1, out, N, lim, fpAt);
          const a2 = Array.from(new Uint32Array(x.memory.buffer, out, 4 * n2));
          assert.equal(n2, n1, `${q} eşik ${lim}: parmak izi süzgeci eşleşen satır eledi`);
          assert.deepEqual(a2, a1, `${q} eşik ${lim}: sonuçlar birebir aynı`);
          eslesme += n1;
        }
      }
    }
    assert.ok(eslesme > 0, 'karşılaştırmada eşleşme bulundu');
    smiles.close();
    fps.close();
  });
});
