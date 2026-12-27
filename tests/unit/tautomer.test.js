'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert');
const T = require('../../js/tautomer.js');
const P = require('../../js/pka.js');

const mol = (els, bonds) => P.finish({
  atoms: els.split(' ').map((el) => ({ el, x: 0, y: 0, z: 0, charge: 0, h: 0, arom: false, ring: 0 })),
  bonds: bonds.map(([a, b, o]) => ({ a, b, order: o || 1 })),
});
const ASETON = () => mol('C C C O', [[0, 1], [1, 2], [1, 3, 2]]);
const ASETAMIT = () => mol('C C O N', [[0, 1], [1, 2, 2], [1, 3]]);
const PIRIDON = () => mol('N C C C C C O', [[0, 1], [1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 0], [1, 6, 2]]);
const IMIDAZOL = () => mol('N C N C C', [[0, 1, 2], [1, 2], [2, 3], [3, 4, 2], [4, 0]]);
const topOf = (list, test0) => list.find(test0);

describe('Göç sayımı', () => {
  it('keto–enol: karbon vericili 1,3 göçü', () => {
    const mv = T.moves(ASETON());
    assert.ok(mv.length >= 2, 'iki metilden de göç');
    assert.ok(mv.every((m) => m.kind === '1,3'));
    assert.ok(mv.every((m) => m.carbon), 'karbon ucu işaretlenir');
  });

  it('karbon göçleri kapatılabilir', () => {
    assert.equal(T.moves(ASETON(), { carbon: false }).length, 0);
    assert.ok(T.moves(ASETAMIT(), { carbon: false }).length >= 1, 'amit azotundan oksijene göç');
  });

  it('1,5 göçü eşlenik zincirde bulunur', () => {
    const mv = T.moves(PIRIDON());
    assert.ok(mv.some((m) => m.kind === '1,5'), 'halka boyunca 1,5');
    assert.ok(mv.some((m) => m.kind === '1,3'));
  });

  it('göç bağ düzenlerini ve hidrojeni taşır', () => {
    const g = ASETAMIT();
    const mv = T.moves(g, { carbon: false })[0];
    const out = T.apply(g, mv);
    assert.equal(out.atoms[3].h, g.atoms[3].h - 1, 'azot bir hidrojen verir');
    assert.equal(out.atoms[2].h, (g.atoms[2].h || 0) + 1, 'oksijen bir hidrojen alır');
    const co = out.bonds.find((b) => (b.a === 1 && b.b === 2) || (b.a === 2 && b.b === 1));
    const cn = out.bonds.find((b) => (b.a === 1 && b.b === 3) || (b.a === 3 && b.b === 1));
    assert.equal(co.order, 1, 'C=O tekli olur');
    assert.equal(cn.order, 2, 'C–N çiftli olur');
  });
});

describe('Sayım ve yineleme ayıklama', () => {
  it('girdi yapısı listenin ilk öğesidir', () => {
    const list = T.enumerate(ASETON());
    assert.ok(list.length >= 2);
    assert.equal(list[0].moves.length, 0);
    assert.equal(list[0].key, T.key(ASETON()));
  });

  it('bakışımla eşdeğer tautomerler bir kez sayılır', () => {
    const list = T.enumerate(IMIDAZOL(), { carbon: false });
    const keys = list.map((x) => x.key);
    assert.equal(new Set(keys).size, keys.length, 'anahtarlar benzersiz');
    assert.equal(list.length, 1, 'imidazolün iki azot biçimi aynı moleküldür');
  });

  it('en çok sayı ve derinlik sınırlanır', () => {
    const few = T.enumerate(PIRIDON(), { max: 3 });
    assert.equal(few.length, 3);
    const shallow = T.enumerate(PIRIDON(), { depth: 1 });
    assert.ok(shallow.every((x) => x.moves.length <= 1));
  });

  it('her tautomer aynı ağır atom iskeletini taşır', () => {
    const list = T.enumerate(PIRIDON());
    for (const x of list) {
      assert.equal(x.atoms.length, 7);
      assert.equal(x.bonds.length, 7);
      assert.deepEqual(x.atoms.map((a) => a.el), ['N', 'C', 'C', 'C', 'C', 'C', 'O']);
    }
  });
});

describe('Kural tabanlı sıralama', () => {
  it('keto biçimi enolden kararlıdır', () => {
    const r = T.rank(T.enumerate(ASETON()));
    assert.equal(r[0].moves.length, 0, 'girdi (keto) ilk sırada');
    assert.ok(r[0].score.terms.karbonil < 0);
    assert.ok(r[1].rel > 6, `enol en az altı kcal/mol yukarıda (${r[1].rel})`);
    assert.ok(r[0].weight > 0.99);
  });

  it('amit biçimi imidik asitten kararlıdır', () => {
    const r = T.rank(T.enumerate(ASETAMIT(), { carbon: false }));
    assert.equal(r[0].moves.length, 0);
    assert.ok(r[1].rel > 8, `imidik asit yukarıda (${r[1].rel})`);
  });

  it('2-piridon hidroksipiridinden kararlıdır', () => {
    const r = T.rank(T.enumerate(PIRIDON(), { carbon: false }));
    const okso = r.find((x) => x.score.terms.karbonil);
    const hidroksi = r.find((x) => x.score.terms.aromatik);
    assert.ok(okso && hidroksi, 'iki biçim de sayıldı');
    assert.ok(okso.score.total < hidroksi.score.total, 'okso biçimi daha kararlı');
    assert.equal(r[0], okso);
  });

  it('eşlenik kesilmesi karbon tautomerlerini cezalandırır', () => {
    const r = T.rank(T.enumerate(IMIDAZOL()));
    const arom = r.find((x) => x.score.terms.aromatik);
    assert.equal(r[0], arom, 'aromatik biçim baskın');
    const kirik = r.filter((x) => x.score.terms['eşlenik kesilmesi']);
    assert.ok(kirik.length, 'karbon tautomeri bulundu');
    assert.ok(kirik.every((x) => x.rel > 10), 'en az on kcal/mol yukarıda');
  });

  it('paylar toplamı bir, sıralama azalan', () => {
    const r = T.rank(T.enumerate(PIRIDON()));
    const sum = r.reduce((s, x) => s + x.weight, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
    for (let i = 1; i < r.length; i++) assert.ok(r[i].weight <= r[i - 1].weight);
    assert.equal(T.dominant(T.enumerate(PIRIDON())).key, r[0].key);
  });
});

describe('Kuantum kimyası enerjileriyle sıralama', () => {
  it('enerji sırası kural sırasını geçersiz kılar', () => {
    const list = T.enumerate(ASETON());
    const E = list.map((_, i) => (i === 1 ? -100.01 : -100.0));      // ikinci yapı 6,3 kcal/mol altta
    const r = T.rankByEnergy(list, E);
    assert.equal(r[0].key, list[1].key, 'enerjisi düşük olan önde');
    assert.equal(r[0].rel, 0);
    assert.ok(Math.abs(r[1].rel - 6.275) < 0.01, 'bağıl enerji kcal/mol');
    assert.equal(r[0].source, 'kuantum');
    assert.ok(r[0].weight > 0.99);
  });

  it('enerji yoksa kural sıralamasına düşer', () => {
    const list = T.enumerate(ASETON());
    const r = T.rankByEnergy(list, list.map(() => null));
    assert.equal(r[0].moves.length, 0);
    assert.ok(r[0].source == null);
  });
});

describe('Mol dosyasına çevirme', () => {
  it('tautomer yeniden okunabilir', () => {
    const list = T.enumerate(ASETAMIT(), { carbon: false });
    const imidik = list[1];
    const block = T.toMolblock(imidik, 'imidik asit');
    const back = P.graph(block);
    assert.equal(back.atoms.length, 4);
    assert.equal(back.bonds.length, 3);
    assert.equal(P.hCount(back, 2), 1, 'oksijende hidrojen');
    assert.equal(P.hCount(back, 3), 1, 'azotta tek hidrojen');
    assert.ok(block.startsWith('imidik asit'));
    assert.ok(block.trim().endsWith('M  END'));
  });

  it('yük satırı yazılır', () => {
    const g = mol('N C O', [[0, 1], [1, 2, 2]]);
    g.atoms[2].charge = -1;
    const block = T.toMolblock(g);
    assert.match(block, /M {2}CHG {2}1 {3}3 {2}-1/);
    assert.equal(P.graph(block).atoms[2].charge, -1);
  });
});
