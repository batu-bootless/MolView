/*
 * Etkileşim tasarımcısının pencereleri: renk seçici, ayarlar, yardım.
 *   color({ key, value, name, T })            → Promise<'#rrggbb[aa]' | null>
 *   settings({ prefs, def, clean, range, T }) → Promise<ayarlar | null>
 *   help(T)
 *   hsv2rgb, rgb2hsv, parseHex, toHex         saf renk dönüşümleri (birim testli)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const OWN = 'molview.diyagram.renkler';

  /* ---------- Renk dönüşümleri ---------- */
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  /** h 0–360, s ve v 0–1 → [0–255] */
  function hsv2rgb(h, s, v) {
    const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
    return [f(5), f(3), f(1)];
  }
  function rgb2hsv(r, g, b) {
    const M = Math.max(r, g, b);
    const d = M - Math.min(r, g, b);
    const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, M ? d / M : 0, M / 255];
  }
  /** '#rgb', '#rrggbb', '#rrggbbaa' (başında # olmayabilir) → [r, g, b, a 0–255] ya da null */
  function parseHex(t) {
    let s = String(t || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.replace(/./g, '$&$&');
    if (!/^([0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return null;
    return [0, 2, 4, 6].map((k) => (k < s.length ? parseInt(s.slice(k, k + 2), 16) : 255));
  }
  const hx = (v) => Math.round(lim(v, 0, 255)).toString(16).padStart(2, '0');
  const toHex = ([r, g, b, a = 255]) => `#${hx(r)}${hx(g)}${hx(b)}${a < 255 ? hx(a) : ''}`;
  /** 48 hazır renk: 8 sütun; griler, açık, canlı ve koyu tonlar */
  const BASIC = (() => {
    const hues = [0, 28, 50, 120, 165, 200, 235, 290];
    const out = [0, 0.2, 0.38, 0.54, 0.68, 0.81, 0.91, 1].map((v) => toHex(hsv2rgb(0, 0, v)));
    for (const [s, v] of [[0.3, 1], [0.6, 0.98], [0.95, 0.95], [0.95, 0.68], [0.9, 0.42]]) for (const h of hues) out.push(toHex(hsv2rgb(h, s, v)));
    return out;
  })();

  function own(add) {
    let L = [];
    try { L = JSON.parse(root.localStorage.getItem(OWN) || '[]'); } catch { /* bozuk kayıt */ }
    L = (Array.isArray(L) ? L : []).filter((c) => typeof c === 'string' && parseHex(c)).slice(0, 16);
    if (add) { L = [add, ...L.filter((c) => c !== add)].slice(0, 16); try { root.localStorage.setItem(OWN, JSON.stringify(L)); } catch { /* depolama kapalı ya da dolu */ } }
    return L;
  }

  /** Pencereyi açar; kapanınca belgeden kalkar. close(değer) ile sonuçlanır. */
  function modal(cls, titleId, build) {
    return new Promise((done) => {
      const back = doc.activeElement;
      const d = M3D.h('dialog', { class: `export-dialog ${cls}`, 'aria-labelledby': titleId, 'data-noi18n': true });
      let out = null;
      const close = (v = null) => { out = v; d.close(); };
      build(d, close);
      d.addEventListener('close', () => { d.remove(); if (back && back.focus) back.focus({ preventScroll: true }); done(out); });
      d.addEventListener('keydown', (e) => e.stopPropagation());
      doc.body.append(d);
      d.showModal();
    });
  }

  /* ---------- Renk ---------- */
  function color({ value, name, T }) {
    const h = M3D.h;
    return modal('ixc-dialog', 'ixc-title', (d, close) => {
      let rgba = parseHex(value) || [0, 0, 0, 255];
      let hsv = rgb2hsv(rgba[0], rgba[1], rgba[2]);
      const W = 236;
      const H = 168;
      const field = h('canvas', { class: 'ixc-field', width: W, height: H, tabindex: '0', role: 'slider', 'aria-label': T('Renk tonu ve doygunluk') });
      const strip = h('canvas', { class: 'ixc-strip', width: 18, height: H, tabindex: '0', role: 'slider', 'aria-label': T('Parlaklık') });
      const now = h('span', { class: 'ixc-now', 'aria-hidden': 'true' });
      const err = h('p', { class: 'ex-status', role: 'status' });
      const inputs = {};
      const setRgb = (c, a = rgba[3]) => { rgba = [c[0], c[1], c[2], a]; const x = rgb2hsv(...c); hsv = [x[1] ? x[0] : hsv[0], x[1], x[2]]; show(); };
      const setHsv = (x) => { hsv = x; rgba = [...hsv2rgb(...x), rgba[3]]; show(); };
      const num = (k, label, max, get, set) => {
        inputs[k] = h('input', { type: 'number', min: '0', max: String(max), step: '1', id: `ixc-${k}` });
        inputs[k].addEventListener('input', () => { const v = Number(inputs[k].value); if (inputs[k].value !== '' && Number.isFinite(v)) set(lim(v, 0, max)); });
        inputs[k].get = get;
        return h('label', { for: `ixc-${k}` }, h('span', { text: T(label) }), inputs[k]);
      };
      const code = h('input', { type: 'text', id: 'ixc-hex', maxlength: '9', spellcheck: 'false', 'data-noi18n': true });
      code.addEventListener('input', () => { const c = parseHex(code.value); code.setAttribute('aria-invalid', String(!c)); if (c) setRgb(c.slice(0, 3), code.value.replace('#', '').length === 8 ? c[3] : rgba[3]); });
      const base = field.getContext('2d').createImageData(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = hsv2rgb((x / (W - 1)) * 359.9, 1 - y / (H - 1), 1); base.data.set([c[0], c[1], c[2], 255], (y * W + x) * 4); }
      function show() {
        const g = field.getContext('2d');
        g.putImageData(base, 0, 0);
        const x = (hsv[0] / 360) * (W - 1);
        const y = (1 - hsv[1]) * (H - 1);
        for (const [c, w] of [['#ffffff', 4], ['#1d2b40', 1.6]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, 5, 0, 7); g.stroke(); }
        const s = strip.getContext('2d');
        const gr = s.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, toHex(hsv2rgb(hsv[0], hsv[1], 1)));
        gr.addColorStop(1, '#000000');
        s.fillStyle = gr;
        s.fillRect(0, 0, 18, H);
        for (const [c, w] of [['#ffffff', 4], ['#1d2b40', 1.6]]) { s.strokeStyle = c; s.lineWidth = w; s.strokeRect(1, lim((1 - hsv[2]) * H - 2, 1, H - 5), 16, 4); }
        for (const i of Object.values(inputs)) if (doc.activeElement !== i) i.value = String(Math.round(i.get()));
        if (doc.activeElement !== code) { code.value = toHex(rgba); code.removeAttribute('aria-invalid'); }
        now.style.background = toHex(rgba);
        field.setAttribute('aria-valuetext', toHex(rgba));
        strip.setAttribute('aria-valuenow', String(Math.round(hsv[2] * 100)));
      }
      const track = (el, f) => {
        const at = (e) => { const r = el.getBoundingClientRect(); f(lim((e.clientX - r.left) / r.width, 0, 1), lim((e.clientY - r.top) / r.height, 0, 1)); };
        el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); at(e); });
        el.addEventListener('pointermove', (e) => { if (e.buttons & 1) at(e); });
      };
      track(field, (x, y) => setHsv([x * 359.9, 1 - y, hsv[2] || 1]));
      track(strip, (_x, y) => setHsv([hsv[0], hsv[1], 1 - y]));
      const arrows = (el, f) => el.addEventListener('keydown', (e) => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (s) { e.preventDefault(); f(s, e.shiftKey ? 10 : 1); } });
      arrows(field, (s, k) => setHsv([(hsv[0] + s[0] * 3 * k + 360) % 360, lim(hsv[1] + s[1] * 0.02 * k, 0, 1), hsv[2]]));
      arrows(strip, (s, k) => setHsv([hsv[0], hsv[1], lim(hsv[2] + s[1] * 0.02 * k, 0, 1)]));
      const sw = (c) => { const b = h('button', { type: 'button', class: 'ixc-sw', title: c, 'aria-label': c, onclick: () => { const p = parseHex(c); setRgb(p.slice(0, 3), p[3]); } }); b.style.background = c; return b; };
      const mine = h('div', { class: 'ixc-grid', id: 'ixc-own' });
      const fill = () => { const L = own(); mine.replaceChildren(...L.map(sw), ...Array.from({ length: 16 - L.length }, () => h('span', { class: 'ixc-sw none' }))); };
      fill();
      const pick = h('button', { type: 'button', class: 'btn ghost small', id: 'ixc-pick', text: T('Ekrandan renk seç'), onclick: async () => {
        try { const r = await new root.EyeDropper().open(); const c = parseHex(r.sRGBHex) || (/(\d+)\D+(\d+)\D+(\d+)/.exec(r.sRGBHex) || []).slice(1).map(Number); if (c.length >= 3) setRgb(c.slice(0, 3)); } catch (e) { if (!e || e.name !== 'AbortError') err.textContent = T('Ekrandan renk alınamadı.'); }
      } });
      if (!root.EyeDropper) pick.hidden = true;
      d.append(
        h('h2', { id: 'ixc-title', text: `${T('Renk seç')}: ${name}` }),
        h('div', { class: 'ixc-body' },
          h('div', { class: 'ixc-left' }, h('h3', { text: T('Hazır renkler') }), h('div', { class: 'ixc-grid', id: 'ixc-basic' }, ...BASIC.map(sw)), pick, h('h3', { text: T('Özel renkler') }), mine,
            h('button', { type: 'button', class: 'btn ghost small', id: 'ixc-add', text: T('Özel renklere ekle'), onclick: () => { own(toHex(rgba)); fill(); } })),
          h('div', { class: 'ixc-right' }, h('div', { class: 'ixc-pads' }, field, strip),
            h('div', { class: 'ixc-nums' }, now,
              h('div', { class: 'ixc-col' }, num('h', 'Ton', 359, () => hsv[0], (v) => setHsv([v, hsv[1], hsv[2]])), num('s', 'Doygunluk', 255, () => hsv[1] * 255, (v) => setHsv([hsv[0], v / 255, hsv[2]])), num('v', 'Parlaklık', 255, () => hsv[2] * 255, (v) => setHsv([hsv[0], hsv[1], v / 255])), num('a', 'Saydamlık kanalı', 255, () => rgba[3], (v) => { rgba[3] = v; show(); })),
              h('div', { class: 'ixc-col' }, num('r', 'Kırmızı', 255, () => rgba[0], (v) => setRgb([v, rgba[1], rgba[2]])), num('g', 'Yeşil', 255, () => rgba[1], (v) => setRgb([rgba[0], v, rgba[2]])), num('b', 'Mavi', 255, () => rgba[2], (v) => setRgb([rgba[0], rgba[1], v])), h('label', { for: 'ixc-hex' }, h('span', { text: 'HTML' }), code))))),
        err,
        h('div', { class: 'shot-actions' }, h('button', { type: 'button', class: 'btn ghost', text: T('Vazgeç'), onclick: () => close() }), h('button', { type: 'button', class: 'btn primary', id: 'ixc-ok', text: T('Tamam'), onclick: () => close(toHex(rgba)) })),
      );
      d.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); close(toHex(rgba)); } });
      show();
    });
  }

  /* ---------- Ayarlar ---------- */
  // Tür → düzenlenebilen sınırlar: [anahtar, birim]
  const EDIT = {
    clash: [['clash', 'Å', 'Örtüşme en az']], hbond: [['hbond', 'Å', 'Uzaklık en çok'], ['hbondAngle', '°', 'Açı en az']],
    halogen: [['halogenGap', 'Å', 'Temas payı'], ['halogenAngle', '°', 'Açı en az']], ionic: [['ionic', 'Å', 'Uzaklık en çok']], metal: [['metal', 'Å', 'Uzaklık en çok']], carbonyl: [['carbonyl', 'Å', 'Uzaklık en çok']],
    ring: [['ringAtom', 'Å', 'Uzaklık en çok'], ['ringAtomAngle', '°', 'Eksene açı en çok']],
    piPi: [['piPi', 'Å', 'Uzaklık en çok']], amidePi: [['amidePi', 'Å', 'Uzaklık en çok']], amideAmide: [['amideAmide', 'Å', 'Uzaklık en çok']],
    hydrophobic: [['hydrophobic', 'Å', 'Uzaklık en çok']], aromatic: [['aromatic', 'Å', 'Uzaklık en çok']], polar: [['polar', 'Å', 'Uzaklık en çok']],
  };
  const RINGS = ['cationPi', 'carbonPi', 'donorPi', 'halogenPi', 'sulfurPi'];
  function settings({ prefs, def, clean, range, T }) {
    const h = M3D.h;
    const X = M3D.IxDetect;
    const D = M3D.IxDraw;
    return modal('ixs-dialog', 'ixs-title', (d, close) => {
      let P = clean(prefs);
      const body = h('div', { class: 'ixs-body' });
      const err = h('p', { class: 'ex-status', role: 'status' });
      const on = (t) => (typeof P.types[t] === 'boolean' ? P.types[t] : X.TYPES[t].on);
      const lm = (k) => (P.limits[k] == null ? X.LIMITS[k] : P.limits[k]);
      const check = (id, text, value, set) => h('label', { class: 'check' }, h('input', { type: 'checkbox', id, prop: { checked: value }, onchange: (e) => set(e.target.checked) }), h('span', { text: T(text) }));
      const number = ([k, unit, label], name) => {
        const [a, b] = range[k];
        const i = h('input', { type: 'text', inputmode: 'decimal', id: `ixs-${k}`, value: String(lm(k)), 'aria-label': `${name} – ${T(label)} (${unit})`, title: `${a}–${b} ${unit}` });
        i.addEventListener('input', () => {
          const v = Number(i.value.replace(',', '.'));
          const ok = i.value.trim() !== '' && Number.isFinite(v) && v >= a && v <= b;
          i.setAttribute('aria-invalid', String(!ok));
          if (ok) P.limits[k] = v;
          check2();
        });
        return h('label', { class: 'ixs-num' }, h('span', { text: T(label) }), i, h('i', { text: unit }));
      };
      const okBtn = h('button', { type: 'button', class: 'btn primary', id: 'ixs-ok', text: T('Uygula'), onclick: () => close(clean(P)) });
      function check2() { const bad = body.querySelector('[aria-invalid="true"]'); okBtn.disabled = !!bad; err.textContent = bad ? `${T('Geçerli aralık')}: ${bad.title}` : ''; }
      const icon = (t) => h('span', { class: 'ixs-ic', 'aria-hidden': 'true', html: `<svg viewBox="-12 -12 24 24" width="20" height="20">${D.symbol(t, P.colors[t])}</svg>` });
      const row = (t, limits) => {
        const name = D.rowName(t, T);
        return h('div', { class: 'ixs-row' }, icon(t), check(`ixs-t-${t}`, D.STYLE[t].name, on(t), (v) => { P.types[t] = v; }), h('div', { class: 'ixs-lims' }, ...limits.map((q) => number(q, name))));
      };
      function fill() {
        const scale = h('input', { type: 'range', id: 'ixs-font', min: '0.7', max: '1.6', step: '0.05', value: String(P.font), oninput: (e) => { P.font = Number(e.target.value); out.textContent = `%${Math.round(P.font * 100)}`; } });
        const out = h('output', { text: `%${Math.round(P.font * 100)}` });
        body.replaceChildren(
          h('section', { class: 'ex-sec' }, h('h3', { text: T('Etkileşim türleri ve sınırları') }),
            ...['clash', 'hbond', 'halogen', 'ionic', 'metal', 'carbonyl'].map((t) => row(t, EDIT[t])),
            h('div', { class: 'ixs-sub' }, check('ixs-nohb', 'Dosyada hidrojen yoksa hidrojen bağlarını yalnız uzaklıktan bul', lm('hbondNoH'), (v) => { P.limits.hbondNoH = v; })),
            ...RINGS.map((t, i) => row(t, i ? [] : EDIT.ring)), h('p', { class: 'ixs-note', text: T('Atom–halka sınırları bu beş tür için ortaktır.') }),
            ...['piPi', 'amidePi', 'amideAmide', 'hydrophobic', 'aromatic', 'polar'].map((t) => row(t, EDIT[t]))),
          h('section', { class: 'ex-sec' }, h('h3', { text: T('Çizim') }),
            h('div', { class: 'ixs-line' }, number(['pocket', 'Å', 'Etiketlenen çevre'], T('Çizim'))),
            check('ixs-waters', 'Suları göster', P.waters, (v) => { P.waters = v; }),
            check('ixs-pocket', 'Cep çizgisini çiz', P.pocket, (v) => { P.pocket = v; }),
            h('label', { class: 'ixs-line', for: 'ixs-form' }, h('span', { text: T('Etiket biçimi') }), h('select', { id: 'ixs-form', onchange: (e) => { P.form = e.target.value; } },
              ...[['auto', 'Kalıntı ve numara; gerekirse zincir'], ['short', 'Kalıntı ve numara'], ['chain', 'Kalıntı, numara ve zincir']].map(([k, n]) => h('option', { value: k, text: T(n), selected: P.form === k })))),
            h('label', { class: 'ixs-line', for: 'ixs-font' }, h('span', { text: T('Yazı boyu') }), scale, out),
            h('div', { class: 'ixs-line' }, h('button', { type: 'button', class: 'btn ghost small', id: 'ixs-colors', text: T('Renkleri sıfırla'), onclick: () => { P.colors = {}; fill(); err.textContent = T('Renkler sıfırlandı; Uygula ile çizime geçer.'); } }))),
        );
        check2();
      }
      fill();
      d.append(h('h2', { id: 'ixs-title', text: T('Diyagram ayarları') }), body, err,
        h('div', { class: 'shot-actions' }, h('button', { type: 'button', class: 'btn ghost', id: 'ixs-def', text: T('Varsayılana dön'), onclick: () => { P = clean(def); fill(); } }), h('button', { type: 'button', class: 'btn ghost', text: T('Vazgeç'), onclick: () => close() }), okBtn));
    });
  }

  /* ---------- Yardım ---------- */
  const HELP = [
    ['Tıkla', 'Atomu, bağı, kalıntıyı ya da çizgiyi 3B’de de seçer; Ctrl ile ekler, çıkarır'],
    ['Çift tıkla', '3B görünümü seçilene yakınlaştırır'],
    ['Boş yerde sürükle', 'Çerçeve içindekileri seçer'],
    ['Etiketi, simgeyi, açıklamayı sürükle', 'Yerini değiştirir; çizgi onu izler'],
    ['Açıklama satırına tıkla', 'O türü gizler ya da gösterir'],
    ['Açıklama satırına çift tıkla', 'Rengini değiştirir'],
    ['Ctrl + tekerlek', 'Yakınlaştırır; tekerlek tek başına kaydırır'],
    ['Orta ya da sağ düğmeyle sürükle', 'Kâğıdı kaydırır'],
    ['Ekle aracı', 'Atoma tıklayınca seçili atomu ya da parçayı bağlar, boşluğa tıklayınca yeni molekül başlatır'],
    ['Ekle aracında Ctrl + tıkla', 'Parçanın hangi atomundan bağlanacağını seçer'],
    ['Delete', 'Seçili ligand atomlarını siler'],
    ['Ctrl + 0', 'Çizimi pencereye sığdırır'],
  ];
  function help(T) {
    const h = M3D.h;
    return modal('ixh-dialog', 'ixh-title', (d, close) => {
      d.append(h('h2', { id: 'ixh-title', text: T('Etkileşim tasarımcısı') }), h('p', { text: T('Çizim, ligandın çevresiyle kurduğu etkileşimleri geometriden bulur; enerji hesabı değildir. Sınırlar ayarlardan değişir.') }),
        h('dl', { class: 'keys' }, ...HELP.map(([a, b]) => h('div', {}, h('dt', { text: T(a) }), h('dd', { text: T(b) })))),
        h('div', { class: 'shot-actions' }, h('button', { type: 'button', class: 'btn primary', text: T('Kapat'), onclick: () => close() })));
    });
  }

  M3D.IxDialogs = { color, settings, help, modal, hsv2rgb, rgb2hsv, parseHex, toHex, BASIC };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IxDialogs;
})(typeof window !== 'undefined' ? window : globalThis);
