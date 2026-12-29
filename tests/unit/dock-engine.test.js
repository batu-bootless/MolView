'use strict';
/*
 * Yerleştirme motoru sarmalayıcısı (js/dock-engine.js) ve esnek yan zincir yazıcısı (js/dock-prep.js).
 * Motor burada çalıştırılmaz (e2e'de çalışıyor); komut satırı kurulumu ve çıktı ayrıştırma sınanır.
 * Ölçütler motorun kendi kaynağından: ızgara aralığı 0,375 Å, cpu > titizlik uyarısı, kalıntı
 * bloğunda TORSDOF yok, BRANCH numaraları o blokta geçen atom numaralarına karşılık gelmeli.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

globalThis.self = globalThis;
require('../../js/dock-engine.js');
const E = globalThis.M3D.DockEngine;
const DockPrep = require('../../js/dock-prep.js');
const Prep = require('../../js/prep-protein.js');

const FIX = path.join(__dirname, '../fixtures');
const base = { receptorPdbqt: 'REMARK r\n', ligandPdbqt: 'REMARK l\n', box: { cx: 1, cy: 2, cz: 3, sx: 20, sy: 22, sz: 24 } };
const argMap = (a) => {
  const m = new Map();
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) m.set(a[i].slice(2), a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true);
  return m;
};

describe('Yerleştirme motoru: komut satırı', () => {
  it('tam arama: kutu, titizlik, poz sayısı, enerji aralığı, tohum', () => {
    const a = argMap(E.buildArgs({ ...base, exhaustiveness: 16, numModes: 20, seed: 7 }));
    assert.equal(a.get('receptor'), '/receptor.pdbqt');
    assert.equal(a.get('ligand'), '/ligand.pdbqt');
    assert.equal(a.get('out'), '/ligand_out.pdbqt');
    assert.equal(a.get('center_x'), '1');
    assert.equal(a.get('size_y'), '22');
    assert.equal(a.get('exhaustiveness'), '16');
    assert.equal(a.get('num_modes'), '20');
    assert.equal(a.get('energy_range'), '3');
    assert.equal(a.get('min_rmsd'), '1');
    assert.equal(a.get('seed'), '7');
    assert.ok(!a.has('scoring'), 'öntanımlı skorlama yazılmaz');
    assert.ok(!a.has('spacing'), 'öntanımlı aralık yazılmaz');
    assert.ok(!a.has('score_only') && !a.has('local_only'));
  });

  it('cpu titizlikten büyük olamaz (motor uyarısını önler)', () => {
    assert.equal(argMap(E.buildArgs({ ...base, exhaustiveness: 4, cpu: 16 })).get('cpu'), '4');
    assert.equal(argMap(E.buildArgs({ ...base, exhaustiveness: 32, cpu: 6 })).get('cpu'), '6');
    assert.equal(E.normalize({ ...base, exhaustiveness: 1, cpu: 8 }).cpu, 1);
  });

  it('kipler: yalnız skor, yerel iyileştirme, rastgele, iyileştirmesiz', () => {
    const s = argMap(E.buildArgs({ ...base, mode: 'score' }));
    assert.ok(s.has('score_only'));
    // Motor yalnız skorda da haritayı kurar: kutu verilmişse yazılır
    assert.equal(s.get('center_x'), String(base.box.cx));
    assert.ok(!s.has('autobox'), 'kutu varken autobox gerekmez');
    assert.ok(!s.has('out'), 'yalnız skor kipinde çıktı dosyası yok');
    assert.ok(!s.has('exhaustiveness'));
    // Kutu yoksa motor haritayı ligandın çevresinden kurar
    const nb = argMap(E.buildArgs({ ...base, box: null, mode: 'score' }));
    assert.ok(nb.has('autobox'), 'kutusuz yalnız skorda autobox gerekir');
    assert.ok(!nb.has('center_x'));
    const nl = argMap(E.buildArgs({ ...base, box: null, mode: 'local' }));
    assert.ok(nl.has('autobox') && nl.has('local_only'));
    const l = argMap(E.buildArgs({ ...base, mode: 'local' }));
    assert.ok(l.has('local_only') && l.has('center_x'));
    assert.ok(argMap(E.buildArgs({ ...base, mode: 'random' })).has('randomize_only'));
    assert.ok(argMap(E.buildArgs({ ...base, refine: false })).has('no_refine'));
    assert.equal(argMap(E.buildArgs({ ...base, maxEvals: 5000 })).get('max_evals'), '5000');
  });

  it('skorlama ve ızgara aralığı yalnız öntanımlıdan farklıysa yazılır', () => {
    const v = argMap(E.buildArgs({ ...base, scoring: 'vinardo', spacing: 0.5 }));
    assert.equal(v.get('scoring'), 'vinardo');
    assert.equal(v.get('spacing'), '0.5');
    assert.throws(() => E.buildArgs({ ...base, scoring: 'ad4' }), /skorlama/, 'hazır harita isteyen skorlama sunulmaz');
    assert.throws(() => E.buildArgs({ ...base, mode: 'yok' }), /kip/);
  });

  it('esnek dosya ve eksik girdi denetimleri', () => {
    assert.equal(argMap(E.buildArgs({ ...base, flexPdbqt: 'REMARK f\n' })).get('flex'), '/flex.pdbqt');
    assert.throws(() => E.buildArgs({ ligandPdbqt: 'L', box: base.box }), /Reseptör/);
    assert.throws(() => E.buildArgs({ receptorPdbqt: 'R', box: base.box }), /Ligand/);
    assert.throws(() => E.buildArgs({ receptorPdbqt: 'R', ligandPdbqt: 'L' }), /kutu/);
    assert.doesNotThrow(() => E.buildArgs({ receptorPdbqt: 'R', ligandPdbqt: 'L', mode: 'score' }), 'skor kipi kutusuz çalışır');
  });
});

describe('Yerleştirme motoru: çıktı ayrıştırma', () => {
  const out = [
    'MODEL 1',
    'REMARK VINA RESULT:     -9.123      0.000      0.000',
    'REMARK INTER + INTRA:        -10.456',
    'REMARK INTER:                 -9.876',
    'REMARK INTRA:                 -0.580',
    'REMARK CONF_INDEPENDENT:      -9.123',
    'REMARK UNBOUND:               -0.580',
    'ATOM      1  C   LIG     1       1.000   2.000   3.000  0.00  0.00     0.000 C',
    'ENDMDL',
    'MODEL 2',
    'REMARK VINA RESULT:     -8.700      1.420      2.300',
    'REMARK INTER:                 -9.100',
    'ATOM      1  C   LIG     1       1.500   2.000   3.000  0.00  0.00     0.000 C',
    'ENDMDL',
  ].join('\n');

  it('pozlar: enerji, RMSD alt/üst sınırı ve terim dökümü', () => {
    const p = E.parsePoses(out);
    assert.equal(p.length, 2);
    assert.equal(p[0].energy, -9.123);
    assert.equal(p[0].inter, -9.876);
    assert.equal(p[0].intra, -0.58);
    assert.equal(p[0].interIntra, -10.456);
    assert.equal(p[0].confIndependent, -9.123);
    assert.equal(p[0].unbound, -0.58);
    assert.equal(p[1].rmsdLb, 1.42);
    assert.equal(p[1].rmsdUb, 2.3);
    assert.ok(p[0].pdbqt.includes('ATOM      1  C   LIG'), 'poz PDBQT atomları korunur');
    assert.ok(!p[0].pdbqt.includes('ENDMDL'));
  });

  it('MODEL bloğu olmayan tek poz da okunur', () => {
    const one = 'REMARK VINA RESULT:     -5.500      0.000      0.000\nATOM      1  C   LIG     1       0.000   0.000   0.000  0.00  0.00     0.000 C\n';
    const p = E.parsePoses(one);
    assert.equal(p.length, 1);
    assert.equal(p[0].energy, -5.5);
  });

  it('günlük tablosu ve ilerleme', () => {
    const log = ['mode |   affinity | dist from best mode', '     | (kcal/mol) | rmsd l.b.| rmsd u.b.',
      '-----+------------+----------+----------', '   1       -9.123      0.000      0.000', '   2       -8.700      1.420      2.300'].join('\n');
    assert.deepEqual(E.parseTable(log), [
      { mode: 1, affinity: -9.123, rmsdLb: 0, rmsdUb: 0 },
      { mode: 2, affinity: -8.7, rmsdLb: 1.42, rmsdUb: 2.3 },
    ]);
    assert.equal(E.parseTable('rastgele metin').length, 0);
    assert.ok(Math.abs(E.progressOf('*'.repeat(25)) - 25 / 51) < 1e-6);
    assert.equal(E.progressOf('*'.repeat(80)), 0.99, 'ilerleme 1e ancak bitişte ulaşır');
  });

  it('yalnız skor dökümü: (1)…(4) kalemleri', () => {
    const log = [
      'Estimated Free Energy of Binding   : -9.123 (kcal/mol) [=(1)+(2)+(3)-(4)]',
      '(1) Final Intermolecular Energy    : -10.456 (kcal/mol)',
      '    Ligand - Receptor              : -9.876 (kcal/mol)',
      '    Ligand - Flex side chains      : -0.580 (kcal/mol)',
      '(2) Final Total Internal Energy    : -1.200 (kcal/mol)',
      '(3) Torsional Free Energy          : 0.585 (kcal/mol)',
      "(4) Unbound System's Energy        : -1.200 (kcal/mol)",
    ].join('\n');
    const s = E.parseScoreOnly(log);
    assert.equal(s.total, -9.123);
    assert.equal(s.intermolecular, -10.456);
    assert.equal(s.ligandReceptor, -9.876);
    assert.equal(s.ligandFlex, -0.58);
    assert.equal(s.internal, -1.2);
    assert.equal(s.torsional, 0.585);
    assert.equal(s.unbound, -1.2);
    assert.equal(E.parseScoreOnly('bir şey yok'), null);
  });
});

describe('Esnek yan zincir PDBQT', () => {
  const pdb = Prep.prepare(fs.readFileSync(path.join(FIX, 'ix-1azm.pdb'), 'utf8'), { pH: 7.4 }).pdb;
  const keyOf = (resn) => {
    const line = pdb.split('\n').find((l) => l.startsWith('ATOM') && l.slice(17, 20).trim() === resn);
    return line ? `${line.slice(21, 22).trim()}|${parseInt(line.slice(22, 26), 10)}` : null;
  };

  it('blok yapısı: BEGIN_RES/END_RES, ROOT kökü CA, dengeli BRANCH, TORSDOF yok', () => {
    const key = keyOf('HIS');
    const f = DockPrep.flexPDBQT(pdb, [key]);
    const lines = f.pdbqt.split('\n');
    assert.equal(lines.filter((l) => l.startsWith('BEGIN_RES')).length, 1);
    assert.equal(lines.filter((l) => l.startsWith('END_RES')).length, 1);
    assert.equal(lines.filter((l) => l === 'ROOT').length, 1);
    assert.equal(lines.filter((l) => l === 'ENDROOT').length, 1);
    const open = lines.filter((l) => l.startsWith('BRANCH')).length;
    const close = lines.filter((l) => l.startsWith('ENDBRANCH')).length;
    assert.equal(open, close, 'her BRANCH kapanır');
    assert.ok(!f.pdbqt.includes('TORSDOF'), 'kalıntı bloğunda TORSDOF olmaz (motor kabul etmez)');
    const root = lines.slice(lines.indexOf('ROOT') + 1, lines.indexOf('ENDROOT'));
    assert.equal(root.length, 1);
    assert.equal(root[0].slice(12, 16).trim(), 'CA', 'kök: yerinde duran CA');
  });

  it('BRANCH numaraları blokta geçen atom numaralarına karşılık gelir', () => {
    const f = DockPrep.flexPDBQT(pdb, [keyOf('HIS'), keyOf('THR')]);
    const lines = f.pdbqt.split('\n');
    const serials = new Set(lines.filter((l) => l.startsWith('ATOM')).map((l) => parseInt(l.slice(6, 11), 10)));
    for (const l of lines.filter((x) => /^(END)?BRANCH/.test(x))) {
      const [a, b] = l.replace(/^(END)?BRANCH/, '').trim().split(/\s+/).map(Number);
      assert.ok(serials.has(a) && serials.has(b), `${l.trim()}: numaralar atom listesinde`);
    }
    // her dal kapanışı kendi açılışıyla eşleşir
    const stack = [];
    for (const l of lines) {
      if (l.startsWith('BRANCH')) stack.push(l.replace('BRANCH', '').trim());
      else if (l.startsWith('ENDBRANCH')) assert.equal(stack.pop(), l.replace('ENDBRANCH', '').trim(), 'dal numaraları tutarlı');
    }
    assert.equal(stack.length, 0);
  });

  it('halka dönmez, uçtaki metil dönmez: His iki, Thr iki burulma', () => {
    const his = DockPrep.flexPDBQT(pdb, [keyOf('HIS')]);
    assert.equal(his.residues[0].torsions, 2, 'His: CA-CB ve CB-CG; imidazol halkası rijit');
    const thr = DockPrep.flexPDBQT(pdb, [keyOf('THR')]);
    assert.equal(thr.residues[0].torsions, 2, 'Thr: CA-CB ve CB-OG1 (hidroksil dönüşü)');
    assert.ok(thr.pdbqt.includes(' HD'), 'hidroksil hidrojeni verici olarak yazılır');
  });

  it('reseptör dosyası esnek kalıntıların yan zincirini atar (atom yinelenmez)', () => {
    const keys = [keyOf('HIS'), keyOf('THR')];
    const flex = DockPrep.flexPDBQT(pdb, keys);
    const full = DockPrep.receptorPDBQT(pdb, {});
    const rigid = DockPrep.receptorPDBQT(pdb, { flexResidues: keys });
    assert.equal(full.atomCount - rigid.atomCount, flex.atoms, 'rijit dosyadan çıkan atom sayısı esnek dosyaya eşit');
    const resiOf = (t, key) => t.split('\n').filter((l) => l.startsWith('ATOM')
      && `${l.slice(21, 22).trim()}|${parseInt(l.slice(22, 26), 10)}` === key).map((l) => l.slice(12, 16).trim());
    const left = resiOf(rigid.pdbqt, keys[0]);
    assert.ok(left.includes('N') && left.includes('C') && left.includes('O'), 'omurga rijit tarafta kalır');
    assert.ok(left.includes('H'), 'omurga amid hidrojeni (verici) rijit tarafta kalır');
    assert.ok(!left.includes('CA') && !left.includes('CB'), 'CA ve yan zincir esnek dosyada');
    assert.ok(!left.some((n) => /^(CG|CD|CE|ND|NE|OG|OD|OE|NZ|SD|SG|CZ|OH|NH)/.test(n)), 'yan zincir atomu kalmaz');
  });

  it('en çok altı kalıntı, geçersiz seçim anlaşılır hata verir', () => {
    const keys = [...new Set(pdb.split('\n').filter((l) => l.startsWith('ATOM'))
      .map((l) => `${l.slice(21, 22).trim()}|${parseInt(l.slice(22, 26), 10)}`))];
    const f = DockPrep.flexPDBQT(pdb, keys, { max: 6 });
    assert.ok(f.residues.length <= 6, `kalıntı sayısı ${f.residues.length}`);
    assert.throws(() => DockPrep.flexPDBQT(pdb, ['Z|999']), /Esnek yan zincir yazılamadı/);
    assert.throws(() => DockPrep.flexPDBQT(pdb, []), /Esnek yan zincir yazılamadı/);
  });
});

describe('Motor hata satırları', () => {
  it('ERROR satırı ve iş parçacığı çökmesi tanınır', () => {
    assert.equal(E.engineError('ERROR: Grid box dimensions must be greater than 0 Angstrom.'), 'Grid box dimensions must be greater than 0 Angstrom.');
    assert.equal(E.engineError('Parse error on line 12 in file /receptor.pdbqt: unknown type'), 'on line 12 in file /receptor.pdbqt: unknown type');
    assert.match(E.engineError('worker sent an error! vina.worker.js:2: Uncaught 298776'), /iş parçacığı durdu/);
    assert.equal(E.engineError('Computing Vina grid ... done.'), null);
    assert.equal(E.engineError('mode |   affinity | dist from best mode'), null);
    assert.equal(E.engineError(''), null);
  });
});

describe('Zaman aşımı ligand büyüklüğüne göre', () => {
  const lig = (n, tors) => ['ROOT', ...Array.from({ length: n }, (_, i) => `ATOM  ${i}`), 'ENDROOT', `TORSDOF ${tors}`].join('\n');
  it('büyük ligand daha uzun süre alır', () => {
    const small = E.timeLimit({ mode: 'dock', exhaustiveness: 8, ligandPdbqt: lig(9, 0) });
    const big = E.timeLimit({ mode: 'dock', exhaustiveness: 8, ligandPdbqt: lig(45, 7) });
    assert.ok(big > small, 'büyük ligandın sınırı daha yüksek olmalı');
    assert.ok(small >= 180000, 'en az üç dakika');
    assert.ok(big <= 3600000, 'en çok bir saat');
  });
  it('esnek yan zincir işi büyütür', () => {
    const rigid = E.workUnits(lig(20, 3), '');
    const flex = E.workUnits(lig(20, 3), ['BEGIN_RES', 'ATOM 1', 'ATOM 2', 'BRANCH 1 2', 'BRANCH 2 3', 'END_RES'].join('\n'));
    assert.ok(flex > rigid);
  });
  it('verilen süre aynen kullanılır, yalnız skor kısa tutulur', () => {
    assert.equal(E.timeLimit({ mode: 'dock', exhaustiveness: 8, timeoutMs: 5000, ligandPdbqt: lig(9, 0) }), 5000);
    assert.equal(E.timeLimit({ mode: 'score', exhaustiveness: 8, ligandPdbqt: lig(45, 7) }), 120000);
  });
});
