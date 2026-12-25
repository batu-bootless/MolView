'use strict';
/* Anharmonik titreşim ve vibronik spektrum (js/calc-anharm.js): iş tanımı, doğrulama, maliyet, şablon süzme, bant
 * atamaları, IR serileri, bandın genişletilmesi, vibronik seriler, deneysel eğri, CSV ve özet satırı. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../../js/data/basis-table.js');
require('../../js/data/isotopes.js');
require('../../js/qm-units.js');
require('../../js/thermo.js');
require('../../js/spectrum.js');
const D = require('../../js/calc-data.js');
const A = require('../../js/calc-anharm.js');
const S = require('../../js/calc-setup.js');
const V = require('../../js/calc-vib.js');
const R = require('../../js/calc-results.js');
const { validateJob, summarize } = require('../../electron/qm/jobs');

const FX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', 'vib-results.json'), 'utf8'));
const WATER = { atoms: [['O', 0, 0, 0.117], ['H', 0, 0.757, -0.467], ['H', 0, -0.757, -0.467]], charge: 0, mult: 1, title: 'Su' };
const model = (o) => ({ ...S.defaultModel(), method: 'dft', xc: 'cam-b3lyp', disp: 'none', basis: 'def2-svp', convergence: 'tight', ...o });
const msgs = (v) => v.errors.map((e) => e.msg).join(' | ');
const wmsgs = (v) => v.warnings.map((e) => e.msg).join(' | ');
const rec = (name) => ({ result: { steps: [{ type: 'opt', ok: true }, { ok: true, ...FX[name] }] } });

test('iş tanımı: iyileştirme, ardından anharmonik ya da vibronik adım', () => {
  const job = S.buildSpec(model({ jobType: 'vpt2', vpMin: 200, temperature: 350, freqScale: 0.96, isotopes: 'H:2' }), WATER);
  assert.deepEqual(job.steps.map((s) => s.type), ['opt', 'vpt2']);
  assert.equal(job.steps[0].options.convergence, 'tight');
  const o = job.steps[1].options;
  assert.deepEqual([o.vpt2_step, o.vpt2_min_cm, o.temperature, o.freq_scale], [0.02, 200, 350, undefined], 'anharmonik sonuca ölçek gönderilmez');
  assert.deepEqual(Object.values(o.isotopes), [2, 2]);
  assert.doesNotThrow(() => validateJob(job));
  const v = S.buildSpec(model({ jobType: 'vibronic', vbRoot: 2, vbModel: 'ah', vbHt: true, vbTemp: 0, vbKind: 'tda' }), WATER).steps[1].options;
  assert.deepEqual([v.final, v.model, v.band, v.kind, v.opt_root, v.herzberg_teller, v.temperature], ['excited', 'ah', 'both', 'tda', 2, true, 0]);
  const p = S.buildSpec(model({ jobType: 'vibronic', vbFinal: 'charge', vbHt: true }), WATER).steps[1].options;
  assert.deepEqual([p.final_state, p.band, p.herzberg_teller, p.opt_root], [{ charge: 1, mult: 2 }, 'absorption', undefined, undefined]);
  assert.deepEqual(A.stepOptions(model(), 'sp'), {});
});

test('son durum: boş alanlar kendiliğinden dolar', () => {
  assert.deepEqual(A.finalState({ charge: 0, mult: 1 }), { charge: 1, mult: 2 });
  assert.deepEqual(A.finalState({ charge: 0, mult: 2 }), { charge: 1, mult: 1 });
  assert.deepEqual(A.finalState({ charge: 0, mult: 3 }), { charge: 1, mult: 2 });
  assert.deepEqual(A.finalState({ charge: 0, mult: 1, vbCharge: 0 }), { charge: 0, mult: 3 });
  assert.deepEqual(A.finalState({ charge: 0, mult: 3, vbCharge: 0 }), { charge: 0, mult: 1 });
  assert.deepEqual(A.finalState({ charge: -1, mult: 1, vbCharge: 0, vbMult: 2 }), { charge: 0, mult: 2 });
});

test('doğrulama', () => {
  assert.deepEqual(S.validate(model({ jobType: 'vpt2' }), WATER).errors, []);
  assert.deepEqual(S.validate(model({ jobType: 'vpt2', method: 'gfn2' }), WATER).errors, []);
  assert.match(wmsgs(A.validate(model({ jobType: 'vpt2', convergence: 'normal' }), WATER)), /Sıkı ölçüt/);
  assert.match(msgs(A.validate(model({ jobType: 'vpt2', vpStep: 1 }), WATER)), /0,002–0,1/);
  const big = { atoms: Array.from({ length: 40 }, (_x, i) => ['C', i * 1.5, 0, 0]), charge: 0, mult: 1 };
  assert.match(msgs(A.validate(model({ jobType: 'vpt2' }), big)), /en çok 90 titreşim modu/);
  // 13 atomdan sonra üçüncü ve dördüncü türevler kendiliğinden GFN2 ile; seçilen düzeyde kalınca uyarı ve tek tık çözüm
  const mid = { atoms: big.atoms.slice(0, 13), charge: 0, mult: 1 };
  const on = (o, n = 13) => A.fieldLevel(model({ jobType: 'vpt2', ...o }), n);
  assert.deepEqual([on({}, 12), on({}), on({ vpField: 'same' }), on({ vpField: 'small', basis: 'def2-tzvp' }), on({ vpField: 'small', basis: 'def2-svp' }), on({ method: 'gfn2', vpField: 'gfn2' }), on({ vpField: 'x' })],
    ['same', 'gfn2', 'same', 'small', 'same', 'same', 'gfn2']);
  assert.doesNotMatch(wmsgs(A.validate(model({ jobType: 'vpt2' }), mid)), /uzun sürer/);
  assert.deepEqual(A.validate(model({ jobType: 'vpt2', vpField: 'same' }), mid).warnings.find((w) => w.code === 'W_SIZE').fix, { vpField: 'gfn2' });
  assert.deepEqual(A.inputRows(model({ jobType: 'vpt2' }), mid), [['Anharmonik terimler', 'GFN2 ile']]);
  assert.deepEqual(A.inputRows(model({ jobType: 'vibronic', vbFinal: 'charge' }), WATER)[0], ['Son durum', 'yük 1, çokluk 2']);
  const field = (o) => S.buildSpec(model({ jobType: 'vpt2', ...o }), WATER).steps[1].options.vpt2_field;
  assert.deepEqual([field({}), field({ vpField: 'small' }), field({ method: 'gfn2' })], ['auto', 'small', undefined]);
  const sec = (vpField) => S.estimate(model({ jobType: 'vpt2', method: 'dft', xc: 'b3lyp', basis: 'def2-tzvp', vpField }), mid, { threads: 4 }).seconds;
  assert.ok(sec('gfn2') < sec('small') && sec('small') < sec('same') && sec('auto') === sec('gfn2'), `${sec('gfn2')} ${sec('small')} ${sec('same')}`);
  const vib = (o) => A.validate(model({ jobType: 'vibronic', ...o }), WATER);
  assert.deepEqual(vib({}).errors, []);
  assert.match(msgs(vib({ mult: 3 })), /kapalı kabukta/);
  assert.match(msgs(vib({ solvent: { model: 'smd', name: 'water' } })), /gaz fazında/);
  assert.match(msgs(vib({ field: '0,0,0.01' })), /elektrik alanında/);
  assert.match(msgs(vib({ vbFinal: 'charge', vbCharge: 0, vbMult: 1 })), /başlangıç durumuyla aynı/);
  assert.match(msgs(vib({ vbFinal: 'charge', vbCharge: 1, vbMult: 1 })), /bağdaşmıyor/);
  assert.deepEqual(vib({ vbFinal: 'charge', solvent: { model: 'smd', name: 'water' } }).errors, [], 'iyonlaşma çözücüde olur');
  assert.match(msgs(S.validate(model({ jobType: 'vibronic', method: 'gfn2' }), WATER)), /yalnız HF ve DFT/);
  assert.match(msgs(S.validate(model({ jobType: 'vibronic', isotopes: '9:2' }), WATER)), /İzotop/);
});

test('maliyet: sıra frekans < anharmonik; dikey gradyan < Hessian modelleri', () => {
  const t = (o) => S.estimate(model(o), WATER, { threads: 4 }).seconds;
  assert.ok(t({ jobType: 'optfreq' }) < t({ jobType: 'vpt2' }));
  assert.ok(t({ jobType: 'vibronic' }) < t({ jobType: 'vibronic', vbModel: 'vh' }));
  assert.ok(t({ jobType: 'vibronic', vbModel: 'vh' }) < t({ jobType: 'vibronic', vbModel: 'ah' }));
  assert.ok(t({ jobType: 'vibronic' }) < t({ jobType: 'vibronic', vbHt: true }));
});

test('şablonlar ve şablon süzme', () => {
  for (const id of ['anharm', 'anharm-fast', 'vibronic']) {
    const tpl = D.TEMPLATES.find((x) => x.id === id);
    const m = S.applyTemplate(S.defaultModel(), tpl);
    assert.deepEqual(S.validate(m, WATER).errors, [], id);
    assert.equal(S.validate(m, WATER).warnings.some((w) => w.code === 'W_CONV'), false, id);
  }
  const u = S.cleanUserTemplate({ name: 'x', setup: { jobType: 'vibronic', vbFinal: 'charge', vbModel: 'yok', vbBand: 'emission', vbRoot: 3, vbTemp: 1e9, vbHt: true, vpStep: 0.03, vbCharge: 2 } });
  assert.deepEqual([u.setup.vbFinal, u.setup.vbModel, u.setup.vbBand, u.setup.vbRoot, u.setup.vbTemp, u.setup.vbHt, u.setup.vpStep, u.setup.vbCharge],
    ['charge', undefined, 'emission', 3, undefined, true, 0.03, undefined]);
});

test('bant atamaları: ad, tür, karışım, süzme', () => {
  assert.equal(A.stateLabel([2, 2, 3]), '2ν₂ + ν₃');
  assert.equal(A.stateLabel([12]), 'ν₁₂');
  assert.equal(A.mixText([[[1], 0.62], [[2, 3], 0.38]]), 'ν₁ %62 · ν₂ + ν₃ %38');
  assert.equal(A.mixText(null), '');
  const xd = A.extractAnharm(rec('h2co'));
  const all = A.bandRows(xd);
  assert.equal(all.length, 27, '6 temel + 6 üst ton + 15 birleşim');
  assert.ok(all.every((r, i) => !i || r.cm >= all[i - 1].cm));
  assert.equal(A.bandRows(xd, { kind: 'fund' }).length, 6);
  const strong = A.bandRows(xd, { min: 5 });
  assert.ok(strong.length < all.length && strong.filter((r) => r.kind === 'fund').length === 6, 'temel frekanslar eşikten etkilenmez');
  assert.ok(all.some((r) => r.fermi), 'formaldehitte Fermi rezonansı');
  assert.match(A.bandsCSV(xd).split('\n')[1], /^"ν₁",temel,1193/);
  assert.equal(A.chiCSV(xd).trim().split('\n').length, 7);
});

test('IR serileri: harmonik ve anharmonik zarf, çizgiler tablo satırına bağlı', () => {
  const xd = A.extractAnharm(rec('h2co'));
  const s = A.irSeries(xd, { fwhm: 10 });
  assert.deepEqual(s.list.map((q) => q.name), ['Harmonik', 'Anharmonik', 'Anharmonik bantlar']);
  const peak = (q, lo, hi) => q.x.reduce((b, x, i) => (x >= lo && x <= hi && q.y[i] > b[1] ? [x, q.y[i]] : b), [0, -1])[0];
  // C=O gerilmesi (harmonikte 4. mod) aşağı kayar
  assert.ok(Math.abs(peak(s.list[0], 1700, 2000) - xd.freqs[3]) < 1);
  const co = xd.a.bands.find((b) => b.modes.length === 1 && b.modes[0] === 4);
  assert.ok(Math.abs(peak(s.list[1], 1700, 2000) - co.cm) < 1 && co.cm < xd.freqs[3] - 10);
  assert.ok(s.sticks.every((q) => xd.a.bands[q.i].cm === q.x));
  const e = A.irSeries(xd, { exp: { x: [1000, 1700], y: [0.1, 1] } });
  assert.ok(Math.abs(Math.max(...e.list[1].y) - 1) < 1e-9, 'deneyle birlikte en büyüğü 1');
  // Sınırın altında kalan mod harmonik yerinde durur
  const cut = { ...xd, a: { ...xd.a, active: [2, 3, 4, 5, 6], bands: xd.a.bands.filter((b) => !b.modes.includes(1)) } };
  assert.ok(A.irSeries(cut, { fwhm: 2 }).list[1].y[Math.round(xd.freqs[0] - A.irSeries(cut, { fwhm: 2 }).list[1].x[0])] > 0.01);
});

test('anharmonik Raman ve VCD: tablo, seriler, Fermi payı', () => {
  const rx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', 'anharm-raman.json'), 'utf8'));
  const r = structuredClone(rec('h2co'));
  const st = r.result.steps.at(-1);
  assert.deepEqual(A.specKinds(A.extractAnharm(r)), ['ir']);
  Object.assign(st, { raman_activity: rx.raman_activity, raman_depol: rx.raman_depol, vcd_rot: [1, 0, 0, 0, -4, 0] });
  st.anharm.bands.forEach((b, i) => { [b.raman, b.depol] = rx.bands[i]; });
  const xd = A.extractAnharm(r);
  assert.deepEqual(A.specKinds(xd), ['ir', 'raman', 'vcd']);
  const rows = A.bandRows(xd);
  const at = (m) => rows.find((q) => q.label === m);
  assert.equal(at('ν₁').vcd, 1);
  const five = rows.filter((q) => q.vcd < 0).reduce((s, q) => s + q.vcd, 0);
  assert.ok(five <= -2.5 && five > -4.2, `ν₅'in şiddeti rezonans bantlarına dağılır (${five})`);
  const s = A.irSeries(xd, { kind: 'raman', fwhm: 10 });
  assert.ok(Math.max(...s.list[1].y) > 0 && s.sticks.every((q) => q.y > 0));
  assert.ok(Math.min(...A.irSeries(xd, { kind: 'vcd' }).list[1].y) < 0);
  assert.match(A.bandsCSV(xd).split('\n')[0], /raman_A4_amu,depolarizasyon,VCD_R/);
});

test('bandın genişletilmesi: alan korunur, genişlik istenen değere çıkar', () => {
  const nu = Array.from({ length: 401 }, (_x, i) => 20000 + 10 * i);
  const s0 = 40 / Math.sqrt(8 * Math.log(2));
  const y = nu.map((v) => Math.exp(-((v - 22000) ** 2) / (2 * s0 * s0)));
  const w = A.widen(nu, y, 40, 300, 0);
  const sum = (a) => a.reduce((p, v) => p + v, 0);
  assert.ok(Math.abs(sum(w.y) / sum(y) - 1) < 1e-6);
  const top = Math.max(...w.y);
  const half = w.nu.filter((_x, i) => w.y[i] >= top / 2);
  assert.ok(Math.abs(half[half.length - 1] - half[0] - 300) <= 20);
  assert.deepEqual(A.widen(nu, y, 40, 40, 1).y, y, 'aynı genişlikte eğri değişmez');
  // Soğurmada katlama y/ν üzerinde yapılır
  const a = A.widen(nu, y.map((v, i) => v * nu[i]), 40, 300, 1);
  assert.ok(Math.abs(sum(a.y.map((v, i) => v / a.nu[i])) / sum(y) - 1) < 1e-6);
});

test('vibronik seriler: birim, bant seçimi, kaydırma, deneysel eğri', () => {
  const { v } = A.extractVibronic(rec('glyoxal'));
  const one = A.vibSeries(v, { bands: ['absorption'], unit: 'ev', fwhm: 100 });
  assert.equal(one.eps, true);
  assert.deepEqual(one.list.map((s) => s.name), ['Soğurma', '0 K geçişleri']);
  const area = (s) => { let t = 0; for (let i = 1; i < s.x.length; i++) t += (0.5 * (s.y[i] + s.y[i - 1])) * Math.abs(s.x[i] - s.x[i - 1]); return t; };
  // f = 4,319e-9 ∫ε dν̃
  assert.ok(Math.abs((area(one.list[0]) * 8065.544 * 4.319e-9) / v.band_f - 1) < 0.02);
  const both = A.vibSeries(v, { bands: ['absorption', 'emission'], unit: 'nm', fwhm: 300 });
  assert.equal(both.eps, false);
  for (const s of both.list.filter((q) => !q.sticks)) assert.ok(Math.abs(Math.max(...s.y) - 1) < 1e-9);
  const top = (s) => s.x[s.y.indexOf(Math.max(...s.y))];
  assert.ok(top(both.list[2]) > top(both.list[0]), 'yayın uzun dalga boyunda');
  const moved = A.vibSeries(v, { bands: ['absorption'], unit: 'ev', fwhm: 100, shift: 0.5 });
  assert.ok(Math.abs(top(moved.list[0]) - top(one.list[0]) - 0.5) < 0.01);
  const ex = A.vibSeries(v, { bands: ['absorption'], unit: 'cm', exp: { name: 'd', cm: [20000, 21000], y: [0, 1] } });
  assert.equal(ex.list[2].name, 'Deneysel: d');
  assert.equal(ex.eps, false);
  assert.equal(A.lineLabel([]), '0–0');
  assert.equal(A.lineLabel([[6, 1], [12, 2]]), '6¹ 12²');
  const m = A.modeRows(v, 'absorption');
  assert.ok(m.every((r, i) => !i || r.lam <= m[i - 1].lam));
  assert.ok(Math.abs(m.reduce((s, r) => s + r.lam, 0) / v.bands.absorption.reorg_cm - 1) < 0.01, 'S·ν toplamı yeniden düzenlenme enerjisi');
  assert.match(A.linesCSV(v, 'absorption'), /^gecis,/);
});

test('deneysel eğri: birim tanıma', () => {
  const nm = A.readExperiment('300,0.1\n320,0.5\n340,1.0\n360,0.2\n', 'a.csv', 'auto');
  assert.ok(nm.cm[0] < nm.cm[1] && Math.abs(nm.cm[nm.cm.length - 1] - 1e7 / 300) < 1 && Math.max(...nm.y) === 1);
  const ev = A.readExperiment('12.0,1\n12.5,5\n13.0,2\n', 'a.csv', 'auto');
  assert.ok(Math.abs(ev.cm[0] - 12 * 8065.544) < 1);
  const cm = A.readExperiment('1000,1\n1700,5\n3000,2\n', 'a.csv', 'cm-1');
  assert.deepEqual(cm.cm, [1000, 1700, 3000]);
});

test('sonuç: özet satırı, frekans sekmeleri ve liste özeti bu adımları tanır', () => {
  assert.match(A.summaryLine(rec('h2co')), /cm⁻¹; ZPE 16,65 → 16,43 kcal\/mol/);
  assert.match(A.summaryLine(rec('glyoxal')), /^0–0 \d,\d\d eV; Soğurma \d+ nm; Yayın \d+ nm$/);
  assert.match(A.summaryLine(rec('water')), /^0–0 12,51 eV; İyonlaşma 12,51 eV$/);
  assert.equal(A.summaryLine({ result: { steps: [] } }), '');
  for (const k of ['h2co', 'glyoxal', 'water']) {
    const fd = V.extractFreq(rec(k));
    assert.ok(fd && fd.freqs.length === FX[k].freqs_cm.length, k);
    assert.ok(R.extractSummary(rec(k)).some((x) => x.key === 'zpe'), k);
    assert.equal(typeof summarize(rec(k).result).zpe, 'number');
  }
});
