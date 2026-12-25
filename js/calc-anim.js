/*
 * Animasyon kaydı: titreşim ve yörüngeler (iyileştirme, tarama, tepkime yolu, bant, dinamik) GIF, video, tek tek PNG
 * kareleri ya da çok kareli XYZ olarak kaydedilir.
 *
 *   pickFrames(n, ilk, son, adım) → kare sıraları · multiXYZ(kareler) · formats() → kullanılabilir biçimler
 *   dialog(io, kaynak): io {h, modal, toast, saveBytes, saveText}
 *   kaynak {title, base, delay, period?, count(kare sayısı) → n, frames({period}) → [{atoms, label}], shoot(kareler, {width}) → ImageData[]}
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  /** 1'den numaralı ilk/son ve adım; son kare her zaman alınır. */
  function pickFrames(n, first = 1, last = n, step = 1) {
    const a = Math.max(1, Math.min(n, Math.round(first) || 1));
    const b = Math.max(1, Math.min(n, Math.round(last) || n));
    const s = Math.max(1, Math.round(step) || 1);
    const out = [];
    const dir = b >= a ? 1 : -1;
    for (let i = a; dir > 0 ? i <= b : i >= b; i += dir * s) out.push(i - 1);
    if (out[out.length - 1] !== b - 1) out.push(b - 1);
    return out;
  }

  function multiXYZ(list) {
    return `${list.map((f) => [String(f.atoms.length), String(f.label || '').replace(/[\r\n]+/g, ' '), ...f.atoms.map((a) => `${a[0].padEnd(2)} ${a[1].toFixed(6).padStart(12)} ${a[2].toFixed(6).padStart(12)} ${a[3].toFixed(6).padStart(12)}`)].join('\n')).join('\n')}\n`;
  }

  function formats() {
    const v = M3D.GIF && M3D.GIF.videoTypes ? M3D.GIF.videoTypes() : [];
    return [
      { key: 'gif', label: 'GIF animasyonu' },
      ...(v.includes('mp4') ? [{ key: 'mp4', label: 'Video (MP4)' }] : []),
      ...(v.includes('webm') ? [{ key: 'webm', label: 'Video (WebM)' }] : []),
      { key: 'png', label: 'Tek tek kareler (PNG, ZIP içinde)' },
      { key: 'xyz', label: 'Koordinatlar (çok kareli XYZ)' },
    ];
  }

  const last = { format: 'gif', width: 640, loop: true };

  function dialog(io, src) {
    const { h } = io;
    const m = io.modal('calc-anim-dlg', 'Animasyonu kaydet');
    const n0 = src.period ? src.period : src.count();
    const num = (key, value, min, max, step, label) => h('input', { type: 'number', value: String(value), min: String(min), max: String(max), step: String(step), 'aria-label': label, 'data-anim': key, class: 'calc-num' });
    const list = formats();
    const fmt = h('select', { 'aria-label': 'Biçim', 'data-anim': 'format' }, list.map((f) => h('option', { value: f.key, text: f.label, selected: f.key === last.format })));
    const delay = num('delay', src.delay || 100, 20, 2000, 10, 'Kareler arası süre (ms)');
    const width = num('width', last.width, 160, 1920, 20, 'Genişlik (piksel)');
    const loop = h('input', { type: 'checkbox', checked: last.loop, 'data-anim': 'loop' });
    const period = src.period ? num('period', src.period, 8, 90, 1, 'Bir dönemdeki kare') : null;
    const reps = src.period ? num('reps', 3, 1, 20, 1, 'Dönem sayısı (video)') : null;
    const from = src.period ? null : num('from', 1, 1, n0, 1, 'İlk kare');
    const to = src.period ? null : num('to', n0, 1, n0, 1, 'Son kare');
    const step = src.period ? null : num('step', Math.max(1, Math.ceil(n0 / 200)), 1, Math.max(1, n0), 1, 'Kare atlama');
    const row = (label, el, key) => h('label', { class: 'calc-anim-row', 'data-row': key }, h('span', { text: label }), el);
    const info = h('p', { class: 'calc-note muted', 'aria-live': 'polite' });
    const go = h('button', { type: 'button', class: 'btn primary small', text: 'Kaydet', 'data-anim': 'save' });
    const rows = [
      row('Biçim', fmt), period && row('Bir dönemdeki kare', period), reps && row('Dönem sayısı (video)', reps, 'reps'),
      from && row('İlk kare', from), to && row('Son kare', to), step && row('Her kaçıncı kare', step),
      row('Kareler arası süre (ms)', delay, 'delay'), row('Genişlik (piksel)', width, 'width'), row('Sürekli tekrarla', loop, 'loop'),
    ].filter(Boolean);
    m.body.append(h('div', { class: 'calc-anim-grid' }, rows), info, h('div', { class: 'calc-inline' }, go));
    const val = (el, lo, hi) => Math.max(lo, Math.min(hi, Number(el.value) || lo));
    const picks = () => (src.period ? null : pickFrames(n0, Number(from.value), Number(to.value), Number(step.value)));
    function sync() {
      const f = fmt.value;
      const show = { delay: ['gif', 'mp4', 'webm'], width: ['gif', 'mp4', 'webm', 'png'], loop: ['gif'], reps: ['mp4', 'webm'] };
      for (const r of rows) if (show[r.dataset.row]) r.hidden = !show[r.dataset.row].includes(f);
      const n = src.period ? val(period, 8, 90) : picks().length;
      const t = (n * val(delay, 20, 2000) * (reps && ['mp4', 'webm'].includes(f) ? val(reps, 1, 20) : 1)) / 1000;
      info.textContent = f === 'png' || f === 'xyz' ? `${n} kare` : `${n} kare · ${t.toFixed(1).replace('.', ',')} sn`;
    }
    m.body.addEventListener('input', sync);
    m.body.addEventListener('change', sync);
    sync();
    go.addEventListener('click', async () => {
      const f = fmt.value;
      last.format = f; last.width = val(width, 160, 1920); last.loop = loop.checked;
      go.disabled = true;
      const old = go.textContent;
      go.textContent = 'Hazırlanıyor…';
      try {
        const all = await src.frames({ period: period ? val(period, 8, 90) : null });
        const use = src.period ? all : picks().map((i) => all[i]);
        const ms = val(delay, 20, 2000);
        let done = null;
        if (f === 'xyz') done = await io.saveText(multiXYZ(use), `${src.base}.xyz`);
        else {
          const shots = await src.shoot(use, { width: last.width });
          if (f === 'gif') done = await io.saveBytes(M3D.GIF.encode(shots.map((im) => ({ width: im.width, height: im.height, data: im.data, delay: ms })), { loop: loop.checked ? 0 : false, maxColors: 256, background: [255, 255, 255] }), `${src.base}.gif`, 'gif', 'GIF animasyonu');
          else if (f === 'png') done = await io.saveBytes(await pngZip(io.doc, shots, src.base), `${src.base}-kareler.zip`, 'zip', 'ZIP arşivi');
          else done = await io.saveBytes(await video(io.doc, shots, { type: f, ms, reps: reps ? val(reps, 1, 20) : 1 }), `${src.base}.${f}`, f, f === 'mp4' ? 'MP4 video' : 'WebM video');
        }
        if (done !== false) m.close();
      } catch (e) {
        io.toast(`Animasyon kaydedilemedi: ${(e && e.message) || e}`, 'error');
      } finally {
        go.disabled = false;
        go.textContent = old;
        if (src.after) src.after();
      }
    });
    m.open();
    return m;
  }

  function canvasOf(doc, im) {
    const c = doc.createElement('canvas');
    c.width = im.width; c.height = im.height;
    return c;
  }
  async function video(doc, shots, { type = 'webm', ms = 40, reps = 1 } = {}) {
    const c = canvasOf(doc, shots[0]);
    const g = c.getContext('2d');
    const blob = await M3D.GIF.recordVideo(c, { type, fps: 1000 / ms, frames: shots.length * reps, draw: (i) => g.putImageData(shots[i % shots.length], 0, 0) });
    return new Uint8Array(await blob.arrayBuffer());
  }
  async function pngZip(doc, shots, base) {
    const c = canvasOf(doc, shots[0]);
    const g = c.getContext('2d');
    const files = [];
    const w = String(shots.length).length;
    for (let i = 0; i < shots.length; i++) {
      g.putImageData(shots[i], 0, 0);
      const blob = await new Promise((r) => { c.toBlob(r, 'image/png'); });
      files.push([`${base}-${String(i + 1).padStart(w, '0')}.png`, new Uint8Array(await blob.arrayBuffer())]);
    }
    return M3D.Docx.zip(files);
  }

  M3D.CalcAnim = { pickFrames, multiXYZ, formats, dialog, video };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcAnim;
})(typeof window !== 'undefined' ? window : globalThis);
