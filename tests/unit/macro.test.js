'use strict';
// Makro: işlem kaydından betik üretimi (saf)
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const MACRO = require('../../js/macro.js');
describe('Makro kaydı', () => {
  it('yinelenebilir işlem betik satırı, ötekiler açıklama olur', () => {
    const s = MACRO.toScript([
      { type: 'molecule', action: 'open', title: 'Aspirin', q: 'aspirin' },
      { type: 'molecule', action: 'file', title: 'yapi.pdb' },
      { type: 'calc', action: 'submit', title: 'B3LYP/6-31G(d)' },
      { type: 'export', action: 'PNG' },
    ]);
    const lines = s.trim().split('\n');
    assert.equal(lines[0], '// Kaydedilen işlemler');
    assert.ok(lines.includes("await api.ac('aspirin');"));
    assert.ok(lines.includes('await api.hesap.baslat();'));
    assert.ok(lines.includes("await api.disaAktar('png');"));
    assert.ok(lines.some((l) => l.startsWith('// yapı dosyası açıldı')), 'dosya açma açıklama olur');
  });

  it('tırnak ve satır sonu kaçırılır, boş kayıt açıklamayla biter', () => {
    const s = MACRO.toScript([{ type: 'molecule', action: 'open', q: "o'brien\nikinci" }]);
    assert.match(s, /await api\.ac\('o\\'brien ikinci'\);/);
    assert.match(MACRO.toScript([{ type: 'report', action: 'create', title: 'R' }]), /yinelenebilir işlem kaydedilmedi/);
  });

  it('bilinmeyen olay betik satırı üretmez', () => {
    const s = MACRO.toScript([{ type: 'bilinmeyen', action: 'x' }]);
    assert.ok(!/await/.test(s));
    assert.match(s, /\/\/ bilinmeyen · x/);
  });
});
