'use strict';
/*
 * Nokta grubu tespiti, simetrileştirme ve titreşim modu simetri etiketleri (F6).
 * Beklenen nokta grupları ve mod dağılımları standart ders kitabı değerleridir (ör. F. A. Cotton, Chemical
 * Applications of Group Theory, 3. baskı; titreşim gösterimleri Γ_vib). dvb_ir.out etiketleri örnek çıktının
 * kendisinden okunur (açık lisanslı örnek veri, tests/fixtures/qm/README.md).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

require('../../js/data/isotopes.js');
require('../../js/thermo.js');
const SYM = require('../../js/symmetry.js');
const GLOG = require('../../js/qm-io/glog.js');

const FIX = path.join(__dirname, '..', 'fixtures', 'qm');
const phi = (1 + Math.sqrt(5)) / 2;
function c60() {
  const base = [[0, 1, 3 * phi], [1, 2 + phi, 2 * phi], [phi, 2, 2 * phi + 1]];
  const out = [];
  for (const b of base) for (const p of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
    const v = [b[p[0]], b[p[1]], b[p[2]]];
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
      const w = [v[0] * sx, v[1] * sy, v[2] * sz];
      if (!out.some((o) => Math.hypot(o[0] - w[0], o[1] - w[1], o[2] - w[2]) < 1e-6)) out.push(w);
    }
  }
  return out.map((w) => ['C', w[0] * 0.705, w[1] * 0.705, w[2] * 0.705]);
}
const t = 1.09 / Math.sqrt(3);
const MOLS = {
  H2O: ['C2v', [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]]],
  NH3: ['C3v', [['N', 0, 0, 0.116], ['H', 0, 0.9377, -0.2706], ['H', 0.8121, -0.4689, -0.2706], ['H', -0.8121, -0.4689, -0.2706]]],
  CH4: ['Td', [['C', 0, 0, 0], ['H', t, t, t], ['H', -t, -t, t], ['H', -t, t, -t], ['H', t, -t, -t]]],
  BF3: ['D3h', [['B', 0, 0, 0], ['F', 1.31, 0, 0], ['F', -0.655, 1.1345, 0], ['F', -0.655, -1.1345, 0]]],
  benzen: ['D6h', [...Array(6)].flatMap((_, k) => { const a = (k * Math.PI) / 3; return [['C', 1.39 * Math.cos(a), 1.39 * Math.sin(a), 0], ['H', 2.47 * Math.cos(a), 2.47 * Math.sin(a), 0]]; })],
  etan: ['D3d', (() => { const o = [['C', 0, 0, 0.765], ['C', 0, 0, -0.765]]; for (let k = 0; k < 3; k++) { const a = (k * 2 * Math.PI) / 3, b = a + Math.PI / 3; o.push(['H', 1.02 * Math.cos(a), 1.02 * Math.sin(a), 1.16], ['H', 1.02 * Math.cos(b), 1.02 * Math.sin(b), -1.16]); } return o; })()],
  SF6: ['Oh', [['S', 0, 0, 0], ['F', 1.56, 0, 0], ['F', -1.56, 0, 0], ['F', 0, 1.56, 0], ['F', 0, -1.56, 0], ['F', 0, 0, 1.56], ['F', 0, 0, -1.56]]],
  C60: ['Ih', c60()],
  CO2: ['D∞h', [['C', 0, 0, 0], ['O', 0, 0, 1.16], ['O', 0, 0, -1.16]]],
  HCN: ['C∞v', [['H', 0, 0, -1.066], ['C', 0, 0, 0], ['N', 0, 0, 1.156]]],
  CHFClBr: ['C1', [['C', 0, 0, 0], ['H', 0, 0, 1.09], ['F', 1.3, 0, -0.45], ['Cl', -0.85, 1.45, -0.6], ['Br', -0.9, -1.6, -0.65]]],
  H2O2: ['C2', [['O', 0, 0.7375, -0.05], ['O', 0, -0.7375, -0.05], ['H', 0.8, 0.89, 0.4], ['H', -0.8, -0.89, 0.4]]],
};
const SIGMA = { H2O: 2, NH3: 3, CH4: 12, BF3: 6, benzen: 12, etan: 6, SF6: 24, C60: 60, CO2: 2, HCN: 1, CHFClBr: 1, H2O2: 2 };

// rastgele ama belirlenimci gürültü (±0,01 Å)
function noisy(atoms, amp, seed = 11) {
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  return atoms.map((a) => [a[0], a[1] + 2 * amp * r(), a[2] + 2 * amp * r(), a[3] + 2 * amp * r()]);
}
// keyfi döndürme + öteleme: tespit yönelimden bağımsız olmalı
function moved(atoms) {
  const c = Math.cos(0.7), s = Math.sin(0.7), c2 = Math.cos(1.3), s2 = Math.sin(1.3);
  return atoms.map(([e, x, y, z]) => { const x1 = c * x - s * y, y1 = s * x + c * y; const y2 = c2 * y1 - s2 * z, z2 = s2 * y1 + c2 * z; return [e, x1 + 3.1, y2 - 1.7, z2 + 0.4]; });
}

test('nokta grubu: on iki molekül, yönelimden bağımsız, simetri sayısıyla', () => {
  for (const [name, [group, atoms]] of Object.entries(MOLS)) {
    const g = SYM.detect(moved(atoms));
    assert.equal(g.group, group, name);
    assert.equal(g.sigma, SIGMA[name], `${name} σ`);
    if (Number.isFinite(g.order)) assert.equal(g.ops.length, g.order, `${name} işlem sayısı`);
  }
});

test('nokta grubu: ±0,01 Å gürültülü geometride de doğru; simetrileştirme tam simetrik yapar', () => {
  for (const [name, [group, atoms]] of Object.entries(MOLS)) {
    const n = noisy(atoms, 0.01);
    assert.equal(SYM.detect(n).group, group, `${name} gürültülü`);
    const s = SYM.symmetrize(n);
    assert.equal(s.group, group, `${name} simetrileştirilmiş`);
    assert.ok(s.rmsd < 0.02, `${name} RMSD ${s.rmsd}`);
    assert.ok(s.maxShift < 0.05, `${name} en büyük kayma ${s.maxShift}`);
    const back = s.atoms.map((a) => [a.el, a.x, a.y, a.z]);
    assert.ok(SYM.deviation(back) < 1e-3, `${name} kalan sapma ${SYM.deviation(back)}`);
    // sıkı toleransla da aynı grup
    assert.equal(SYM.detect(back, { tol: 0.005 }).group, group, `${name} sıkı tolerans`);
  }
});

test('nokta grubu: simetriyi bozan geometri alt gruba iner; tek atom', () => {
  const h2o = MOLS.H2O[1].map((a) => a.slice());
  h2o[1][3] += 0.25; // bir H tolerans (0,1 Å) dışında kayar → Cs
  assert.equal(SYM.detect(h2o).group, 'Cs');
  const nh3 = MOLS.NH3[1].map((a) => a.slice());
  nh3[1][2] += 0.2;
  assert.equal(SYM.detect(nh3).group, 'Cs');
  assert.equal(SYM.detect([['Ar', 1, 2, 3]]).group, 'Kh');
});

test('mod etiketleri: dejenere gruplarda Γ_vib ders kitabıyla aynı', () => {
  const R = JSON.parse(fs.readFileSync(path.join(FIX, 'sym_modes.json'), 'utf8'));
  const want = {
    H2O: '2A1+B2', NH3: '2A1+2E', CH4: 'A1+E+2T2', BF3: "A1'+A2''+2E'",
    SF6: 'A1g+Eg+T2g+2T1u+T2u', ethane: '3A1g+A1u+2A2u+3Eg+3Eu',
    benzene: '2A1g+A2g+2B2g+E1g+4E2g+A2u+2B1u+2B2u+3E1u+2E2u',
  };
  for (const [k, w] of Object.entries(want)) {
    const { atoms, freqs, modes } = R[k];
    const ord = freqs.map((_, i) => i).sort((a, b) => freqs[a] - freqs[b]);
    const lab = SYM.modeLabels(atoms, ord.map((i) => modes[i]), ord.map((i) => freqs[i]));
    assert.ok(lab && lab.every(Boolean), `${k}: bütün modlar etiketli`);
    const cnt = {};
    let prev = null, pf = null;
    ord.forEach((i, n) => {
      if (!(lab[n] === prev && Math.abs(freqs[i] - pf) < 1)) cnt[lab[n]] = (cnt[lab[n]] || 0) + 1;
      prev = lab[n]; pf = freqs[i];
    });
    const got = Object.entries(cnt).map(([l, c]) => (c > 1 ? c : '') + l).sort().join('+');
    assert.equal(got, w.split('+').sort().join('+'), k);
  }
});

test('mod etiketleri: dvb_ir.out (C2h) — 54 modun tamamı dosyadaki etiketlerle aynı', () => {
  const txt = zlib.gunzipSync(fs.readFileSync(path.join(FIX, 'ext', 'g16', 'dvb_ir.out.gz'))).toString();
  const r = GLOG.parse(txt);
  const j = r.jobs[r.jobs.length - 1];
  const g = j.geoms[j.geoms.length - 1];
  const ref = [];
  const L = txt.split('\n');
  L.forEach((l, i) => { if (/^\s+Frequencies ---/.test(l)) ref.push(...L[i - 1].trim().split(/\s+/)); });
  assert.equal(ref.length, 54);
  assert.equal(SYM.detect(g.atoms).group, 'C2h');
  const lab = SYM.modeLabels(g.atoms, j.freq.modes, j.freq.freqs);
  assert.deepEqual(lab.map((x) => x.toUpperCase()), ref);
});
