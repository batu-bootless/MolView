'use strict';
/*
 * Hesap işleri kuyruğu (electron/qm/jobs.js): sıra, eşzamanlılık, iptal (süreç ağacı), yarıda kalma ve sürdürme,
 * index.json yeniden kurma, aynı hesap uyarısı, dosya okuma güvenliği. Sürücü yerine tests/e2e/fake-qm.js çalışır.
 * Windows, Mac ve Linux'ta aynı şekilde çalışır.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JobQueue, inputHash, summarize, validateJob, isValidId } = require('../../electron/qm/jobs');

const FAKE = path.join(__dirname, '..', 'e2e', 'fake-qm.js');
const WATER = { atoms: [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]], charge: 0, mult: 1 };
const GFN2 = { method: 'gfn2' };

function setup(t, { env = {}, jobs = 1, command } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-qm-'));
  const q = new JobQueue({
    baseDir: () => base,
    command: command || ((jobPath, o = {}) => [process.execPath, [FAKE, ...(o.aux ? ['--aux'] : []), jobPath], { ELECTRON_RUN_AS_NODE: '1', MOLVIEW_QM_FAKE_DELAY: '5', ...env }]),
    resources: () => ({ threads: 2, memMB: 1000, jobs, tempDir: '' }),
    app: '0.0.0-test',
    user: () => 'Test Kullanıcı',
    killGraceMs: 1500,
  });
  t.after(async () => {
    await q.shutdown({ waitMs: 4000 });
    fs.rmSync(base, { recursive: true, force: true });
  });
  return { q, base };
}

const finished = (q, id) => new Promise((resolve) => {
  const on = (e) => { if (e.id === id) { q.off('finished', on); resolve(e); } };
  q.on('finished', on);
});
const waitFor = async (fn, ms = 10000) => {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error('zaman aşımı');
    await new Promise((r) => setTimeout(r, 25));
  }
};
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

test('yardımcılar: kimlik, özet, doğrulama, girdi özeti', () => {
  assert.ok(isValidId('c-20261211-0001'));
  for (const bad of ['c-2026121-0001', '../x', 'c-20261211-0001/..', '', null]) assert.ok(!isValidId(bad));
  assert.throws(() => validateJob({ molecule: { atoms: [] }, steps: [{ type: 'sp' }] }), /atom/);
  assert.throws(() => validateJob({ molecule: { ...WATER, mult: 0 }, steps: [{ type: 'sp' }] }), /çokluk/);
  assert.throws(() => validateJob({ molecule: { ...WATER, charge: 0.5 }, steps: [{ type: 'sp' }] }), /Yük/);
  assert.throws(() => validateJob({ molecule: { atoms: [['O', 'a', 0, 0]] }, steps: [{ type: 'sp' }] }), /Atom satırı/);
  assert.throws(() => validateJob({ molecule: WATER, steps: [] }), /adım/);
  validateJob({ molecule: WATER, steps: [{ type: 'sp', level: GFN2 }] });
  // Başlık ve sayısal gürültü (1e-9) özeti değiştirmez; yöntem değiştirir
  const a = inputHash({ title: 'A', molecule: WATER, steps: [{ type: 'sp', level: GFN2 }] });
  const b = inputHash({ title: 'B', molecule: { ...WATER, atoms: WATER.atoms.map((x) => [x[0], x[1] + 1e-9, x[2], x[3]]) }, steps: [{ level: GFN2, type: 'sp' }] });
  const c = inputHash({ molecule: WATER, steps: [{ type: 'sp', level: { method: 'pm7' } }] });
  assert.strictEqual(a, b);
  assert.notStrictEqual(a, c);
  assert.strictEqual(summarize(null), null);
  const s = summarize({ steps: [{ energy: { total_Eh: -5.07 }, orbitals: { gap_eV: 14.2 }, method_label: 'GFN2', converged: true }] });
  assert.deepStrictEqual(s, { energy: -5.07, hof: null, gap: 14.2, label: 'GFN2', converged: true, steps: 1 });
});

test('iş gönder → ilerleme olayları → sonuç; dosyalar ve index.json', async (t) => {
  const { q, base } = setup(t);
  const events = [];
  q.on('progress', (p) => events.push(p.ev.ev));
  const r = await q.submit({ title: 'Su', molecule: WATER, steps: [{ type: 'opt', level: GFN2, options: { convergence: 'normal' } }], label: 'GFN2' });
  assert.ok(isValidId(r.id));
  const fin = await finished(q, r.id);
  assert.strictEqual(fin.status, 'done');
  const g = await q.get(r.id);
  assert.strictEqual(g.state.status, 'done');
  assert.strictEqual(g.state.formula, 'H2O');
  assert.strictEqual(g.state.createdBy, 'Test Kullanıcı');
  assert.strictEqual(g.job.app, '0.0.0-test');
  assert.deepStrictEqual(g.job.resources, { threads: 2, memMB: 1000 });
  assert.ok(g.result.ok);
  assert.strictEqual(g.state.summary.label, 'GFN2');
  assert.strictEqual(g.state.summary.converged, true);
  assert.ok(g.events.filter((e) => e.ev === 'opt').length === 5);
  for (const k of ['start', 'scf', 'opt', 'warn', 'done']) assert.ok(events.includes(k), k);
  for (const f of ['job.json', 'state.json', 'progress.jsonl', 'log.txt', 'result.json', 'final.xyz', 'traj.xyz']) assert.ok(g.files.includes(f), f);
  assert.match(await q.readFile(r.id, 'log.txt'), /sahte motor: bitti/);
  const idx = JSON.parse(fs.readFileSync(path.join(base, 'index.json'), 'utf8'));
  assert.strictEqual(idx.jobs.length, 1);
  assert.strictEqual(idx.jobs[0].status, 'done');
});

test('sıra ve eşzamanlılık: tek iş hakkında sırayla, iki iş hakkında aynı anda', async (t) => {
  for (const jobs of [1, 2]) {
    const { q } = setup(t, { jobs, env: { MOLVIEW_QM_FAKE_DELAY: '40' } });
    let maxRunning = 0;
    const order = [];
    q.on('update', (row) => {
      maxRunning = Math.max(maxRunning, q.runningCount());
      if (row.status === 'running' && !order.includes(row.id)) order.push(row.id);
    });
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await q.submit({ title: `İş ${i}`, molecule: { ...WATER, charge: 0, atoms: WATER.atoms.map((a) => [a[0], a[1] + i, a[2], a[3]]) }, steps: [{ type: 'opt', level: GFN2 }] })).id);
    await Promise.all(ids.map((id) => waitFor(async () => { const s = (await q.get(id)).state.status; return s === 'done' ? s : null; }, 20000)));
    assert.ok(maxRunning <= jobs, `en çok ${jobs} iş: ${maxRunning}`);
    if (jobs === 1) assert.deepStrictEqual(order, ids, 'FIFO sırası');
    else assert.strictEqual(maxRunning, 2);
  }
});

test('sırada öne alma', async (t) => {
  const { q } = setup(t, { env: { MOLVIEW_QM_FAKE_HANG: '1' } });
  const a = (await q.submit({ title: 'A', molecule: WATER, steps: [{ type: 'opt', level: GFN2 }] })).id;
  const b = (await q.submit({ title: 'B', molecule: WATER, steps: [{ type: 'opt', level: { method: 'pm7' } }] })).id;
  const c = (await q.submit({ title: 'C', molecule: WATER, steps: [{ type: 'opt', level: { method: 'am1' } }] })).id;
  assert.deepStrictEqual(q.queue, [b, c]);
  assert.ok(await q.move(c, -1));
  assert.deepStrictEqual(q.queue, [c, b]);
  assert.ok(!(await q.move(c, -1)), 'en öndeki daha öne gidemez');
  const rows = await q.list();
  assert.strictEqual(rows.find((r) => r.id === c).queuePos, 0);
  // Bekleyen işi iptal: kuyruktan çıkar, süreç başlamaz
  assert.ok(await q.cancel(b));
  assert.strictEqual((await q.get(b)).state.status, 'cancelled');
  assert.deepStrictEqual(q.queue, [c]);
  await q.cancel(a);
  await waitFor(async () => (await q.get(a)).state.status === 'cancelled');
});

test('iptal süreç ağacını sonlandırır, dosyalar korunur', async (t) => {
  const { q } = setup(t, { env: { MOLVIEW_QM_FAKE_HANG: '1', MOLVIEW_QM_FAKE_CHILD: '1' } });
  const { id } = await q.submit({ title: 'Uzun', molecule: WATER, steps: [{ type: 'opt', level: GFN2 }] });
  const g0 = await waitFor(async () => { const g = await q.get(id); return g.events.some((e) => e.ev === 'opt') && g.files.includes('child.pid') ? g : null; });
  const childPid = Number(fs.readFileSync(path.join(g0.dir, 'child.pid'), 'utf8'));
  const st = JSON.parse(fs.readFileSync(path.join(g0.dir, 'state.json'), 'utf8'));
  assert.ok(alive(st.pid) && alive(childPid));
  const fin = finished(q, id);
  assert.ok(await q.cancel(id));
  assert.strictEqual((await fin).status, 'cancelled');
  await waitFor(() => !alive(st.pid) && !alive(childPid), 8000);
  const g = await q.get(id);
  assert.strictEqual(g.state.status, 'cancelled');
  assert.ok(g.files.includes('progress.jsonl') && g.files.includes('traj.xyz'), 'iptal edilen işin dosyaları kalır');
});

test('kapanış: boşalan yere yeni iş başlamaz, bekleyen kuyrukta kalır; yeniden açılınca sürer', async (t) => {
  const { q } = setup(t, { env: { MOLVIEW_QM_FAKE_HANG: '1' } });
  const lvl = (m) => [{ type: 'opt', level: { method: m } }];
  const a = (await q.submit({ title: 'A', molecule: WATER, steps: lvl('gfn2') })).id;
  const b = (await q.submit({ title: 'B', molecule: WATER, steps: lvl('pm7') })).id;
  await waitFor(async () => (await q.get(a)).state.status === 'running');
  await q.shutdown({ waitMs: 6000 });
  assert.strictEqual(q.runningCount(), 0);
  assert.strictEqual((await q.get(a)).state.status, 'cancelled');
  assert.strictEqual((await q.get(b)).state.status, 'queued');
  await new Promise((r) => setTimeout(r, 150));
  assert.strictEqual(q.runningCount(), 0, 'kapanıştan sonra süreç başlamadı');
  assert.deepStrictEqual(q.queue, [b]);
  q.reopen();
  await waitFor(async () => (await q.get(b)).state.status === 'running');
});

test('kapanış: disk yavaşken de işin son durumu yazılmadan dönülmez', async (t) => {
  const { q } = setup(t, { env: { MOLVIEW_QM_FAKE_HANG: '1' } });
  const { id } = await q.submit({ title: 'A', molecule: WATER, steps: [{ type: 'opt', level: GFN2 }] });
  await waitFor(async () => (await q.get(id)).state.status === 'running');
  const real = q._writeJson;
  q._writeJson = async function slow(...x) { await new Promise((r) => setTimeout(r, 300)); return real.apply(this, x); };
  await q.shutdown({ waitMs: 6000 });
  assert.strictEqual((await q.get(id)).state.status, 'cancelled');
});

test('hazırlanırken iptal: süreç hiç başlatılmaz; kapanışta hazırlanan iş kuyruğa döner', async (t) => {
  let spawned = 0;
  const { q } = setup(t, { env: { MOLVIEW_QM_FAKE_HANG: '1' } });
  const real = q.spawnFn;
  q.spawnFn = (...x) => { spawned += 1; return real(...x); };
  const { id } = await q.submit({ title: 'A', molecule: WATER, steps: [{ type: 'opt', level: GFN2 }] });
  const fin = finished(q, id);
  assert.ok(q.running.get(id) && !q.running.get(id).child, 'iş hazırlanıyor');
  assert.ok(await q.cancel(id));
  assert.strictEqual((await fin).status, 'cancelled');
  assert.strictEqual((await q.get(id)).state.status, 'cancelled');
  const b = (await q.submit({ title: 'B', molecule: WATER, steps: [{ type: 'opt', level: { method: 'pm7' } }] })).id;
  await q.shutdown({ waitMs: 3000 });
  await waitFor(async () => (await q.get(b)).state.status === 'queued');
  assert.strictEqual(spawned, 0);
});

test('motor yoksa E_ENGINE; sürücü hatası koduyla iletilir', async (t) => {
  const { q } = setup(t, { command: () => null });
  const { id } = await q.submit({ title: 'Su', molecule: WATER, steps: [{ type: 'sp', level: GFN2 }] });
  const fin = await finished(q, id);
  assert.strictEqual(fin.status, 'error');
  assert.strictEqual((await q.get(id)).state.error.code, 'E_ENGINE');

  const s2 = setup(t);
  const xe = { atoms: [['Xe', 0, 0, 0]], charge: 0, mult: 1 };
  const r2 = await s2.q.submit({ title: 'Ksenon', molecule: xe, steps: [{ type: 'sp', level: { method: 'hf', basis: '6-31g*' } }] });
  const f2 = await finished(s2.q, r2.id);
  assert.strictEqual(f2.status, 'error');
  const e2 = (await s2.q.get(r2.id)).state.error;
  assert.strictEqual(e2.code, 'E_BASIS');
  assert.match(e2.hint, /def2/);
});

test('aynı hesap tekrar gönderilince uyarı; force ile yine gönderilir', async (t) => {
  const { q } = setup(t);
  const spec = { title: 'Su', molecule: WATER, steps: [{ type: 'sp', level: GFN2 }] };
  const a = await q.submit(spec);
  await finished(q, a.id);
  const b = await q.submit({ ...spec, title: 'Su (yine)' });
  assert.strictEqual(b.duplicate, a.id);
  assert.strictEqual(b.status, 'done');
  const c = await q.submit({ ...spec, force: true });
  assert.ok(c.id && c.id !== a.id);
  await finished(q, c.id);
});

test('çökme sonrası açılış: süren iş yarıda kaldı, bekleyen kuyruğa döner; sürdür son geometriden', async (t) => {
  const { q, base } = setup(t, { env: { MOLVIEW_QM_FAKE_HANG: '1' } });
  const a = (await q.submit({ title: 'İyileştirme', molecule: WATER, steps: [{ type: 'opt', level: GFN2 }, { type: 'sp', level: { method: 'hf', basis: 'sto-3g' } }] })).id;
  await waitFor(async () => (await q.get(a)).events.some((e) => e.ev === 'opt'));
  // Uygulama "çöktü": kuyruk artık hiçbir şey yapmaz; bekleyen iş diskte kalır, süren işin süreci ölür
  q._pump = () => {};
  q._onExit = async () => {};
  const b = (await q.submit({ title: 'Bekleyen', molecule: WATER, steps: [{ type: 'sp', level: { method: 'pm7' } }] })).id;
  const pid = JSON.parse(fs.readFileSync(path.join(base, a, 'state.json'), 'utf8')).pid;
  try { process.kill(process.platform === 'win32' ? pid : -pid, 'SIGKILL'); } catch { process.kill(pid, 'SIGKILL'); }
  await waitFor(() => !alive(pid));
  await q.locks.get(a);
  for (const r of q.running.values()) q._closeFds(r);
  q.running.clear();
  q.queue.length = 0;
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(base, a, 'state.json'), 'utf8')).status, 'running');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(base, b, 'state.json'), 'utf8')).status, 'queued');
  fs.rmSync(path.join(base, 'index.json'), { force: true });

  const q2 = new JobQueue({
    baseDir: () => base,
    command: (jobPath) => [process.execPath, [FAKE, jobPath], { ELECTRON_RUN_AS_NODE: '1', MOLVIEW_QM_FAKE_DELAY: '5' }],
    resources: () => ({ threads: 1, memMB: 500, jobs: 1, tempDir: '' }),
  });
  t.after(() => q2.shutdown({ waitMs: 3000 }));
  const fb = finished(q2, b);
  await q2.init();
  assert.strictEqual((await q2.get(a)).state.status, 'interrupted');
  assert.strictEqual((await fb).status, 'done', 'bekleyen iş yeni açılışta çalışır');
  assert.ok(fs.existsSync(path.join(base, 'index.json')), 'index.json yeniden kuruldu');
  const idx = JSON.parse(fs.readFileSync(path.join(base, 'index.json'), 'utf8'));
  assert.deepStrictEqual(new Set(idx.jobs.map((j) => j.id)), new Set([a, b]));

  // Sürdür: son opt karesinden, aynı adımlar, başlıkta "(sürdürme)"
  const lastOpt = (await q2.get(a)).events.filter((e) => e.ev === 'opt').pop();
  const r = await q2.resume(a);
  const g = await q2.get(r.id);
  assert.strictEqual(g.job.title, 'İyileştirme (sürdürme)');
  assert.strictEqual(g.job.resumedFrom, a);
  assert.strictEqual(g.state.resumedFrom, a);
  assert.deepStrictEqual(g.job.steps.map((s) => s.type), ['opt', 'sp']);
  assert.deepStrictEqual(g.job.molecule.atoms.map((x) => x.slice(1)), lastOpt.xyz);
  await finished(q2, r.id);
  await assert.rejects(q2.resume('c-20000101-0001'), /bulunamadı/);
});

test('sürdürmede tamamlanmış adımlar atlanır, @prev düzeyi çözülür', async (t) => {
  const { q, base } = setup(t, { command: () => null });
  const { id } = await q.submit({ title: 'Zincir', molecule: WATER, steps: [{ type: 'opt', level: GFN2 }, { type: 'sp', level: '@prev' }] });
  await finished(q, id);
  // İlk adım bitmiş, ikincisi hata vermiş gibi bir sonuç yaz
  const moved = WATER.atoms.map((a) => [a[0], a[1], a[2] * 1.01, a[3]]);
  fs.writeFileSync(path.join(base, id, 'result.json'), JSON.stringify({ ok: false, steps: [{ type: 'opt', ok: true, atoms: moved }], error: { code: 'E_SCF' } }));
  const r = await q.resume(id);
  const g = await q.get(r.id);
  assert.deepStrictEqual(g.job.steps, [{ type: 'sp', level: GFN2 }]);
  assert.deepStrictEqual(g.job.molecule.atoms, moved);
});

test('başlangıç Hessian\'ı: kaynak frekans hesabından kopyalanır; sürdürmede kendi kopyası kullanılır', async (t) => {
  const { q, base } = setup(t);
  const opt = (hessianFrom) => ({ title: 'Opt', molecule: WATER, steps: [{ type: 'opt', level: GFN2, options: { opt_hessian: 'previous' } }], hessianFrom });
  const src = (await q.submit({ title: 'Frekans', molecule: WATER, steps: [{ type: 'freq', level: GFN2 }] })).id;
  await finished(q, src);
  fs.rmSync(path.join(base, src, 'hessian.npy'), { force: true });
  await assert.rejects(q.submit(opt(src)), /frekans hesabı içermiyor/);
  fs.writeFileSync(path.join(base, src, 'hessian.npy'), 'ikinci türevler');
  const r = await q.submit(opt(src));
  await finished(q, r.id);
  const g = await q.get(r.id);
  assert.strictEqual(g.job.hessianFrom, src);
  assert.strictEqual(fs.readFileSync(path.join(base, r.id, 'start-hessian.npy'), 'utf8'), 'ikinci türevler');
  assert.notStrictEqual(inputHash(opt(src)), inputHash(opt('c-20000101-0002')));
  fs.rmSync(path.join(base, src), { recursive: true, force: true });
  const again = await q.resume(r.id);
  assert.strictEqual(fs.readFileSync(path.join(base, again.id, 'start-hessian.npy'), 'utf8'), 'ikinci türevler');
  await finished(q, again.id);
  await assert.rejects(q.submit(opt('../x')), /geçersiz/);
});

test('başlangıç orbitalleri: kaynak işin dalga işlevi yeni klasöre kopyalanır, kaynak silinse de sürer', async (t) => {
  const { q, base } = setup(t);
  const HF = { method: 'hf', basis: 'cc-pvdz' };
  const cas = (startFrom) => ({ title: 'CAS', molecule: WATER, steps: [{ type: 'casscf', level: HF, options: { select: 'list', orbitals: [4, 5, 6, 7], nel: 4, start: 'start.h5' } }], startFrom });
  const src = (await q.submit({ title: 'HF', molecule: WATER, steps: [{ type: 'sp', level: HF }] })).id;
  await finished(q, src);
  fs.writeFileSync(path.join(base, src, 'wfn.h5'), 'dalga işlevi');
  const r = await q.submit(cas(src));
  const fin = await finished(q, r.id);
  assert.strictEqual(fin.status, 'done', JSON.stringify(fin.error));
  const g = await q.get(r.id);
  assert.strictEqual(g.job.startFrom, src);
  assert.strictEqual(fs.readFileSync(path.join(base, r.id, 'start.h5'), 'utf8'), 'dalga işlevi');
  // Aynı aktif uzay başka orbitallerden: ayrı hesap sayılır
  assert.notStrictEqual(inputHash(cas(src)), inputHash(cas('c-20000101-0002')));
  assert.strictEqual((await q.submit(cas(src))).duplicate, r.id);
  // Kaynak silinse de sürdürme, işin kendi kopyasını kullanır
  fs.rmSync(path.join(base, src), { recursive: true, force: true });
  const again = await q.resume(r.id);
  assert.strictEqual(fs.readFileSync(path.join(base, again.id, 'start.h5'), 'utf8'), 'dalga işlevi');
  await finished(q, again.id);
  // Geçersiz ya da olmayan kaynak: iş klasörü açılmaz
  const n = fs.readdirSync(base).length;
  await assert.rejects(q.submit(cas('../x')), /geçersiz/);
  await assert.rejects(q.submit({ ...cas(src), force: true }), /Başlangıç orbitalleri bulunamadı/);
  assert.strictEqual(fs.readdirSync(base).length, n);
});

test('dosya okuma yalnızca iş klasöründen; büyük günlükte son kısım', async (t) => {
  const { q, base } = setup(t, { command: () => null });
  const { id } = await q.submit({ title: 'Su', molecule: WATER, steps: [{ type: 'sp', level: GFN2 }] });
  await finished(q, id);
  fs.writeFileSync(path.join(base, 'gizli.txt'), 'gizli');
  for (const bad of ['../gizli.txt', '..', '/etc/passwd', 'a/b', '.hidden', 'C:\\x', '']) {
    await assert.rejects(q.readFile(id, bad), /Geçersiz/, bad);
  }
  await assert.rejects(q.get('../x'), /Geçersiz/);
  await assert.rejects(q.delete('..'), /Geçersiz/);
  fs.writeFileSync(path.join(base, id, 'log.txt'), `${'a'.repeat(5000)}SON`);
  assert.strictEqual(await q.readFile(id, 'log.txt', { maxBytes: 10 }), 'aaaaaaaSON');
  fs.writeFileSync(path.join(base, id, 'big.cube'), 'x'.repeat(100));
  await assert.rejects(q.readFile(id, 'big.cube', { maxBytes: 10 }), /büyük/);
  assert.strictEqual(await q.readFile(id, 'big.cube', { maxBytes: 100, encoding: 'base64' }), Buffer.from('x'.repeat(100)).toString('base64'));
  // Silme klasörü kaldırır ve listeden düşer
  await q.delete(id);
  assert.ok(!fs.existsSync(path.join(base, id)));
  assert.strictEqual((await q.list()).length, 0);
});

test('küp üretimi (yardımcı iş): doğrulama, ilerleme, sonuç, tek iş sınırı, iptal', async (t) => {
  const { q, base } = setup(t);
  const HF = { method: 'hf', basis: '6-31g*' };
  const { id } = await q.submit({ title: 'Su', molecule: WATER, steps: [{ type: 'sp', level: HF }] });
  await finished(q, id);
  for (const bad of [null, {}, { items: [] }, { items: ['homo', 'rm -rf'] }, { items: ['../x'] }, { items: Array(25).fill('homo') }]) {
    await assert.rejects(q.runAux(id, bad), /küp isteği/i, JSON.stringify(bad));
  }
  const evs = [];
  q.on('aux', (e) => evs.push(e));
  const r = await q.runAux(id, { items: ['homo', 'lumo', 'density', 'esp_mapped'], grid: 'bilinmeyen' });
  assert.deepStrictEqual(r.cubes.map((c) => c.item), ['homo', 'lumo', 'density', 'esp_mapped']);
  assert.ok(r.cubes.every((c) => fs.existsSync(path.join(base, id, c.name))));
  assert.strictEqual(r.cubes[0].kind, 'orbital');
  assert.ok(evs.some((e) => e.id === id && e.ev.ev === 'cube'));
  assert.ok(evs.some((e) => e.ev.ev === 'file' && e.ev.name === 'cube-homo.cube'));
  // Bilinmeyen ızgara orta çözünürlüğe düşer; istek dosyası iş klasöründe
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(base, id, 'aux-cubes.json'), 'utf8')).grid, 'medium');
  const txt = await q.readFile(id, 'cube-homo.cube', { maxBytes: 80 * 1024 * 1024 });
  assert.match(txt.split('\n')[1], /orbital/);
  // Dalga işlevi olmayan hesap (yarı-ampirik) reddedilir
  const g = await q.submit({ title: 'Su', molecule: WATER, steps: [{ type: 'sp', level: GFN2 }] });
  await finished(q, g.id);
  await assert.rejects(q.runAux(g.id, { items: ['homo'] }), /dalga işlevi/);
  // Aynı hesapta ikinci istek beklerken reddedilir; iptal edilen iş E_CANCEL ile biter
  const slow = setup(t, { env: { MOLVIEW_QM_FAKE_DELAY: '400' } });
  const s = await slow.q.submit({ title: 'Su', molecule: WATER, steps: [{ type: 'sp', level: HF }] });
  await finished(slow.q, s.id);
  const p1 = slow.q.runAux(s.id, { items: ['homo', 'lumo', 'density'] });
  await assert.rejects(slow.q.runAux(s.id, { items: ['homo'] }), /zaten sürüyor/);
  assert.ok(slow.q.cancelAux(s.id));
  await assert.rejects(p1, (e) => e.code === 'E_CANCEL');
  assert.ok(!slow.q.cancelAux(s.id));
});

/* ---------- İçe aktarma ve harici program (F5) ---------- */
const { validateImport, splitArgs, formulaOf } = require('../../electron/qm/jobs');
const IMP = require('../../js/qm-io/importer.js');
const zlib = require('node:zlib');
const FIX = path.join(__dirname, '..', 'fixtures', 'qm');
const rdFix = (f) => { const b = fs.readFileSync(path.join(FIX, f)); return f.endsWith('.gz') ? zlib.gunzipSync(b).toString('utf8') : b.toString('utf8'); };
const FAKE_EXT = path.join(__dirname, '..', 'e2e', 'fake-ext-qm.js');

test('yardımcılar: komut kalıbı, formül, içe aktarma doğrulaması', () => {
  assert.deepStrictEqual(splitArgs('{input}', 'girdi.gjf'), ['girdi.gjf']);
  assert.deepStrictEqual(splitArgs('-q "{base}.log" {input}', 'girdi.gjf'), ['-q', 'girdi.log', 'girdi.gjf']);
  assert.deepStrictEqual(splitArgs('--nproc 4', 'girdi.gjf'), ['--nproc', '4', 'girdi.gjf'], 'yer tutucu yoksa girdi sona eklenir');
  assert.deepStrictEqual(splitArgs("'a b' {input}", 'x.gjf'), ['a b', 'x.gjf']);
  assert.strictEqual(formulaOf([['H'], ['O'], ['C'], ['H'], ['N']]), 'CH2NO');
  const r = IMP.toRecord('su.molden', rdFix('gto/water-631gs-5d.molden.gz'));
  validateImport(r);
  for (const bad of ['../x', 'job.json', 'state.json', '.gizli', 'a/b', 'x'.repeat(130), 'result.json']) {
    assert.throws(() => validateImport({ ...r, files: { [bad]: 'x' } }), /dosya adı/i, bad);
  }
  assert.throws(() => validateImport({ ...r, files: { 'a.txt': 5 } }), /metin değil/);
  assert.throws(() => validateImport({ ...r, result: { steps: [] } }), /sonuç/);
  assert.throws(() => validateImport({ ...r, job: { molecule: { atoms: [] } } }), /atom/i);
  assert.throws(() => validateImport(null), /eksik/);
});

test('içe aktarma: kayıt iş klasörüne yazılır, durum bitti, özet ve rozet alanı', async (t) => {
  const { q, base } = setup(t);
  const evs = [];
  q.on('imported', (e) => evs.push(e));
  const r = IMP.toRecord('dvb_gopt.out', rdFix('ext/g16/dvb_gopt.out.gz'));
  const { id } = await q.importResult({ ...r, source: 'C:\\veri\\dvb_gopt.out' });
  assert.ok(isValidId(id));
  const g = await q.get(id);
  assert.strictEqual(g.state.status, 'done');
  assert.strictEqual(g.state.imported, 'external-log');
  assert.strictEqual(g.state.source, 'dvb_gopt.out', 'yol değil yalnız dosya adı');
  assert.strictEqual(g.state.formula, 'C10H10');
  assert.ok(Number.isFinite(g.state.summary.energy));
  assert.strictEqual(g.job.imported.kind, 'external-log');
  assert.strictEqual(g.job.title, 'dvb_gopt', 'öntanımlı başlık kartı yerine dosya adı');
  assert.ok(g.files.includes('traj.xyz') && g.files.includes('final.xyz'));
  assert.ok(g.events.filter((e) => e.ev === 'opt').length > 3, 'iyileştirme döngüleri olay olarak');
  assert.match(await q.readFile(id, 'log.txt'), /İçe aktarıldı: dvb_gopt\.out/);
  assert.deepStrictEqual(evs.map((e) => e.id), [id]);
  // Liste ve index.json
  assert.ok((await q.list()).some((x) => x.id === id && x.imported === 'external-log'));
  await waitFor(() => { try { return JSON.parse(fs.readFileSync(path.join(base, 'index.json'), 'utf8')).jobs.some((x) => x.id === id); } catch { return false; } });
  // Sürdürme içe aktarılanda yoktur
  await assert.rejects(q.resume(id), /sürdürülemez/);
  // Hatalı çıktı: durum hata, sonuç yine okunur
  const cut = rdFix('ext/g16/dvb_gopt.out.gz').split('\n');
  const half = IMP.toRecord('yarim.log', cut.slice(0, Math.floor(cut.length * 0.6)).join('\n'));
  const h = await q.importResult(half);
  const gh = await q.get(h.id);
  assert.strictEqual(gh.state.status, 'error');
  assert.strictEqual(gh.state.error.code, 'E_EXTERNAL');
});

test('içe aktarma: hacim verisi yazma yalnız cube-*.cube ve bitmiş işte', async (t) => {
  const { q } = setup(t);
  const r = IMP.toRecord('su.wfn', rdFix('gto/water-631gs-5d.wfn.gz'));
  const { id } = await q.importResult(r);
  assert.ok((await q.get(id)).files.includes('orbitals.wfn'));
  const cube = rdFix('gto/water-631gs-5d-homo.cube.gz');
  assert.deepStrictEqual(await q.writeFile(id, 'cube-homo.cube', cube), { ok: true, name: 'cube-homo.cube' });
  assert.strictEqual(await q.readFile(id, 'cube-homo.cube', { maxBytes: 50e6 }), cube);
  for (const bad of ['result.json', 'cube-../x.cube', '../cube-a.cube', 'cube-a.txt', 'a.cube']) {
    await assert.rejects(q.writeFile(id, bad, cube), /Yalnız hacim/, bad);
  }
  await assert.rejects(q.writeFile(id, 'cube-a.cube', ''), /geçersiz/);
  await assert.rejects(q.writeFile('c-20990101-0001', 'cube-a.cube', cube), /bulunamadı/);
});

test('harici program: girdi yazılır, çıktı izlenir ve bitince sonuç olarak ayrıştırılır', async (t) => {
  const ext = { path: process.execPath, args: `"${FAKE_EXT}" {input} "${path.join(FIX, 'ext/g16/dvb_gopt.out.gz')}" log 30` };
  const { q } = setup(t);
  q.external = () => ext;
  q.extPollMs = 20;
  const input = rdFix('ext/g16/dvb_gopt.gjf');
  const live = [];
  q.on('progress', (e) => { if (e.ev.ev === 'ext') live.push(e.ev); });
  const { id } = await q.submit({ title: 'Divinilbenzen', molecule: { atoms: [['C', 0, 0, 0], ['H', 0, 0, 1.09]], charge: 0, mult: 1 }, steps: [{ type: 'external', level: { method: 'external' } }], jobType: 'external', external: { input } });
  const fin = await finished(q, id);
  assert.strictEqual(fin.status, 'done', JSON.stringify(fin.error));
  const g = await q.get(id);
  assert.ok(g.state.external);
  assert.strictEqual(await q.readFile(id, 'girdi.gjf'), input.replace(/\r?\n/g, '\n'));
  assert.ok(g.files.includes('girdi.log') && g.files.includes('result.json'));
  assert.strictEqual(g.result.imported.kind, 'external-log');
  assert.strictEqual(g.result.steps[0].type, 'opt');
  assert.ok(g.events.some((e) => e.ev === 'opt'));
  assert.ok(live.length >= 1 && Number.isFinite(live[live.length - 1].E), 'SCF enerjileri canlı izlenir');
  const log = await q.readFile(id, 'log.txt');
  assert.match(log, /\[harici program\]/);
  assert.match(log, /SCF Done/);
  // Yeniden çalıştırma aynı girdiyle yeni iş açar
  const re = await q.resume(id);
  await finished(q, re.id);
  assert.strictEqual(await q.readFile(re.id, 'girdi.gjf'), input.replace(/\r?\n/g, '\n'));
});

test('harici program: standart çıktıya yazan program, hata, ayarsız ve iptal', async (t) => {
  const { q } = setup(t);
  q.extPollMs = 20;
  const sub = () => q.submit({ title: 'Dış', molecule: WATER, steps: [{ type: 'external' }], external: { input: '#p hf/sto-3g\n\nsu\n\n0 1\nO 0 0 0\n\n' }, force: true });
  // Ayarlanmamış
  q.external = () => null;
  let r = await sub();
  let fin = await finished(q, r.id);
  assert.strictEqual(fin.status, 'error');
  assert.match(fin.error.msg, /ayarlanmamış/);
  // Yol yok
  q.external = () => ({ path: path.join(os.tmpdir(), 'yok-boyle-bir-program-xyz'), args: '{input}' });
  r = await sub();
  fin = await finished(q, r.id);
  assert.match(fin.error.msg, /bulunamadı/);
  // Standart çıktı (diğer kuantum programı çıktısı)
  q.external = () => ({ path: process.execPath, args: `"${FAKE_EXT}" {input} "${path.join(FIX, 'ext/orca5/dvb_sp.out.gz')}" stdout 5` });
  r = await sub();
  fin = await finished(q, r.id);
  assert.strictEqual(fin.status, 'done', JSON.stringify(fin.error));
  const g = await q.get(r.id);
  assert.strictEqual(g.result.imported.kind, 'external-out');
  assert.ok(g.files.includes('stdout.txt'));
  // Yarım çıktı ve sıfırdan farklı çıkış kodu → hata, sonuç yine yazılır
  q.external = () => ({ path: process.execPath, args: `"${FAKE_EXT}" {input} "${path.join(FIX, 'ext/g16/dvb_gopt.out.gz')}" fail 5` });
  r = await sub();
  fin = await finished(q, r.id);
  assert.strictEqual(fin.status, 'error');
  assert.strictEqual(fin.error.code, 'E_EXTERNAL');
  // İptal: süreç ağacı sonlanır
  q.external = () => ({ path: process.execPath, args: `"${FAKE_EXT}" {input} x sleep` });
  r = await sub();
  const pid = await waitFor(async () => { const s = await q.get(r.id); return s.state.status === 'running' && q.running.get(r.id) && q.running.get(r.id).child && q.running.get(r.id).child.pid; });
  const done = finished(q, r.id);
  assert.ok(await q.cancel(r.id));
  assert.strictEqual((await done).status, 'cancelled');
  await waitFor(() => !alive(pid), 6000);
  // Boş girdi reddedilir ve klasör açılmaz
  const before = (await q.list()).length;
  await assert.rejects(q.submit({ title: 'x', molecule: WATER, steps: [{ type: 'external' }], external: { input: '  ' } }), /girdisi geçersiz/);
  assert.strictEqual((await q.list()).length, before);
});

test('harici program: girdi metni girdi özetine girer', () => {
  const base = { molecule: WATER, steps: [{ type: 'external' }] };
  assert.strictEqual(inputHash(base), inputHash({ ...base, external: undefined }), 'normal işlerin özeti değişmez');
  assert.notStrictEqual(inputHash({ ...base, external: { input: 'a' } }), inputHash({ ...base, external: { input: 'b' } }));
  assert.strictEqual(inputHash({ ...base, external: { input: 'a\r\nb' } }), inputHash({ ...base, external: { input: 'a\nb' } }));
});
