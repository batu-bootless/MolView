/*
 * Kodlanmış video karelerini dosyaya dizer (arayüz ve tarayıcı gerektirmez).
 *   M3D.VideoMux.mp4({ width, height, fps, chunks, description, color }) → Uint8Array   (H.264; moov başta)
 *   M3D.VideoMux.webm({ width, height, fps, chunks, codec: 'vp9' | 'vp8', color }) → Uint8Array
 *     chunks: [{ data: Uint8Array, key: boolean }] gösterim sırasıyla; her kare 1/fps saniye sürer
 *     description: kodlayıcının verdiği avcC kaydı
 *     color: { primaries, transfer, matrix, fullRange } (kodlayıcının bildirdiği renk uzayı, isteğe bağlı)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  const join = (parts) => {
    const list = parts.filter(Boolean);
    const out = new Uint8Array(list.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of list) { out.set(p, o); o += p.length; }
    return out;
  };
  const uint = (v, n) => { const b = new Uint8Array(n); for (let i = n - 1; i >= 0; i--) { b[i] = v % 256; v = Math.floor(v / 256); } return b; };
  const u8 = (v) => uint(v, 1);
  const u16 = (v) => uint(v, 2);
  const u32 = (v) => uint(v, 4);

  // Renk uzayı kodları (ISO/IEC 23091-2); iki biçimde aynıdır
  const PRIM = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 };
  const TRC = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13 };
  const MAT = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };
  function colorCodes(c) {
    if (!c || !(c.primaries in PRIM) || !(c.transfer in TRC) || !(c.matrix in MAT)) return null;
    return { p: PRIM[c.primaries], t: TRC[c.transfer], m: MAT[c.matrix], full: !!c.fullRange };
  }

  function check({ width, height, fps, chunks }) {
    if (!(width > 0 && height > 0 && fps > 0)) throw new Error('Video boyutu ya da kare hızı geçersiz');
    if (!chunks || !chunks.length || !chunks[0].key) throw new Error('Videoda kare yok');
  }

  /* ---------- MP4 (ISO/IEC 14496-12, -15) ---------- */
  const box = (type, ...parts) => { const b = join(parts); return join([u32(b.length + 8), text(type), b]); };
  const full = (type, ver, flags, ...parts) => box(type, u32(ver * 0x1000000 + flags), ...parts);
  const MATRIX = join([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));

  function mp4(o) {
    check(o);
    if (!o.description || !o.description.length) throw new Error('H.264 başlık kaydı yok');
    const { width, height, chunks } = o;
    const SCALE = 90000;
    const step = Math.max(1, Math.round(SCALE / o.fps));
    const total = step * chunks.length;
    const ms = Math.round((total * 1000) / SCALE);
    const c = colorCodes(o.color);
    const ftyp = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41'));
    const entry = box('avc1', new Uint8Array(6), u16(1), new Uint8Array(16), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), u16(0xffff),
      box('avcC', o.description), c ? box('colr', text('nclx'), u16(c.p), u16(c.t), u16(c.m), u8(c.full ? 0x80 : 0)) : null);
    const keys = chunks.map((k, i) => (k.key ? i + 1 : 0)).filter(Boolean);
    const moov = (offset) => box('moov',
      full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(ms), u32(0x10000), u16(0x100), new Uint8Array(10), MATRIX, new Uint8Array(24), u32(2)),
      box('trak',
        full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(ms), new Uint8Array(8), u16(0), u16(0), u16(0), u16(0), MATRIX, u32(width * 65536), u32(height * 65536)),
        box('mdia',
          full('mdhd', 0, 0, u32(0), u32(0), u32(SCALE), u32(total), u16(0x55c4), u16(0)),
          full('hdlr', 0, 0, u32(0), text('vide'), new Uint8Array(12), text('MolView\0')),
          box('minf', full('vmhd', 0, 1, new Uint8Array(8)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
            box('stbl',
              full('stsd', 0, 0, u32(1), entry),
              full('stts', 0, 0, u32(1), u32(chunks.length), u32(step)),
              full('stss', 0, 0, u32(keys.length), ...keys.map(u32)),
              full('stsc', 0, 0, u32(1), u32(1), u32(chunks.length), u32(1)),
              full('stsz', 0, 0, u32(0), u32(chunks.length), ...chunks.map((k) => u32(k.data.length))),
              full('stco', 0, 0, u32(1), u32(offset)))))));
    const at = ftyp.length + moov(0).length + 8; // tablo boyu konumdan bağımsızdır
    return join([ftyp, moov(at), box('mdat', ...chunks.map((k) => k.data))]);
  }

  /* ---------- WebM (Matroska, RFC 9559) ---------- */
  const id = (hex) => Uint8Array.from(hex.match(/../g), (h) => parseInt(h, 16));
  /** EBML boyu: sığan en kısa biçim (n verilirse tam n bayt). */
  const size = (v, n = 0) => { let k = n || 1; if (!n) while (v >= 2 ** (7 * k) - 1) k++; const b = uint(v, k); b[0] |= 0x80 >> (k - 1); return b; };
  const el = (hex, ...parts) => { const b = join(parts); return join([id(hex), size(b.length), b]); };
  const num = (hex, v, n = 0) => { let k = n || 1; if (!n) while (v >= 256 ** k) k++; return el(hex, uint(v, k)); };
  const float = (hex, v) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return el(hex, b); };

  function webm(o) {
    check(o);
    const { width, height, chunks, fps } = o;
    const time = (i) => Math.round((i * 1000) / fps);
    const c = colorCodes(o.color);
    const head = el('1a45dfa3', num('4286', 1), num('42f7', 1), num('42f2', 4), num('42f3', 8), el('4282', text('webm')), num('4287', 4), num('4285', 2));
    const info = el('1549a966', num('2ad7b1', 1000000), float('4489', (chunks.length * 1000) / fps), el('4d80', text('MolView')), el('5741', text('MolView')));
    const track = el('1654ae6b', el('ae', num('d7', 1), num('73c5', 1), num('9c', 0), num('83', 1), el('86', text(o.codec === 'vp8' ? 'V_VP8' : 'V_VP9')), num('23e383', Math.round(1e9 / fps)),
      el('e0', num('b0', width), num('ba', height), c ? el('55b0', num('55b1', c.m), num('55b9', c.full ? 2 : 1), num('55ba', c.t), num('55bb', c.p)) : null)));
    // Her küme bir ana kareyle başlar (blok zamanı 16 bit olduğundan 30 saniyeyi de geçmez)
    const groups = [];
    chunks.forEach((k, i) => { const g = groups[groups.length - 1]; if (!g || k.key || time(i) - time(g[0]) > 30000) groups.push([i]); else g.push(i); });
    const clusters = groups.map((g) => el('1f43b675', num('e7', time(g[0])), ...g.map((i) => el('a3', size(1), u16(time(i) - time(g[0])), u8(chunks[i].key ? 0x80 : 0), chunks[i].data))));
    // Dizin kümelerden önce durur; konumlar sabit boylu yazıldığı için uzunluğu önceden bellidir
    const cues = (start) => { let at = start; return el('1c53bb6b', ...groups.map((g, n) => { const e = chunks[g[0]].key ? el('bb', num('b3', time(g[0]), 8), el('b7', num('f7', 1), num('f1', at, 8))) : null; at += clusters[n].length; return e; })); };
    const start = info.length + track.length + cues(0).length;
    return join([head, el('18538067', info, track, cues(start), ...clusters)]);
  }

  M3D.VideoMux = { mp4, webm };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.VideoMux;
})(typeof window !== 'undefined' ? window : globalThis);
