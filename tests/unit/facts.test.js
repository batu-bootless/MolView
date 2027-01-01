'use strict';
/*
 * Bileşik kaydının ilaç (7) ve spektral (4) bölümlerinin ayrıştırılması (js/facts.js).
 * Fikstürler gerçek kayıtlardan alınmıştır (kafein no 2519, verbaskosit no 5281800, metan no 297);
 * kayıt sayıları fikstürde kırpılmıştır, beklenen değerler fikstüre göre elle doğrulanmıştır.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Facts = require('../../js/facts.js');

const FIX = path.join(__dirname, '../fixtures');
const load = (name) => JSON.parse(fs.readFileSync(path.join(FIX, name), 'utf8'));
const drug2519 = () => Facts.drug(load('facts-drug-2519.json'));
const spec2519 = () => Facts.spectra(load('facts-spectra-2519.json'));
const fam = (s, id) => s.families.find((f) => f.id === id);

describe('tepe listesi ayrıştırma', () => {
  it('kayma listesi (şiddetsiz) okunur ve 100 e ölçeklenir', () => {
    const p = Facts.parsePeaks('3.41, 7.50, 3.59, 3.99');
    assert.equal(p.length, 4);
    assert.deepEqual(p.map((q) => q.x), [3.41, 7.5, 3.59, 3.99]);
    assert.ok(p.every((q) => q.y === 100 && q.yRaw === 1));
  });
  it('kayma:şiddet listesi okunur, en yüksek 100 olur', () => {
    const p = Facts.parsePeaks('33.57:680.00, 148.67:380.00, 27.88:770.00');
    assert.deepEqual(p.map((q) => q.x), [33.57, 148.67, 27.88]);
    assert.equal(p[2].y, 100);                       // 770 en yüksek
    assert.ok(Math.abs(p[0].y - (100 * 680) / 770) < 1e-9);
    assert.equal(p[0].yRaw, 680);
  });
  it('boru ile ayrılmış m/z listesi okunur', () => {
    const p = Facts.parsePeaks('194.0 1 | 109.0 0.99 | 82.0 0.65 | 193.0 0.19 | 81.0 0.15');
    assert.equal(p.length, 5);
    assert.equal(p[0].x, 194);
    assert.equal(p[0].y, 100);
    assert.ok(Math.abs(p[1].y - 99) < 1e-9);
  });
  it('iki boyutlu kayma çiftleri ve şiddetleri okunur', () => {
    assert.deepEqual(Facts.parsePeaks2d('3.88:7.88, 3.24:3.24'), [{ x: 3.88, y: 7.88, i: 1 }, { x: 3.24, y: 3.24, i: 1 }]);
    const p = Facts.parsePeaks2d('3.42:28.00:1.00, 7.51:141.42:0.09');
    assert.equal(p.length, 2);
    assert.equal(p[1].i, 0.09);
  });
  it('görsel adresindeki peaks= listesi okunur', () => {
    const p = Facts.peaksFromUrl('https://pubchem.ncbi.nlm.nih.gov/image/ms.cgi?peaks=163.039072:100,325.092064:29.11');
    assert.equal(p.length, 2);
    assert.equal(p[0].x, 163.039072);
    assert.ok(Math.abs(p[1].y - 29.11) < 1e-9);
    assert.deepEqual(Facts.peaksFromUrl('https://pubchem.ncbi.nlm.nih.gov/image/x.cgi?id=5'), []);
  });
  it('UV metninden λmax okunur', () => {
    const p = Facts.parseUv('MAX ABSORPTION (ALCOHOL): 227 NM (LOG E= 4.3); 235 NM (LOG E= 4.3); 274 NM (LOG E= 4.3)');
    assert.deepEqual(p.map((q) => q.x), [227, 235, 274]);
    assert.equal(p[0].yRaw, 4.3);
  });
  it('bozuk ve boş girdi boş liste verir', () => {
    assert.deepEqual(Facts.parsePeaks(''), []);
    assert.deepEqual(Facts.parsePeaks('yok'), []);
    assert.deepEqual(Facts.parsePeaks2d('3.88'), []);
    assert.deepEqual(Facts.parseUv('ölçüm yok'), []);
  });
});

describe('adres süzme', () => {
  it('yalnız https ve bilinen host geçer', () => {
    assert.equal(Facts.safeUrl('https://pubchem.ncbi.nlm.nih.gov/compound/2519'), 'https://pubchem.ncbi.nlm.nih.gov/compound/2519');
    assert.equal(Facts.safeUrl('http://pubchem.ncbi.nlm.nih.gov/compound/2519'), null);
    assert.equal(Facts.safeUrl('javascript:alert(1)'), null);
    assert.equal(Facts.safeUrl('data:text/html,<script>'), null);
    assert.equal(Facts.safeUrl('https://kotu.example.com/x'), null);
  });
  it('görsel adresi yalnız kaynak sunucudan kabul edilir', () => {
    assert.equal(Facts.safeUrl('https://spectrabase.com/x.png', 'pubchem.ncbi.nlm.nih.gov'), null);
    assert.ok(Facts.safeUrl('https://pubchem.ncbi.nlm.nih.gov/image/ms.cgi?peaks=1:1', 'pubchem.ncbi.nlm.nih.gov'));
  });
});

describe('ilaç ve tıbbi bilgiler', () => {
  it('bölümler kaynaktaki sırayla ve Türkçe başlıkla gelir', () => {
    const d = drug2519();
    assert.equal(d.cid, 2519);
    assert.equal(d.empty, false);
    assert.equal(d.sections.length, 18);
    assert.equal(d.sections[0].title, 'Endikasyon');
    assert.deepEqual(d.sections.map((s) => s.title).slice(0, 4),
      ['Endikasyon', 'Karaciğer etkileri özeti', 'İlaç sınıfları', 'Onaylı ilaç kayıtları']);
  });
  it('özet rozetleri geliştirme özetinden gelir ve değerleri Türkçeleşir', () => {
    const d = drug2519();
    assert.deepEqual(d.summary, [
      { k: 'En ileri aşama', v: 'Onaylı', raw: 'Approved' },
      { k: 'İlk onay', v: '1948', raw: '1948' },
      { k: 'Temin biçimi', v: 'Reçetesiz', raw: 'Over the Counter' },
      { k: 'Uygulama yolu', v: 'Ağızdan; Parenteral; Haricen', raw: 'Oral; Parenteral; Topical' },
    ]);
  });
  it('metin maddeleri, kaynağı ve bağlantıları taşır', () => {
    const d = drug2519();
    const ind = d.sections.find((s) => s.title === 'Endikasyon');
    assert.ok(ind.items.length >= 1);
    assert.match(ind.items[0].text, /apnea of prematurity/);
    assert.ok(ind.items[0].source, 'kaynak adı olmalı');
    const link = ind.items[0].links[0];
    assert.ok(link && link.url.startsWith('https://'), 'bağlantı https olmalı');
    assert.ok(link.start + link.len <= ind.items[0].text.length, 'bağlantı metnin içinde kalmalı');
  });
  it('tablo bölümleri satır sayısıyla listelenir, veri uydurulmaz', () => {
    const d = drug2519();
    const trials = d.sections.find((s) => s.title === 'Klinik çalışmalar');
    assert.equal(trials.children.length, 3);
    const gov = trials.children[0];
    assert.equal(gov.tables.length, 1);
    assert.equal(gov.tables[0].rows, 270);
    assert.equal(gov.items.length, 0);
  });
  it('tek değerli alt başlıklar alan satırına dönüşür', () => {
    const dev = drug2519().sections.find((s) => s.title === 'Geliştirme özeti');
    assert.equal(dev.children.length, 0);
    assert.deepEqual(dev.fields.map((f) => f.k), ['En ileri aşama', 'İlk onay', 'Temin biçimi', 'Uygulama yolu']);
  });
  it('az verili kayıtta yalnız dolu bölümler kalır', () => {
    const d = Facts.drug(load('facts-drug-297.json'));
    assert.equal(d.cid, 297);
    assert.equal(d.empty, false);
    assert.deepEqual(d.sections.map((x) => x.title),
      ['Endikasyon', 'Klinik çalışmalar', 'Geliştirme özeti', 'İlaç–ilaç etkileşimleri', 'İlaç–besin etkileşimleri']);
    assert.deepEqual(d.summary.map((x) => x.k), ['En ileri aşama'], 'yalnız dolu alanlar rozete çıkar');
  });
  it('bölümü boş olan kayıt boş sayılır', () => {
    const empty = { Record: { RecordNumber: 1, RecordTitle: 'X', Section: [{ TOCHeading: Facts.HEADINGS.drug, Section: [{ TOCHeading: 'Drug Warnings', Description: 'x' }] }] } };
    const d = Facts.drug(empty);
    assert.equal(d.empty, true);
    assert.deepEqual(d.sections, []);
  });
  it('bölümü olmayan veri çökmez', () => {
    assert.equal(Facts.drug({}).empty, true);
    assert.equal(Facts.drug(null).empty, true);
    assert.equal(Facts.spectra(null).total, 0);
  });
  it('metin uzunluğu sınırlanabilir', () => {
    const d = Facts.drug(load('facts-drug-2519.json'), { textLimit: 40 });
    for (const s of d.sections) for (const it of s.items) assert.ok(it.text.length <= 40, it.text);
  });
});

describe('spektral bilgi', () => {
  it('aileler bilinen sırayla ve sayılarıyla gelir', () => {
    const s = spec2519();
    assert.equal(s.cid, 2519);
    assert.deepEqual(s.families.map((f) => f.id).slice(0, 5), ['nmr-1h', 'nmr-13c', 'nmr-1d', 'nmr-2d-hh', 'nmr-2d-hc']);
    assert.equal(s.total, s.families.reduce((a, f) => a + f.count, 0));
    assert.equal(fam(s, 'nmr-1h').label, '¹H NMR');
    assert.equal(fam(s, 'nmr-1h').count, 3);
  });
  it('¹H kaydı alanlarını ve dört tepesini verir', () => {
    const r = fam(spec2519(), 'nmr-1h').records[0];
    assert.equal(r.axis, 'ppm');
    assert.deepEqual(r.fields.map((f) => f.k), ['Kayıt no', 'Frekans', 'Çözücü', 'Kaymalar (ppm)']);
    assert.equal(r.fields[1].v, '500 MHz');
    assert.deepEqual(r.peaks.map((p) => p.x), [3.41, 7.5, 3.59, 3.99]);
    assert.ok(r.image && r.image.url.includes('nmr.cgi'), 'görsel adresi olmalı');
  });
  it('¹³C kaydında şiddetler okunur', () => {
    const r = fam(spec2519(), 'nmr-13c').records[0];
    assert.equal(r.peaks.length, 8);
    const top = r.peaks.reduce((a, p) => (p.y > a.y ? p : a));
    assert.equal(top.x, 141.57);
    assert.equal(top.yRaw, 1000);
    assert.equal(top.y, 100);
    assert.equal(r.peaks[0].y, 68);                  // 680/1000
  });
  it('iki boyutlu ailede yalnız 2B tepe noktaları kurulur', () => {
    const r = fam(spec2519(), 'nmr-2d-hh').records[0];
    assert.equal(r.peaks.length, 0);
    assert.equal(r.peaks2d.length, 8);
    assert.deepEqual(r.peaks2d[0], { x: 3.88, y: 7.88, i: 1 });
  });
  it('kütle kayıtları m/z ekseninde ve tepeleriyle gelir', () => {
    const s = spec2519();
    const gc = fam(s, 'gc-ms').records[0];
    assert.equal(gc.axis, 'mz');
    assert.equal(gc.peaks[0].x, 194);
    assert.equal(gc.peaks[0].y, 100);
    assert.ok(fam(s, 'ms-ms').records.length >= 1);
  });
  it('IR kayıtlarında tepe yoktur; görsel ve telif satırı vardır', () => {
    const r = fam(spec2519(), 'ftir').records[0];
    assert.equal(r.peaks.length, 0);
    assert.ok(r.image && r.image.url.includes('imgsrv.fcgi'));
    assert.match(r.copyright, /Copyright/);
    assert.ok(r.page && r.page.startsWith('https://'));
    assert.equal(r.fields.some((f) => f.k === 'Telif'), false, 'telif alan listesinde tekrar etmemeli');
  });
  it('UV metni λmax tepelerine çevrilir', () => {
    const r = fam(spec2519(), 'uv').records[0];
    assert.equal(r.axis, 'nm');
    assert.deepEqual(r.peaks.map((p) => p.x), [227, 235, 274]);
  });
  it('verbaskosit kaydı okunur (örnek kayıt)', () => {
    const s = Facts.spectra(load('facts-spectra-5281800.json'));
    assert.equal(s.cid, 5281800);
    assert.equal(s.title, 'Verbascoside');
    const c13 = fam(s, 'nmr-13c').records[0];
    assert.ok(c13.image.url.includes('imgsrv.fcgi'));
    assert.match(c13.copyright, /W\. Robien/);
    const other = fam(s, 'ms-other').records[0];
    assert.equal(other.peaks.length, 5);
    assert.equal(other.fields.find((f) => f.k === 'Öncül türü').v, '[M+NH4]+');
  });
  it('kayıt sayısı sınırlanır ama sayaç gerçek sayıyı söyler', () => {
    const s = Facts.spectra(load('facts-spectra-2519.json'), { limit: 1 });
    const f = fam(s, 'nmr-1h');
    assert.equal(f.records.length, 1);
    assert.equal(f.count, 3);
  });
  it('kaynakça lisans ve kaynak adını taşır', () => {
    const s = spec2519();
    const r = fam(s, 'ftir').records[0];
    assert.ok(s.refs[r.ref], 'kayıt kaynakçaya bağlı olmalı');
    assert.ok(s.refs[r.ref].source);
  });
});
