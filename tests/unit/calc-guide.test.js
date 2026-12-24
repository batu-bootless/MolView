'use strict';
// Hesap kılavuzu ve tanıtım turu içeriği: şablon ve iş türü anahtarları geçerli, iki dil de dolu
const { test } = require('node:test');
const assert = require('node:assert');
const D = require('../../js/calc-data.js');
const G = require('../../js/calc-guide.js');

const inLang = (lang, fn) => { globalThis.M3D.I18N = { lang }; try { return fn(); } finally { delete globalThis.M3D.I18N; } };
const NAMES = /Gaussian|GaussView|PySCF|ORCA|geomeTRIC|xtb|MOPAC|libxc/i;

test('amaca göre hesap: her satırın şablonu ya da iş türü var; anahtarlar listelerde', () => {
  const ids = new Set(D.TEMPLATES.map((t) => t.id));
  const used = new Set();
  for (const [goal, text, tpl, jobs] of G.goals()) {
    assert.ok(goal && text && tpl.length + (jobs || []).length, goal);
    for (const t of tpl) { assert.ok(ids.has(t), t); used.add(t); }
    for (const j of jobs || []) assert.ok(D.JOB[j], j);
  }
  assert.ok(used.size >= 18, `kılavuzda geçen şablon: ${used.size}`);
});

test('Türkçe ve İngilizce metinler: aynı sayıda, İngilizcede Türkçe harf yok, program adı yok', () => {
  const flat = () => [G.goals().map((g) => [g[0], g[1]]), G.basisRows(), G.limits(), G.steps(), G.tourSteps().map((s) => [s.title, s.text]), G.sections().map((s) => s[1]),
    D.METHODS.map((m) => G.sizeText(m))].flat(3);
  const tr = inLang('tr', flat);
  const en = inLang('en', flat);
  assert.equal(tr.length, en.length);
  for (const s of en) assert.doesNotMatch(s, /[çğıöşüÇĞİÖŞÜ]/, s);
  for (const s of [...tr, ...en]) assert.doesNotMatch(s, NAMES, s);
});

test('kaynakça: bütün kaynaklar soyadına göre sıralı ve DOI ile', () => {
  const list = G.allRefs();
  assert.ok(list.length > 100);
  assert.ok(list.every((e) => e.text && e.doi));
  const first = list.map((e) => e.text.split(',')[0].split(' ').pop()[0].toUpperCase());
  const sorted = first.filter((c, i) => i === 0 || c >= first[i - 1]).length / first.length;
  assert.ok(sorted > 0.9, `sıralı oranı ${sorted}`);
});

test('serbest metinden iş türü', () => {
  const T = { 'tek nokta': 'sp', 'İyileştirme + Frekans': 'optfreq', iyileştirme: 'opt', titreşim: 'freq', 'IR spektrumu': 'optfreq', 'UV-Vis': 'td', ECD: 'td', floresan: 'td', NMR: 'nmr', EPR: 'epr',
    'geçiş durumu': 'ts', 'iki uçtan geçiş durumu': 'neb', 'tepkime yolu': 'irc', tarama: 'scan', 'moleküler dinamik': 'md', 'konformer araması': 'conformers', 'bant yapısı': 'pbc', kutuplanabilirlik: 'polar',
    'optik dönme': 'polar', kararlılık: 'stable', 'bileşik enerji': 'composite', 'etkileşim enerjisi': 'bsse', 'kırık simetri': 'bs', iyonlaşma: 'ipea', 'anharmonik titreşim': 'vpt2', 'vibronik spektrum': 'vibronic' };
  for (const [t, job] of Object.entries(T)) assert.equal((G.jobFromText(t) || {}).jobType, job, t);
  for (const j of D.JOB_TYPES) assert.equal(G.jobFromText(j.label).jobType, j.key, j.label);
  assert.equal(G.jobFromText('optik dönme').polarRot, true);
  assert.equal(G.jobFromText('floresan').tdTarget, 'opt');
  assert.equal(G.jobFromText('spin-yörünge eşleşmesi').tdSoc, true);
  assert.equal(G.jobFromText('uçan halı'), null);
  assert.equal(G.jobFromText(''), null);
});

test('amaca göre öneri: ayırt edici sözcük öne çıkar, eşleşme yoksa bütün liste', () => {
  const first = (t) => G.advise(t)[0];
  assert.deepEqual(first('13C NMR kaymaları').sablonlar, ['nmr-hc']);
  assert.ok(first('molekülün rengi').sablonlar.includes('uvvis'));
  assert.ok(first('aktivasyon enerjisi').isler.includes('neb'));
  assert.ok(first('bant aralığı').sablonlar.includes('bands'));
  assert.equal(G.advise('').length, G.goals().length);
});
