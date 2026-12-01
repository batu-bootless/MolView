/*
 * Bağımsız Excel (.xlsx) okuyucu/yazıcı — üçüncü taraf kütüphane yok. .xlsx bir ZIP arşividir;
 * okuma için ZIP girdileri tarayıcının DecompressionStream('deflate-raw') ile açılır, yazma için
 * sıkıştırmasız (store) ZIP yazılır. Basit tablolar (metin + sayı) için yeterlidir.
 *
 *   await M3D.Xlsx.parse(arrayBuffer) → { name, rows: [[hücre,…],…] }   (ilk sayfa)
 *   M3D.Xlsx.build(rows, sheetName?) → Uint8Array
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const td = new TextDecoder();
  const te = new TextEncoder();

  /* ---------- ZIP okuma (central directory + deflate-raw) ---------- */
  async function unzip(buf) {
    const dv = new DataView(buf);
    const bytes = new Uint8Array(buf);
    // End of central directory: 0x06054b50, sondan ara
    let eocd = -1;
    for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 65558; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('Geçerli bir .xlsx (ZIP) değil.');
    const count = dv.getUint16(eocd + 10, true);
    let off = dv.getUint32(eocd + 16, true);
    const files = {};
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true);
      const compSize = dv.getUint32(off + 20, true);
      const nameLen = dv.getUint16(off + 28, true);
      const extraLen = dv.getUint16(off + 30, true);
      const commentLen = dv.getUint16(off + 32, true);
      const localOff = dv.getUint32(off + 42, true);
      const name = td.decode(bytes.subarray(off + 46, off + 46 + nameLen));
      // Yerel başlıktan veri başlangıcı
      const lNameLen = dv.getUint16(localOff + 26, true);
      const lExtraLen = dv.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const comp = bytes.subarray(dataStart, dataStart + compSize);
      files[name] = { method, comp };
      off += 46 + nameLen + extraLen + commentLen;
    }
    const read = async (name) => {
      const f = files[name];
      if (!f) return null;
      if (f.method === 0) return td.decode(f.comp);
      const stream = new Blob([f.comp]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return td.decode(new Uint8Array(await new Response(stream).arrayBuffer()));
    };
    return { files, read };
  }

  const unesc = (s) =>
    s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
  // Sütun harfi → 0 tabanlı sıra (A→0, AB→27)
  function colIndex(ref) {
    const m = /^([A-Z]+)/.exec(ref);
    let c = 0;
    for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
    return c - 1;
  }

  async function parse(buf) {
    const zip = await unzip(buf);
    // Paylaşılan dizeler
    const shared = [];
    const ss = await zip.read('xl/sharedStrings.xml');
    if (ss) for (const m of ss.matchAll(/<si>(.*?)<\/si>/gs)) {
      const txt = [...m[1].matchAll(/<t[^>]*>(.*?)<\/t>/gs)].map((t) => unesc(t[1])).join('');
      shared.push(txt);
    }
    // İlk sayfanın yolu (workbook ilişkileri gözetilmeden ilk sheet)
    let sheetPath = 'xl/worksheets/sheet1.xml';
    if (!zip.files[sheetPath]) {
      const any = Object.keys(zip.files).find((n) => /^xl\/worksheets\/.*\.xml$/.test(n));
      if (any) sheetPath = any;
    }
    const sheet = await zip.read(sheetPath);
    if (sheet == null) throw new Error('Çalışma sayfası okunamadı.');
    const rows = [];
    for (const rm of sheet.matchAll(/<row[^>]*>(.*?)<\/row>/gs)) {
      const cells = [];
      for (const cm of rm[1].matchAll(/<c([^>]*)>(.*?)<\/c>/gs)) {
        const attr = cm[1];
        const ref = (/r="([A-Z]+\d+)"/.exec(attr) || [])[1];
        const type = (/t="([^"]+)"/.exec(attr) || [])[1];
        const ci = ref ? colIndex(ref) : cells.length;
        let val = '';
        const vMatch = /<v>(.*?)<\/v>/s.exec(cm[2]);
        const isMatch = /<is>(.*?)<\/is>/s.exec(cm[2]);
        if (type === 's' && vMatch) val = shared[+vMatch[1]] || '';
        else if (type === 'inlineStr' && isMatch) val = [...isMatch[1].matchAll(/<t[^>]*>(.*?)<\/t>/gs)].map((t) => unesc(t[1])).join('');
        else if (vMatch) val = unesc(vMatch[1]);
        cells[ci] = val;
      }
      for (let i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = '';
      rows.push(cells);
    }
    const name = (/<sheet [^>]*name="([^"]+)"/.exec((await zip.read('xl/workbook.xml')) || '') || [])[1] || 'Sayfa1';
    return { name, rows };
  }

  /* ---------- ZIP yazma (store) ve XLSX oluşturma ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const colName = (i) => {
    let s = '';
    i++;
    while (i > 0) {
      const r = (i - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      i = Math.floor((i - 1) / 26);
    }
    return s;
  };

  function build(rows, sheetName = 'Sayfa1') {
    const zip = M3D.Docx.zip; // store-zip yazıcı (js/docx.js)
    const sheetRows = rows
      .map((row, r) => {
        const cells = row
          .map((v, c) => {
            const ref = colName(c) + (r + 1);
            if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`;
            return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
          })
          .join('');
        return `<row r="${r + 1}">${cells}</row>`;
      })
      .join('');
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`;
    const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(sheetName).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
    return zip([
      ['[Content_Types].xml', contentTypes],
      ['_rels/.rels', rels],
      ['xl/workbook.xml', workbook],
      ['xl/_rels/workbook.xml.rels', wbRels],
      ['xl/worksheets/sheet1.xml', sheet],
    ]);
  }

  M3D.Xlsx = { parse, build };
})(typeof window !== 'undefined' ? window : globalThis);
