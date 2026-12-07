'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ActivityLog, sanitizeEvent, dayKey, COALESCE_MS } = require('../../electron/activity');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mv-activity-'));

test('sanitizeEvent: tür ve eylem zorunlu, alanlar kırpılır, kimlikler doğrulanır', () => {
  assert.equal(sanitizeEvent(null), null);
  assert.equal(sanitizeEvent({ type: 'bilinmeyen', action: 'x' }), null);
  assert.equal(sanitizeEvent({ type: 'project' }), null);
  const now = new Date('2026-12-07T10:00:00Z');
  const e = sanitizeEvent({ type: 'report', action: 'export!', title: `a\nb${'x'.repeat(300)}`, detail: 'PDF', ref: { project: 'abc-123', report: '../kötü', other: 'x' } }, { now, user: 'Ayşe' });
  assert.equal(e.type, 'report');
  assert.equal(e.action, 'export');
  assert.equal(e.t, now.toISOString());
  assert.ok(!e.title.includes('\n'));
  assert.ok(e.title.length <= 160);
  assert.deepEqual(e.ref, { project: 'abc-123' });
  assert.equal(e.user, 'Ayşe');
  assert.equal(e.detail, 'PDF');
});

test('append + list: yeni → eski, aylara bölünür, süzgeçler', async () => {
  const dir = tmp();
  const log = new ActivityLog(path.join(dir, 'activity'));
  await log.append({ type: 'project', action: 'create', title: 'Aspirin', ref: { project: 'p1' } }, { now: new Date(2026, 10, 30, 9) });
  await log.append({ type: 'report', action: 'export', title: 'Analiz raporu', detail: 'PDF', ref: { project: 'p1', report: 'r1' } }, { now: new Date(2026, 11, 1, 10) });
  await log.append({ type: 'molecule', action: 'open', title: 'Kafein' }, { now: new Date(2026, 11, 1, 11) });
  await log.append({ type: 'protocol', action: 'run-done', title: 'NaOH çözeltisi', ref: { protocol: 'pr1' } }, { now: new Date(2026, 11, 2, 8) });

  const files = fs.readdirSync(path.join(dir, 'activity')).sort();
  assert.deepEqual(files, ['2026-11.jsonl', '2026-12.jsonl']);

  const all = await log.list();
  assert.deepEqual(all.map((e) => e.title), ['NaOH çözeltisi', 'Kafein', 'Analiz raporu', 'Aspirin']);
  assert.deepEqual((await log.list({ type: 'report' })).map((e) => e.title), ['Analiz raporu']);
  assert.deepEqual((await log.list({ type: ['report', 'protocol'] })).map((e) => e.title), ['NaOH çözeltisi', 'Analiz raporu']);
  assert.deepEqual((await log.list({ day: '2026-12-01' })).map((e) => e.title), ['Kafein', 'Analiz raporu']);
  assert.deepEqual((await log.list({ q: 'kafe' })).map((e) => e.title), ['Kafein']);
  assert.deepEqual((await log.list({ project: 'p1' })).map((e) => e.title), ['Analiz raporu', 'Aspirin']);
  assert.equal((await log.list({ limit: 2 })).length, 2);
  const page2 = await log.list({ before: all[1].t });
  assert.deepEqual(page2.map((e) => e.title), ['Analiz raporu', 'Aspirin']);
});

test('counts: yerel güne göre günlük sayılar, tür toplamları; years', async () => {
  const dir = tmp();
  const log = new ActivityLog(path.join(dir, 'activity'));
  await log.append({ type: 'project', action: 'create', title: 'A' }, { now: new Date(2026, 0, 1, 0, 30) });
  await log.append({ type: 'project', action: 'delete', title: 'A' }, { now: new Date(2026, 0, 1, 23, 30) });
  await log.append({ type: 'export', action: 'png', title: 'B' }, { now: new Date(2026, 5, 15, 12) });
  await log.append({ type: 'export', action: 'png', title: 'C' }, { now: new Date(2025, 11, 31, 12) });
  const c = await log.counts(2026);
  assert.equal(c.total, 3);
  assert.equal(c.days[dayKey(new Date(2026, 0, 1))], 2);
  assert.equal(c.days['2026-06-15'], 1);
  assert.equal(c.byType.project, 2);
  assert.equal(c.byType.export, 1);
  assert.equal((await log.counts(2025)).total, 1);
  const ys = await log.years();
  assert.ok(ys.includes(2025) && ys.includes(2026));
});

test('birleştirme: aynı öğenin tekrarlanan kaydı 10 dk içinde bir kez yazılır; silme/dışa aktarma her seferinde', async () => {
  const dir = tmp();
  const log = new ActivityLog(path.join(dir, 'activity'));
  const t0 = new Date(2026, 11, 7, 10).getTime();
  const at = (ms) => ({ now: new Date(t0 + ms) });
  assert.ok(await log.append({ type: 'project', action: 'save', title: 'A', ref: { project: 'p1' } }, at(0)));
  assert.equal(await log.append({ type: 'project', action: 'save', title: 'A', ref: { project: 'p1' } }, at(60000)), null);
  assert.ok(await log.append({ type: 'project', action: 'save', title: 'B', ref: { project: 'p2' } }, at(61000)));
  assert.ok(await log.append({ type: 'project', action: 'save', title: 'A', ref: { project: 'p1' } }, at(COALESCE_MS + 1)));
  assert.ok(await log.append({ type: 'export', action: 'pdf', title: 'A' }, at(COALESCE_MS + 2)));
  assert.ok(await log.append({ type: 'export', action: 'pdf', title: 'A' }, at(COALESCE_MS + 3)));
  assert.equal((await log.list()).length, 5);
});

test('bozuk satırlar ve yabancı dosyalar yok sayılır; klasör yoksa boş liste', async () => {
  const dir = tmp();
  const adir = path.join(dir, 'activity');
  assert.deepEqual(await new ActivityLog(adir).list(), []);
  fs.mkdirSync(adir, { recursive: true });
  fs.writeFileSync(path.join(adir, '2026-12.jsonl'), `{bozuk\n${JSON.stringify({ t: '2026-12-07T10:00:00.000Z', type: 'project', action: 'save', title: 'X' })}\n{"t":"2026-12-07T11:00:00.000Z","type":"kötü","action":"x"}\n`);
  fs.writeFileSync(path.join(adir, 'notlar.txt'), 'x');
  const list = await new ActivityLog(adir).list();
  assert.deepEqual(list.map((e) => e.title), ['X']);
});

test('takvim: buildYear Pazartesi başlı tam haftalar, ay başlıkları, gelecek günler gizli', () => {
  const A = require('../../js/activity.js');
  const today = new Date(2026, 11, 7); // 7 Aralık 2026, Pazartesi
  const cal = A.buildYear(2026, { '2026-01-01': 2, '2026-12-07': 11, '2026-12-08': 5, '2025-12-31': 9 }, today);
  assert.ok(cal.weeks.every((w) => w.length === 7));
  assert.equal(cal.weeks[0][0].date.getDay(), 1); // ilk gün Pazartesi
  assert.equal(cal.total, 13); // geçen yıl ve gelecek gün sayılmaz
  assert.equal(cal.max, 11);
  assert.equal(cal.months.length, 12);
  assert.equal(cal.months[0].month, 0);
  const days = cal.weeks.flat();
  assert.equal(days.find((d) => d.key === '2026-12-08').shown, false);
  assert.equal(days.find((d) => d.key === '2026-12-07').level, 4);
  assert.equal(days.find((d) => d.key === '2026-01-01').level, 1);
  assert.equal(days.find((d) => d.key === '2025-12-29').shown, false); // önceki yılın günleri yer tutar
  assert.ok(cal.todayWeek > 45);
  assert.deepEqual([0, 1, 3, 4, 6, 7, 9, 10].map(A.levelOf), [0, 1, 1, 2, 2, 3, 3, 4]);
});

test('takvim: seri ve bu hafta toplamı', () => {
  const A = require('../../js/activity.js');
  const today = new Date(2026, 11, 9); // Çarşamba
  const c = { '2026-12-09': 1, '2026-12-08': 2, '2026-12-07': 1, '2026-12-05': 4 };
  assert.equal(A.streak(c, today), 3);
  assert.equal(A.streak({ '2026-12-08': 1, '2026-12-07': 1 }, today), 2); // bugün boşsa dünden
  assert.equal(A.streak({}, today), 0);
  assert.equal(A.weekTotal(c, today), 4); // Pazartesi–Çarşamba
});
