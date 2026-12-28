/*
 * Görüntü biçimleri: piksellerden PNG, JPEG, TIFF ve EPS; çözünürlük (nokta/inç) ve gri tonlama.
 *
 *   gray(img)                      → { width, height, data } tek kanallı parlaklık (saydam yerler beyaz zemine)
 *   toBMP(img)                     → Uint8Array (sıkıştırmasız 24 bit)
 *   toTIFF(img, { dpi, gray, alpha }) → Uint8Array (LZW, yatay fark; RGB ya da gri, istenirse saydamlık kanalıyla)
 *   toEPS(img, { dpi, gray, title })  → Promise<Uint8Array> (PostScript 3, Flate + ASCII85)
 *   vectorEPS(cmds, { w, h, width, fontSize, gray, title }) → metin: grafik çizim komutlarından vektör EPS
 *   setPngDpi(bytes, dpi)          → Uint8Array (pHYs öbeği)
 *   setJpegDpi(bytes, dpi)         → Uint8Array (JFIF yoğunluğu)
 *   sizeOf(o)                      → { width, height } istenen boyuttan piksel
 *   encode(canvas, o)              → Promise<{ bytes, ext, name, width, height }>
 *
 * img: { width, height, data } — data: RGBA baytları (ImageData gibi). Yazıcılar saf işlevdir (Node testleri de kullanır).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const MAX_SIDE = 8192;
  const FORMATS = {
    png: { ext: 'png', name: 'PNG görüntüsü', alpha: true },
    tiff: { ext: 'tif', name: 'TIFF görüntüsü', alpha: true },
    eps: { ext: 'eps', name: 'EPS görüntüsü', alpha: false },
    jpeg: { ext: 'jpg', name: 'JPEG görüntüsü', alpha: false },
  };

  /* ---------- pikseller ---------- */
  /** RGBA → RGB; saydam yerler beyaz zemine karıştırılır. */
  function flatten(img) {
    const n = img.width * img.height;
    const s = img.data;
    const out = new Uint8Array(n * 3);
    for (let i = 0, j = 0, k = 0; i < n; i++, j += 4, k += 3) {
      const a = s[j + 3];
      if (a === 255) { out[k] = s[j]; out[k + 1] = s[j + 1]; out[k + 2] = s[j + 2]; continue; }
      const w = 255 - a;
      out[k] = Math.round((s[j] * a + 255 * w) / 255);
      out[k + 1] = Math.round((s[j + 1] * a + 255 * w) / 255);
      out[k + 2] = Math.round((s[j + 2] * a + 255 * w) / 255);
    }
    return out;
  }
  /** Parlaklık (Rec. 709 ağırlıkları, kodlanmış değerler üzerinde). */
  const luma = (r, g, b) => Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  function gray(img) {
    const rgb = flatten(img);
    const out = new Uint8Array(img.width * img.height);
    for (let i = 0, k = 0; i < out.length; i++, k += 3) out[i] = luma(rgb[k], rgb[k + 1], rgb[k + 2]);
    return { width: img.width, height: img.height, data: out };
  }
  /** Gri + saydamlık: zemine karıştırılmadan, piksel başına iki bayt. */
  function grayAlpha(img) {
    const s = img.data;
    const out = new Uint8Array(img.width * img.height * 2);
    for (let k = 0, j = 0; k < out.length; k += 2, j += 4) { out[k] = luma(s[j], s[j + 1], s[j + 2]); out[k + 1] = s[j + 3]; }
    return out;
  }
  const hasAlpha = (img) => { const d = img.data; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) return true; return false; };

  /* ---------- TIFF ---------- */
  /** TIFF biçimindeki LZW (MSB önce, 9–12 bit, kod genişliği bir kod erken artar). */
  function lzw(src) {
    const CLEAR = 256;
    const END = 257;
    const HASH = 1 << 14;
    const keys = new Int32Array(HASH);
    const codes = new Uint16Array(HASH);
    let out = new Uint8Array(Math.max(64, src.length >> 1));
    let o = 0;
    let buf = 0;
    let bits = 0;
    let size = 9;
    let next = 258;
    const put = (code) => {
      buf = (buf << size) | code;
      bits += size;
      while (bits >= 8) {
        if (o === out.length) { const t = new Uint8Array(out.length * 2); t.set(out); out = t; }
        bits -= 8;
        out[o++] = (buf >>> bits) & 255;
      }
      buf &= (1 << bits) - 1;
    };
    const reset = () => { keys.fill(-1); next = 258; size = 9; };
    put(CLEAR);
    reset();
    let prefix = -1;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (prefix < 0) { prefix = c; continue; }
      const key = (prefix << 8) | c;
      let h = (Math.imul(key, 0x9e3779b1) >>> 18) & (HASH - 1);
      while (keys[h] !== -1 && keys[h] !== key) h = (h + 1) & (HASH - 1);
      if (keys[h] === key) { prefix = codes[h]; continue; }
      put(prefix);
      if (next < 4094) {
        keys[h] = key;
        codes[h] = next++;
        if (next === (1 << size) && size < 12) size += 1;
      } else { put(CLEAR); reset(); }
      prefix = c;
    }
    if (prefix >= 0) {
      put(prefix);
      next += 1; // çözücü bu koddan sonra tabloya bir giriş daha ekler
      if (next === (1 << size) && size < 12) size += 1;
    }
    put(END);
    if (bits) {
      if (o === out.length) { const t = new Uint8Array(out.length + 1); t.set(out); out = t; }
      out[o++] = (buf << (8 - bits)) & 255;
    }
    return out.slice(0, o);
  }

  function toTIFF(img, o = {}) {
    const W = img.width;
    const H = img.height;
    const dpi = Math.max(1, Math.round(o.dpi || 300));
    const alpha = !!o.alpha && hasAlpha(img);
    const spp = (o.gray ? 1 : 3) + (alpha ? 1 : 0);
    const px = alpha ? (o.gray ? grayAlpha(img) : img.data) : o.gray ? gray(img).data : flatten(img);
    const row = W * spp;
    const rps = Math.max(1, Math.min(H, Math.floor(262144 / row) || 1)); // şerit başına satır (≈ 256 KB)
    const strips = [];
    for (let y = 0; y < H; y += rps) {
      const n = Math.min(rps, H - y);
      const b = new Uint8Array(n * row);
      for (let r = 0; r < n; r++) { // yatay fark (Predictor 2): düz zeminde ve geçişlerde sıkışma artar
        const s0 = (y + r) * row;
        const d0 = r * row;
        for (let k = 0; k < spp; k++) b[d0 + k] = px[s0 + k];
        for (let k = spp; k < row; k++) b[d0 + k] = (px[s0 + k] - px[s0 + k - spp]) & 255;
      }
      strips.push(lzw(b));
    }
    const soft = new TextEncoder().encode('MolView\0');
    const tags = [
      [256, 4, [W]], [257, 4, [H]], [258, 3, Array(spp).fill(8)], [259, 3, [5]], [262, 3, [o.gray ? 1 : 2]],
      [273, 4, strips.map(() => 0)], [274, 3, [1]], [277, 3, [spp]], [278, 4, [rps]], [279, 4, strips.map((s) => s.length)],
      [282, 5, [[dpi, 1]]], [283, 5, [[dpi, 1]]], [284, 3, [1]], [296, 3, [2]], [305, 2, soft], [317, 3, [2]],
      ...(alpha ? [[338, 3, [2]]] : []), // 2: ilişkisiz saydamlık
    ];
    const size = { 2: 1, 3: 2, 4: 4, 5: 8 };
    const even = (x) => x + (x & 1);
    let at = 8 + 2 + tags.length * 12 + 4;
    const place = tags.map(([, type, v]) => { const n = size[type] * v.length; if (n <= 4) return 0; const p = at; at = even(at + n); return p; });
    const offs = strips.map((s) => { const p = at; at = even(at + s.length); return p; });
    tags.find((t) => t[0] === 273)[2] = offs;
    const out = new Uint8Array(at);
    const dv = new DataView(out.buffer);
    out[0] = 0x49; out[1] = 0x49; // küçük uçlu
    dv.setUint16(2, 42, true);
    dv.setUint32(4, 8, true);
    dv.setUint16(8, tags.length, true);
    const write = (p, type, v) => {
      if (type === 2) out.set(v, p);
      else v.forEach((x, i) => {
        if (type === 3) dv.setUint16(p + 2 * i, x, true);
        else if (type === 4) dv.setUint32(p + 4 * i, x, true);
        else { dv.setUint32(p + 8 * i, x[0], true); dv.setUint32(p + 8 * i + 4, x[1], true); }
      });
    };
    tags.forEach(([id, type, v], i) => {
      const p = 10 + 12 * i;
      dv.setUint16(p, id, true);
      dv.setUint16(p + 2, type, true);
      dv.setUint32(p + 4, v.length, true);
      if (place[i]) { dv.setUint32(p + 8, place[i], true); write(place[i], type, v); } else write(p + 8, type, v);
    });
    strips.forEach((s, i) => out.set(s, offs[i]));
    return out;
  }

  /* ---------- EPS ---------- */
  async function deflate(bytes) {
    const cs = new root.CompressionStream('deflate');
    const done = new root.Response(cs.readable).arrayBuffer();
    const w = cs.writable.getWriter();
    w.write(bytes);
    w.close();
    return new Uint8Array(await done);
  }
  /** ASCII85, satır başına 76 im. */
  function ascii85(src) {
    const out = [];
    let line = '';
    const add = (s) => { line += s; if (line.length >= 76) { out.push(line.slice(0, 76)); line = line.slice(76); } };
    for (let i = 0; i < src.length; i += 4) {
      const n = Math.min(4, src.length - i);
      let v = 0;
      for (let k = 0; k < 4; k++) v = v * 256 + (k < n ? src[i + k] : 0);
      if (n === 4 && v === 0) { add('z'); continue; }
      const c = [0, 0, 0, 0, 0];
      for (let k = 4; k >= 0; k--) { c[k] = 33 + (v % 85); v = Math.floor(v / 85); }
      add(String.fromCharCode(...c.slice(0, n + 1)));
    }
    if (line) out.push(line);
    // Satır başındaki % belge yorumu sayılmasın
    return `${out.map((l) => (l[0] === '%' ? ` ${l}` : l)).join('\n')}\n~>`;
  }
  async function toEPS(img, o = {}) {
    const W = img.width;
    const H = img.height;
    const dpi = Math.max(1, o.dpi || 300);
    const px = o.gray ? gray(img).data : flatten(img);
    const wpt = (W * 72) / dpi;
    const hpt = (H * 72) / dpi;
    const data = ascii85(await deflate(px));
    const title = String(o.title || 'MolView').replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '').slice(0, 80);
    const text = [
      '%!PS-Adobe-3.0 EPSF-3.0',
      `%%BoundingBox: 0 0 ${Math.ceil(wpt)} ${Math.ceil(hpt)}`,
      `%%HiResBoundingBox: 0 0 ${wpt.toFixed(4)} ${hpt.toFixed(4)}`,
      '%%Creator: (MolView)', `%%Title: (${title})`, '%%LanguageLevel: 3', '%%DocumentData: Clean7Bit', '%%Pages: 1', '%%EndComments', '%%Page: 1 1',
      '2 dict begin gsave', `${wpt.toFixed(4)} ${hpt.toFixed(4)} scale`, `/Device${o.gray ? 'Gray' : 'RGB'} setcolorspace`,
      // Yordam önce bütünüyle okunur, veri exec'ten sonra başlar; flushfile kalan ~> imini de tüketir
      '{ /F currentfile /ASCII85Decode filter def',
      `  << /ImageType 1 /Width ${W} /Height ${H} /BitsPerComponent 8`,
      `     /Decode [${o.gray ? '0 1' : '0 1 0 1 0 1'}] /ImageMatrix [${W} 0 0 ${-H} 0 ${H}]`,
      '     /DataSource F /FlateDecode filter >> image F flushfile',
      '} exec',
      data, 'grestore end', 'showpage', '%%Trailer', '%%EOF', '',
    ].join('\n');
    return new TextEncoder().encode(text);
  }

  /* ---------- vektör EPS (grafikler) ---------- */
  const HELV = { ğ: 'gbreve', Ğ: 'Gbreve', ı: 'dotlessi', İ: 'Idotaccent', ş: 'scedilla', Ş: 'Scedilla', ç: 'ccedilla', Ç: 'Ccedilla', ö: 'odieresis', Ö: 'Odieresis', ü: 'udieresis', Ü: 'Udieresis',
    â: 'acircumflex', î: 'icircumflex', û: 'ucircumflex', é: 'eacute', è: 'egrave', á: 'aacute', ä: 'adieresis', ñ: 'ntilde', ß: 'germandbls', Å: 'Aring', å: 'aring', '°': 'degree', '·': 'periodcentered', '−': 'minus',
    '–': 'endash', '—': 'emdash', '…': 'ellipsis', '‡': 'daggerdbl', '†': 'dagger', '×': 'multiply', '±': 'plusminus', '’': 'quoteright', '‘': 'quoteleft', '“': 'quotedblleft', '”': 'quotedblright', '•': 'bullet' };
  const HELV_CODE = Object.fromEntries(Object.keys(HELV).map((c, i) => [c, 128 + i]));
  // Symbol yazı tipinin kendi kodları
  const SYMBOL = { ...Object.fromEntries([...'ΑΒΧΔΕΦΓΗΙ'].map((c, i) => [c, 65 + i])), ...Object.fromEntries([...'ΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ'].map((c, i) => [c, 75 + i])),
    ...Object.fromEntries([...'αβχδεφγηιϕκλμνοπθρστυϖωξψζ'].map((c, i) => [c, 97 + i])), µ: 109, '⟨': 225, '⟩': 241, '′': 162, '≤': 163, '∞': 165, '→': 174, '″': 178, '≥': 179, '∂': 182, '≠': 185, '≈': 187, '√': 214, '∑': 229, '∫': 242 };
  const SUPER = Object.fromEntries([...'⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻'].map((c, i) => [c, '0123456789+−'[i]]));
  const SUBSC = Object.fromEntries([...'₀₁₂₃₄₅₆₇₈₉₊₋ₑₕₐₓₙᵢⱼ'].map((c, i) => [c, '0123456789+−ehaxnij'[i]]));
  /** Metin → yazı tipi parçaları: [yazı tipi, ölçek, yükseklik kayması (em), kodlar]. */
  function textRuns(text, bold) {
    const runs = [];
    const put = (font, k, dy, code) => { const l = runs[runs.length - 1]; if (l && l[0] === font && l[1] === k && l[2] === dy) l[3].push(code); else runs.push([font, k, dy, [code]]); };
    const main = bold ? 'MVb' : 'MVr';
    const one = (c, k, dy) => {
      const n = c.codePointAt(0);
      if (HELV_CODE[c]) return put(main, k, dy, HELV_CODE[c]);
      if (SYMBOL[c]) return put('Symbol', k, dy, SYMBOL[c]);
      if (n >= 32 && n < 127) return put(main, k, dy, n);
      if (n === 0xa0 || n === 0x2009 || n === 0x202f) return put(main, k, dy, 32);
      const plain = [...c.normalize('NFKD')].filter((x) => x >= ' ' && x <= '~');
      if (plain.length) plain.forEach((x) => put(main, k, dy, x.charCodeAt(0))); else put(main, k, dy, 63);
      return undefined;
    };
    for (const c of String(text)) {
      if (SUPER[c]) one(SUPER[c], 0.7, 0.34); else if (SUBSC[c]) one(SUBSC[c], 0.7, -0.16); else one(c, 1, 0);
    }
    return runs;
  }
  const psString = (codes) => `(${codes.map((n) => (n === 40 || n === 41 || n === 92 ? `\\${String.fromCharCode(n)}` : n >= 32 && n < 127 ? String.fromCharCode(n) : `\\${n.toString(8).padStart(3, '0')}`)).join('')})`;
  /** #rgb, #rrggbb, rgb(…) → [0–1, 0–1, 0–1]; tanınmayan renk siyahtır. */
  function rgbOf(c) {
    const t = String(c || '').trim();
    let m = /^#([0-9a-f]{3})$/i.exec(t);
    if (m) return [...m[1]].map((x) => parseInt(x + x, 16) / 255);
    m = /^#([0-9a-f]{6})/i.exec(t);
    if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
    m = /^rgba?\(([^)]+)\)$/i.exec(t);
    if (m) { const v = m[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3).map((x) => (x.endsWith('%') ? parseFloat(x) / 100 : parseFloat(x) / 255)); if (v.length === 3 && v.every(Number.isFinite)) return v; }
    return [0, 0, 0];
  }
  /**
   * cmds: js/plot.js çizim komutları (line, path, poly, dot, clip, unclip, text; piksel, y aşağı).
   * o: { w, h (yerleşim, piksel), width (nokta; 72 = 1 inç), fontSize (piksel), gray, title }
   */
  function vectorEPS(cmds, o) {
    const k = o.width / o.w;
    const n = (v) => String(+(+v).toFixed(2));
    const Y = (y) => o.h - y;
    const col = (c) => { const [r, g, b] = rgbOf(c); if (!o.gray) return `${n(r)} ${n(g)} ${n(b)} C`; const y = n(0.2126 * r + 0.7152 * g + 0.0722 * b); return `${y} ${y} ${y} C`; };
    const pen = (c) => `${col(c.stroke || c.c)} ${n(c.w || 1)} W [${(c.dash || []).map(n).join(' ')}] 0 setdash`;
    const path = (pts) => pts.map(([x, y], i) => `${n(x)} ${n(Y(y))} ${i ? 'L' : 'M'}`).join('\n');
    const out = [];
    for (const c of cmds) {
      if (c.t === 'line') out.push(`${pen(c)} ${n(c.x1)} ${n(Y(c.y1))} M ${n(c.x2)} ${n(Y(c.y2))} L stroke`);
      else if (c.t === 'path' && c.pts.length) out.push(pen(c), path(c.pts), 'stroke');
      else if (c.t === 'poly' && c.pts.length) out.push(`${path(c.pts)} closepath`, c.fill && c.fill !== 'none' ? `gsave ${col(c.fill)} fill grestore` : '', c.stroke ? `${pen(c)} stroke` : 'newpath');
      else if (c.t === 'dot') out.push(`${n(c.x)} ${n(Y(c.y))} ${n(c.r)} 0 360 arc closepath ${c.fill && c.fill !== 'none' ? `gsave ${col(c.fill)} fill grestore ` : ''}${pen({ ...c, w: c.w || 1.5 })} stroke`);
      else if (c.t === 'clip') out.push(`gsave ${n(c.x)} ${n(Y(c.y + c.h))} ${n(c.w)} ${n(c.h)} rectclip`);
      else if (c.t === 'unclip') out.push('grestore');
      else if (c.t === 'text' && c.s != null && String(c.s) !== '') {
        const f = o.fontSize * (c.k || 1);
        const dy = c.b === 'top' ? -0.74 : c.b === 'bottom' ? 0.2 : -0.35;
        const runs = textRuns(c.s, c.bold).map(([font, s, d, codes]) => `[/${font} ${n(s * f)} ${n(d * f)} ${psString(codes)}]`).join(' ');
        out.push(`gsave ${col(c.c)} ${n(c.x)} ${n(Y(c.y))} translate ${c.rot ? `${n(-c.rot)} rotate ` : ''}[${runs}] dup TW ${c.a === 'end' ? -1 : c.a === 'middle' ? -0.5 : 0} mul ${n(dy * f)} M TD grestore`);
      }
    }
    const wpt = o.width;
    const hpt = o.h * k;
    const title = String(o.title || 'MolView').normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '').slice(0, 80);
    return [
      '%!PS-Adobe-3.0 EPSF-3.0', `%%BoundingBox: 0 0 ${Math.ceil(wpt)} ${Math.ceil(hpt)}`, `%%HiResBoundingBox: 0 0 ${wpt.toFixed(4)} ${hpt.toFixed(4)}`,
      '%%Creator: (MolView)', `%%Title: (${title})`, '%%LanguageLevel: 2', '%%DocumentData: Clean7Bit', '%%DocumentNeededResources: font Helvetica Helvetica-Bold Symbol', '%%Pages: 1', '%%EndComments',
      '%%Page: 1 1', '30 dict begin gsave',
      '/M /moveto load def /L /lineto load def /W /setlinewidth load def /C /setrgbcolor load def',
      '/E ISOLatin1Encoding 256 array copy def E 45 /hyphen put E 39 /quotesingle put', // ISO Latin 1 dizisinde 45, eksi imidir
      `E 128 [${Object.values(HELV).map((x) => `/${x}`).join(' ')}] putinterval`,
      '/F { findfont dup length dict begin { 1 index /FID ne { def } { pop pop } ifelse } forall /Encoding E def currentdict end definefont pop } def',
      '/MVr /Helvetica F /MVb /Helvetica-Bold F',
      '/R { aload pop 4 2 roll selectfont } def', // [yazı tipi boy kayma (metin)] → kayma (metin)
      '/TW { 0 exch { R stringwidth pop exch pop add } forall } def',
      '/TD { { R exch dup 0 exch rmoveto exch show neg 0 exch rmoveto } forall } def',
      `${k.toFixed(6)} dup scale 1 setlinejoin`, `1 1 1 C 0 0 ${n(o.w)} ${n(o.h)} rectfill`,
      ...out.filter(Boolean), 'grestore end', 'showpage', '%%Trailer', '%%EOF', '',
    ].join('\n');
  }

  /* ---------- PNG ve JPEG çözünürlüğü ---------- */
  let crcTable = null;
  function crc32(b) {
    if (!crcTable) crcTable = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  /** pHYs öbeğini IHDR'den hemen sonraya koyar (varsa yenisiyle değiştirir). */
  function setPngDpi(png, dpi) {
    const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
    const chunk = new Uint8Array(21);
    const c = new DataView(chunk.buffer);
    const ppm = Math.round(dpi / 0.0254);
    c.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4);
    c.setUint32(8, ppm);
    c.setUint32(12, ppm);
    chunk[16] = 1;
    c.setUint32(17, crc32(chunk.subarray(4, 17)));
    const parts = [png.subarray(0, 33), chunk];
    let p = 33;
    while (p + 12 <= png.length) {
      const n = dv.getUint32(p) + 12;
      if (String.fromCharCode(...png.subarray(p + 4, p + 8)) !== 'pHYs') parts.push(png.subarray(p, p + n));
      p += n;
    }
    const out = new Uint8Array(parts.reduce((s, x) => s + x.length, 0));
    let q = 0;
    for (const x of parts) { out.set(x, q); q += x.length; }
    return out;
  }
  function setJpegDpi(jpg, dpi) {
    const out = Uint8Array.from(jpg);
    if (out[2] === 0xff && out[3] === 0xe0 && String.fromCharCode(...out.subarray(6, 10)) === 'JFIF') {
      const d = Math.min(65535, Math.max(1, Math.round(dpi)));
      out[13] = 1; // birim: inç
      out[14] = d >> 8; out[15] = d & 255; out[16] = d >> 8; out[17] = d & 255;
    }
    return out;
  }

  /* ---------- BMP ---------- */
  /** Sıkıştırmasız 24 bit BMP (Windows v3): satırlar alttan üste, 4 bayta hizalı. */
  function toBMP(img) {
    const { width: w, height: h } = img;
    const rgb = flatten(img);
    const row = (w * 3 + 3) & ~3;
    const size = 54 + row * h;
    const out = new Uint8Array(size);
    const v = new DataView(out.buffer);
    out[0] = 0x42; out[1] = 0x4d;
    v.setUint32(2, size, true);
    v.setUint32(10, 54, true);
    v.setUint32(14, 40, true);
    v.setInt32(18, w, true);
    v.setInt32(22, h, true);
    v.setUint16(26, 1, true);
    v.setUint16(28, 24, true);
    v.setUint32(34, row * h, true);
    v.setInt32(38, 2835, true); // 72 nokta/inç
    v.setInt32(42, 2835, true);
    for (let y = 0; y < h; y++) {
      let p = 54 + (h - 1 - y) * row;
      for (let x = 0; x < w; x++) { const k = (y * w + x) * 3; out[p++] = rgb[k + 2]; out[p++] = rgb[k + 1]; out[p++] = rgb[k]; }
    }
    return out;
  }

  /* ---------- boyut ve kodlama ---------- */
  /**
   * İstenen genişlikten piksel boyutu. o: { width, unit: 'px' | 'cm' | 'in', dpi, aspect (en/boy) }
   * Uzun kenar MAX_SIDE'ı aşamaz (limited: true).
   */
  function sizeOf(o) {
    const w0 = o.unit === 'cm' ? (o.width / 2.54) * o.dpi : o.unit === 'in' ? o.width * o.dpi : o.width;
    if (!(w0 >= 16) || !(o.aspect > 0)) return null;
    const k = Math.min(1, MAX_SIDE / Math.max(w0, w0 / o.aspect));
    return { width: Math.max(1, Math.round(w0 * k)), height: Math.max(1, Math.round((w0 * k) / o.aspect)), limited: k < 1 };
  }

  const blobOf = (canvas, type, q) => new Promise((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error('görüntü oluşturulamadı'))), type, q));

  /**
   * Tuvalden dosya. o: { format: 'png'|'jpeg'|'tiff'|'eps', dpi, gray, transparent, width?, height?, title }
   * width/height verilirse görüntü o boyuta getirilir; saydamlığı taşımayan biçimlerde zemin beyazdır.
   */
  async function encode(canvas, o = {}) {
    const f = FORMATS[o.format] || FORMATS.png;
    const doc = canvas.ownerDocument || root.document;
    const W = o.width || canvas.width;
    const H = o.height || canvas.height;
    const keep = f.alpha && !!o.transparent;
    const c = doc.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!keep) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); }
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, 0, 0, W, H);
    const dpi = o.dpi || 300;
    const base = { ext: f.ext, name: f.name, width: W, height: H };
    if (o.gray && (f === FORMATS.png || f === FORMATS.jpeg)) {
      const im = g.getImageData(0, 0, W, H);
      const d = im.data;
      for (let j = 0; j < d.length; j += 4) d[j] = d[j + 1] = d[j + 2] = luma(d[j], d[j + 1], d[j + 2]);
      g.putImageData(im, 0, 0);
    }
    if (f === FORMATS.png || f === FORMATS.jpeg) {
      const b = new Uint8Array(await (await blobOf(c, f === FORMATS.png ? 'image/png' : 'image/jpeg', 0.95)).arrayBuffer());
      return { ...base, bytes: f === FORMATS.png ? setPngDpi(b, dpi) : setJpegDpi(b, dpi) };
    }
    const im = g.getImageData(0, 0, W, H);
    return { ...base, bytes: f === FORMATS.tiff ? toTIFF(im, { dpi, gray: o.gray, alpha: keep }) : await toEPS(im, { dpi, gray: o.gray, title: o.title }) };
  }

  M3D.ImageIO = { FORMATS, MAX_SIDE, flatten, gray, lzw, toTIFF, toBMP, toEPS, vectorEPS, textRuns, rgbOf, ascii85, setPngDpi, setJpegDpi, sizeOf, encode };
})(typeof window !== 'undefined' ? window : globalThis);
