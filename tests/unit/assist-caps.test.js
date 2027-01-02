'use strict';
/* Asistanın yetki haritası: kayıt defteri, araç tanımları ve arayüz araçları birbirini tutmalı. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const C = require('../../js/assist-caps.js');
const { TOOLS, LITE } = require('../../electron/ai/prompt');
const APP = fs.readFileSync(path.join(__dirname, '../../js/app.js'), 'utf8');
const ASSISTANT = fs.readFileSync(path.join(__dirname, '../../js/assistant.js'), 'utf8');

describe('Asistan yetki haritası', () => {
  it('her araç bir gruba, bir türe ve bir özete bağlı', () => {
    const list = C.list();
    assert.ok(list.length >= 60, `araç sayısı ${list.length}`);
    for (const t of list) {
      assert.match(t.ad, /^[a-z][a-z0-9_]*$/, `araç adı: ${t.ad}`);
      assert.ok(['oku', 'islem'].includes(t.tur), `${t.ad} türü: ${t.tur}`);
      assert.ok(t.ozet && t.ozet.length > 8 && t.ozet.length < 90, `${t.ad} özeti: ${t.ozet}`);
      assert.ok(t.grup && t.ekran, t.ad);
    }
  });

  it('araç adları benzersiz', () => {
    const n = C.names();
    assert.equal(new Set(n).size, n.length);
  });

  it('kayıt defteri ile araç tanımları birebir aynı', () => {
    const have = TOOLS.map((t) => t.name).sort();
    const want = C.names().slice().sort();
    assert.deepEqual(want, have);
  });

  it('her araç uygulamada ya da ana süreçte tanımlı', () => {
    const main = new Set(['calisma_alani_ara']);   // ana süreçte (belge dizini)
    const inChat = new Set(['rapor_yaz']);        // asistan penceresinde karşılanır (taslak onayı)
    for (const n of C.names()) {
      if (main.has(n)) continue;
      if (inChat.has(n)) { assert.ok(ASSISTANT.includes(`'${n}'`), `${n} js/assistant.js içinde yok`); continue; }
      assert.match(APP, new RegExp(`\\b${n}\\(`), `${n} js/app.js içinde yok`);
    }
  });

  it('her aracın ilerleme etiketi var', () => {
    for (const n of C.names()) {
      if (n === 'calisma_alani_ara' || n === 'rapor_yaz') continue;
      assert.ok(ASSISTANT.includes(`${n}:`), `${n} için TOOL_LABEL yok`);
    }
  });

  it('yeni ekranlar yetki haritasında: ADMET, yerleştirme, serbest enerji, diyagram', () => {
    const ids = C.GROUPS.map((g) => g.id);
    for (const id of ['admet', 'yerlestirme', 'serbest', 'diyagram', 'hesap', 'belge', 'yapi']) {
      assert.ok(ids.includes(id), `${id} grubu yok`);
    }
    for (const n of ['admet_calisma', 'yerlestirme_kur', 'yerlestirme_baslat', 'yerlestirme_sonuc',
      'serbest_enerji_ornekle', 'serbest_enerji_sonuc', 'diyagram_olustur', 'diyagram_oku', 'neler_yapabilirim']) {
      assert.ok(C.byName(n), `${n} kayıtlı değil`);
    }
  });

  it('uzun süren ve ekranı değiştiren araçlar "islem" sayılır', () => {
    const act = C.acting();
    for (const n of ['yerlestirme_baslat', 'serbest_enerji_ornekle', 'admet_calisma', 'hesap_baslat', 'molekul_ac', 'proje_kaydet']) {
      assert.ok(act.includes(n), `${n} işlem olarak işaretlenmeli`);
    }
    for (const n of ['acik_yapi', 'guvenlik_bilgisi', 'yerlestirme_sonuc', 'serbest_enerji_sonuc', 'diyagram_oku', 'neler_yapabilirim']) {
      assert.ok(!act.includes(n), `${n} yalnız okur`);
    }
  });

  it('kestirim araçlarının sınırı yazılı', () => {
    for (const n of ['yerlestirme_sonuc', 'serbest_enerji_ornekle', 'admet_calisma', 'admet_tahmin']) {
      const t = C.byName(n);
      assert.ok(t.sinir && t.sinir.length > 20, `${n} sınır notu yok`);
    }
    assert.match(C.byName('yerlestirme_sonuc').sinir, /afinite/i);
    assert.match(C.byName('serbest_enerji_ornekle').sinir, /nitel/i);
  });

  it('özet ekran ekran okur ve kuralları verir', () => {
    const s = C.summary();
    assert.equal(s.arac_sayisi, C.list().length);
    assert.ok(s.kurallar.length >= 4);
    assert.match(s.kurallar.join(' '), /uydur/i);
    const admet = s.ekranlar.find((e) => e.ekran === 'ADMET');
    assert.ok(admet.yapar.length >= 1 && admet.okur.length >= 1);
    assert.ok(admet.sinirlar.length >= 2);
  });

  it('küçük bağlamlı kip yeni uzun araçları yüklemez', () => {
    for (const n of ['yerlestirme_baslat', 'serbest_enerji_ornekle', 'admet_toplu']) {
      assert.ok(!LITE.has(n), `${n} küçük bağlamda yer kaplamamalı`);
    }
  });

  it('yönergede yeni ekranlar ve dürüstlük kuralı var', () => {
    const { SYSTEM } = require('../../electron/ai/prompt');
    assert.match(SYSTEM, /neler_yapabilirim/);
    assert.match(SYSTEM, /yerlestirme_kur/);
    assert.match(SYSTEM, /serbest_enerji_ornekle/);
    assert.match(SYSTEM, /hesaplanmadı/);
    assert.match(SYSTEM, /afinite/i);
  });
});
