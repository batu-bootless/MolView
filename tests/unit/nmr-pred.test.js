/* Kural tabanlı ¹H/¹³C kayma kestirimi: bilinen bileşiklerle karşılaştırma. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../../js/nmr-pred.js');
const Pka = require('../../js/pka.js');

/** Küçük mol dosyası: elemanlar ve bağlar (Kekulé). */
function mol(els, bonds) {
  const a = els.split(' ');
  let s = `deneme\n\n\n${String(a.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000\n`;
  for (const e of a) s += `    0.0000    0.0000    0.0000 ${e.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0\n`;
  for (const [x, y, o] of bonds) s += `${String(x).padStart(3)}${String(y).padStart(3)}${String(o || 1).padStart(3)}  0  0  0  0\n`;
  return `${s}M  END\n`;
}
const ring6 = (extra = []) => [[1, 2, 2], [2, 3], [3, 4, 2], [4, 5], [5, 6, 2], [6, 1], ...extra];

const MOL = {
  etanol: mol('C C O', [[1, 2], [2, 3]]),
  asetikAsit: mol('C C O O', [[1, 2], [2, 3, 2], [2, 4]]),
  benzen: mol('C C C C C C', ring6()),
  toluen: mol('C C C C C C C', ring6([[1, 7]])),
  fenol: mol('C C C C C C O', ring6([[1, 7]])),
  nitrobenzen: mol('C C C C C C N O O', ring6([[1, 7], [7, 8, 2], [7, 9]])),
  aseton: mol('C C O C', [[1, 2], [2, 3, 2], [2, 4]]),
  asetaldehit: mol('C C O', [[1, 2], [2, 3, 2]]),
  metilasetat: mol('C C O O C', [[1, 2], [2, 3, 2], [2, 4], [4, 5]]),
  asetonitril: mol('C C N', [[1, 2], [2, 3, 3]]),
  propan: mol('C C C', [[1, 2], [2, 3]]),
  etilen: mol('C C', [[1, 2, 2]]),
  asetilen: mol('C C', [[1, 2, 3]]),
  kloroform: mol('C Cl Cl Cl', [[1, 2], [1, 3], [1, 4]]),
  dietileter: mol('C C O C C', [[1, 2], [2, 3], [3, 4], [4, 5]]),
};

const pred = (key, nuc) => P.predict(Pka.graph(MOL[key]), { nucleus: nuc });
/** Verilen atom sırasının (1 tabanlı) kayması. */
const at = (list, idx) => (list.find((x) => x.atoms.includes(idx - 1)) || {}).shift;
const near = (got, want, tol, ad) => assert.ok(Math.abs(got - want) <= tol, `${ad}: ${got} ≉ ${want} (±${tol})`);

test('benzen: tek sinyal, 7,26 ppm ve 128,5 ppm', () => {
  const h = pred('benzen', '1H');
  const c = pred('benzen', '13C');
  assert.equal(h.length, 1);
  assert.equal(c.length, 1);
  assert.equal(h[0].n, 6);
  near(h[0].shift, 7.26, 0.05, 'benzen ¹H');
  near(c[0].shift, 128.5, 1, 'benzen ¹³C');
});

test('toluen ¹³C: beş sinyal, deneysel değerlere yakın', () => {
  const c = pred('toluen', '13C');
  assert.equal(c.length, 5);
  near(at(c, 1), 137.8, 4, 'ipso');
  near(at(c, 2), 129.3, 4, 'orto');
  near(at(c, 3), 128.5, 4, 'meta');
  near(at(c, 4), 125.6, 4, 'para');
  near(at(c, 7), 21.4, 4, 'metil');
});

test('toluen ¹H: metil ~2,3; aromatik 7 civarı', () => {
  const h = pred('toluen', '1H');
  near(at(h, 7), 2.36, 0.4, 'metil');
  for (const i of [2, 3, 4]) near(at(h, i), 7.2, 0.4, `aromatik ${i}`);
});

test('fenol ¹³C: ipso 155, orto 115, para 121', () => {
  const c = pred('fenol', '13C');
  near(at(c, 1), 155.6, 4, 'ipso');
  near(at(c, 2), 115.4, 4, 'orto');
  near(at(c, 3), 129.7, 4, 'meta');
  near(at(c, 4), 121.0, 4, 'para');
});

test('nitrobenzen ¹³C: ipso aşağı, para yukarı kayar', () => {
  const c = pred('nitrobenzen', '13C');
  near(at(c, 1), 148.3, 5, 'ipso');
  near(at(c, 4), 134.7, 5, 'para');
  assert.ok(at(c, 4) > at(c, 3), 'para, meta\'dan aşağı alanda');
});

test('etanol: CH₂ 3,7 / CH₃ 1,2 / OH değişken', () => {
  const h = pred('etanol', '1H');
  near(at(h, 2), 3.72, 0.4, 'CH₂');
  near(at(h, 1), 1.25, 0.3, 'CH₃');
  const oh = h.find((x) => x.atoms.includes(2));
  assert.equal(oh.variable, true);
  assert.equal(oh.kind, 'alkol');
  const c = pred('etanol', '13C');
  near(at(c, 2), 58.0, 5, 'C-O');
  near(at(c, 1), 18.2, 5, 'CH₃');
});

test('karbonil türleri ayrı temel değerler alır', () => {
  near(at(pred('aseton', '13C'), 2), 206.0, 3, 'keton');
  near(at(pred('asetaldehit', '13C'), 2), 199.6, 8, 'aldehit');
  near(at(pred('asetikAsit', '13C'), 2), 178.1, 3, 'asit');
  near(at(pred('metilasetat', '13C'), 2), 171.3, 3, 'ester');
  near(at(pred('asetonitril', '13C'), 2), 117.7, 3, 'nitril');
});

test('aldehit protonu 9,8 civarında', () => {
  const h = pred('asetaldehit', '1H');
  near(at(h, 2), 9.8, 0.4, 'CHO');
  near(at(h, 1), 2.2, 0.4, 'CH₃');
});

test('asit protonu değişken olarak imlenir', () => {
  const h = pred('asetikAsit', '1H');
  const oh = h.find((x) => x.variable);
  assert.equal(oh.kind, 'asit');
  near(oh.shift, 11.5, 0.1, 'COOH');
});

test('kloroform protonu aşağı alanda', () => {
  const h = pred('kloroform', '1H');
  near(h[0].shift, 7.26, 0.6, 'CHCl₃');
  const c = pred('kloroform', '13C');
  near(c[0].shift, 77.2, 3, 'CCl₃');
});

test('aynı karbondaki birden çok halojen: çift düzeltmesi', () => {
  const dkm = mol('C Cl Cl', [[1, 2], [1, 3]]);
  const ctk = mol('C Cl Cl Cl Cl', [[1, 2], [1, 3], [1, 4], [1, 5]]);
  near(P.predict(Pka.graph(dkm), { nucleus: '13C' })[0].shift, 54.0, 3, 'CH₂Cl₂ ¹³C');
  near(P.predict(Pka.graph(dkm), { nucleus: '1H' })[0].shift, 5.30, 0.5, 'CH₂Cl₂ ¹H');
  near(P.predict(Pka.graph(ctk), { nucleus: '13C' })[0].shift, 96.1, 4, 'CCl₄ ¹³C');
  assert.equal(P.pairCount([{ depth: 1, name: 'Cl' }, { depth: 1, name: 'Cl' }, { depth: 1, name: 'Cl' }]), 3);
});

test('eter: O yanındaki CH₂ 3,4 civarında', () => {
  const h = pred('dietileter', '1H');
  near(at(h, 2), 3.4, 0.4, 'OCH₂');
  near(at(h, 1), 1.2, 0.3, 'CH₃');
  assert.equal(h.length, 2, 'eşdeğer kollar tek sinyalde toplanır');
});

test('propan: iki sinyal, CH₂ aşağıda', () => {
  const c = pred('propan', '13C');
  assert.equal(c.length, 2);
  near(at(c, 2), 16.1, 5, 'CH₂');
  near(at(c, 1), 15.6, 6, 'CH₃');
});

test('çoklu bağlar: etilen ve asetilen', () => {
  near(pred('etilen', '13C')[0].shift, 123.3, 6, 'etilen C');
  near(pred('etilen', '1H')[0].shift, 5.28, 0.4, 'etilen H');
  near(pred('asetilen', '1H')[0].shift, 2.4, 0.5, 'asetilen H');
});

test('eşdeğer atomlar tek sinyalde toplanır', () => {
  const h = pred('aseton', '1H');
  assert.equal(h.length, 1);
  assert.equal(h[0].n, 6);
  assert.equal(h[0].atoms.length, 2);
});

test('sinyaller aşağı alandan yukarı alana sıralı', () => {
  for (const nuc of ['1H', '13C']) {
    const list = pred('metilasetat', nuc);
    for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].shift >= list[i].shift, `${nuc} sıralaması`);
  }
});

test('etiket atom sırasını ve katlılığı gösterir', () => {
  const h = pred('benzen', '1H');
  assert.match(h[0].label, /^C1 ×6$/);
});

test('mol dosyasından doğrudan kestirim', () => {
  const r = P.fromMol(MOL.benzen, { nucleus: '13C' });
  assert.equal(r.length, 1);
  near(r[0].shift, 128.5, 1, 'benzen');
});

test('karbon türü ve karbonil alt türü doğru bulunur', () => {
  const g = Pka.graph(MOL.metilasetat);
  assert.equal(P.carbonKind(g, 1), 'karbonil');
  assert.equal(P.carbonylKind(g, 1), 'ester');
  assert.equal(P.carbonKind(g, 0), 'sp3');
  const gb = Pka.graph(MOL.benzen);
  assert.equal(P.carbonKind(gb, 0), 'aromatik');
});

test('hoşgörü değerleri çekirdeğe göre', () => {
  assert.equal(P.tolOf('1H'), 0.3);
  assert.equal(P.tolOf('13C'), 4);
});

test('sübstitüent yürüyüşü özel grubun altına inmez', () => {
  const g = Pka.graph(MOL.asetikAsit);
  const list = P.subs(g, 0, 3);                      // metil karbonundan
  const names = list.map((x) => `${x.name}@${x.depth}`);
  assert.ok(names.includes('COOH@1'), names.join(','));
  assert.ok(!names.some((s) => s.startsWith('OH@')), `karbonilin altına inilmemeli: ${names.join(',')}`);
});

test('¹³C kestiriminde hidrojen atomları sinyal vermez', () => {
  const m = mol('C H H H H', [[1, 2], [1, 3], [1, 4], [1, 5]]);
  const c = P.predict(Pka.graph(m), { nucleus: '13C' });
  assert.equal(c.length, 1);
  const h = P.predict(Pka.graph(m), { nucleus: '1H' });
  assert.equal(h.length, 1);
  assert.equal(h[0].n, 4);
});
