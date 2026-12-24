'use strict';
/* Tablodan toplu hesap (js/calc-batch.js): mol dosyası okuma, kurulum, sütunlar, plan, sıraya alma, sonuçların satırlara
 * yazılması, aynı molekülün tek hesabı, durdurma, hata ve atlanan satırlar. */
const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['data/basis-table', 'data/isotopes', 'qm-units', 'thermo', 'spectrum', 'calc-data', 'calc-setup', 'calc-vib', 'calc-elec', 'calc-excited', 'calc-magnetic',
  'calc-conformers', 'calc-corr', 'calc-layers', 'calc-paths', 'calc-anharm', 'calc-periodic', 'calc-results']) require(`../../js/${f}.js`);
const S = globalThis.M3D.CalcSetup;
const B = require('../../js/calc-batch.js');
const { validateJob } = require('../../electron/qm/jobs');

const molblock = (atoms, tail = '') => `x\n  t\n\n${String(atoms.length).padStart(3)}  0  0  0  0  0  0  0  0  0999 V2000\n${atoms.map(([e, x, y, z]) => `${[x, y, z].map((v) => v.toFixed(4).padStart(10)).join('')} ${e.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`).join('\n')}\n${tail}M  END\n`;
const WATER = [['O', 0, 0, 0.117], ['H', 0, 0.757, -0.467], ['H', 0, -0.757, -0.467]];
const NH4 = [['N', 0, 0, 0], ['H', 0.6, 0.6, 0.6], ['H', -0.6, -0.6, 0.6], ['H', -0.6, 0.6, -0.6], ['H', 0.6, -0.6, -0.6]];
const tick = () => new Promise((r) => setTimeout(r, 5));

function rig(list, { submit } = {}) {
  const rows = list.map(([name, smiles, input], i) => ({ id: i + 1, name, smiles, input: input || smiles }));
  const log = { cols: null, sent: [], cancelled: [], toasts: [] };
  let cb = null;
  const recs = new Map();
  const table = {
    batchRows: () => rows,
    setCalcColumns: (c, l) => { log.cols = c; log.label = l; for (const r of rows) r.calc = null; },
    setCalc: (id, v) => { rows.find((r) => r.id === id).calc = v; },
  };
  const qm = {
    onProgress: (f) => { cb = f; },
    submit: submit || (async (spec) => { validateJob(spec); log.sent.push(spec); const id = `h${log.sent.length}`; return { id }; }),
    get: async (id) => recs.get(id) || null,
    cancel: async (id) => { log.cancelled.push(id); cb({ kind: 'update', row: { id, status: 'cancelled' } }); },
  };
  const engine = () => ({
    to3D: async (smi) => {
      if (smi === 'bozuk') throw new Error('Yapı okunamadı');
      return { molblock: smi === '[NH4+]' ? molblock(NH4, 'M  CHG  1   1   1\n') : molblock(WATER) };
    },
  });
  const b = B.create({ table, qm, engine, resolve: async (n) => (n === 'su' ? { smiles: 'O' } : null), current: () => S.defaultModel(), estimate: () => ({ seconds: 2 }), ready: () => true, toast: (m) => log.toasts.push(m) });
  const finish = (id, step, status = 'done') => {
    recs.set(id, { state: { id, status }, job: {}, events: [], result: { steps: [{ type: 'opt', ok: true, ...step }] } });
    cb({ kind: 'update', row: { id, status } });
  };
  return { b, rows, log, finish, update: (row) => cb({ kind: 'update', row }) };
}

test('mol dosyası: atomlar, biçimsel yük, üç boyutluluk', () => {
  const m = B.readMol(molblock(NH4, 'M  CHG  1   1   1\n'));
  assert.deepEqual([m.atoms.length, m.charge, m.solid], [5, 1, true]);
  assert.equal(B.readMol(molblock([['C', 0, 0, 0], ['O', 1.2, 0, 0]])).solid, false, 'düz çizim 3B sayılmaz');
  assert.equal(B.readMol('boş'), null);
  assert.ok(Math.abs(B.closest(WATER) - 0.957) < 0.01);
});

test('kurulum: her hazır seçenek geçerli iş verir; yapıya özgü ayar taşınmaz', () => {
  for (const id of B.PICKS) {
    const m = B.modelFor(id);
    assert.ok(m && B.JOBS.includes(m.jobType), id);
    const cols = B.columns(m).map((c) => c.key);
    assert.equal(cols.includes('G'), S.hasFreq(m.jobType), id);
    assert.equal(cols.includes('lam'), m.jobType === 'td', id);
    assert.equal(cols[0] === 'hof', m.method === 'pm7', id);
  }
  const m = B.modelFor('current', { ...S.defaultModel(), isotopes: 'H:2', layersOn: true, layHigh: '1-3' });
  assert.deepEqual([m.isotopes, m.layersOn], ['', false]);
  assert.equal(B.modelFor('yok'), null);
});

test('plan ve çalıştırma: yük, çokluk, sütunlar, sonuçlar; aynı molekül tek hesap', async () => {
  const seen = new Map();
  const sent = [];
  const x = rig([['Su', 'O'], ['su', '', 'su'], ['Amonyum', '[NH4+]'], ['Hatalı', 'bozuk'], ['bilinmeyen', '', 'bilinmeyen']], {
    submit: async (spec) => { validateJob(spec); const k = JSON.stringify(spec.molecule.atoms); if (seen.has(k)) return { duplicate: seen.get(k), status: 'running' }; const id = `h${seen.size + 1}`; seen.set(k, id); sent.push(spec); return { id }; },
  });
  const p = await x.b.prepare();
  assert.deepEqual(p, { ok: 3, bad: 2 });
  const plan = x.b.plan('std-optfreq');
  assert.deepEqual([plan.jobs.length, plan.skipped.length, plan.seconds], [3, 2, 6]);
  await x.b.start('std-optfreq');
  assert.equal(sent.length, 2);
  assert.deepEqual(sent.map((s) => [s.molecule.charge, s.molecule.mult, s.title]), [[0, 1, 'Su'], [1, 1, 'Amonyum']]);
  assert.deepEqual(sent[0].steps.map((s) => s.type), ['opt', 'freq']);
  assert.ok(x.log.cols.some((c) => c.key === 'G'));
  assert.deepEqual(x.rows.slice(3).map((r) => r.calc.status), ['skipped', 'skipped']);
  assert.match(x.rows[4].calc.note, /çözümlenemedi/);
  x.update({ id: 'h1', status: 'running' });
  assert.equal(x.rows[0].calc.text, 'Sürüyor');
  assert.equal(x.b.state().busy, true);
  assert.ok(x.b.owns('h1'));
  x.finish('h1', { energy: { total_Eh: -76.4 }, orbitals: { homo_eV: -8, lumo_eV: 1, gap_eV: 9 }, dipole_D: [0, 0, 2] });
  await tick();
  for (const r of x.rows.slice(0, 2)) assert.deepEqual(r.calc.values, { E: -76.4, homo: -8, lumo: 1, gap: 9, mu: 2 });
  x.finish('h2', {}, 'error');
  await tick();
  const st = x.b.state();
  assert.deepEqual([st.busy, st.done, st.failed], [false, 3, 1]);
  assert.match(x.log.toasts.at(-1), /2 başarılı, 1 başarısız/);
});

test('durdurma: sıradakiler iptal edilir; yeniden başlatılabilir', async () => {
  const x = rig([['a', 'O'], ['b', 'OO'], ['c', 'OOO']]);
  await x.b.prepare();
  await x.b.start('quick-opt');
  await assert.rejects(x.b.start('quick-opt'), /sürüyor/);
  await x.b.stop();
  await tick();
  assert.deepEqual(x.log.cancelled, ['h3', 'h2', 'h1']);
  assert.ok(x.rows.every((r) => r.calc.status === 'cancelled'));
  assert.equal(x.b.state().busy, false);
  assert.match(x.log.toasts.at(-1), /durduruldu/);
  await x.b.start('hof');
  assert.equal(x.log.cols[0].key, 'hof');
});
