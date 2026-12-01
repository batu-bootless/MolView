/*
 * Bağımsız Word (.docx) üreticisi: üçüncü taraf kütüphane kullanmaz. Bir .docx dosyası, içinde
 * [Content_Types].xml, _rels/.rels ve word/document.xml bulunan bir ZIP arşividir. Burada
 * sıkıştırmasız (store) küçük bir ZIP yazıcı ve basit bir OOXML oluşturucu vardır.
 *
 *   M3D.Docx.build({ title, blocks }) → Uint8Array
 *     blocks: [{ type:'h1'|'h2'|'p'|'kv'|'spacer', text?, items?:[[ad,değer]] }]
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const enc = new TextEncoder();

  // CRC-32 (ZIP)
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return (buf) => {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
  })();

  // Sıkıştırmasız ZIP arşivi (store yöntemi)
  function zip(files) {
    const parts = [];
    const central = [];
    let offset = 0;
    const u16 = (n) => [n & 0xff, (n >>> 8) & 0xff];
    const u32 = (n) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
    for (const [name, text] of files) {
      const nameBuf = enc.encode(name);
      const data = typeof text === 'string' ? enc.encode(text) : text;
      const crc = CRC(data);
      const local = [0x50, 0x4b, 0x03, 0x04, ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBuf.length), ...u16(0)];
      parts.push(Uint8Array.from(local), nameBuf, data);
      central.push([0x50, 0x4b, 0x01, 0x02, ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBuf.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)], nameBuf);
      offset += local.length + nameBuf.length + data.length;
    }
    const centralStart = offset;
    const centralParts = [];
    let centralSize = 0;
    for (const c of central) {
      if (Array.isArray(c)) {
        const a = Uint8Array.from(c);
        centralParts.push(a);
        centralSize += a.length;
      } else {
        centralParts.push(c);
        centralSize += c.length;
      }
    }
    const end = [0x50, 0x4b, 0x05, 0x06, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(centralSize), ...u32(centralStart), ...u16(0)];
    const all = [...parts, ...centralParts, Uint8Array.from(end)];
    const total = all.reduce((n, a) => n + a.length, 0);
    const out = new Uint8Array(total);
    let p = 0;
    for (const a of all) {
      out.set(a, p);
      p += a.length;
    }
    return out;
  }

  const esc = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const run = (text, { b = false, sz = 20, color = '000000' } = {}) =>
    `<w:r><w:rPr>${b ? '<w:b/>' : ''}<w:sz w:val="${sz}"/><w:color w:val="${color}"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
  const para = (runs, { spacing = 60, shd = null } = {}) =>
    `<w:p><w:pPr><w:spacing w:after="${spacing}"/>${shd ? `<w:shd w:val="clear" w:fill="${shd}"/>` : ''}</w:pPr>${runs}</w:p>`;

  function blockXml(bl) {
    if (bl.type === 'h1') return para(run(bl.text, { b: true, sz: 36 }), { spacing: 120 });
    if (bl.type === 'h2') return para(run(bl.text, { b: true, sz: 26, color: '1d4ed8' }), { spacing: 80 });
    if (bl.type === 'p') return para(run(bl.text || '', { sz: 20 }));
    if (bl.type === 'spacer') return para('', { spacing: 120 });
    if (bl.type === 'kv') {
      // İki sütunlu tablo: ad | değer
      const rows = (bl.items || [])
        .map(
          ([k, v]) =>
            `<w:tr><w:tc><w:tcPr><w:tcW w:w="3200" w:type="dxa"/><w:shd w:val="clear" w:fill="f1f4f8"/></w:tcPr>${para(run(k, { b: true, sz: 18 }), { spacing: 20 })}</w:tc><w:tc><w:tcPr><w:tcW w:w="6200" w:type="dxa"/></w:tcPr>${para(run(v, { sz: 18 }), { spacing: 20 })}</w:tc></w:tr>`,
        )
        .join('');
      return `<w:tbl><w:tblPr><w:tblW w:w="9400" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="d8e0ea"/><w:left w:val="single" w:sz="4" w:color="d8e0ea"/><w:bottom w:val="single" w:sz="4" w:color="d8e0ea"/><w:right w:val="single" w:sz="4" w:color="d8e0ea"/><w:insideH w:val="single" w:sz="4" w:color="d8e0ea"/><w:insideV w:val="single" w:sz="4" w:color="d8e0ea"/></w:tblBorders></w:tblPr>${rows}</w:tbl>${para('', { spacing: 40 })}`;
    }
    return '';
  }

  function build({ title = 'Belge', blocks = [] }) {
    const body = (title ? blockXml({ type: 'h1', text: title }) : '') + blocks.map(blockXml).join('');
    const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;
    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
    return zip([
      ['[Content_Types].xml', contentTypes],
      ['_rels/.rels', rels],
      ['word/document.xml', document],
    ]);
  }

  M3D.Docx = { build, zip };
})(typeof window !== 'undefined' ? window : globalThis);
