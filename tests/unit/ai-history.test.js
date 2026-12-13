'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const history = require('../../electron/ai/history');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mv-hist-'));

test('sohbet kaydedilir, listelenir (yeniden eskiye), aranır, açılır, silinir', () => {
  const ud = tmp();
  try {
    assert.deepEqual(history.list(ud), []);
    history.save(ud, { id: 'saaaaaa1', created: 1000, updated: 1000, messages: [{ role: 'user', text: 'Etanolün parlama noktası nedir?' }, { role: 'bot', text: '13 °C', tools: ['guvenlik_bilgisi'], ms: 4200 }] });
    history.save(ud, { id: 'sbbbbbb2', created: 2000, updated: 3000, messages: [{ role: 'user', text: 'Kafein formülü' }, { role: 'bot', text: 'C8H10N4O2' }] });
    const l = history.list(ud);
    assert.deepEqual(l.map((c) => c.id), ['sbbbbbb2', 'saaaaaa1']);
    assert.equal(l[1].title, 'Etanolün parlama noktası nedir?');
    assert.equal(l[1].count, 1);
    assert.deepEqual(history.list(ud, 'PARLAMA').map((c) => c.id), ['saaaaaa1'], 'başlıkta, büyük/küçük harf duyarsız');
    assert.deepEqual(history.list(ud, 'c8h10').map((c) => c.id), ['sbbbbbb2'], 'iletilerde');
    assert.deepEqual(history.list(ud, 'İSTANBUL'), []);
    const c = history.get(ud, 'saaaaaa1');
    assert.equal(c.messages[1].ms, 4200);
    assert.deepEqual(c.messages[1].tools, ['guvenlik_bilgisi']);
    history.remove(ud, 'saaaaaa1');
    assert.equal(history.get(ud, 'saaaaaa1'), null);
    history.clear(ud);
    assert.deepEqual(history.list(ud), []);
  } finally {
    fs.rmSync(ud, { recursive: true, force: true });
  }
});

test('geçersiz kimlik ve iletiler ayıklanır; boş sohbet yazılmaz; bozuk dosya atlanır', () => {
  const ud = tmp();
  try {
    assert.throws(() => history.save(ud, { id: '../kaçış', messages: [] }), /Geçersiz/);
    assert.throws(() => history.get(ud, '..\\x'), /Geçersiz/);
    history.save(ud, { id: 'sccccccc', messages: [] });
    assert.ok(!fs.existsSync(path.join(ud, history.DIR, 'sccccccc.json')), 'boş sohbet kaydedilmez');
    const c = history.save(ud, { id: 'sdddddd4', messages: [{ role: 'system', text: 'x' }, { role: 'user', text: 'a'.repeat(100) }, { role: 'bot', text: 'b', error: 'hata', stop: 'abort', extra: 1 }] });
    assert.equal(c.messages.length, 2);
    assert.ok(c.title.endsWith('…') && c.title.length <= 70);
    assert.equal(c.messages[1].stop, 'abort');
    assert.equal(c.messages[1].extra, undefined);
    fs.writeFileSync(path.join(ud, history.DIR, 'seeeeee5.json'), '{bozuk');
    assert.deepEqual(history.list(ud).map((x) => x.id), ['sdddddd4']);
  } finally {
    fs.rmSync(ud, { recursive: true, force: true });
  }
});

test('Markdown dışa aktarma', () => {
  const t = history.toMarkdown({ id: 'sfffffff', title: 'Deneme', created: Date.UTC(2026, 0, 2, 9, 5), messages: [{ role: 'user', text: 'Soru' }, { role: 'bot', text: 'Yanıt' }, { role: 'bot', text: '', error: 'motor durdu' }] });
  assert.match(t, /^# Deneme\n/);
  assert.match(t, /\*\*Siz:\*\* Soru/);
  assert.match(t, /\*\*Mol:\*\* Yanıt/);
  assert.match(t, /\(hata: motor durdu\)/);
});
