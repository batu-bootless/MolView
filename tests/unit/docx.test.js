'use strict';
/* Word (.docx) üreticisi: basit belge ve rapor editörünün zengin belgesi (başlık, biçim, liste, tablo, resim, altbilgi). */
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');

require('../../js/docx.js');
const { build, buildRich } = globalThis.M3D.Docx;

// Sıkıştırmasız ZIP'i aç: { ad: Buffer }
function unzip(u8) {
  const buf = Buffer.from(u8);
  const out = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const method = buf.readUInt16LE(p + 8);
    const size = buf.readUInt32LE(p + 18);
    const nameLen = buf.readUInt16LE(p + 26);
    const extra = buf.readUInt16LE(p + 28);
    const name = buf.toString('utf8', p + 30, p + 30 + nameLen);
    const start = p + 30 + nameLen + extra;
    const data = buf.subarray(start, start + size);
    out[name] = method === 0 ? data : zlib.inflateRawSync(data);
    p = start + size;
  }
  return out;
}

// XML iyi biçimli mi: etiketler doğru kapanıyor mu (basit yığın denetimi)
function wellFormed(xml) {
  const stack = [];
  const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>|<\?[^>]*\?>/g;
  let m;
  let last = 0;
  while ((m = re.exec(xml))) {
    const between = xml.slice(last, m.index);
    assert.ok(!/[<>]/.test(between), `kaçışsız < ya da > : ${between.slice(0, 60)}`);
    last = re.lastIndex;
    if (!m[2]) continue;
    if (m[1]) assert.equal(stack.pop(), m[2], `kapanış etiketi uyuşmuyor: ${m[2]}`);
    else if (!m[4]) stack.push(m[2]);
  }
  assert.deepEqual(stack, [], 'kapanmamış etiket');
}

// 1×1 piksel PNG
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

test('basit belge: geçerli ZIP ve iyi biçimli XML', () => {
  const files = unzip(build({ title: 'Deneme', blocks: [{ type: 'h2', text: 'Bölüm <1>' }, { type: 'kv', items: [['A', 'B & C']] }] }));
  assert.ok(files['word/document.xml']);
  const xml = files['word/document.xml'].toString('utf8');
  wellFormed(xml);
  assert.ok(xml.includes('Bölüm &lt;1&gt;'));
  assert.ok(xml.includes('B &amp; C'));
});

test('zengin belge: başlık stilleri, biçimli koşular, listeler, tablo, resim ve altbilgi', () => {
  const blocks = [
    { type: 'h1', runs: [{ text: 'Analiz Raporu' }] },
    { type: 'p', runs: [{ text: 'Kalın', b: true }, { text: ' ve ' }, { text: 'italik', i: true }, { text: ' H' }, { text: '2', sub: true }, { text: 'O' }, { br: true }, { text: 'alt satır' }], align: 'justify' },
    { type: 'h2', runs: [{ text: '1. Sonuçlar' }] },
    { type: 'li', runs: [{ text: 'bir' }], ordered: true, list: 1, level: 0 },
    { type: 'li', runs: [{ text: 'iki' }], ordered: true, list: 1, level: 1 },
    { type: 'li', runs: [{ text: 'madde' }], ordered: false, list: 2, level: 0 },
    { type: 'li', runs: [{ text: 'yeni numaralı liste' }], ordered: true, list: 3, level: 0 },
    {
      type: 'table',
      rows: [
        { header: true, cells: [{ header: true, paras: [{ runs: [{ text: 'Parametre' }] }], width: 2 }, { header: true, paras: [{ runs: [{ text: 'Sonuç' }] }], width: 1 }] },
        { cells: [{ paras: [{ runs: [{ text: 'Saflık' }] }] }, { paras: [{ runs: [{ text: '%99,5' }] }] }] },
        { cells: [{ span: 2, paras: [{ runs: [{ img: { bytes: PNG, ext: 'png', w: 2000, h: 1000 } }] }] }], height: 900 },
        { cells: [{ paras: [] }] }, // eksik hücre tamamlanır
      ],
    },
    { type: 'hr' },
    { type: 'p', runs: [{ img: { bytes: PNG, ext: 'png', w: 48, h: 48 } }, { img: { bytes: PNG, ext: 'png', w: 48, h: 48 } }] },
    { type: 'caption', runs: [{ text: 'Şekil 1 — 3B yapı' }] },
    { type: 'p', runs: [{ text: 'kontrol \u0001 karakteri & <etiket>' }] },
  ];
  const files = unzip(buildRich({ blocks, footer: 'MV-2026-0001 · Rev. 00', lang: 'tr' }));
  for (const name of ['[Content_Types].xml', 'word/document.xml', 'word/_rels/document.xml.rels', 'word/styles.xml', 'word/numbering.xml', 'word/footer1.xml']) {
    assert.ok(files[name], `${name} var`);
    wellFormed(files[name].toString('utf8'));
  }
  const doc = files['word/document.xml'].toString('utf8');
  assert.ok(doc.includes('<w:pStyle w:val="Heading1"/>'));
  assert.ok(doc.includes('<w:pStyle w:val="Heading2"/>'));
  assert.ok(doc.includes('<w:vertAlign w:val="subscript"/>'));
  assert.ok(doc.includes('<w:jc w:val="both"/>'));
  assert.ok(doc.includes('<w:gridSpan w:val="2"/>'));
  assert.ok(doc.includes('<w:trHeight w:val="900"/>'));
  assert.ok(doc.includes('<w:tblHeader/>'));
  assert.ok(doc.includes('kontrol  karakteri &amp; &lt;etiket&gt;'), 'kontrol karakteri ayıklanır, metin kaçışlanır');
  // Sütun genişlikleri 2:1 oranında
  const cols = [...doc.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => +m[1]);
  assert.equal(cols.length, 2);
  assert.ok(Math.abs(cols[0] / cols[1] - 2) < 0.01);
  // Resimler: 3 medya dosyası, ilişki ve içerik türü; geniş resim satır genişliğine sığdırılır
  const media = Object.keys(files).filter((n) => n.startsWith('word/media/'));
  assert.equal(media.length, 3);
  const rels = files['word/_rels/document.xml.rels'].toString('utf8');
  assert.equal((rels.match(/relationships\/image"/g) || []).length, 3);
  assert.ok(files['[Content_Types].xml'].toString('utf8').includes('Extension="png"'));
  const extents = [...doc.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"\/>/g)].map((m) => [+m[1], +m[2]]);
  assert.equal(extents.length, 3);
  assert.ok(extents[0][0] <= 9638 / 1440 * 96 * 9525, 'tablo hücresindeki resim hücreye sığar');
  assert.equal(extents[0][0] / extents[0][1], 2, 'en-boy oranı korunur');
  assert.equal(extents[1][0], 48 * 9525);
  // Numaralandırma: iki ayrı numaralı liste ayrı numId alır ve baştan başlar
  const num = files['word/numbering.xml'].toString('utf8');
  assert.equal((num.match(/<w:num w:numId=/g) || []).length, 3);
  assert.equal((num.match(/<w:startOverride w:val="1"\/>/g) || []).length, 2);
  // Altbilgi: belge no + sayfa alanları
  const ftr = files['word/footer1.xml'].toString('utf8');
  assert.ok(ftr.includes('MV-2026-0001 · Rev. 00'));
  assert.ok(ftr.includes(' PAGE ') && ftr.includes(' NUMPAGES '));
  assert.ok(ftr.includes('Sayfa'));
});

test('zengin belge: boş blok listesi de geçerli belge üretir; İngilizce altbilgi', () => {
  const files = unzip(buildRich({ blocks: [], lang: 'en' }));
  wellFormed(files['word/document.xml'].toString('utf8'));
  assert.ok(files['word/footer1.xml'].toString('utf8').includes('Page'));
  assert.ok(files['word/styles.xml'].toString('utf8').includes('en-GB'));
});

test('zengin belge (0.28.0): yatay sayfa, kenar boşluğu, belge özellikleri, yazı tipi/boyut/renk/vurgu, girinti, satır aralığı, alıntı, sayfa sonu, hücre rengi', () => {
  const blocks = [
    { type: 'p', runs: [{ text: 'Georgia 14', font: 'Georgia', sz: 28, color: 'C53030', hl: 'FFF59D' }, { text: 'kötü yazı tipi', font: 'X;<b>' }], ind: 720, line: 1.5, align: 'center' },
    { type: 'quote', runs: [{ text: 'Alıntı metni' }] },
    { type: 'pagebreak' },
    { type: 'p', runs: [{ text: 'ikinci sayfa', s: true }] },
    { type: 'table', borders: false, rows: [{ cells: [{ fill: 'DCE7FD', paras: [{ runs: [{ text: 'renkli' }] }] }, { paras: [{ runs: [{ text: 'düz' }] }] }] }] },
  ];
  const files = unzip(buildRich({
    blocks, footer: 'MV-2026-0002 · Rev. 01',
    page: { orient: 'landscape', margin: 'narrow' },
    props: { title: 'Analiz <raporu>', subject: 'Saflık', author: 'Dr. Deniz Kaya', keywords: 'kafein, HPLC', description: 'Açıklama & not', revision: '01', status: 'İncelemede' },
  }));
  const doc = files['word/document.xml'].toString('utf8');
  wellFormed(doc);
  // Sayfa yapısı: A4 yatay (genişlik > yükseklik), dar kenar boşluğu (12,7 mm ≈ 720 twip)
  const pg = doc.match(/<w:pgSz w:w="(\d+)" w:h="(\d+)" w:orient="landscape"\/>/);
  assert.ok(pg, 'yatay sayfa');
  assert.ok(+pg[1] > +pg[2]);
  assert.match(doc, /<w:pgMar w:top="720"/);
  // Koşu biçimleri: rFonts, sz, renk, vurgu (shd); geçersiz yazı tipi adı atlanır
  assert.match(doc, /<w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"[^>]*\/>/);
  assert.match(doc, /<w:color w:val="C53030"\/><w:sz w:val="28"\/>/);
  assert.match(doc, /<w:shd w:val="clear" w:color="auto" w:fill="FFF59D"\/>/);
  assert.doesNotMatch(doc, /X;/);
  assert.match(doc, /<w:strike\/>/);
  // Paragraf: satır aralığı 1,5 (360), girinti 720, ortalı
  assert.match(doc, /w:line="360" w:lineRule="auto"/);
  assert.match(doc, /<w:ind w:left="720"\/>/);
  assert.match(doc, /<w:jc w:val="center"\/>/);
  // Alıntı stili, sayfa sonu, hücre rengi
  assert.match(doc, /<w:pStyle w:val="Quote"\/>/);
  assert.match(doc, /<w:br w:type="page"\/>/);
  assert.match(doc, /<w:shd w:val="clear" w:color="auto" w:fill="DCE7FD"\/>/);
  assert.ok(files['word/styles.xml'].toString('utf8').includes('w:styleId="Quote"'));
  // Belge özellikleri (docProps/core.xml) ve içerik türü
  const core = files['docProps/core.xml'].toString('utf8');
  wellFormed(core);
  assert.match(core, /<dc:title>Analiz &lt;raporu&gt;<\/dc:title>/);
  assert.match(core, /<dc:subject>Saflık<\/dc:subject>/);
  assert.match(core, /<dc:creator>Dr\. Deniz Kaya<\/dc:creator>/);
  assert.match(core, /<cp:keywords>kafein, HPLC<\/cp:keywords>/);
  assert.match(core, /<dc:description>Açıklama &amp; not<\/dc:description>/);
  assert.match(core, /<cp:revision>01<\/cp:revision>/);
  assert.match(core, /<cp:contentStatus>İncelemede<\/cp:contentStatus>/);
  assert.ok(files['[Content_Types].xml'].toString('utf8').includes('/docProps/core.xml'));
  assert.ok(files['_rels/.rels'].toString('utf8').includes('docProps/core.xml'));
});
