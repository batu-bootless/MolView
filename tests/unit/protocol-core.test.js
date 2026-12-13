'use strict';
/* Laboratuvar protokolleri: çekirdek model (şablonlar, doğrulama, çalıştırma, çıktılar) ve kalıcı depo. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('../../js/protocol-core.js');

describe('protokol çekirdeği', () => {
  it('hazır protokoller eksiksiz ve kimlikleri tekil', () => {
    assert.ok(C.TEMPLATES.length >= 10);
    const ids = new Set(C.TEMPLATES.map((t) => t.id));
    assert.equal(ids.size, C.TEMPLATES.length);
    for (const t of C.TEMPLATES) {
      assert.ok(C.CATEGORIES[t.category], `${t.id} kategorisi`);
      assert.ok(t.name.tr && t.name.en && t.summary.tr && t.summary.en, t.id);
      assert.ok(t.steps.length >= 3, t.id);
      for (const s of t.steps) assert.ok(s.text.tr && s.text.en, `${t.id} adım metni`);
    }
  });

  it('materialise: süre → zamanlayıcı, uyarı → dikkat bloğu; seçilen dilde', () => {
    const t = C.templateById('solution-from-solid');
    const tr = C.materialise(t, 'tr');
    assert.equal(tr.title, t.name.tr);
    assert.equal(tr.template, t.id);
    assert.equal(tr.steps.length, t.steps.length);
    assert.equal(C.timedSeconds(tr), t.steps.reduce((a, s) => a + (s.seconds || 0), 0));
    assert.ok(tr.steps.every((s) => s.title && s.title.length <= 60 && s.description));
    const timed = tr.steps.find((s) => s.blocks.some((b) => b.kind === 'timer'));
    assert.equal(timed.blocks.find((b) => b.kind === 'timer').label, 'Süre');
    const en = C.materialise(t, 'en');
    assert.equal(en.title, t.name.en);
    assert.equal(C.normalize(tr).steps.length, tr.steps.length);
  });

  it('normalize: bilinmeyen blok atılır, sınırlar uygulanır, çift adım kimliği yenilenir', () => {
    const p = C.normalize({
      title: '  ',
      category: 'yok',
      materials: ['  a ', '', 'b'],
      groups: [{ id: 'g1', name: 'Hazırlık' }],
      steps: [
        { id: 'x', title: 'Bir', groupId: 'g1', blocks: [{ kind: 'timer', seconds: 0 }, { kind: 'bilinmeyen' }, { kind: 'module', target: 'safety' }] },
        { id: 'x', title: 'İki', groupId: 'olmayan', blocks: [{ kind: 'table', rows: [['a', 'b'], ['c']] }] },
      ],
    });
    assert.equal(p.title, 'Protokol');
    assert.equal(p.category, 'other');
    assert.deepEqual(p.materials, ['a', 'b']);
    assert.equal(p.steps[0].groupId, 'g1');
    assert.equal(p.steps[1].groupId, null);
    assert.notEqual(p.steps[0].id, p.steps[1].id);
    assert.deepEqual(p.steps[0].blocks.map((b) => b.kind), ['timer', 'link']);
    assert.equal(p.steps[0].blocks[0].seconds, 300);
    assert.equal(p.steps[0].blocks[1].target, 'safety');
    assert.deepEqual(p.steps[1].blocks[0].rows, [['a', 'b'], ['c', '']]);
    assert.equal(C.normalize(null), null);
  });

  it('çalıştırma sırası: önce bölümsüz adımlar, sonra bölümler', () => {
    const p = C.normalize({ title: 'S', groups: [{ id: 'g', name: 'B' }], steps: [{ id: 'a', title: 'A', groupId: 'g' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C', groupId: 'g' }] });
    assert.deepEqual(C.runOrder(p).map((s) => s.id), ['b', 'a', 'c']);
    assert.deepEqual(C.stepsOf(p, 'g').map((s) => s.id), ['a', 'c']);
  });

  it('toggleStep / progress / runElapsed: otomatik başlar, son adımda biter, geri alınınca sürer', () => {
    const p = C.normalize({ title: 'S', steps: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }] });
    let r = C.emptyRun();
    assert.deepEqual(C.progress(p, r), { done: 0, total: 2, running: false, started: false, finished: false });
    assert.equal(C.currentStep(p, r).id, 'a');
    r = C.toggleStep(p, r, 'a', 1000);
    assert.equal(r.startedAt, 1000);
    assert.equal(r.activeSince, 1000);
    assert.equal(C.currentStep(p, r).id, 'b');
    assert.equal(C.runElapsed(r, 4000), 3000);
    r = C.toggleStep(p, r, 'b', 6000);
    const pr = C.progress(p, r);
    assert.ok(pr.finished && !pr.running);
    assert.equal(r.finishedAt, 6000);
    assert.equal(C.runElapsed(r, 99999), 5000);
    assert.equal(C.currentStep(p, r), null);
    r = C.toggleStep(p, r, 'b', 10000);
    assert.equal(r.finishedAt, null);
    assert.equal(r.activeSince, 10000);
    assert.equal(C.runElapsed(r, 11000), 6000);
  });

  it('normalizeRun: bozuk veri temizlenir; yapılacak işaretleri korunur', () => {
    const r = C.normalizeRun({ done: ['a', 5], doneAt: { a: 'x', b: 7 }, notes: { a: [{ text: 'gözlem', t: 3 }, { t: 1 }] }, timers: { t1: { endsAt: 50, left: null, ringing: 1 } }, watches: { w: { since: null, acc: -4 } }, todos: { k: true, z: false }, elapsed: -1 });
    assert.deepEqual(r.done, ['a', '5']);
    assert.deepEqual(r.doneAt, { b: 7 });
    assert.deepEqual(r.notes.a, [{ t: 3, text: 'gözlem' }]);
    assert.deepEqual(r.timers.t1, { endsAt: 50, left: null, ringing: true });
    assert.deepEqual(r.watches.w, { since: null, acc: 0 });
    assert.deepEqual(r.todos, { k: true });
    assert.equal(r.elapsed, 0);
    assert.deepEqual(C.normalizeRun('bozuk'), C.emptyRun());
  });

  it('timerLeft / watchMs / clock / durationText', () => {
    const b = { seconds: 90 };
    assert.equal(C.timerLeft(b, null, 0), 90000);
    assert.equal(C.timerLeft(b, { endsAt: 5000, left: null }, 2000), 3000);
    assert.equal(C.timerLeft(b, { endsAt: 5000, left: null }, 9000), 0);
    assert.equal(C.timerLeft(b, { endsAt: null, left: 1234 }, 0), 1234);
    assert.equal(C.watchMs({ since: 1000, acc: 500 }, 3000), 2500);
    assert.equal(C.watchMs(null, 3000), 0);
    assert.equal(C.clock(65), '1:05');
    assert.equal(C.clock(3725), '1:02:05');
    assert.equal(C.durationText(900, 'tr'), '15 dk');
    assert.equal(C.durationText(5400, 'tr'), '1 sa 30 dk');
    assert.equal(C.durationText(7200, 'en'), '2 h');
  });

  it('buildHtml / asText: başlık, malzeme, adımlar, süre ve imza satırı', () => {
    const p = C.materialise(C.templateById('titration'), 'tr');
    p.materials = ['0,1 M NaOH <ayarlı>'];
    const html = C.buildHtml(p, { lang: 'tr', company: 'Örnek A.Ş.', author: 'Ayşe', date: '6 Ara 2026' });
    assert.ok(html.startsWith('<!doctype html>'));
    assert.ok(html.includes('Örnek A.Ş.') && html.includes('Hazırlayan: Ayşe'));
    assert.ok(html.includes('0,1 M NaOH &lt;ayarlı&gt;'));
    assert.ok(html.includes('Kontrol eden / tarih'));
    assert.equal((html.match(/class="step"/g) || []).length, p.steps.length);
    const txt = C.asText(p, 'tr');
    assert.ok(txt.startsWith(p.title));
    assert.ok(txt.includes('Malzemeler:') && txt.includes(`1. ${p.steps[0].title}`));
  });

  it('runLogHtml: uygulama kaydı tablosu, gözlemler ve kaçış', () => {
    const p = C.normalize({ title: 'Deneme <1>', materials: ['su'], steps: [{ id: 'a', title: 'Tart' }, { id: 'b', title: 'Çöz' }] });
    let r = C.toggleStep(p, C.emptyRun(), 'a', Date.UTC(2026, 11, 6, 9, 0));
    r.notes.a = [{ t: Date.UTC(2026, 11, 6, 9, 1), text: 'beyaz <toz>' }];
    const html = C.runLogHtml(p, r, { lang: 'tr', operator: 'Ali', now: Date.UTC(2026, 11, 6, 9, 10), fmt: () => '06.12.2026 12:01:00' });
    assert.ok(html.includes('Protokol uygulama kaydı: Deneme &lt;1&gt;'));
    assert.ok(html.includes('<th>Uygulayan</th><td>Ali</td>'));
    assert.ok(html.includes('beyaz &lt;toz&gt;'));
    assert.ok(html.includes('1 / 2'));
    assert.ok(html.includes('tamamlanmadı'));
    assert.ok(html.includes('class="rp-grid"'));
  });

  it('exportJson / parseImport: gidiş-dönüş; geçersiz dosyada Türkçe hata', () => {
    const p = C.materialise(C.templateById('tlc'), 'tr');
    const back = C.parseImport(C.exportJson([p]));
    assert.equal(back.length, 1);
    assert.equal(back[0].title, p.title);
    assert.equal(back[0].steps.length, p.steps.length);
    assert.equal(C.parseImport(JSON.stringify(p))[0].title, p.title);
    assert.throws(() => C.parseImport('{bozuk'), /okunamadı/);
    assert.throws(() => C.parseImport('{"a":1}'), /bulunamadı/);
    assert.throws(() => C.parseImport('{"protocols":[{"title":"boş","steps":[]}]}'), /adımı olan/);
  });
});

describe('protokol deposu (userData/protokoller.json)', () => {
  const setup = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-prot-'));
    const handlers = {};
    const api = require('../../electron/protocols').register({
      ipcMain: { handle: (n, fn) => { handlers[n] = fn; } },
      app: { getPath: () => dir },
      dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [path.join(dir, 'p.molprotokol')] }) },
      getWin: () => null,
    });
    return { dir, handlers, api };
  };

  it('ilk açılışta boş; kaydedilen veri geri okunur', async () => {
    const { dir, handlers } = setup();
    assert.deepEqual(await handlers['protocols:load'](), { protocols: null, runs: {} });
    const p = C.materialise(C.TEMPLATES[0], 'tr');
    await handlers['protocols:save'](null, { protocols: [p], runs: { [p.id]: C.emptyRun() } });
    const got = await handlers['protocols:load']();
    assert.equal(got.protocols[0].title, p.title);
    assert.ok(got.runs[p.id]);
    assert.ok(!fs.readdirSync(dir).some((f) => f.endsWith('.tmp')));
  });

  it('art arda kayıtlar sırayla yazılır, sonuncusu kalır', async () => {
    const { handlers } = setup();
    await Promise.all([1, 2, 3].map((n) => handlers['protocols:save'](null, { protocols: [{ id: 'x', title: `v${n}`, steps: [] }], runs: {} })));
    assert.equal((await handlers['protocols:load']()).protocols[0].title, 'v3');
  });

  it('bozuk dosyada boş döner; içe aktarma dosya metnini verir', async () => {
    const { dir, handlers } = setup();
    fs.writeFileSync(path.join(dir, 'protokoller.json'), '{bozuk');
    assert.deepEqual(await handlers['protocols:load'](), { protocols: null, runs: {} });
    fs.writeFileSync(path.join(dir, 'p.molprotokol'), C.exportJson([C.materialise(C.TEMPLATES[1], 'tr')]));
    const f = await handlers['protocols:import']();
    assert.equal(f.name, 'p.molprotokol');
    assert.equal(C.parseImport(f.text).length, 1);
  });
});
