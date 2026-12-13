'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const {
  Workspace, STATUS, TEMPLATES, isValidId, validMeta, safeBase, recordFromProject, matchQuery, sortRecords,
  cleanPattern, formatDocNo, docNoParser, validFolderName, normRel, templateList,
} = require('../../electron/workspace');

const PNG_1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const YEAR = 2026;

function mkws(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-ws-'));
  return { dir, ws: new Workspace(dir, { now: () => new Date(`${YEAR}-06-01T00:00:00Z`), ...opts }) };
}
function proj(extra = {}) {
  return JSON.stringify({ format: 'molview-project', version: 2, primary: { entry: { format: 'sdf', data: 'x' } }, ...extra });
}
const exists = (p) => fs.existsSync(p);
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

/* ---------- Saf yardımcılar ---------- */

test('saf: isValidId yalnızca uuid biçimini kabul eder', () => {
  assert.equal(isValidId('123e4567-e89b-12d3-a456-426614174000'), true);
  assert.equal(isValidId('kötü'), false);
  assert.equal(isValidId('../../etc/passwd'), false);
  assert.equal(isValidId(null), false);
});

test('saf: validMeta alanları normalleştirir ve durumu beyaz listeyle sınırlar', () => {
  const m = validMeta({ substance: '  Aspirin  ', cas: '50-78-2', status: 'uçmuş', tags: ['a', 'a', '', 'b'], extra: 'yok' });
  assert.equal(m.substance, 'Aspirin');
  assert.equal(m.status, 'taslak');
  assert.deepEqual(m.tags, ['a', 'b']);
  assert.equal('extra' in m, false);
  assert.ok(STATUS.includes(validMeta({ status: 'onaylandı' }).status));
});

test('saf: safeBase tehlikeli karakterleri ve sondaki noktayı temizler', () => {
  assert.equal(safeBase('a/b:c*?.molview'), 'abc');
  assert.equal(safeBase('   '), 'proje');
  assert.equal(safeBase('Aspirin çalışması'), 'Aspirin çalışması');
  assert.equal(safeBase('Sonu nokta...'), 'Sonu nokta');
});

test('saf: belge numarası deseni biçimlenir ve geri ayrıştırılır', () => {
  assert.equal(formatDocNo('MV-{YYYY}-{NNNN}', 2026, 7), 'MV-2026-0007');
  assert.equal(formatDocNo('KK{YY}/{NNN}', 2026, 12), 'KK26012'); // yasak "/" temizlenir
  assert.equal(cleanPattern(''), 'MV-{YYYY}-{NNNN}');
  assert.equal(cleanPattern('ABC'), 'ABC-{NNNN}'); // sıra alanı yoksa eklenir
  assert.deepEqual(docNoParser('MV-{YYYY}-{NNNN}')('MV-2026-0042'), { year: '2026', n: 42 });
  assert.deepEqual(docNoParser('KK{YY}-{NNN}')('KK26-005'), { year: '2026', n: 5 });
  assert.deepEqual(docNoParser('ABC')('ABC-0003'), { year: 'all', n: 3 });
  assert.equal(docNoParser('MV-{YYYY}-{NNNN}')('başka'), null);
});

test('saf: klasör adı ve göreli yol denetimi Windows kurallarına uyar', () => {
  assert.equal(validFolderName('  Kalite   Kontrol '), 'Kalite Kontrol');
  for (const bad of ['', 'a/b', 'a:b', 'CON', 'nul.txt', '.gizli', 'sonu.', 'x?']) assert.throws(() => validFolderName(bad), bad);
  assert.equal(normRel(''), '');
  assert.equal(normRel('A\\B/C'), 'A/B/C');
  assert.throws(() => normRel('../dışarı'));
  assert.throws(() => normRel('A/../../x'));
});

test('saf: recordFromProject kimlik, belge no ve rapor bilgisini çıkarır', () => {
  assert.throws(() => recordFromProject('{}'));
  const r = recordFromProject(proj({ id: '123e4567-e89b-12d3-a456-426614174000', docNo: 'MV-1', name: 'X', report: { html: '<p>a</p>' } }));
  assert.equal(r.id, '123e4567-e89b-12d3-a456-426614174000');
  assert.equal(r.docNo, 'MV-1');
  assert.equal(r.hasReport, true);
  assert.equal(r.reportCount, 1, 'eski tek rapor biçimi (report) de sayılır');
  const m = recordFromProject(proj({ name: 'Y', reports: [{ name: 'Analiz raporu', html: '<p>a</p>' }, { name: 'KK raporu', html: '<h1>b</h1>' }, { name: 'Boş', html: '<p><br></p>' }] }));
  assert.equal(m.reportCount, 2, 'boş rapor sayılmaz');
  assert.deepEqual(m.reportNames, ['Analiz raporu', 'KK raporu']);
  assert.equal(recordFromProject(proj({ name: 'Z' })).hasReport, false);
  assert.equal(recordFromProject(proj({ id: 'kötü' })).id, null);
});

test('saf: matchQuery belge no ve klasörde de arar; sortRecords belge noya göre sıralar', () => {
  const r = { name: 'Deneme', docNo: 'MV-2026-0003', folder: 'Kalite Kontrol', meta: validMeta({ cas: '50-78-2' }) };
  assert.equal(matchQuery(r, '0003'), true);
  assert.equal(matchQuery(r, 'kalite'), true);
  assert.equal(matchQuery(r, 'yok'), false);
  const s = sortRecords([{ docNo: 'MV-2026-0010' }, { docNo: 'MV-2026-0002' }], 'docNo');
  assert.deepEqual(s.map((x) => x.docNo), ['MV-2026-0002', 'MV-2026-0010']);
});

test('saf: şablon listesi markasız ve beklenen şablonları içerir', () => {
  const keys = templateList().map((t) => t.key);
  assert.deepEqual(keys, ['departman', 'madde', 'arge', 'musteri', 'kkyil']);
  assert.equal(TEMPLATES.madde.tr.folders('Aspirin').length, 11);
  assert.equal(TEMPLATES.kkyil.tr.folders('2026')[12], '2026/12 Aralık');
  assert.equal(TEMPLATES.kkyil.en.folders('2026')[12], '2026/12 December');
  assert.equal(templateList('en')[0].label, 'Departments');
  for (const lang of ['tr', 'en']) for (const t of templateList(lang)) assert.ok(t.label && t.description);
});

/* ---------- Kaydetme, okunur dosya adları, belge numarası ---------- */

test('kaydet: proje okunur adla klasöre yazılır, kimlik ve belge no gömülür', async () => {
  const { dir, ws } = mkws();
  const rec = await ws.save({ name: 'Aspirin çalışması', text: proj(), meta: { substance: 'Aspirin' }, thumbDataUrl: PNG_1x1 });
  assert.ok(isValidId(rec.id));
  assert.equal(rec.docNo, `MV-${YEAR}-0001`);
  assert.equal(rec.folder, '');
  assert.equal(rec.path, `MV-${YEAR}-0001 Aspirin çalışması.molview`);
  const json = readJson(path.join(dir, rec.path));
  assert.equal(json.id, rec.id);
  assert.equal(json.docNo, rec.docNo);
  assert.equal(json.meta.substance, 'Aspirin');
  assert.ok(exists(path.join(dir, '.molview-data', 'thumbs', `${rec.id}.png`)));
  assert.equal(rec.thumb, true);
  const rec2 = await ws.save({ name: 'İkinci', text: proj() });
  assert.equal(rec2.docNo, `MV-${YEAR}-0002`);
  assert.equal(JSON.parse(await ws.read(rec.id)).name, 'Aspirin çalışması');
});

test('kaydet: mevcut proje güncellenir; ad değişince dosya da yeniden adlandırılır', async () => {
  const { dir, ws } = mkws();
  const a = await ws.save({ name: 'Eski ad', text: proj() });
  const b = await ws.save({ id: a.id, name: 'Yeni ad', text: proj({ notes: 'n' }) });
  assert.equal(b.id, a.id);
  assert.equal(b.docNo, a.docNo); // belge no değişmez
  assert.equal(b.path, `${a.docNo} Yeni ad.molview`);
  assert.equal(exists(path.join(dir, a.path)), false);
  assert.equal(readJson(path.join(dir, b.path)).notes, 'n');
  const c = await ws.rename({ id: a.id, name: 'Üçüncü' });
  assert.equal(c.path, `${a.docNo} Üçüncü.molview`);
  const d = await ws.updateMeta({ id: a.id, meta: { status: 'onaylandı', cas: '50-78-2' } });
  assert.equal(d.meta.status, 'onaylandı');
  assert.equal((await ws.list()).length, 1);
});

test('kaydet: belge no deseni ayarlanabilir; sayaç diskteki en büyük numarayla eşitlenir', async () => {
  const { dir, ws } = mkws({ docPattern: 'KK-{YY}-{NNN}' });
  const a = await ws.save({ name: 'A', text: proj() });
  assert.equal(a.docNo, 'KK-26-001');
  // Gezgin'den, numarası ileride olan bir proje eklenir
  fs.writeFileSync(path.join(dir, 'dış.molview'), proj({ id: '123e4567-e89b-12d3-a456-426614174000', docNo: 'KK-26-050', name: 'Dış' }));
  await ws.list();
  const b = await ws.save({ name: 'B', text: proj() });
  assert.equal(b.docNo, 'KK-26-051');
});

test('kaydet: başka çalışma alanından gelen kimlik ve belge no çakışmıyorsa korunur', async () => {
  const { ws } = mkws();
  const id = '123e4567-e89b-12d3-a456-426614174000';
  const r = await ws.importText(proj({ id, docNo: 'AB-2025-0099', name: 'Dış' }), 'Dış');
  assert.equal(r.id, id);
  assert.equal(r.docNo, 'AB-2025-0099');
  const r2 = await ws.importText(proj({ id, docNo: 'AB-2025-0099', name: 'Dış' }), 'Dış'); // aynısı ikinci kez
  assert.notEqual(r2.id, id);
  assert.equal(r2.docNo, `MV-${YEAR}-0001`);
});

test('kopyala: kopya yeni kimlik ve yeni belge no alır, aynı klasörde durur', async () => {
  const { ws } = mkws();
  await ws.createFolder('', 'Ar-Ge');
  const a = await ws.save({ name: 'Ana', text: proj(), folder: 'Ar-Ge', thumbDataUrl: PNG_1x1 });
  const c = await ws.duplicate(a.id);
  assert.notEqual(c.id, a.id);
  assert.notEqual(c.docNo, a.docNo);
  assert.equal(c.folder, 'Ar-Ge');
  assert.equal(c.name, 'Ana (kopya)');
  assert.equal(c.thumb, true);
});

test('sil: çöp kutusu işlevi verildiyse dosya ona gönderilir', async () => {
  const trashed = [];
  const { dir, ws } = mkws({ trash: async (p) => { trashed.push(p); await fsp.unlink(p); } });
  const a = await ws.save({ name: 'Sil', text: proj(), thumbDataUrl: PNG_1x1 });
  await ws.delete(a.id);
  assert.deepEqual(trashed, [path.join(dir, a.path)]);
  assert.equal((await ws.list()).length, 0);
  assert.equal(exists(path.join(dir, '.molview-data', 'thumbs', `${a.id}.png`)), false);
});

/* ---------- Klasörler ---------- */

test('klasör: oluştur, içine kaydet, yeniden adlandır (yollar güncellenir), taşı, boşsa sil', async () => {
  const { dir, ws } = mkws();
  assert.equal(await ws.createFolder('', 'Müşteri A'), 'Müşteri A');
  assert.equal(await ws.createFolder('Müşteri A', 'Aspirin'), 'Müşteri A/Aspirin');
  await assert.rejects(ws.createFolder('', 'Müşteri A'), /zaten var/);
  await assert.rejects(ws.createFolder('', 'a:b'), /karakter/);
  const p = await ws.save({ name: 'P', text: proj(), folder: 'Müşteri A/Aspirin' });
  assert.equal(p.folder, 'Müşteri A/Aspirin');
  assert.ok(exists(path.join(dir, 'Müşteri A', 'Aspirin', p.file)));

  assert.equal(await ws.renameFolder('Müşteri A', 'Müşteri B'), 'Müşteri B');
  let t = await ws.tree();
  assert.deepEqual(t.folders, ['Müşteri B', 'Müşteri B/Aspirin']);
  assert.equal(t.projects[0].folder, 'Müşteri B/Aspirin');
  assert.ok(JSON.parse(await ws.read(p.id)).name === 'P');

  await ws.createFolder('', 'Arşiv');
  assert.equal(await ws.moveFolder('Müşteri B/Aspirin', 'Arşiv'), 'Arşiv/Aspirin');
  await assert.rejects(ws.moveFolder('Arşiv', 'Arşiv/Aspirin'), /kendi içine/);
  t = await ws.tree();
  assert.equal(t.projects[0].folder, 'Arşiv/Aspirin');

  await assert.rejects(ws.deleteFolder('Arşiv'), /boş değil/);
  await ws.moveProjects([p.id], '');
  t = await ws.tree();
  assert.equal(t.projects[0].folder, '');
  assert.ok(exists(path.join(dir, p.file)));
  await ws.deleteFolder('Arşiv'); // yalnızca boş alt klasörü var
  assert.equal(exists(path.join(dir, 'Arşiv')), false);
  await assert.rejects(ws.deleteFolder(''), /Kök/);
});

test('klasör: kök dışına çıkan ya da olmayan hedefler reddedilir', async () => {
  const { ws } = mkws();
  const p = await ws.save({ name: 'P', text: proj() });
  await assert.rejects(ws.moveProjects([p.id], '../dışarı'), /Geçersiz/);
  await assert.rejects(ws.moveProjects([p.id], 'Yok'), /bulunamadı/);
  await assert.rejects(ws.save({ name: 'Q', text: proj(), folder: 'Yok' }), /bulunamadı/);
  await assert.rejects(ws.read('../../etc/passwd'), /Geçersiz/);
});

test('klasör: taşımada aynı adlı dosya varsa ezilmez, numaralanır', async () => {
  const { ws } = mkws();
  await ws.createFolder('', 'Hedef');
  const a = await ws.save({ name: 'Aynı', text: proj() });
  fs.writeFileSync(path.join(ws.dir, 'Hedef', a.file), 'başka içerik');
  await ws.moveProjects([a.id], 'Hedef');
  const t = await ws.tree();
  const moved = t.projects.find((r) => r.id === a.id);
  assert.equal(moved.file, a.file.replace('.molview', ' (2).molview'));
  assert.equal(fs.readFileSync(path.join(ws.dir, 'Hedef', a.file), 'utf8'), 'başka içerik');
});

test('şablon: klasör yapıları kurulur, var olanlara dokunulmaz', async () => {
  const { ws } = mkws();
  let r = await ws.applyTemplate('', 'departman');
  assert.equal(r.created, 5);
  r = await ws.applyTemplate('Mevzuat ve Uygunluk', 'madde', 'Etanol');
  assert.equal(r.root, 'Mevzuat ve Uygunluk/Etanol');
  const t = await ws.tree();
  assert.ok(t.folders.includes('Mevzuat ve Uygunluk/Etanol/07 Toksikolojik Bilgiler'));
  await ws.applyTemplate('', 'departman'); // ikinci kez: hata yok
  await assert.rejects(ws.applyTemplate('', 'madde', ''), /boş/);
  await assert.rejects(ws.applyTemplate('', 'bilinmeyen'), /Bilinmeyen/);
  r = await ws.applyTemplate('Kalite Kontrol', 'kkyil', '2026');
  assert.equal((await ws.tree()).folders.filter((f) => f.startsWith('Kalite Kontrol/2026/')).length, 12);
  r = await ws.applyTemplate('', 'musteri', 'Acme', 'en');
  assert.ok((await ws.tree()).folders.includes('Acme/Analysis Reports'));
});

/* ---------- Gezgin ile uzlaşma ---------- */

test('uzlaşma: Gezgin\'de taşınan dosya kimliğini korur; kopyalanan dosya yeni kimlik + belge no alır', async () => {
  const { dir, ws } = mkws();
  await ws.createFolder('', 'X');
  const a = await ws.save({ name: 'Asıl', text: proj() });
  // Taşı (Gezgin)
  fs.renameSync(path.join(dir, a.path), path.join(dir, 'X', a.file));
  let t = await ws.tree();
  assert.equal(t.projects.length, 1);
  assert.equal(t.projects[0].id, a.id);
  assert.equal(t.projects[0].folder, 'X');
  // Kopyala (Gezgin): kopya adı alfabetik olarak önce gelse de asıl kimliğini korur
  fs.copyFileSync(path.join(dir, 'X', a.file), path.join(dir, 'X', '0 kopya.molview'));
  t = await ws.tree();
  assert.equal(t.projects.length, 2);
  const orig = t.projects.find((r) => r.file === a.file);
  const copy = t.projects.find((r) => r.file === '0 kopya.molview');
  assert.equal(orig.id, a.id);
  assert.equal(orig.docNo, a.docNo);
  assert.notEqual(copy.id, a.id);
  assert.notEqual(copy.docNo, a.docNo);
  const cj = readJson(path.join(dir, 'X', '0 kopya.molview'));
  assert.equal(cj.id, copy.id); // dosyaya da yazıldı
  assert.equal(cj.docNo, copy.docNo);
});

test('uzlaşma: kimliksiz dış dosya, proje olmayan dosya, gizli klasör ve katalog kaybı', async () => {
  const { dir, ws } = mkws();
  fs.mkdirSync(path.join(dir, 'Gelen'));
  fs.writeFileSync(path.join(dir, 'Gelen', 'eski.molview'), proj({ name: 'Eski dosya' }));
  fs.writeFileSync(path.join(dir, 'Gelen', 'bozuk.molview'), 'proje değil');
  fs.mkdirSync(path.join(dir, '.gizli'));
  fs.writeFileSync(path.join(dir, '.gizli', 'x.molview'), proj());
  let t = await ws.tree();
  assert.equal(t.projects.length, 1);
  assert.deepEqual(t.folders, ['Gelen']);
  const r = t.projects[0];
  assert.ok(isValidId(r.id));
  assert.equal(r.docNo, `MV-${YEAR}-0001`);
  assert.equal(readJson(path.join(dir, 'Gelen', 'eski.molview')).id, r.id);
  // Katalog silinirse taramadan aynı kimlikle kurulur
  fs.rmSync(path.join(dir, '.molview-data', 'catalog.json'));
  const ws2 = new Workspace(dir);
  t = await ws2.tree();
  assert.equal(t.projects[0].id, r.id);
  // Dışarıdan silinen dosya listeden düşer
  fs.unlinkSync(path.join(dir, 'Gelen', 'eski.molview'));
  assert.equal((await ws2.list()).length, 0);
  await assert.rejects(ws2.read(r.id), /bulunamadı/);
});

/* ---------- Eski düzenden göç ---------- */

test('göç: v1 düzeni (projects/<id>.molview) köke okunur adla taşınır, önizleme korunur', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-ws-v1-'));
  const id1 = '123e4567-e89b-12d3-a456-426614174001';
  const id2 = '123e4567-e89b-12d3-a456-426614174002';
  fs.mkdirSync(path.join(dir, 'projects'));
  fs.writeFileSync(path.join(dir, 'projects', `${id1}.molview`), proj({ name: 'Birinci', saved: '2024-01-01T00:00:00Z', meta: { cas: '50-78-2' } }));
  fs.writeFileSync(path.join(dir, 'projects', `${id2}.molview`), proj({ name: 'İkinci', saved: '2025-01-01T00:00:00Z' }));
  fs.writeFileSync(path.join(dir, 'projects', `${id1}.png`), Buffer.from(PNG_1x1.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(dir, 'catalog.json'), '[]');
  const ws = new Workspace(dir, { now: () => new Date(`${YEAR}-06-01T00:00:00Z`) });
  const t = await ws.tree();
  assert.equal(t.projects.length, 2);
  const one = t.projects.find((r) => r.id === id1);
  assert.equal(one.docNo, `MV-${YEAR}-0001`); // en eski kayıt ilk numarayı alır
  assert.equal(one.path, `MV-${YEAR}-0001 Birinci.molview`);
  assert.equal(one.meta.cas, '50-78-2');
  assert.equal(one.thumb, true);
  assert.equal(exists(path.join(dir, 'projects')), false);
  assert.equal(exists(path.join(dir, 'catalog.json')), false);
  assert.deepEqual(t.folders, []);
});
