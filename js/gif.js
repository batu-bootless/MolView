/*
 * Hareketli GIF kodlayıcı (GIF89a, LZW) ve tuvalden WebM kaydı.
 *
 *   M3D.GIF.encode(frames, {loop, maxColors, background}) → Uint8Array
 *     frames: [{data: RGBA (Uint8ClampedArray), width, height, delay: ms}]
 *     Bütün kareler için ortak bir renk tablosu (en çok 256 renk) medyan kesimle seçilir; kareler 256
 *     ya da daha az farklı renk içeriyorsa tablo bu renklerin kendisidir (kayıpsız).
 *   M3D.GIF.recordVideo(canvas, {type: 'webm'|'mp4', fps, frames, draw}) → Promise<Blob> (yalnız tarayıcıda)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  // ---- Renk tablosu ----
  function composite(frame, bg) {
    const d = frame.data;
    const n = frame.width * frame.height;
    const rgb = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = d[i * 4 + 3] / 255;
      rgb[i * 3] = Math.round(d[i * 4] * a + bg[0] * (1 - a));
      rgb[i * 3 + 1] = Math.round(d[i * 4 + 1] * a + bg[1] * (1 - a));
      rgb[i * 3 + 2] = Math.round(d[i * 4 + 2] * a + bg[2] * (1 - a));
    }
    return rgb;
  }

  /** Medyan kesim: örnek piksellerden en çok maxColors renk. */
  function medianCut(samples, maxColors) {
    // samples: Uint32Array (0xRRGGBB)
    const boxes = [{ px: samples, lo: 0, hi: samples.length }];
    const work = Uint32Array.from(samples);
    boxes[0].px = work;
    const range = (b) => {
      let rmin = 255; let rmax = 0; let gmin = 255; let gmax = 0; let bmin = 255; let bmax = 0;
      for (let i = b.lo; i < b.hi; i++) {
        const c = work[i];
        const r = c >>> 16; const g = (c >>> 8) & 255; const bl = c & 255;
        if (r < rmin) rmin = r; if (r > rmax) rmax = r;
        if (g < gmin) gmin = g; if (g > gmax) gmax = g;
        if (bl < bmin) bmin = bl; if (bl > bmax) bmax = bl;
      }
      const dr = rmax - rmin; const dg = gmax - gmin; const db = bmax - bmin;
      b.axis = dr >= dg && dr >= db ? 16 : dg >= db ? 8 : 0;
      b.span = Math.max(dr, dg, db);
    };
    range(boxes[0]);
    while (boxes.length < maxColors) {
      let bi = -1;
      let best = 0;
      boxes.forEach((b, i) => {
        const score = b.span * (b.hi - b.lo);
        if (b.hi - b.lo > 1 && b.span > 0 && score > best) {
          best = score;
          bi = i;
        }
      });
      if (bi < 0) break;
      const b = boxes[bi];
      const sh = b.axis;
      const sub = work.subarray(b.lo, b.hi);
      sub.sort((p, q) => ((p >>> sh) & 255) - ((q >>> sh) & 255));
      const mid = b.lo + ((b.hi - b.lo) >> 1);
      const b2 = { lo: mid, hi: b.hi };
      b.hi = mid;
      range(b);
      range(b2);
      boxes.push(b2);
    }
    return boxes.map((b) => {
      let r = 0; let g = 0; let bl = 0;
      for (let i = b.lo; i < b.hi; i++) {
        const c = work[i];
        r += c >>> 16; g += (c >>> 8) & 255; bl += c & 255;
      }
      const n = Math.max(1, b.hi - b.lo);
      return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
    });
  }

  function buildPalette(rgbFrames, maxColors) {
    const uniq = new Map();
    let exact = true;
    for (const rgb of rgbFrames) {
      for (let i = 0; i < rgb.length; i += 3) {
        const c = (rgb[i] << 16) | (rgb[i + 1] << 8) | rgb[i + 2];
        if (!uniq.has(c)) {
          if (uniq.size >= maxColors) {
            exact = false;
            break;
          }
          uniq.set(c, uniq.size);
        }
      }
      if (!exact) break;
    }
    if (exact) {
      const pal = Array.from(uniq.keys(), (c) => [c >>> 16, (c >>> 8) & 255, c & 255]);
      return { palette: pal, exact: uniq };
    }
    // Örnekleme: en çok ~200 000 piksel
    let total = 0;
    for (const rgb of rgbFrames) total += rgb.length / 3;
    const step = Math.max(1, Math.floor(total / 200000));
    const samples = [];
    let k = 0;
    for (const rgb of rgbFrames) {
      for (let i = 0; i < rgb.length; i += 3, k++) {
        if (k % step === 0) samples.push((rgb[i] << 16) | (rgb[i + 1] << 8) | rgb[i + 2]);
      }
    }
    return { palette: medianCut(Uint32Array.from(samples), maxColors), exact: null };
  }

  function makeMapper(palette, exact) {
    if (exact) return (r, g, b) => exact.get((r << 16) | (g << 8) | b);
    const cache = new Int16Array(1 << 18).fill(-1);
    return (r, g, b) => {
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      let v = cache[key];
      if (v >= 0) return v;
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < palette.length; i++) {
        const p = palette[i];
        const dr = p[0] - r; const dg = p[1] - g; const db = p[2] - b;
        const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      cache[key] = best;
      v = best;
      return v;
    };
  }

  // ---- Bayt yazıcı ----
  class Bytes {
    constructor() {
      this.buf = new Uint8Array(1 << 16);
      this.n = 0;
    }
    grow(k) {
      if (this.n + k <= this.buf.length) return;
      let cap = this.buf.length * 2;
      while (cap < this.n + k) cap *= 2;
      const b = new Uint8Array(cap);
      b.set(this.buf.subarray(0, this.n));
      this.buf = b;
    }
    byte(v) { this.grow(1); this.buf[this.n++] = v & 255; }
    u16(v) { this.byte(v); this.byte(v >> 8); }
    str(s) { for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); }
    bytes(a) { this.grow(a.length); this.buf.set(a, this.n); this.n += a.length; }
    out() { return this.buf.slice(0, this.n); }
  }

  /** GIF LZW sıkıştırma; dönüş alt bloklara bölünmemiş bayt dizisi. */
  function lzwEncode(indices, minCodeSize) {
    const clear = 1 << minCodeSize;
    const eoi = clear + 1;
    const out = new Bytes();
    let cur = 0;
    let bits = 0;
    let codeSize = minCodeSize + 1;
    let next = eoi + 1;
    let dict = new Map();
    const emit = (code) => {
      cur |= code << bits;
      bits += codeSize;
      while (bits >= 8) {
        out.byte(cur & 255);
        cur >>>= 8;
        bits -= 8;
      }
    };
    emit(clear);
    if (!indices.length) {
      emit(eoi);
      if (bits > 0) out.byte(cur & 255);
      return out.out();
    }
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = prefix * 256 + k;
      const hit = dict.get(key);
      if (hit !== undefined) {
        prefix = hit;
        continue;
      }
      emit(prefix);
      dict.set(key, next++);
      if (next - 1 === 1 << codeSize && codeSize < 12) codeSize++;
      if (next === 4096) {
        emit(clear);
        dict = new Map();
        codeSize = minCodeSize + 1;
        next = eoi + 1;
      }
      prefix = k;
    }
    emit(prefix);
    // Çözücü son kodu okuyunca bir giriş daha ekler; kod boyu orada artıyorsa EOI de geniş yazılmalı
    if (next === 1 << codeSize && codeSize < 12) codeSize++;
    emit(eoi);
    if (bits > 0) out.byte(cur & 255);
    return out.out();
  }

  function subBlocks(w, data) {
    for (let i = 0; i < data.length; i += 255) {
      const len = Math.min(255, data.length - i);
      w.byte(len);
      w.bytes(data.subarray(i, i + len));
    }
    w.byte(0);
  }

  function encode(frames, opts = {}) {
    if (!frames || !frames.length) throw new Error('GIF: kare yok');
    const width = frames[0].width;
    const height = frames[0].height;
    if (!(width > 0 && height > 0 && width < 65536 && height < 65536)) throw new Error('GIF: geçersiz boyut');
    for (const f of frames) {
      if (f.width !== width || f.height !== height) throw new Error('GIF: kareler aynı boyutta olmalı');
      if (!f.data || f.data.length < width * height * 4) throw new Error('GIF: kare verisi eksik');
    }
    const bg = opts.background || [255, 255, 255];
    const maxColors = Math.max(2, Math.min(256, opts.maxColors || 256));
    const rgbFrames = frames.map((f) => composite(f, bg));
    const { palette, exact } = buildPalette(rgbFrames, maxColors);
    const map = makeMapper(palette, exact);
    let tbits = 1;
    while (1 << tbits < palette.length) tbits++;
    const tsize = 1 << tbits;
    const w = new Bytes();
    w.str('GIF89a');
    w.u16(width);
    w.u16(height);
    w.byte(0x80 | (7 << 4) | (tbits - 1));
    w.byte(0);
    w.byte(0);
    for (let i = 0; i < tsize; i++) {
      const p = palette[i] || [0, 0, 0];
      w.byte(p[0]);
      w.byte(p[1]);
      w.byte(p[2]);
    }
    if (opts.loop !== false && (frames.length > 1 || opts.loop != null)) { // false: bir kez oynar
      w.byte(0x21); w.byte(0xff); w.byte(11);
      w.str('NETSCAPE2.0');
      w.byte(3); w.byte(1);
      w.u16(opts.loop == null ? 0 : opts.loop); // 0 = sonsuz
      w.byte(0);
    }
    const minCode = Math.max(2, tbits);
    for (let fi = 0; fi < frames.length; fi++) {
      const rgb = rgbFrames[fi];
      const n = width * height;
      const idx = new Uint8Array(n);
      for (let i = 0; i < n; i++) idx[i] = map(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
      const delay = Math.max(0, Math.round((frames[fi].delay == null ? 100 : frames[fi].delay) / 10));
      w.byte(0x21); w.byte(0xf9); w.byte(4);
      w.byte(1 << 2); // atma yöntemi: yerinde bırak
      w.u16(delay);
      w.byte(0);
      w.byte(0);
      w.byte(0x2c);
      w.u16(0); w.u16(0); w.u16(width); w.u16(height);
      w.byte(0);
      w.byte(minCode);
      subBlocks(w, lzwEncode(idx, minCode));
    }
    w.byte(0x3b);
    return w.out();
  }

  const VIDEO = {
    webm: ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'],
    mp4: ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=av01.0.04M.08', 'video/mp4'],
  };
  const videoMime = (type) => (typeof MediaRecorder === 'undefined' ? null : VIDEO[type].find((t) => MediaRecorder.isTypeSupported(t)) || null);
  // Kare kare kodlama: çözünürlüğe yeten ilk seçenek kullanılır
  const CODECS = {
    webm: [['vp09.00.40.08', 'vp9'], ['vp09.00.51.08', 'vp9'], ['vp8', 'vp8']],
    mp4: [['avc1.640028', 'avc'], ['avc1.640033', 'avc'], ['avc1.42E01F', 'avc']],
  };
  /** Bu ortamda kaydedilebilen video türleri: 'mp4', 'webm'. */
  const videoTypes = () => Object.keys(VIDEO).filter(videoMime);

  /** Tür ve boyuta uyan kodlayıcı ayarı; yoksa null. Yazılım kodlayıcısı her makinede aynı sonucu verir, önce o denenir. */
  async function codecFor(type, width, height, fps, bitrate) {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined' || !M3D.VideoMux) return null;
    for (const hardwareAcceleration of ['prefer-software', 'no-preference']) {
      for (const [codec, kind] of CODECS[type] || []) {
        const config = { codec, width, height, bitrate, framerate: fps, hardwareAcceleration, latencyMode: 'quality', alpha: 'discard', ...(kind === 'avc' ? { avc: { format: 'avc' } } : {}) };
        try { if ((await VideoEncoder.isConfigSupported(config)).supported) return { config, kind }; } catch { /* bu seçenek yok */ }
      }
    }
    return null;
  }

  /** draw(i) içindeki hata: kayıt bu yüzden durduysa öbür yol denenmez. */
  class DrawError extends Error {}

  /**
   * Kareleri tek tek, kendi zaman damgasıyla kodlar. Gerçek zamana bağlı değildir: yavaş bilgisayarda kare
   * atlanmaz ve oynatma hızı değişmez.
   */
  async function encodeVideo(canvas, { type, fps, frames, draw, bitrate }) {
    const width = canvas.width - (canvas.width % 2);
    const height = canvas.height - (canvas.height % 2);
    const pick = await codecFor(type, width, height, fps, bitrate);
    if (!pick) return null;
    const chunks = [];
    let meta = null;
    let failed = null;
    let last = -1;
    const enc = new VideoEncoder({
      output: (c, m) => {
        if (c.timestamp <= last) failed = failed || new Error('kareler sırasız');
        last = c.timestamp;
        const data = new Uint8Array(c.byteLength);
        c.copyTo(data);
        chunks.push({ data, key: c.type === 'key' });
        if (m && m.decoderConfig) meta = meta || m.decoderConfig;
      },
      error: (e) => { failed = failed || e; },
    });
    try {
      enc.configure(pick.config);
      const every = Math.max(1, Math.round(fps * 2)); // iki saniyede bir ana kare: ileri-geri sarma
      for (let i = 0; i < frames && !failed; i++) {
        try { draw(i); } catch (e) { throw new DrawError((e && e.message) || String(e)); }
        const f = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps), alpha: 'discard', visibleRect: { x: 0, y: 0, width, height } });
        enc.encode(f, { keyFrame: i % every === 0 });
        f.close();
        // Arayüz donmasın; kodlayıcı geride kaldıysa bellekte kare birikmesin
        do { await new Promise((r) => setTimeout(r, enc.encodeQueueSize > 3 ? 8 : 0)); } while (enc.encodeQueueSize > 3 && !failed);
      }
      if (!failed) await enc.flush();
    } finally {
      if (enc.state !== 'closed') enc.close();
    }
    if (failed) throw failed;
    if (chunks.length !== frames) throw new Error('eksik kare');
    const o = { width, height, fps, chunks, color: meta && meta.colorSpace };
    const d = meta && meta.description;
    const bytes = type === 'mp4'
      ? M3D.VideoMux.mp4({ ...o, description: d ? new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d) : null })
      : M3D.VideoMux.webm({ ...o, codec: pick.kind });
    return new Blob([bytes], { type: `video/${type}` });
  }

  /** Tuvalden video kaydı. draw(i) her kareyi çizer. Kare kare kodlanır; kodlayıcı yoksa gerçek zamanlı kayda düşer. */
  async function recordVideo(canvas, { type = 'webm', fps = 25, frames = 50, draw, bitrate = 4e6 } = {}) {
    const o = { type, fps, frames, draw, bitrate };
    try {
      const blob = await encodeVideo(canvas, o);
      if (blob) return blob;
    } catch (e) {
      if (e instanceof DrawError) throw e;
      console.warn(`video: ${(e && e.message) || e}`);
    }
    return captureVideo(canvas, o);
  }

  /** Yedek yol: tuvalin gerçek zamanlı kaydı. */
  function captureVideo(canvas, { type, fps, frames, draw, bitrate }) {
    return new Promise((resolve, reject) => {
      if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
        reject(new Error('Bu ortamda video kaydı desteklenmiyor'));
        return;
      }
      const mime = videoMime(type) || `video/${type}`;
      const stream = canvas.captureStream(0);
      const track = stream.getVideoTracks()[0];
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = () => resolve(new Blob(chunks, { type: `video/${type}` }));
      rec.onerror = (e) => reject(e.error || new Error('Video kaydı başarısız'));
      rec.start();
      let i = 0;
      const step = () => {
        if (i >= frames) {
          setTimeout(() => rec.stop(), 1000 / fps);
          return;
        }
        try {
          draw(i++);
          if (track.requestFrame) track.requestFrame();
        } catch (err) {
          rec.stop();
          reject(err);
          return;
        }
        setTimeout(step, 1000 / fps);
      };
      step();
    });
  }

  const recordWebM = (canvas, o) => recordVideo(canvas, { ...o, type: 'webm' });

  M3D.GIF = { encode, lzwEncode, medianCut, recordVideo, recordWebM, videoTypes };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.GIF;
})(typeof window !== 'undefined' ? window : globalThis);
