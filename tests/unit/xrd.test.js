'use strict';
/* Kristal çözümlemesi: saçılma çarpanları, toz deseni, ısıl elipsoit, Miller düzlemi (js/xrd.js, js/xray-ff.js). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../js/cod');
const K = require('../../js/crystal');
const FF = require('../../js/xray-ff');
const X = require('../../js/xrd');

const near = (a, b, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≠ ${b}`);
const cif = (cell, ops, atoms, aniso = '') => `data_t
_cell_length_a ${cell[0]}
_cell_length_b ${cell[1]}
_cell_length_c ${cell[2]}
_cell_angle_alpha ${cell[3]}
_cell_angle_beta ${cell[4]}
_cell_angle_gamma ${cell[5]}
loop_
_symmetry_equiv_pos_as_xyz
${ops.map((o) => `'${o}'`).join('\n')}
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_U_iso_or_equiv
${atoms.join('\n')}
${aniso}`;
const F = ['x,y,z', 'x,y+1/2,z+1/2', 'x+1/2,y,z+1/2', 'x+1/2,y+1/2,z'];

test('saçılma çarpanı: s = 0 değerinde elektron sayısı, artan s ile azalır', () => {
  for (const [el, z] of [['H', 1], ['C', 6], ['O', 8], ['Na', 11], ['Cl', 17], ['Fe', 26], ['I', 53], ['Au', 79], ['U', 92]]) near(FF.f0(el, 0), z, 0.05, el);
  assert.ok(FF.f0('C', 0.3) < FF.f0('C', 0.1));
  near(FF.f0('C', 0.5), 1.685, 0.02, 'C, s = 0,5'); // tablo değeri
  assert.ok(Number.isNaN(FF.f0('Xx', 0)));
  assert.equal(FF.elements.length, 99);
});

test('NaCl: tepe konumları, sönümler ve göreli şiddetler', () => {
  const sites = X.sites(cif([5.6402, 5.6402, 5.6402, 90, 90, 90], F, ['Na1 Na 0 0 0 0.018', 'Cl1 Cl 0.5 0.5 0.5 0.016']));
  assert.equal(sites.length, 8);
  const r = X.powder({ lattice: K.latticeOf({ a: 5.6402, b: 5.6402, c: 5.6402 }), sites, from: 5, to: 90 });
  const by = Object.fromEntries(r.peaks.map((p) => [`${p.h}${p.k}${p.l}`, p]));
  assert.deepEqual(r.peaks.map((p) => `${p.h}${p.k}${p.l}`), ['111', '200', '220', '311', '222', '400', '331', '420', '422']);
  for (const [k, tt] of [['111', 27.367], ['200', 31.704], ['220', 45.449], ['311', 53.869], ['222', 56.477], ['400', 66.227], ['420', 75.293], ['422', 83.99]]) near(by[k].tt, tt, 0.02, k);
  assert.deepEqual([by['111'].mult, by['200'].mult, by['220'].mult, by['422'].mult], [8, 6, 12, 24]);
  // Göreli şiddet kapalı formülle: F = 4(f_Na ± f_Cl), I ∝ m·F²·LP (B her iki atom için kendi değeri)
  const calc = (h, m) => {
    const g2 = (h[0] ** 2 + h[1] ** 2 + h[2] ** 2) / 5.6402 ** 2;
    const s2 = g2 / 4;
    const th = Math.asin(Math.sqrt(s2) * 1.54056);
    const dw = (u) => Math.exp(-8 * Math.PI ** 2 * u * s2);
    const F1 = 4 * (FF.f0('Na', Math.sqrt(s2)) * dw(0.018) + (h[0] % 2 ? -1 : 1) * FF.f0('Cl', Math.sqrt(s2)) * dw(0.016));
    return (m * F1 * F1 * (1 + Math.cos(2 * th) ** 2)) / (Math.sin(th) ** 2 * Math.cos(th));
  };
  const top = calc([2, 0, 0], 6);
  for (const p of r.peaks) near(p.I, (100 * calc([p.h, p.k, p.l], p.mult)) / top, 0.01, `I(${p.h}${p.k}${p.l})`);
  assert.ok(by['111'].I > 6 && by['111'].I < 13 && by['220'].I > 50 && by['311'].I < 4 && by['331'].I < 2);
});

test('Si: elmas örgüsünde 200 ve 222 yok; 111, 220, 311 şiddetleri', () => {
  const ops = F.flatMap((o) => [o, o.split(',').map((x) => `${x}+1/4`).join(',')]);
  const sites = X.sites(cif([5.4309, 5.4309, 5.4309, 90, 90, 90], ops, ['Si1 Si 0 0 0 0.006']));
  assert.equal(sites.length, 8);
  const r = X.powder({ lattice: K.latticeOf({ a: 5.4309, b: 5.4309, c: 5.4309 }), sites, from: 10, to: 95 });
  assert.deepEqual(r.peaks.map((p) => `${p.h}${p.k}${p.l}`), ['111', '220', '311', '400', '331', '422', '511']);
  [28.443, 47.303, 56.123, 69.131, 76.377, 88.032, 94.954].forEach((t, i) => near(r.peaks[i].tt, t, 0.02));
  [100, 64, 37, 9.5, 14, 19, 11].forEach((v, i) => near(r.peaks[i].I, v, 1.5, String(i)));
  assert.deepEqual(r.peaks[6].other.sort(), ['3 3 3', '5 1 1']); // aynı açıda iki aile
  assert.ok(r.peaks.slice(0, 6).every((p) => p.other.length === 1));
});

test('desen: en yüksek nokta 100, tepe yerinde; Kα₂ omzu yüksek açıda ayrılır', () => {
  const p = [{ tt: 30, I: 100, d: 2.976 }, { tt: 80, I: 50, d: 1.1984 }];
  const a = X.pattern(p, { from: 10, to: 90, step: 0.02, fwhm: 0.1 });
  near(Math.max(...a.y), 100, 1e-9);
  near(a.x[a.y.indexOf(100)], 30, 0.02);
  const half = a.x.filter((x, i) => Math.abs(x - 30) < 1 && a.y[i] >= 50);
  near(half[half.length - 1] - half[0], 0.1, 0.03);
  const b = X.pattern(p, { from: 10, to: 90, step: 0.02, fwhm: 0.05, lambda: 1.54056, lambda2: 1.54439 });
  const at = (x) => b.y[Math.round((x - 10) / 0.02)];
  assert.ok(at(80.24) > 15 && at(80.24) > at(80.13) * 1.2);
});

test('ısıl elipsoit: %50 ölçeği, öz değerler, simetri ile dönme', () => {
  near(X.probabilityScale(0.5), 1.5382, 1e-3);
  near(X.probabilityScale(0.9), 2.5003, 1e-3);
  const e = X.ellipsoid([[0.04, 0, 0], [0, 0.01, 0], [0, 0, 0.0225]], 0.5);
  [0.1, 0.15, 0.2].forEach((r, i) => near(e.r[i], r * 1.5382, 1e-3));
  assert.ok(!X.ellipsoid([[0.04, 0, 0], [0, -0.01, 0], [0, 0, 0.02]]).ok);
  const an = (u) => `loop_\n_atom_site_aniso_label\n_atom_site_aniso_U_11\n_atom_site_aniso_U_22\n_atom_site_aniso_U_33\n_atom_site_aniso_U_12\n_atom_site_aniso_U_13\n_atom_site_aniso_U_23\n${u}\n`;
  // Dörtlü eksen: x yönündeki uzun eksen y'ye döner
  const s = X.sites(cif([10, 10, 12, 90, 90, 90], ['x,y,z', '-y,x,z'], ['C1 C 0.2 0.1 0.3 0.02'], an('C1 0.05 0.01 0.02 0 0 0')));
  assert.equal(s.length, 2);
  near(s[0].U[0][0], 0.05); near(s[1].U[1][1], 0.05); near(s[1].U[0][0], 0.01);
  // Altıgen hücrede U11 = U22 = 2·U12 taban düzleminde eş yönlüdür
  const h = X.sites(cif([5, 5, 8, 90, 90, 120], ['x,y,z', '-y,x-y,z'], ['O1 O 0.3 0.1 0.2 0.02'], an('O1 0.03 0.03 0.03 0.015 0 0')));
  for (const a of h) { near(a.U[0][0], 0.03); near(a.U[1][1], 0.03); near(a.U[0][1], 0); assert.ok(a.aniso); }
  // Eğik eksenli hücrede yalnız U11: kartezyen iz, a* yönündeki genliği verir
  const m = X.sites(cif([5, 6, 7, 90, 110, 90], ['x,y,z'], ['O1 O 0.3 0.1 0.2 0.02'], an('O1 0.03 0 0 0 0 0')));
  near(m[0].U[0][0] + m[0].U[1][1] + m[0].U[2][2], 0.03 / Math.sin((110 * Math.PI) / 180) ** 2, 1e-6);
});

test('Miller: d uzaklığı, düzlemler arası açı, hücre içindeki kesit', () => {
  const L = K.latticeOf({ a: 4, b: 4, c: 4 });
  near(X.dSpacing(L, [1, 1, 1]), 4 / Math.sqrt(3));
  near(X.planeAngle(L, [1, 0, 0], [1, 1, 1]), 54.7356, 1e-3);
  near(X.planeAngle(L, [1, 0, 0], [1, 1, 0]), 45, 1e-6);
  assert.equal(X.planeInCell(L, [1, 1, 1], 1).points.length, 3);
  assert.equal(X.planeInCell(L, [1, 0, 0], 1).points.length, 4);
  assert.equal(X.planeInCell(L, [2, 2, 2], 3).points.length, 6);
  assert.equal(X.planeInCell(L, [1, 1, 1], 0), null);
  assert.deepEqual(X.planeOrders([1, -1, 0]), [-1, 0, 1]);
  const H = K.latticeOf({ a: 3, b: 3, c: 5, gamma: 120 });
  near(X.dSpacing(H, [1, 0, 0]), 3 * Math.sqrt(3) / 2, 1e-9);
  for (const p of X.planeInCell(H, [1, 0, 1], 1).points) near(p.reduce((s, x, k) => s + x * X.planeInCell(H, [1, 0, 1], 1).normal[k], 0), X.dSpacing(H, [1, 0, 1]), 1e-9);
});

test('kuvars: altıgen hücrede aileler, dolu hücre CIF çıktısı titreşimleri korur', () => {
  const text = require('fs').readFileSync(require('path').join(__dirname, '..', 'fixtures', 'kuvars.cif'), 'utf8');
  const L = K.fromCif(text).lattice;
  const s = X.sites(text);
  assert.equal(s.length, 9);
  const r = X.powder({ lattice: L, sites: s, from: 5, to: 52 });
  assert.deepEqual(r.peaks.slice(0, 8).map((p) => `${p.h}${p.k}${p.l}`), ['100', '101', '110', '102', '111', '200', '201', '112']);
  assert.ok(r.peaks.slice(0, 8).every((p) => p.other.length === 1), JSON.stringify(r.peaks.map((p) => p.other)));
  [20.85, 26.64, 36.54, 39.47, 40.29, 42.45, 45.79, 50.14].forEach((t, i) => near(r.peaks[i].tt, t, 0.03));
  assert.equal(r.peaks[1].I, 100);
  const big = X.expandCif(text, [2, 1, 1], { edges: false });
  const b = X.sites(big);
  assert.equal(b.length, 18);
  // Aynı atomun kartezyen titreşim tensörü değişmez; toz deseni de aynıdır
  const t = K.fromCif(big);
  near(K.volume(t), 2 * K.volume(K.fromCif(text)), 1e-2);
  const tr = (U) => U[0][0] + U[1][1] + U[2][2];
  near(b.filter((x) => x.el === 'O').reduce((q, x) => q + tr(x.U), 0) / 12, s.filter((x) => x.el === 'O').reduce((q, x) => q + tr(x.U), 0) / 6, 1e-5);
  const r2 = X.powder({ lattice: t.lattice, sites: b, from: 5, to: 52 });
  assert.deepEqual(r2.peaks.map((p) => Math.round(p.tt * 100)), r.peaks.map((p) => Math.round(p.tt * 100)));
  r2.peaks.forEach((p, i) => near(p.I, r.peaks[i].I, 0.05));
  assert.ok(X.sites(X.expandCif(text)).length === 9 && X.expandCif(text).split('\n').filter((l) => /^Si\d+ Si/.test(l)).length > 3); // kenar kopyaları tekilleşir
});
