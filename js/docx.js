/*
 * Bağımsız Word (.docx) üreticisi: üçüncü taraf kütüphane kullanmaz. Bir .docx dosyası, içinde
 * [Content_Types].xml, _rels/.rels ve word/document.xml bulunan bir ZIP arşividir. Burada
 * sıkıştırmasız (store) küçük bir ZIP yazıcı ve basit bir OOXML oluşturucu vardır.
 *
 *   M3D.Docx.build({ title, blocks }) → Uint8Array
 *     blocks: [{ type:'h1'|'h2'|'p'|'kv'|'spacer', text?, items?:[[ad,değer]] }]
 *
 *   M3D.Docx.buildRich({ blocks, footer?, lang?, page?, props? }) → Uint8Array   (rapor editörü)
 *     page:   { orient:'portrait'|'landscape', margin:'narrow'|'normal'|'wide' }
 *     props:  { title, subject, author, keywords, description, revision, status }  (docProps/core.xml)
 *     blocks: { type:'h1'|'h2'|'h3'|'p'|'caption'|'quote', runs, align?, ind? (twip), line? (1, 1.15, 1.5…) }
 *             { type:'pagebreak' }
 *             { type:'li', runs, ordered, level, list }            (list: aynı listenin kimliği)
 *             { type:'table', rows:[{ cells:[{ paras:[{runs, align?}], header?, span?, width?, fill? }], height? }], borders?, shade? }
 *             { type:'hr' }
 *     runs:   { text, b?, i?, u?, s?, sub?, sup?, code?, font?, sz? (yarım punto), color?, hl? (RRGGBB) } | { br:true } | { img:{ bytes, ext:'png'|'jpeg', w, h } }  (w,h: piksel)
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
    `<w:r><w:rPr>${b ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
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


  /* ---------- Zengin belge (rapor editörü) ---------- */
  const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const EMU_PX = 9525; // 96 dpi
  const ALIGN = { left: 'left', center: 'center', right: 'right', justify: 'both' };
  const xmlText = (s) => esc(String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''));
  // Sayfa yapısı: A4, yönlendirme ve kenar boşluğu (twip). Dar 12,7 mm · Normal 20 mm · Geniş 25,4 mm
  const MARGINS = { narrow: 720, normal: 1134, wide: 1440 };
  function pageSetup(page) {
    const p = page && typeof page === 'object' ? page : {};
    const land = p.orient === 'landscape';
    const m = MARGINS[p.margin] || MARGINS.normal;
    const w = land ? 16838 : 11906;
    const h = land ? 11906 : 16838;
    return { land, w, h, m, contentW: w - 2 * m };
  }
  const FONT_OK = /^[A-Za-z0-9 \-]{1,40}$/;
  const HEX = /^[0-9A-Fa-f]{6}$/;

  function buildRich({ blocks = [], footer = '', lang = 'tr', page = null, props = null } = {}) {
    const media = []; // { name, bytes, rid }
    const lists = new Map(); // liste kimliği → numId
    let docPr = 0;
    const PG = pageSetup(page);
    const CONTENT_W = PG.contentW;
    const MAX_IMG_PX = Math.floor((CONTENT_W / 1440) * 96); // satır genişliği (piksel)

    function imgRun(img) {
      if (!img || !img.bytes || !img.bytes.length) return '';
      const ext = img.ext === 'jpeg' || img.ext === 'jpg' ? 'jpeg' : 'png';
      const n = media.length + 1;
      const rid = `rIdImg${n}`;
      media.push({ name: `image${n}.${ext}`, bytes: img.bytes, rid });
      let w = Math.max(1, Math.round(img.w || 100));
      let h = Math.max(1, Math.round(img.h || 100));
      const max = img.maxW || MAX_IMG_PX;
      if (w > max) { h = Math.round((h * max) / w); w = max; }
      const cx = w * EMU_PX;
      const cy = h * EMU_PX;
      docPr += 1;
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${docPr}" name="Resim ${docPr}"/>` +
        '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
        `<pic:nvPicPr><pic:cNvPr id="${docPr}" name="image${n}.${ext}"/><pic:cNvPicPr/></pic:nvPicPr>` +
        `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
        `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
        '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
    }

    function richRun(r, base = {}) {
      if (!r) return '';
      if (r.br) return '<w:r><w:br/></w:r>';
      if (r.img) return imgRun({ ...r.img, maxW: base.maxImg });
      const f = { ...base, ...r };
      const face = f.code ? 'Consolas' : (f.font && FONT_OK.test(f.font) ? f.font : '');
      const sz = Number.isFinite(f.sz) ? Math.max(8, Math.min(192, Math.round(f.sz))) : 0;
      const pr = [
        face ? `<w:rFonts w:ascii="${face}" w:hAnsi="${face}" w:cs="${face}"/>` : '',
        f.b ? '<w:b/>' : '', f.i ? '<w:i/>' : '', f.s ? '<w:strike/>' : '',
        f.color && HEX.test(f.color) ? `<w:color w:val="${f.color}"/>` : '',
        sz ? `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>` : '',
        f.u ? '<w:u w:val="single"/>' : '',
        f.hl && HEX.test(f.hl) ? `<w:shd w:val="clear" w:color="auto" w:fill="${f.hl}"/>` : '',
        f.sub ? '<w:vertAlign w:val="subscript"/>' : f.sup ? '<w:vertAlign w:val="superscript"/>' : '',
      ].join('');
      return `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlText(r.text)}</w:t></w:r>`;
    }
    const runsXml = (runs, base) => (runs || []).map((r) => richRun(r, base)).join('');

    function pXml(runs, { style = '', align = '', numPr = '', after = null, border = false, keepNext = false, ind = 0, line = 0 } = {}, base) {
      const lineV = Number.isFinite(line) && line > 0 ? Math.max(120, Math.min(960, Math.round(line * 240))) : 0;
      const sp = after != null || lineV
        ? `<w:spacing${after != null ? ` w:before="0" w:after="${after}"` : ''}${lineV ? ` w:line="${lineV}" w:lineRule="auto"` : ''}/>`
        : '';
      const indV = Number.isFinite(ind) && ind > 0 ? Math.min(CONTENT_W - 600, Math.round(ind)) : 0;
      const pr = [
        style ? `<w:pStyle w:val="${style}"/>` : '',
        keepNext ? '<w:keepNext/>' : '',
        numPr,
        border ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="C9D3E0"/></w:pBdr>' : '',
        sp,
        indV ? `<w:ind w:left="${indV}"/>` : '',
        ALIGN[align] ? `<w:jc w:val="${ALIGN[align]}"/>` : '',
      ].join('');
      return `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${runsXml(runs, base)}</w:p>`;
    }

    function numId(list, ordered) {
      const key = `${ordered ? 'o' : 'u'}:${list}`;
      if (!lists.has(key)) lists.set(key, { id: lists.size + 1, ordered });
      return lists.get(key).id;
    }

    function tableXml(bl) {
      const rows = (bl.rows || []).filter((r) => r && r.cells && r.cells.length);
      if (!rows.length) return '';
      const cols = Math.max(...rows.map((r) => r.cells.reduce((n, c) => n + Math.max(1, c.span || 1), 0)));
      // Sütun genişlikleri: ilk tam satırdaki göreli genişliklerden, yoksa eşit
      let widths = new Array(cols).fill(CONTENT_W / cols);
      const model = rows.find((r) => r.cells.length === cols && r.cells.every((c) => c.width > 0));
      if (model) {
        const sum = model.cells.reduce((n, c) => n + c.width, 0);
        widths = model.cells.map((c) => (CONTENT_W * c.width) / sum);
      }
      widths = widths.map((w) => Math.max(300, Math.round(w)));
      const border = bl.borders === false
        ? '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
        : '<w:tblBorders><w:top w:val="single" w:sz="4" w:color="C9D3E0"/><w:left w:val="single" w:sz="4" w:color="C9D3E0"/><w:bottom w:val="single" w:sz="4" w:color="C9D3E0"/><w:right w:val="single" w:sz="4" w:color="C9D3E0"/><w:insideH w:val="single" w:sz="4" w:color="C9D3E0"/><w:insideV w:val="single" w:sz="4" w:color="C9D3E0"/></w:tblBorders>';
      const grid = `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
      const body = rows.map((r) => {
        let col = 0;
        const cells = r.cells.map((c) => {
          const span = Math.max(1, Math.min(cols - col, c.span || 1));
          const w = widths.slice(col, col + span).reduce((n, x) => n + x, 0);
          col += span;
          const fill = c.fill && HEX.test(c.fill) ? c.fill : (c.header && bl.shade !== false ? 'EEF2F7' : '');
          const shade = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '';
          const paras = (c.paras && c.paras.length ? c.paras : [{ runs: [] }])
            .map((p) => pXml(p.runs, { align: p.align, after: 20, style: p.style || '', line: p.line }, { b: !!c.header, maxImg: Math.floor((w / 1440) * 96) - 8 }))
            .join('');
          return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${shade}<w:vAlign w:val="${bl.borders === false ? 'center' : 'top'}"/></w:tcPr>${paras}</w:tc>`;
        });
        // Eksik hücreler (düzensiz tablo) boş hücreyle tamamlanır
        while (col < cols) { cells.push(`<w:tc><w:tcPr><w:tcW w:w="${widths[col]}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`); col++; }
        const trPr = `<w:trPr><w:cantSplit/>${r.height ? `<w:trHeight w:val="${Math.round(r.height)}"/>` : ''}${r.header ? '<w:tblHeader/>' : ''}</w:trPr>`;
        return `<w:tr>${trPr}${cells.join('')}</w:tr>`;
      }).join('');
      return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((n, x) => n + x, 0)}" w:type="dxa"/>${border}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>${grid}${body}</w:tbl>${pXml([], { after: 60 })}`;
    }

    function blockRich(bl) {
      if (!bl) return '';
      const o = { align: bl.align, ind: bl.ind, line: bl.line };
      switch (bl.type) {
        case 'h1': return pXml(bl.runs, { ...o, style: 'Heading1', keepNext: true });
        case 'h2': return pXml(bl.runs, { ...o, style: 'Heading2', keepNext: true });
        case 'h3': return pXml(bl.runs, { ...o, style: 'Heading3', keepNext: true });
        case 'caption': return pXml(bl.runs, { ...o, style: 'Caption', align: bl.align || 'center' });
        case 'quote': return pXml(bl.runs, { ...o, style: 'Quote' });
        case 'li': {
          const lvl = Math.max(0, Math.min(3, bl.level || 0));
          const numPr = `<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${numId(bl.list || 0, !!bl.ordered)}"/></w:numPr>`;
          return pXml(bl.runs, { style: 'ListParagraph', numPr, after: 40, align: bl.align, line: bl.line });
        }
        case 'table': return tableXml(bl);
        case 'hr': return pXml([], { border: true, after: 120 });
        case 'pagebreak': return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
        case 'p':
        default: return pXml(bl.runs, { ...o, style: bl.style || '' });
      }
    }

    const body = blocks.map(blockRich).join('') || '<w:p/>';
    const pageWord = lang === 'en' ? 'Page' : 'Sayfa';
    const fld = (code) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
    const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr ${W_NS}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:tabs><w:tab w:val="right" w:pos="${CONTENT_W}"/></w:tabs></w:pPr><w:r><w:t xml:space="preserve">${xmlText(footer)}</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t xml:space="preserve">${pageWord} </w:t></w:r>${fld('PAGE')}<w:r><w:t xml:space="preserve"> / </w:t></w:r>${fld('NUMPAGES')}</w:p></w:ftr>`;

    const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${W_NS}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="${PG.w}" w:h="${PG.h}"${PG.land ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${PG.m}" w:right="${PG.m}" w:bottom="${PG.m}" w:left="${PG.m}" w:header="567" w:footer="${Math.min(567, Math.round(PG.m / 2))}" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    // Belge özellikleri (Dosya › Bilgi): başlık, konu, yazar, anahtar sözcükler, açıklama, durum
    const P = props && typeof props === 'object' ? props : {};
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
      `<dc:title>${xmlText(String(P.title || '').slice(0, 250))}</dc:title><dc:subject>${xmlText(String(P.subject || '').slice(0, 250))}</dc:subject>` +
      `<dc:creator>${xmlText(String(P.author || '').slice(0, 120))}</dc:creator><cp:keywords>${xmlText(String(P.keywords || '').slice(0, 250))}</cp:keywords>` +
      `<dc:description>${xmlText(String(P.description || '').slice(0, 1000))}</dc:description><cp:lastModifiedBy>${xmlText(String(P.author || '').slice(0, 120))}</cp:lastModifiedBy>` +
      `${P.revision ? `<cp:revision>${xmlText(String(P.revision).slice(0, 20))}</cp:revision>` : ''}${P.status ? `<cp:contentStatus>${xmlText(String(P.status).slice(0, 60))}</cp:contentStatus>` : ''}` +
      `<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;

    const font = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/>';
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr>${font}<w:color w:val="16202F"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="${lang === 'en' ? 'en-GB' : 'tr-TR'}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="16202F"/><w:sz w:val="34"/><w:szCs w:val="34"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="2" w:color="D8E0EA"/></w:pBdr><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="1E3A5F"/><w:sz w:val="25"/><w:szCs w:val="25"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:color w:val="334155"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="160"/></w:pPr><w:rPr><w:i/><w:color w:val="5B687D"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="C9D3E0"/></w:pBdr><w:ind w:left="284"/></w:pPr><w:rPr><w:i/><w:color w:val="334155"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:left="720"/><w:contextualSpacing/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="7A8698"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;

    const lvls = (ordered) => [0, 1, 2, 3].map((l) => {
      const fmt = ordered ? ['decimal', 'lowerLetter', 'lowerRoman', 'decimal'][l] : 'bullet';
      const txt = ordered ? `%${l + 1}.` : ['•', '◦', '▪', '•'][l];
      return `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${txt}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + l * 360}" w:hanging="360"/></w:pPr>${ordered ? '' : '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/></w:rPr>'}</w:lvl>`;
    }).join('');
    const nums = [...lists.values()].map((l) => `<w:num w:numId="${l.id}"><w:abstractNumId w:val="${l.ordered ? 1 : 0}"/>${l.ordered ? '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>' : ''}</w:num>`).join('');
    const numbering = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(false)}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(true)}</w:abstractNum>${nums}</w:numbering>`;

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
    const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>${media.map((m) => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('')}</Relationships>`;
    return zip([
      ['[Content_Types].xml', contentTypes],
      ['_rels/.rels', rels],
      ['word/document.xml', document],
      ['word/_rels/document.xml.rels', docRels],
      ['word/styles.xml', styles],
      ['word/numbering.xml', numbering],
      ['word/footer1.xml', footerXml],
      ['docProps/core.xml', coreXml],
      ...media.map((m) => [`word/media/${m.name}`, m.bytes]),
    ]);
  }

  M3D.Docx = { build, buildRich, zip };
})(typeof window !== 'undefined' ? window : globalThis);
