'use strict';
// İşler arası sonuç tablosu (js/calc-table.js): satır çıkarma, göreli enerjiler, sıralama, süzme, CSV ve pano metni
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
global.M3D = global.M3D || {};
require('../../js/qm-units.js');
require('../../js/calc-results.js');
require('../../js/calc-vib.js');
const T = require('../../js/calc-table.js');

const state = (id, o = {}) => ({ id, title: `İş ${id}`, formula: 'C2H6O', jobType: 'optfreq', label: 'B3LYP/def2-SVP', status: 'done', startedAt: '2026-05-01T10:00:00Z', finishedAt: '2026-05-01T10:02:05Z', ...o });
/** İyileştirme ve frekans kaydı. */
function record(id, { E = -154.9, G = -154.84, mult = 1, freqs = [45.2, 210, 3650], s = {}, th = {}, last = {}, charge = 0 } = {}) {
  return {
    state: state(id, s),
    job: { molecule: { charge, mult, atoms: [] } },
    result: {
      steps: [
        { type: 'opt', ok: true, method_label: 'B3LYP/def2-SVP', energy: { total_Eh: E }, dipole_D: [0, 1.2, -0.9], orbitals: { homo_eV: -7.1, lumo_eV: 1.4, gap_eV: 8.5 }, s2: mult > 1 ? { value: 0.7512, ideal: 0.75 } : null },
        { type: 'freq', ok: true, method_label: 'B3LYP/def2-SVP', energy: { total_Eh: E }, freqs_cm: freqs, imaginary: freqs.filter((f) => f < 0).length, thermo: { E0: E, ZPE: 0.0795, E_0K: E + 0.0795, H: E + 0.0845, G, T: 298.15, P_atm: 1, ...th }, ...last },
      ],
    },
  };
}
const KCAL = 627.5094740631;

describe('Sonuç tablosu', () => {
  it('kayıttan satır: enerji, termokimya, dipol, orbitaller, frekans, süre', () => {
    const r = T.rowOf(record('a', { mult: 2, freqs: [-312.4, 88.1, 210] }));
    assert.deepEqual([r.id, r.title, r.formula, r.method, r.charge, r.mult], ['a', 'İş a', 'C2H6O', 'B3LYP/def2-SVP', 0, 2]);
    assert.equal(r.E, -154.9);
    assert.ok(Math.abs(r.E0 - (-154.9 + 0.0795)) < 1e-12 && Math.abs(r.H - (-154.8155)) < 1e-9 && r.G === -154.84);
    assert.ok(Math.abs(r.dip - 1.5) < 1e-12, 'dipol büyüklüğü');
    assert.deepEqual([r.homo, r.lumo, r.gap, r.nimag, r.low, r.s2], [-7.1, 1.4, 8.5, 1, -312.4, 0.7512]);
    assert.equal(r.sec, 125);
    assert.equal(r.full, true);
  });

  it('eksik veride alanlar boş; sonuç dosyası yoksa listedeki özet', () => {
    const only = T.rowOf({ state: state('b', { jobType: 'sp' }), job: null, result: { steps: [{ type: 'sp', ok: true, energy: { total_Eh: -1.1 } }] } });
    assert.deepEqual([only.E, only.G, only.dip, only.homo, only.nimag, only.low, only.s2], [-1.1, null, null, null, null, null, null]);
    const s = T.rowOf({ state: state('c', { summary: { energy: -40.5, zpe: 0.044, H: -40.45, G: -40.47, T: 298.15, gap: 12.1, imaginary: 0, label: 'GFN2', solvent: 'Su' } }), result: null });
    assert.deepEqual([s.method, s.solvent, s.E, s.gap, s.nimag, s.full], ['GFN2', 'Su', -40.5, 12.1, 0, false]);
    assert.ok(Math.abs(s.E0 - -40.456) < 1e-12);
    assert.equal(T.rowOf(null), null);
  });

  it('göreli enerjiler yalnız aynı formül, yük, yöntem ve çözücü içinde', () => {
    const rows = [
      T.rowOf(record('a', { E: -154.90, G: -154.84 })),
      T.rowOf(record('b', { E: -154.89, G: -154.845 })),
      T.rowOf(record('c', { E: -154.95, G: -154.89, charge: 1, mult: 2 })), // katyon: ayrı küme
      T.rowOf(record('d', { E: -155.2, G: -155.1, s: { formula: 'C3H8' } })),
    ];
    T.relative(rows);
    assert.deepEqual([rows[0].dE, rows[2].dE, rows[3].dE], [0, null, null], 'tek üyeli kümede fark yok');
    assert.ok(Math.abs(rows[1].dE * KCAL - 6.275) < 1e-3);
    assert.ok(rows[1].dG === 0 && Math.abs(rows[0].dG - 0.005) < 1e-12, 'ΔG kendi en düşüğüne göre');
    // Sıcaklığı farklı G değerleri karşılaştırılmaz, E karşılaştırılır
    const t = T.relative([T.rowOf(record('a')), T.rowOf(record('b', { E: -154.8, th: { T: 350 } }))]);
    assert.ok(t[0].dG === null && t[1].dG === null && t[0].dE === 0 && t[1].dE > 0);
    // Çözücü farklıysa enerji de karşılaştırılmaz
    const v = T.relative([T.rowOf(record('a')), T.rowOf(record('b', { last: { solvent: { model: 'ddcosmo', label: 'ddCOSMO', name: 'Su' } } }))]);
    assert.equal(v[1].solvent, 'ddCOSMO · Su');
    assert.ok(v[0].dE === null && v[1].dE === null);
  });

  it('sıralama: iki yön, boşlar sonda, eşitlikte sıra korunur', () => {
    const rows = [{ id: 1, title: 'b 10', E: 3 }, { id: 2, title: 'a', E: null }, { id: 3, title: 'b 9', E: 1 }, { id: 4, title: 'Ç', E: 3 }];
    const ids = (k, d) => T.sortRows(rows, k, d).map((r) => r.id);
    assert.deepEqual(ids('E', 1), [3, 1, 4, 2]);
    assert.deepEqual(ids('E', -1), [1, 4, 3, 2]);
    assert.deepEqual(ids('title', 1), [2, 3, 1, 4], 'sayılar sayı gibi, Türkçe alfabe sırası');
    assert.deepEqual(rows.map((r) => r.id), [1, 2, 3, 4], 'özgün dizi değişmez');
  });

  it('süzme: her sözcük herhangi bir metin alanında', () => {
    const rows = [T.rowOf(record('a', { s: { title: 'Etanol ANTİ' } })), T.rowOf(record('b', { s: { title: 'Etanol gauche' } }))];
    assert.deepEqual(T.filterRows(rows, 'etanol anti').map((r) => r.id), ['a']);
    assert.deepEqual(T.filterRows(rows, 'b3lyp c2h6o').length, 2);
    assert.deepEqual(T.filterRows(rows, 'yok'), []);
    assert.equal(T.filterRows(rows, '  '), rows);
  });

  it('CSV: nokta ondalık, birim başlıkta, tırnaklama; pano metni dile göre', () => {
    const rows = T.relative([T.rowOf(record('a', { s: { title: 'Etanol, "anti"' } })), T.rowOf(record('b', { E: -154.89 }))]);
    const csv = T.toCSV(rows, 'kJ/mol').trim().split('\n');
    assert.equal(csv.length, 3);
    const head = csv[0].split(',');
    assert.ok(head.includes('dE_kJ_mol') && head.includes('ZPE_kJ_mol') && head.includes('E_Eh') && head.at(-1) === 'kimlik');
    assert.ok(csv[1].startsWith('"Etanol, ""anti""",C2H6O,B3LYP/def2-SVP,'));
    const cell = csv[2].split(',');
    assert.ok(Math.abs(Number(cell[head.indexOf('dE_kJ_mol')]) - 26.255) < 1e-3, cell[head.indexOf('dE_kJ_mol')]);
    assert.equal(cell[head.indexOf('E_Eh')], '-154.89');
    const tsv = T.toTSV(rows, 'kcal/mol').trim().split('\n').map((l) => l.split('\t'));
    assert.equal(tsv[0].length, T.COLUMNS.length);
    assert.ok(tsv[0].includes('ΔE (kcal/mol)') && tsv[0].includes('Dipol (D)'));
    assert.match(tsv[2][T.COLUMNS.findIndex((c) => c.key === 'dE')], /^6[,.]28$/);
    assert.equal(tsv[1].length, T.COLUMNS.length);
  });
});
