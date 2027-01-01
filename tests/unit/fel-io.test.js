'use strict';
/* Yörünge ve topoloji okuyucuları: fikstürleri bağımsız iki kitaplık yazdı (bkz. docs/serbest-enerji.md, doğrulama). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const IO = require('../../js/fel-io.js');

const DIR = path.join(__dirname, '../fixtures/fel');
const buf = (n) => new Uint8Array(fs.readFileSync(path.join(DIR, n)));
const txt = (n) => fs.readFileSync(path.join(DIR, n), 'utf8');
const E = JSON.parse(txt('expected.json'));
const maxDev = (a, b) => b.reduce((m, r, i) => Math.max(m, ...r.map((v, k) => Math.abs(v - a[3 * i + k]))), 0);
const rejects = (p, re) => assert.rejects(p, (e) => { assert.match(e.message, re); return true; });

const FILES = [['a.xtc', 'XTC', 0.0051], ['b.xtc', 'XTC', 0.0051], ['a.trr', 'TRR', 1e-4], ['b.trr', 'TRR', 1e-4], ['a.dcd', 'DCD', 1e-4], ['b.dcd', 'DCD', 1e-4], ['b.ncdf', 'NetCDF', 1e-4]];
for (const [name, format, tol] of FILES) {
  test(`${name}: konum, kutu ve zaman beklenenle aynı`, async () => {
    const t = await IO.trajectory(buf(name), { name });
    assert.equal(t.format, format);
    assert.equal(t.nAtoms, E.n);
    assert.equal(t.nFrames, E.frames);
    for (let k = 0; k < E.pick.length; k++) {
      const f = await t.frame(E.pick[k]);
      assert.ok(maxDev(f.xyz, E.xyz[k]) <= tol, `sapma ${maxDev(f.xyz, E.xyz[k])}`);
      assert.ok(Math.abs(IO.volume(f.box) - IO.volume(E.box[k])) < 0.5, 'kutu hacmi');
      for (let c = 0; c < 9; c++) assert.ok(Math.abs(f.box[c] - E.box[k][c]) < 0.02, `kutu bileşeni ${c}`);
      if (format !== 'DCD') assert.ok(Math.abs(f.time - E.time[E.pick[k]]) < 1e-3);
    }
  });
}

test('XTC: küçük sistem (sıkıştırmasız) ve geniş aralık (büyük tamsayı) dalları', async () => {
  const s = await IO.trajectory(buf('small.xtc'), { name: 'small.xtc' });
  assert.equal(s.nAtoms, 6);
  assert.ok(maxDev((await s.frame(0)).xyz, E.xyz[0].slice(0, 6)) < 1e-4);
  const w = await IO.trajectory(buf('wide.xtc'), { name: 'wide.xtc' });
  assert.ok(maxDev((await w.frame(8)).xyz, E.wide) < 0.02);
});

test('parça parça okunan kaynak bellekten okunanla aynı sonucu verir', async () => {
  for (const [name] of FILES) {
    const u = buf(name);
    const t = await IO.trajectory({ size: u.length, name, read: async (o, n) => u.slice(o, o + n) }, { name });
    const m = await IO.trajectory(u, { name });
    for (const i of [8, 0, 3]) assert.deepEqual((await t.frame(i)).xyz, (await m.frame(i)).xyz);
  }
});

test('çok modelli PDB ve tek kareli GRO', async () => {
  const p = await IO.trajectory(buf('multi.pdb'), { name: 'multi.pdb' });
  assert.equal(p.nFrames, 3);
  assert.ok(maxDev((await p.frame(0)).xyz, E.xyz[0]) < 0.001);
  const g = await IO.trajectory(buf('multi.gro'), { name: 'multi.gro' });
  assert.equal(g.nFrames, 1);
  assert.equal(g.nAtoms, E.n);
});

test('dinamik sonucunun çok kareli XYZ dosyası: zaman fs → ps', async () => {
  const fr = (t, x) => `2\nt=${t} fs E=-1.0 T=300\nO 0 0 0\nH ${x} 0 0\n`;
  const t = await IO.trajectory(fr('0.00', '0.96') + fr('500.00', '0.99'), { name: 'md.xyz' });
  assert.equal(t.nFrames, 2);
  assert.equal(t.hasTime, true);
  const f = await t.frame(1);
  assert.equal(f.time, 0.5);
  assert.ok(Math.abs(f.xyz[3] - 0.99) < 1e-6);
});

test('topoloji: PDB ve GRO aynı atomları, bağları ve elementleri verir', async () => {
  const p = await IO.topology(txt('a.pdb'), 'a.pdb');
  const g = await IO.topology(txt('a.gro'), 'a.gro');
  assert.equal(p.atoms.length, E.n);
  assert.deepEqual(p.atoms.map((a) => a.elem), g.atoms.map((a) => a.elem));
  assert.equal(p.atoms[2].elem, 'C'); // CA alanin karbonu, kalsiyum değil
  // 2 × 9 bağ + peptit bağı + 14 × 2 su
  assert.equal(p.bonds.length, 47);
  assert.equal(g.bonds.length, 47);
  assert.ok(Math.abs(p.box[0] - 20) < 1e-3 && Math.abs(g.box[0] - 20) < 1e-3);
  assert.equal(p.atoms[20].bonds.length, 2);
});

test('element tahmini: kalsiyum iyonu, klorür, protein Cα ve sodyum', () => {
  assert.equal(IO.guessElement('CA', 'ALA'), 'C');
  assert.equal(IO.guessElement('CA', 'CA'), 'Ca');
  assert.equal(IO.guessElement('CLA', 'CLA'), 'Cl');
  assert.equal(IO.guessElement('SOD', 'SOD'), 'Na');
  assert.equal(IO.guessElement('1HB2', 'ALA'), 'H');
  assert.equal(IO.guessElement('NE2', 'HIS'), 'N');
});

const PSF = `PSF

       1 !NTITLE
 REMARKS deneme

       3 !NATOM
       1 W    1    TIP3 OH2  OT    -0.834000       15.9994           0
       2 W    1    TIP3 H1   HT     0.417000        1.0080           0
       3 W    1    TIP3 H2   HT     0.417000        1.0080           0

       2 !NBOND: bonds
       1       2       1       3
`;
const PRM = `%VERSION  VERSION_STAMP = V0001.000
%FLAG POINTERS
%FORMAT(10I8)
       4       2       1       2
%FLAG ATOM_NAME
%FORMAT(20a4)
N   CA  O   H1  
%FLAG MASS
%FORMAT(5E16.8)
  1.40100000E+01  1.20100000E+01  1.60000000E+01  1.00800000E+00
%FLAG ATOMIC_NUMBER
%FORMAT(10I8)
       7       6       8       1
%FLAG BONDS_INC_HYDROGEN
%FORMAT(10I8)
       6       9       1
%FLAG BONDS_WITHOUT_HYDROGEN
%FORMAT(10I8)
       0       3       1
%FLAG RESIDUE_LABEL
%FORMAT(20a4)
ALA WAT 
%FLAG RESIDUE_POINTER
%FORMAT(10I8)
       1       3
`;
test('topoloji: PSF ve PRMTOP', async () => {
  const s = await IO.topology(PSF, 'w.psf');
  assert.deepEqual(s.atoms.map((a) => a.elem), ['O', 'H', 'H']);
  assert.deepEqual(s.bonds, [[0, 1], [0, 2]]);
  assert.equal(s.atoms[0].mass, 15.9994);
  assert.equal(s.hasXYZ, false);
  const p = await IO.topology(PRM, 'w.prmtop');
  assert.deepEqual(p.atoms.map((a) => [a.atom, a.resn, a.resi, a.elem]), [['N', 'ALA', 1, 'N'], ['CA', 'ALA', 1, 'C'], ['O', 'WAT', 2, 'O'], ['H1', 'WAT', 2, 'H']]);
  assert.deepEqual(p.bonds, [[2, 3], [0, 1]]);
});

test('mmCIF: tırnaklı ad, ilk model, hücre', async () => {
  const cif = ["data_x", '_cell.length_a 30.0', '_cell.length_b 40.0', '_cell.length_c 50.0', '_cell.angle_alpha 90', '_cell.angle_beta 90', '_cell.angle_gamma 90', 'loop_',
    ...['group_PDB', 'id', 'type_symbol', 'label_atom_id', 'label_alt_id', 'label_comp_id', 'label_asym_id', 'label_seq_id', 'Cartn_x', 'Cartn_y', 'Cartn_z', 'auth_seq_id', 'auth_asym_id', 'pdbx_PDB_model_num'].map((k) => `_atom_site.${k}`),
    "ATOM 1 O \"O5'\" . DA A 1 1.0 2.0 3.0 5 B 1", 'HETATM 2 ZN ZN . ZN C . 4.0 5.0 6.0 99 B 1', "ATOM 3 O \"O5'\" . DA A 1 9.0 9.0 9.0 5 B 2", '#'].join('\n');
  const t = await IO.topology(cif, 'x.cif');
  assert.equal(t.atoms.length, 2);
  assert.equal(t.atoms[0].atom, "O5'");
  assert.equal(t.atoms[0].resi, 5);
  assert.equal(t.atoms[1].elem, 'Zn');
  assert.deepEqual(t.box, [30, 0, 0, 0, 40, 0, 0, 0, 50]);
});

test('uyum denetimi: doğru çift geçer, atom sayısı ve sıra hatası durdurur', async () => {
  const top = await IO.topology(txt('a.pdb'), 'a.pdb');
  const ok = await IO.validate(top, await IO.trajectory(buf('a.xtc'), { name: 'a.xtc' }));
  assert.equal(ok.ok, true);
  assert.ok(Math.abs(ok.dt - 2) < 1e-6);
  assert.ok(ok.issues.some((i) => i.code === 'FEW'));
  const few = await IO.validate(top, await IO.trajectory(buf('small.xtc'), { name: 'small.xtc' }));
  assert.equal(few.ok, false);
  assert.match(few.issues[0].msg, /topoloji 62, yörünge 6/);
  // Atomların sırası karıştırılmış topoloji: sessizce eşlenmez
  const mix = { ...top, bonds: top.bonds.map(([i, j]) => [(i * 7) % 62, (j * 7) % 62]) };
  const bad = await IO.validate(mix, await IO.trajectory(buf('a.dcd'), { name: 'a.dcd' }));
  assert.equal(bad.ok, false);
  assert.ok(bad.issues.some((i) => i.code === 'ORDER' && i.level === 'error'));
});

test('bozuk, yarım ve desteklenmeyen dosyalar açık iletiyle reddedilir', async () => {
  await rejects(IO.trajectory(new Uint8Array(0), { name: 'x.dcd' }), /boş/);
  await rejects(IO.trajectory(new Uint8Array(400), { name: 'x.xtc' }), /XTC değil ya da bozuk/);
  await rejects(IO.trajectory(new Uint8Array(400), { name: 'x.dcd' }), /DCD değil ya da bozuk/);
  await rejects(IO.trajectory(new Uint8Array(400), { name: 'x.lammpstrj' }), /tanınmadı \(\.lammpstrj\)/);
  await rejects(IO.topology(new Uint8Array(40), 'x.tpr'), /GRO ya da PDB/);
  await rejects(IO.topology('', 'x.pdb'), /atom bulunamadı/);
  const cut = await IO.trajectory(buf('a.xtc').slice(0, -40), { name: 'a.xtc' });
  assert.equal(cut.nFrames, E.frames - 1);
  assert.match(cut.warnings[0], /yarım/);
  const d = await IO.trajectory(buf('a.dcd').slice(0, -100), { name: 'a.dcd' });
  assert.equal(d.nFrames, E.frames - 1);
  assert.match(d.warnings[0], /tam kare var/);
  await rejects((async () => (await IO.trajectory(buf('a.dcd'), { name: 'a.dcd' })).frame(99))(), /Kare 100 yok/);
});

test('bozulmuş XTC verisi sonsuz döngüye girmez, hata verir ya da sınırlı kalır', async () => {
  const u = buf('a.xtc');
  for (let k = 0; k < 60; k++) {
    const v = u.slice();
    v[(k * 97) % v.length] ^= 255;
    try { const t = await IO.trajectory(v, { name: 'a.xtc' }); for (let i = 0; i < t.nFrames; i++) assert.equal((await t.frame(i)).xyz.length, 3 * t.nAtoms); } catch (e) { assert.ok(e.name === 'FelError' || e instanceof RangeError, e.stack); }
  }
});

test('iptal: tarama sırasında durur', async () => {
  const c = new AbortController(); c.abort();
  await rejects(IO.trajectory(buf('a.xtc'), { name: 'a.xtc', signal: c.signal }), /iptal/);
});

test('en yakın görüntü: dik ve eğik hücre', () => {
  const d = IO.minImage([9, 0, 0], [10, 0, 0, 0, 10, 0, 0, 0, 10]);
  assert.deepEqual(d, [-1, 0, 0]);
  const h = IO.cellFrom(10, 10, 10, 60, 60, 60);
  // Kaba kuvvetle karşılaştır
  for (const v of [[7, 8, 3], [-9, 4, 6], [5, 5, 5], [0.3, -7, 9]]) {
    let m = Infinity;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) m = Math.min(m, Math.hypot(v[0] + i * h[0] + j * h[3] + k * h[6], v[1] + j * h[4] + k * h[7], v[2] + k * h[8]));
    assert.ok(Math.abs(Math.hypot(...IO.minImage(v, h)) - m) < 1e-9);
  }
});

test('sütunlu dosyalar: alan adları, periyot, yorum ve yarım satır', () => {
  const t = IO.table('#! FIELDS time phi psi metad.bias\n#! SET min_phi -pi\n#! SET max_phi pi\n 0.0 1.0 2.0 0.0\n 1.0 1.1 2.1 0.5\n 2.0 1.2\n');
  assert.deepEqual(t.fields, ['time', 'phi', 'psi', 'metad.bias']);
  assert.equal(t.set.min_phi, -Math.PI);
  assert.equal(t.n, 2);
  assert.equal(t.dropped, 1);
  const x = IO.table('# yorum\n@ title "RMSD"\n@ s0 legend "Backbone"\n0 0.1\n10 0.2\n');
  assert.deepEqual(x.fields, ['zaman', 'Backbone']);
  const c = IO.table('zaman,rmsd\n0,1.5\n1,1.7\n');
  assert.deepEqual(c.fields, ['zaman', 'rmsd']);
  assert.deepEqual([...c.cols[1]], [1.5, 1.7]);
  assert.throws(() => IO.table('metin\n'), /sayısal satır/);
});

test('HILLS: birim, genişlik, sapma çarpanı; eksik sütun reddedilir', () => {
  const h = '#! FIELDS time phi sigma_phi height biasf\n#! SET multivariate false\n#! SET min_phi -pi\n#! SET max_phi pi\n1 0.5 0.35 1.2 6\n2 0.6 0.35 1.1 6\n';
  const q = IO.hills(h);
  assert.deepEqual(q.names, ['phi']);
  assert.equal(q.biasf, 6);
  assert.deepEqual(q.periodic, [[-Math.PI, Math.PI]]);
  assert.ok(Math.abs(IO.hills(h, { energy: 'kcal/mol' }).height[0] - 1.2 * 4.184) < 1e-12);
  assert.throws(() => IO.hills('#! FIELDS time phi\n1 2\n'), /height/);
  assert.throws(() => IO.hills(h.replace('1.1 6', '1.1 8')), /sapma çarpanı/);
});

test('şemsiye pencere listesi ve ABF ızgaraları', () => {
  const w = IO.windows('# liste\nveri/w1.dat -2.5 100\nw2.dat 0,1.5 50,60 0 310\n'.replace('w2.dat 0,1.5 50,60', 'w2.dat 0 50'));
  assert.deepEqual(w.map((x) => [x.file, x.center[0], x.k[0], x.temperature]), [['w1.dat', -2.5, 100, null], ['w2.dat', 0, 50, 310]]);
  assert.throws(() => IO.windows('w1.dat 2.5\n'), /yay sabiti/);
  const g = IO.abf('# 1\n# 0 0.5 3 0\n0.25 1.0\n0.75 2.0\n1.25 3.0\n', '# 1\n# 0 0.5 3 0\n0.25 10\n0.75 20\n1.25 0\n');
  assert.deepEqual(g.count, [10, 20, 0]);
  assert.throws(() => IO.grid('# 1\n# 0 0.5 3 0\n0.25 1\n'), /3 satır/);
});

test('benzetim sırasında parçalanan molekül, atom sırası hatasından ayrı bildirilir', async () => {
  const top = await IO.topology('3\nsu\nO 0 0 0\nH 0.96 0 0\nH -0.24 0.93 0\n', 'su.xyz');
  const ok = Float32Array.of(0, 0, 0, 0.96, 0, 0, -0.24, 0.93, 0); const bad = Float32Array.of(0, 0, 0, 4150, 0, 0, -0.24, 0.93, 0); const wrong = Float32Array.of(0.96, 0, 0, 30, 0, 0, -20, 0.93, 0);
  const a = await IO.validate(top, IO.memory([ok, ok, bad, bad, bad])); assert.equal(a.ok, false); assert.ok(a.issues.some((i) => i.code === 'BROKEN' && /3\. karede/.test(i.msg)));
  const b = await IO.validate(top, IO.memory([wrong, wrong])); assert.ok(b.issues.some((i) => i.code === 'ORDER' && i.level === 'error'));
});

test('dosya türü ad ve ilk satırlardan tanınır; tanınmayan tahmin edilmez', () => {
  const k = (n, t = '') => IO.sniff(n, t).kind;
  assert.equal(k('a.XTC'), 'traj'); assert.equal(k('a.psf'), 'top'); assert.equal(k('a.pdb', 'MODEL 1\nATOM\nENDMDL\nMODEL 2\n'), 'both'); assert.equal(k('a.pdb', 'ATOM\n'), 'top');
  assert.equal(k('a.xyz', '1\nx\nH 0 0 0\n'), 'top'); assert.equal(k('a.xyz', '1\nx\nH 0 0 0\n1\nx\nH 0 0 1\n'), 'both');
  assert.equal(k('HILLS', '#! FIELDS time phi sigma_phi height biasf\n'), 'hills'); assert.equal(k('COLVAR', '#! FIELDS time phi\n0 1\n'), 'table'); assert.equal(k('a.xvg', '# x\n@ title\n0 1\n1 2\n'), 'table');
  assert.equal(k('pencereler.dat', 'w1.dat 0.0 10\nw2.dat 1.0 10\n'), 'windows'); assert.equal(k('a.grad', '# 1\n# -5 0.1 100 0\n-4.95 1.2\n'), 'grad'); assert.equal(k('a.count', '# 1\n# -5 0.1 100 0\n-4.95 1\n'), 'count'); assert.equal(k('not.txt', 'merhaba dünya\n'), null);
});
