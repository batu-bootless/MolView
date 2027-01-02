/*
 * ADMET kayıt defteri ve çekirdek hesabı: uç nokta metadata'sı, yayımlanmış denklemler,
 * kural süzgeçleri ve "hesaplanmadı" davranışı.
 */
const test = require('node:test');
const assert = require('node:assert');

const EP = require('../../js/admet-endpoints.js');
const Core = require('../../js/admet-core.js');

/** Aspirin benzeri gerçekçi bir tanımlayıcı kümesi (RDKit çıktısının alanlarıyla). */
function aspirinFacts() {
  return {
    smiles: 'CC(=O)Oc1ccccc1C(=O)O',
    inchikey: 'BSYNRYMUTXBXSQ-UHFFFAOYSA-N',
    formula: 'C9H8O4',
    charge: 0,
    bonds: 21,
    qed: 0.55,
    logS: -1.85,
    d: {
      amw: 180.159, exactmw: 180.042, NumHeavyAtoms: 13, NumAtoms: 21, NumHBD: 1, NumHBA: 3,
      tpsa: 63.6, CrippenClogP: 1.31, CrippenMR: 44.7, NumRotatableBonds: 2, NumRings: 1,
      NumAromaticRings: 1, NumHeterocycles: 0, NumHeteroatoms: 4, FractionCSP3: 0.111,
      NumAtomStereoCenters: 0, NumUnspecifiedAtomStereoCenters: 0, labuteASA: 74.8,
    },
    alerts: { pains: [], unwanted: [], genotox: [] },
    pka: { sites: [{ kind: 'asit', group: 'karboksil', pka: 3.5 }], logD: -2.6, pI: null, acid: 3.5, base: null },
  };
}

test('kayıt defteri: her uç noktanın kategorisi, türü ve yöntemi tutarlı', () => {
  assert.ok(EP.LIST.length > 60, `uç nokta sayısı az: ${EP.LIST.length}`);
  const ids = new Set();
  const cats = new Set(EP.CATS.map((c) => c.id));
  for (const e of EP.LIST) {
    assert.ok(!ids.has(e.id), `yinelenen kimlik: ${e.id}`);
    ids.add(e.id);
    assert.ok(cats.has(e.cat), `bilinmeyen kategori: ${e.id} → ${e.cat}`);
    assert.ok(['desc', 'eq', 'rule', 'none'].includes(e.kind), `bilinmeyen tür: ${e.id} → ${e.kind}`);
    if (e.kind === 'none') {
      assert.ok(e.why && e.why.length > 20, `hesaplanmayan uç nokta nedensiz: ${e.id}`);
      assert.ok(!e.method, `hesaplanmayan uç noktanın yöntemi olmaz: ${e.id}`);
    } else {
      assert.ok(e.method, `yöntemsiz hesaplanan uç nokta: ${e.id}`);
      assert.ok(EP.METHODS[e.method], `yöntem kartı yok: ${e.method}`);
    }
    assert.ok(e.name && e.info, `ad ya da açıklama eksik: ${e.id}`);
  }
});

test('yöntem kartlarının hepsinde kaynak, sınır ve kapsam yazar', () => {
  for (const [id, m] of Object.entries(EP.METHODS)) {
    for (const k of ['name', 'version', 'basis', 'source', 'limits', 'scope', 'outScope']) {
      assert.ok(m[k] && String(m[k]).length > 3, `${id} yöntem kartında eksik alan: ${k}`);
    }
    assert.ok(['desc', 'eq', 'rule'].includes(m.kind), `${id} yöntem türü geçersiz: ${m.kind}`);
    // Arayüzde yabancı program adı geçmemesi kuralı: yöntem adları kişi/kural adıdır
    assert.ok(!/swissadme|admetlab|pkcsm|rdkit/i.test(m.name), `yöntem adında program adı: ${id}`);
  }
});

test('merkezî sinir sistemi puanı: yayımlanmış kırılma noktaları (Wager 2010, Tablo 1)', () => {
  // Her özellik en iyi bölgede → 6,00
  const best = Core.mpo({ logP: 2, logD: 1, mw: 300, tpsa: 60, hbd: 0, pkaBase: 7 });
  assert.strictEqual(best.score, 6);
  // Her özellik en kötü bölgede → 0,00
  const worst = Core.mpo({ logP: 6, logD: 5, mw: 600, tpsa: 150, hbd: 5, pkaBase: 11 });
  assert.strictEqual(worst.score, 0);
  // Ara değerler doğrusal: HBD = 1 → (3,5 − 1) / 3 = 0,83 (makalenin Tablo 2 örneğiyle aynı)
  const mid = Core.mpo({ logP: 3, logD: 2, mw: 360, tpsa: 60, hbd: 1, pkaBase: 8 });
  const hbd = mid.terms.find((t) => t.key === 'hbd');
  assert.ok(Math.abs(hbd.t - 0.8333) < 0.001, `HBD terimi: ${hbd.t}`);
  // TPSA tepe işlevi: 20 ve 120'de 0, 40–90 arasında 1, 30'da 0,5
  const tp = (x) => Core.mpo({ logP: 2, logD: 1, mw: 300, tpsa: x, hbd: 0, pkaBase: 7 }).terms.find((t) => t.key === 'tpsa').t;
  assert.strictEqual(tp(20), 0);
  assert.strictEqual(tp(120), 0);
  assert.strictEqual(tp(45), 1);
  assert.ok(Math.abs(tp(30) - 0.5) < 1e-9);
  assert.ok(Math.abs(tp(105) - 0.5) < 1e-9);
  // Bazik merkez yoksa pKa terimi tam puandır, puan yine de hesaplanır
  const noBase = Core.mpo({ logP: 2, logD: 1, mw: 300, tpsa: 60, hbd: 0, pkaBase: null });
  assert.strictEqual(noBase.score, 6);
  // Girdi eksikse puan yok: sıfır değil null
  const miss = Core.mpo({ logP: 2, logD: null, mw: 300, tpsa: 60, hbd: 0, pkaBase: 7 });
  assert.strictEqual(miss.score, null);
  assert.deepStrictEqual(miss.missing, ['logD']);
});

test('deri geçirgenliği: log Kp (cm/s) = −6,3 + 0,71·logP − 0,0061·MK', () => {
  const kp = Core.skinKp(1.31, 180.16);
  assert.ok(Math.abs(kp - (-6.3 + 0.71 * 1.31 - 0.0061 * 180.16)) < 1e-12);
  assert.ok(Math.abs(kp - (-6.469)) < 0.001, `beklenen ≈ −6,469, gelen ${kp}`);
  assert.strictEqual(Core.skinKp(null, 180), null);
  assert.strictEqual(Core.skinKp(1.3, null), null);
});

test('sucul akut toksisite: narkoz denklemi ve uygulanabilirlik alanı', () => {
  const r = Core.aquatic(3, 200);
  assert.ok(r.inDomain);
  assert.ok(Math.abs(r.lc50 - Math.pow(10, -0.85 * 3 + 1.58) * 200) < 1e-9);
  assert.strictEqual(r.cat, 3, 'LC50 ≈ 21 mg/L → akut 3');
  // logKow > 5 alan dışıdır: sınıf verilmez
  const out = Core.aquatic(6, 300);
  assert.strictEqual(out.inDomain, false);
  assert.strictEqual(out.cat, null);
  // Çok toksik uç: LC50 ≤ 1 mg/L → akut 1
  assert.strictEqual(Core.aquatic(4.8, 250).cat, 1);
});

test('kural süzgeçleri: ölçütler ve ihlal sayısı', () => {
  const ok = Core.filters({ mw: 300, logP: 2, hbd: 1, hba: 3, tpsa: 60, rotb: 4, mr: 80, atoms: 30, rings: 2, carbons: 15, hetero: 4 });
  assert.strictEqual(ok.lipinski.ok, true);
  assert.strictEqual(ok.veber.ok, true);
  assert.strictEqual(ok.egan.ok, true);
  assert.strictEqual(ok.ghose.ok, true);
  assert.strictEqual(ok.muegge.ok, true);
  assert.strictEqual(ok.ro3.ok, false, 'dönebilen bağ 4 > 3');

  // Lipinski tek ihlale izin verir, ikiye vermez
  const one = Core.filters({ mw: 520, logP: 3, hbd: 2, hba: 5, tpsa: 80, rotb: 5, mr: 100, atoms: 40, rings: 3, carbons: 25, hetero: 5 });
  assert.strictEqual(one.lipinski.n, 1);
  assert.strictEqual(one.lipinski.ok, true);
  const two = Core.filters({ mw: 520, logP: 6, hbd: 2, hba: 5, tpsa: 80, rotb: 5, mr: 100, atoms: 40, rings: 3, carbons: 25, hetero: 5 });
  assert.strictEqual(two.lipinski.n, 2);
  assert.strictEqual(two.lipinski.ok, false);
  assert.ok(two.lipinski.viol.some((v) => v.includes('logP')));

  // Egan eşikleri: TPSA 131,6 ve logP 5,88 (Egan ve ark. 2000)
  assert.strictEqual(Core.filters({ tpsa: 131.5, logP: 5.87 }).egan.ok, true);
  assert.strictEqual(Core.filters({ tpsa: 131.7, logP: 5.87 }).egan.ok, false);
  assert.strictEqual(Core.filters({ tpsa: 100, logP: 5.9 }).egan.ok, false);

  // Eksik tanımlayıcı: süzgeç "bilinmiyor" döner, uydurma sonuç vermez
  const unk = Core.filters({ mw: 300, logP: null, hbd: 1, hba: 3, tpsa: 60, rotb: 4 });
  assert.strictEqual(unk.lipinski.ok, null);
  assert.ok(unk.lipinski.unknown.length > 0);
});

test('run(): hesaplanan ve hesaplanmayan satırlar birlikte döner', () => {
  const r = Core.run(aspirinFacts(), { ph: 7.4 });
  assert.strictEqual(r.rows.length, EP.LIST.length, 'her uç nokta için bir satır');
  assert.ok(r.counts.computed > 30);
  assert.ok(r.counts.none > 20);
  assert.strictEqual(r.counts.computed + r.counts.none, r.counts.total);
  // Hesaplanmayan her satırın nedeni yazar, değeri boştur (sıfır değil)
  for (const x of r.rows.filter((q) => q.status === 'none')) {
    assert.strictEqual(x.value, null, `${x.id} değeri null olmalı`);
    assert.ok(x.why && x.why.length > 15, `${x.id} nedensiz`);
  }
  // Doğrudan hesaplanan tanımlayıcılar makine tahmini diye etiketlenmez
  const mw = r.rows.find((x) => x.id === 'mw');
  assert.strictEqual(mw.value, 180.159);
  assert.strictEqual(EP.byId('mw').kind, 'desc');
  // Bilinen birkaç değer
  assert.strictEqual(r.rows.find((x) => x.id === 'tpsa').value, 63.6);
  assert.strictEqual(r.rows.find((x) => x.id === 'lipinski').value, 0);
  assert.strictEqual(r.rows.find((x) => x.id === 'qed').value, 0.55);
  assert.ok(Math.abs(r.rows.find((x) => x.id === 'skinKp').value - (-6.47)) < 0.01);
  // Bilinen hesaplanmayanlar
  for (const id of ['herg', 'ames', 'caco2', 'cyp3a4i', 'clRenal', 'ppb', 'ld50']) {
    assert.strictEqual(r.rows.find((x) => x.id === id).status, 'none', `${id} hesaplanmış görünüyor`);
  }
});

test('run(): pKa yoksa logD ve pKa satırları nedeniyle boş kalır', () => {
  const f = aspirinFacts();
  f.pka = null;
  const r = Core.run(f);
  for (const id of ['logD', 'pkaAcid', 'pkaBase', 'pI']) {
    const x = r.rows.find((q) => q.id === id);
    assert.strictEqual(x.status, 'none');
    assert.ok(/pKa/.test(x.why));
  }
  // logD olmadan merkezî sinir sistemi puanı verilmez
  assert.strictEqual(r.rows.find((q) => q.id === 'mpo').status, 'none');
});

test('run(): uygulanabilirlik alanı dışı çözünürlük ve sucul toksisite işaretlenir', () => {
  const f = aspirinFacts();
  f.d.amw = 850;
  f.charge = -1;
  f.d.CrippenClogP = 6.4;
  const r = Core.run(f);
  assert.strictEqual(r.rows.find((x) => x.id === 'logS').ad.status, 'out');
  assert.strictEqual(r.rows.find((x) => x.id === 'aquatic').ad.status, 'out');
  assert.strictEqual(r.rows.find((x) => x.id === 'lc50').status, 'none');
});

test('run(): uyarı eşleşmeleri sayılır ve ayrıntıda adlarıyla durur', () => {
  const f = aspirinFacts();
  f.alerts = {
    pains: ['quinone_A(370)'],
    unwanted: ['acyl_halide', 'aldehyde'],
    genotox: [{ n: 'aromatik nitro', mech: 'nitroredüksiyon ile biyoaktivasyon' }],
  };
  const r = Core.run(f);
  const pains = r.rows.find((x) => x.id === 'pains');
  assert.strictEqual(pains.value, 1);
  assert.strictEqual(pains.flag, 'warn');
  assert.deepStrictEqual(pains.detail.hits, ['quinone_A(370)']);
  const al = r.rows.find((x) => x.id === 'alerts');
  assert.strictEqual(al.value, 2);
  assert.strictEqual(al.flag, 'bad');
  const gx = r.rows.find((x) => x.id === 'genotox');
  assert.strictEqual(gx.value, 1);
  assert.strictEqual(gx.flag, 'bad');
  // Biyoaktivasyon satırı aynı uyarıdan mekanizmaya göre süzülür
  assert.strictEqual(r.rows.find((x) => x.id === 'bioact').value, 1);
});

test('run(): uyarı kümesi yüklenmediyse satırlar hesaplanmadı olur', () => {
  const f = aspirinFacts();
  f.alerts = {};
  const r = Core.run(f);
  for (const id of ['pains', 'alerts', 'genotox', 'bioact']) {
    assert.strictEqual(r.rows.find((x) => x.id === id).status, 'none', id);
  }
});

test('byCat(): satırlar kategorilere tam bölünür', () => {
  const r = Core.run(aspirinFacts());
  const map = Core.byCat(r);
  let n = 0;
  for (const c of EP.CATS) n += (map.get(c.id) || []).length;
  assert.strictEqual(n, r.rows.length);
  assert.ok((map.get('phys') || []).length > 10);
  assert.ok((map.get('tox') || []).length > 5);
});

test('eşiksiz satırlara renk verilmez', () => {
  const r = Core.run(aspirinFacts());
  for (const x of r.rows) {
    if (x.flag) {
      const def = EP.byId(x.id);
      assert.ok(def.thr || x.detail, `eşiksiz satır renklendirilmiş: ${x.id}`);
    }
  }
});

test('kural radarı: eksen sınırları yayımlanmış ölçütlerle birebir', () => {
  const lim = (id) => Object.fromEntries(Core.ruleRadar(id, aspirinFacts()).axes.map((a) => [a.k, [a.lo, a.hi]]));
  assert.deepEqual(lim('lipinski'), { MK: [null, 500], logP: [null, 5], Verici: [null, 5], Alıcı: [null, 10] });
  assert.deepEqual(lim('veber'), { 'Dönebilen bağ': [null, 10], TPSA: [null, 140] });
  assert.deepEqual(lim('egan'), { TPSA: [null, 131.6], logP: [null, 5.88] });
  assert.deepEqual(lim('ghose'), { MK: [160, 480], logP: [-0.4, 5.6], 'Molar kırılma': [40, 130], Atom: [20, 70] });
  assert.deepEqual(lim('ro3'), { MK: [null, 300], logP: [null, 3], Verici: [null, 3], Alıcı: [null, 3], 'Dönebilen bağ': [null, 3] });
  const mu = lim('muegge');
  assert.deepEqual(mu.MK, [200, 600]);
  assert.deepEqual(mu.Karbon, [5, null]);
  assert.deepEqual(mu.Heteroatom, [2, null]);
  assert.equal(Core.RULE_IDS.length, 6);
});

test('kural radarı: değerler ve uygunluk süzgeçlerle aynı sonucu verir', () => {
  const f = aspirinFacts();
  const R = Core.ruleRadar('lipinski', f);
  const mk = R.axes.find((a) => a.k === 'MK');
  assert.ok(Math.abs(mk.value - 180.159) < 1e-6);
  assert.equal(mk.ok, true);
  for (const a of R.axes) {
    assert.ok(a.t >= 0 && a.t <= 1, `çizim oranı aralık dışı: ${a.k} ${a.t}`);
    assert.ok(a.tHi <= 1 && a.tLo >= 0 && a.tLo <= a.tHi);
  }
  // Ghose: aspirin kütlesi 160–480 içinde ama atom sayısı (21) sınırda
  const g = Core.ruleRadar('ghose', f);
  assert.equal(g.axes.find((a) => a.k === 'MK').ok, true);
  assert.equal(g.axes.find((a) => a.k === 'Atom').ok, true);
  // Muegge karbon sayısı: ağır atom − heteroatom
  const m = Core.ruleRadar('muegge', f);
  assert.equal(m.axes.find((a) => a.k === 'Karbon').value, 13 - 4);
  // Süzgeç sonucuyla tutarlılık: ölçüt dışı eksen sayısı ihlal sayısına eşit
  const viol = Core.run(f).rows.find((x) => x.id === 'muegge').value;
  assert.equal(m.axes.filter((a) => a.ok === false).length, viol);
});

test('kural radarı: eksik tanımlayıcıda eksen çizilmez, sıfır sayılmaz', () => {
  const f = aspirinFacts();
  delete f.d.CrippenMR;
  const g = Core.ruleRadar('ghose', f);
  const mr = g.axes.find((a) => a.k === 'Molar kırılma');
  assert.equal(mr.value, null);
  assert.equal(mr.t, null);
  assert.equal(mr.ok, null);
  assert.equal(Core.ruleRadar('yok', f), null);
});

test('yapı uyarıları: tuz, belirsiz stereomerkez ve yük söylenir', () => {
  const base = Core.run(aspirinFacts());
  assert.deepEqual(base.warnings, []);
  const salt = aspirinFacts(); salt.smiles = 'CC(=O)Oc1ccccc1C(=O)[O-].[Na+]'; salt.charge = 0;
  assert.ok(Core.run(salt).warnings.some((w) => /birden çok parça/.test(w)));
  const st = aspirinFacts(); st.d.NumUnspecifiedAtomStereoCenters = 2;
  assert.ok(Core.run(st).warnings.some((w) => /belirsiz/.test(w)));
  const ion = aspirinFacts(); ion.charge = -1;
  assert.ok(Core.run(ion).warnings.some((w) => /yüklü/.test(w)));
});
