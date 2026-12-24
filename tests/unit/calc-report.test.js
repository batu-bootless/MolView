'use strict';
/* Hesap raporu (js/calc-report.js) ve yöntem kaynakçası (js/calc-refs.js): her fonksiyonel, yöntem, çözücü, özellik ve
 * temel setin kaynağı var; rapor bölümleri gerçek sürücü çıktılarından doluyor; program adı geçmiyor. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const f of ['data/basis-table', 'data/isotopes', 'qm-units', 'thermo', 'spectrum', 'calc-data', 'calc-setup', 'calc-vib', 'calc-elec', 'calc-excited', 'calc-magnetic',
  'calc-conformers', 'calc-corr', 'calc-layers', 'calc-paths', 'calc-anharm', 'calc-periodic', 'calc-results', 'calc-refs']) require(`../../js/${f}.js`);
const M3D = globalThis.M3D;
const { CalcData: D, CalcSetup: S, CalcRefs: F } = M3D;
const Rep = require('../../js/calc-report.js');

const fx = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', n), 'utf8'));
const WATER = { atoms: [['O', 0, 0, 0.117], ['H', 0, 0.757, -0.467], ['H', 0, -0.757, -0.467]], charge: 0, mult: 1, title: 'Su' };
const model = (o) => ({ ...S.defaultModel(), method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp', ...o });
const record = (m, mol, steps, more = {}) => {
  const spec = S.buildSpec(m, mol);
  return {
    state: { status: 'done', id: 'h-1', title: mol.title, formula: 'H2O', natoms: mol.atoms.length, jobType: m.jobType, label: spec.label, hash: 'c0ffee', startedAt: '2026-01-02T08:00:00Z', finishedAt: '2026-01-02T08:01:05Z', createdBy: 'Deneme' },
    job: { ...spec, app: '9.9.9', resources: { threads: 4, memMB: 4096 } }, events: [], result: { steps, engine: { pack: { packVersion: '7' } } }, ...more,
  };
};
const text = (html) => html.replace(/<\/(tr|p|h\d|li)>/g, '\n').replace(/<\/t[hd]>/g, ' | ').replace(/<[^>]+>/g, '');
const heads = (html) => [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);

test('kaynakça: her fonksiyonel, yöntem, dispersiyon, çözücü, özellik ve temel set için geçerli kaynak', () => {
  const has = (keys, what) => {
    assert.ok(Array.isArray(keys) && keys.length, `${what}: kaynak yok`);
    for (const k of keys) assert.ok(F.REFS[k], `${what}: ${k} tanımsız`);
  };
  for (const f of D.FUNCTIONALS) has(F.XC[f.key], f.key);
  for (const k of Object.keys(D.METHOD)) if (k !== 'dft') has(F.METHOD[k], k);
  for (const s of D.SOLVENT_MODELS) if (s.key !== 'none') has(F.SOLVENT[s.key], s.key);
  for (const b of Object.keys(D.BASIS)) has(F.basisRefs(b), b);
  for (const [k, r] of Object.entries(F.REFS)) {
    assert.equal(r.length, 6, k);
    assert.match(r[5], /^10\.\d{4,}\/\S+$/, k);
    assert.match(String(r[4]), /^(19|20)\d\d$/, k);
  }
  const dois = Object.values(F.REFS).map((r) => r[5].toLowerCase());
  assert.equal(new Set(dois).size, dois.length, 'aynı kaynak iki kez');
});

test('kaynakça: iş tanımından konular; yinelenen kaynak bir kez', () => {
  const job = S.buildSpec(model({ jobType: 'optfreq', solvent: { model: 'smd', name: 'water' } }), WATER);
  const r = F.forJob(job);
  const topics = r.map((g) => g.topic);
  for (const t of ['Yoğunluk fonksiyoneli', 'Dispersiyon düzeltmesi', 'Temel set', 'Yoğunluk uydurma', 'Çözücü modeli', 'Geometri iyileştirme']) assert.ok(topics.includes(t), t);
  const keys = r.flatMap((g) => g.refs.map((x) => x.key));
  assert.equal(new Set(keys).size, keys.length);
  const cas = F.forJob(S.buildSpec(model({ jobType: 'casscf' }), WATER));
  assert.ok(!cas.some((g) => g.topic === 'Yoğunluk fonksiyoneli'), 'çok başvurulu hesapta fonksiyonel kullanılmaz');
  for (const t of D.TEMPLATES) {
    const m = S.applyTemplate(S.defaultModel(), t);
    if (m.jobType === 'pbc') continue;
    assert.ok(F.forJob(S.buildSpec(m, WATER)).length, `${t.id}: kaynakça boş`);
  }
});

test('rapor: bölümler, numaralar, yeniden üretilebilirlik, imza', async () => {
  const w = fx('water-f4-result.json');
  const rec = record(model({ jobType: 'sp', method: 'hf', disp: 'none', basis: '6-31g(d)' }), WATER, w.steps);
  const html = await Rep.build(rec, { header: (t) => `<h1>${t}</h1>`, signature: () => '<table class="rp-sign"></table>' });
  assert.deepEqual(heads(html), ['1. Özet', '2. Hesaplanan yapı', '3. Yöntem', '4. Sonuçlar', '5. Uyarılar ve geçerlilik', '6. Kaynakça', '7. Yeniden üretilebilirlik', '8. Onay']);
  const t = text(html);
  for (const s of ['Hesap Raporu', '-76,00910803 Eₕ', 'HF/6-31G(d), gaz fazı', 'SCF yakınsaması 10⁻⁸ Eₕ', 'c0ffee', 'MolView 9.9.9', '1 dk 5 sn', '4 iş parçacığı, 4,0 GB bellek', 'Atom yükleri', 'doi: 10.']) assert.ok(t.includes(s), s);
  assert.doesNotMatch(t, /undefined|NaN|\[object|null/);
  await assert.rejects(Rep.build({ state: { status: 'running' } }), /Tamamlanmış/);
});

test('rapor: her iş türünün gerçek çıktısı dolu bir belge verir, program adı geçmez', async () => {
  const vib = fx('vib-results.json');
  const corr = fx('corr-results.json');
  const recs = [
    record(model({ jobType: 'vpt2' }), WATER, [{ type: 'vpt2', ok: true, ...vib.water }]),
    record(model({ jobType: 'vibronic' }), WATER, [{ type: 'vibronic', ok: true, ...vib.h2co }]),
    ...['casscf', 'ipea', 'bsse', 'bs', 'composite'].map((k) => record(model({ jobType: k }), WATER, [{ type: k, ok: true, ...corr[k] }])),
  ];
  for (const rec of recs) {
    const t = text(await Rep.build(rec, {}));
    assert.doesNotMatch(t, /undefined|NaN|\[object/, rec.state.jobType);
    assert.doesNotMatch(t, /pyscf|orca|xtb|geometric|mopac|tblite|libxc|openblas/i, rec.state.jobType);
    assert.match(t, /Özet[\s\S]*Yöntem[\s\S]*Kaynakça[\s\S]*Yeniden üretilebilirlik/, rec.state.jobType);
  }
});

test('yapı görüntüsü yönü: düzlemsel molekül en geniş yüzünden görünür', () => {
  const ring = Array.from({ length: 6 }, (_, i) => [0.2, 1.4 * Math.cos((i * Math.PI) / 3), 1.4 * Math.sin((i * Math.PI) / 3)]);
  const P = Rep.orient(ring);
  const span = (k) => Math.max(...P.map((p) => p[k])) - Math.min(...P.map((p) => p[k]));
  assert.ok(span(0) > 2.2 && span(1) > 2.2 && span(2) < 1.6, [span(0), span(1), span(2)].join());
  for (const one of [[[0, 0, 0]], [[0, 0, 0], [0, 0, 1.1]]]) for (const p of Rep.orient(one)) assert.ok(p.every(Number.isFinite));
  assert.equal(Rep.structurePNG(WATER.atoms), '');
});
