/*
 * "Betik konsolu" penceresi: küçük betiklerle uygulamayı sürmek için.
 * Betik ayrı bir iş parçacığında koşar (js/script-worker.js); buradaki api nesnesinden başka
 * hiçbir şeye erişemez. Kayıtlı betikler userData/betikler klasöründe tutulur (güvenli yazma yolu).
 *
 *   M3D.ScriptCard.open({ tools, table, sheet, confirm, toast, save, storage, plugins })
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const ID = () => `b${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;

  const ORNEK = [
    ['Açık yapıyı yaz', 'const m = await api.yapi();\nyaz(m);'],
    ['Seriyi tabloya ekle', "const liste = ['aspirin', 'kafein', 'parasetamol'];\nawait api.tablo.ekle(liste);\nyaz(liste.length + ' molekül eklendi.');"],
    ['Özellikleri topla ve grafik çiz', "const liste = [['metanol', 'CO'], ['etanol', 'CCO'], ['propanol', 'CCCO'], ['bütanol', 'CCCCO']];\nconst x = []; const y = [];\nfor (const [ad, smiles] of liste) {\n  const o = await api.ozellik(smiles);\n  x.push(ad); y.push(o.logP ?? 0);\n}\napi.grafik({ baslik: 'logP', x, y, etiket: 'logP' });"],
    ['Hesap kur ve başlat', "await api.ac('su');\nawait api.hesap.kur({ is_turu: 'iyilestirme', yontem: 'dft', fonksiyonel: 'b3lyp', temel_set: '6-31g(d)' });\nconst r = await api.hesap.baslat();\nyaz(r);"],
  ];

  function h(tag, attrs, ...kids) {
    const n = root.document.createElement(tag);
    for (const [k, x] of Object.entries(attrs || {})) {
      if (k === 'text') n.textContent = x;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), x);
      else if (k === 'checked' || k === 'disabled' || k === 'value') n[k] = x;
      else if (x !== false && x != null) n.setAttribute(k, x === true ? '' : x);
    }
    n.append(...kids.flat().filter((x) => x != null && x !== false));
    return n;
  }

  let dlg = null;

  function open(o) {
    if (dlg) { dlg.show(); return dlg; }
    const doc = root.document;
    const outBox = h('div', { class: 'sc-out', id: 'sc-out', 'data-noi18n': true, role: 'log', 'aria-live': 'polite' });
    const editor = h('textarea', { id: 'sc-code', spellcheck: 'false', 'data-noi18n': true, rows: 10,
      placeholder: 'await api.ac("aspirin");\nconst m = await api.yapi();\nyaz(m);' });
    const stat = h('p', { class: 'pa-note', id: 'sc-stat', 'data-noi18n': true });
    const plotCv = h('canvas', { id: 'sc-plot', hidden: true, 'aria-label': T('Betik grafiği'), role: 'img' });
    let saved = [];            // [{ id, ad }]
    let busy = false;
    let rec = null;            // makro kaydı: { events: [], off: fn }

    const print = (kind, text) => {
      outBox.append(h('div', { class: `sc-line ${kind}`, text }));
      outBox.scrollTop = outBox.scrollHeight;
    };

    /* ---------- Yerel komutlar (iş parçacığından gelir) ---------- */
    const local = {
      yaz: (metin) => { print('log', typeof metin === 'string' ? metin : JSON.stringify(metin)); return null; },
      bekle: (ms) => new Promise((res) => root.setTimeout(res, Math.min(M3D.ScriptAPI.LIMITS.waitMs, Math.max(0, Number(ms) || 0)))),
      onay: (soru) => (o.confirm ? o.confirm(String(soru).slice(0, 400)) : root.confirm(String(soru).slice(0, 400))),
      grafik: (veri) => { drawPlot(veri || {}); return null; },
      'tablo.satirlar': () => (o.table ? o.table.matrix() : { head: [], body: [] }),
      'tablo.sayfa': async (sayfa) => {
        const s = sayfa || {};
        const head = Array.isArray(s.baslik) ? s.baslik.map((x) => String(x)) : [];
        const rows = Array.isArray(s.satirlar) ? s.satirlar.slice(0, 20000).map((r) => (Array.isArray(r) ? r : [r])) : [];
        if (!head.length || !rows.length) throw new Error('Sayfa için başlık ve satır gerekir.');
        return o.sheet ? o.sheet({ origin: 'betik', name: String(s.ad || 'Betik sayfası').slice(0, 60), head, rows }) : null;
      },
      sayfa: () => (o.table ? { ad: o.table.sheet.name, satir: o.table.sheet.rows.length, gosterilen: o.table.viewCount() } : null),
    };

    const host = M3D.ScriptHost.create({ tools: () => M3D.assistTools, local, onOut: print });

    function drawPlot(v) {
      const x = Array.isArray(v.x) ? v.x : [];
      const y = (Array.isArray(v.y) ? v.y : []).map(Number);
      if (!y.length) { plotCv.hidden = true; return; }
      plotCv.hidden = false;
      const W = 460; const H = 220; const pad = 44;
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      plotCv.width = W * dpr; plotCv.height = H * dpr;
      plotCv.style.width = `${W}px`; plotCv.style.height = `${H}px`;
      const g = plotCv.getContext('2d');
      g.scale(dpr, dpr);
      const css = getComputedStyle(doc.body);
      const ink = css.getPropertyValue('--ink') || '#0f172a';
      g.fillStyle = css.getPropertyValue('--card') || '#ffffff';
      g.fillRect(0, 0, W, H);
      const lo = Math.min(0, ...y); const hi = Math.max(...y, lo + 1e-9);
      const RIGHT = 34;                                   // son sütunun etiketi sığsın
      const sx = (i) => pad + (y.length < 2 ? (W - pad - RIGHT) / 2 : (i / (y.length - 1)) * (W - pad - RIGHT));
      const sy = (v2) => H - 30 - ((v2 - lo) / (hi - lo || 1)) * (H - 48);
      g.strokeStyle = ink; g.globalAlpha = 0.45;
      g.beginPath(); g.moveTo(pad - 0.5, 12); g.lineTo(pad - 0.5, H - 29.5); g.lineTo(W - 10, H - 29.5); g.stroke();
      g.globalAlpha = 1;
      const bar = y.length <= 12;
      g.fillStyle = '#2563eb'; g.strokeStyle = '#2563eb'; g.lineWidth = 2;
      if (bar) {
        const w = Math.max(6, (W - pad - RIGHT) / (y.length * 1.6));
        y.forEach((v2, i) => { const yy = sy(v2); g.fillRect(sx(i) - w / 2, Math.min(yy, sy(0)), w, Math.abs(sy(0) - yy) || 1); });
      } else {
        g.beginPath(); y.forEach((v2, i) => (i ? g.lineTo(sx(i), sy(v2)) : g.moveTo(sx(i), sy(v2)))); g.stroke();
      }
      g.fillStyle = ink; g.font = '11px system-ui, sans-serif'; g.textAlign = 'center';
      if (bar && x.length === y.length) x.forEach((lbl, i) => g.fillText(String(lbl).slice(0, 10), sx(i), H - 14));
      g.textAlign = 'right';
      g.fillText(String(hi.toPrecision(3)), pad - 6, 16);
      g.fillText(String(lo.toPrecision(3)), pad - 6, H - 32);
      if (v.baslik) { g.textAlign = 'left'; g.fillText(String(v.baslik).slice(0, 60), pad, 16); }
    }

    /* ---------- Çalıştır ---------- */
    async function run(code, label = '') {
      if (busy) return;
      busy = true;
      runBtn.disabled = true; stopBtn.disabled = false;
      stat.textContent = `${T('Çalışıyor')}…`;
      const t0 = Date.now();
      const r = await host.run(code);
      busy = false;
      runBtn.disabled = false; stopBtn.disabled = true;
      const ms = r.ms || Date.now() - t0;
      if (r.ok) {
        if (r.value !== undefined && r.value !== null) print('val', typeof r.value === 'string' ? r.value : JSON.stringify(r.value));
        stat.textContent = `${label ? `${label}: ` : ''}${T('bitti')} · ${ms} ms · ${host.calls()} ${T('komut')}`;
      } else {
        print('error', `${r.error}${r.line ? ` (${T('satır')} ${r.line})` : ''}`);
        stat.textContent = `${label ? `${label}: ` : ''}${T('hata')} · ${ms} ms`;
      }
      return r;
    }

    /* ---------- Kayıtlı betikler ---------- */
    async function loadSaved() {
      if (!o.storage) return;
      try {
        const idx = await o.storage.index();
        saved = (idx.order || []).map((id) => ({ id, ad: ((idx.items || {})[id] || {}).title || id }));
      } catch { saved = []; }
      fillSaved();
    }
    function fillSaved() {
      savedSel.textContent = '';
      savedSel.append(h('option', { value: '', text: T('Kayıtlı betikler…') }));
      for (const s of saved) savedSel.append(h('option', { value: s.id, text: s.ad, 'data-noi18n': true }));
    }
    async function saveCurrent() {
      if (!o.storage) { o.toast('Betik kaydı bu ortamda yok.', 'error'); return; }
      const ad = (nameIn.value || '').trim() || T('Adsız betik');
      let id = savedSel.value;
      if (!id || (saved.find((s) => s.id === id) || {}).ad !== ad) id = ID();
      try {
        await o.storage.write(id, JSON.stringify({ ad, kod: editor.value, tarih: new Date().toISOString() }));
        const idx = await o.storage.index();
        const items = { ...(idx.items || {}), [id]: { title: ad } };
        const order = (idx.order || []).includes(id) ? idx.order : [...(idx.order || []), id];
        await o.storage.setIndex({ ...idx, items, order });
        await loadSaved();
        savedSel.value = id;
        stat.textContent = `${T('Kaydedildi')}: ${ad}`;
      } catch (e) { o.toast(`Betik kaydedilemedi: ${e.message || e}`, 'error'); }
    }
    async function openSaved(id) {
      if (!id || !o.storage) return;
      try {
        const r = await o.storage.read(id);                 // depo çözümlenmiş nesne döner
        const d = (typeof r === 'string' ? JSON.parse(r || '{}') : r) || {};
        editor.value = d.kod || '';
        nameIn.value = d.ad || '';
        stat.textContent = `${T('Açıldı')}: ${d.ad || id}`;
      } catch (e) { o.toast(`Betik okunamadı: ${e.message || e}`, 'error'); }
    }
    async function removeSaved() {
      const id = savedSel.value;
      if (!id || !o.storage) return;
      const ad = (saved.find((s) => s.id === id) || {}).ad || id;
      const ok = o.confirm ? await o.confirm(`"${ad}" betiği silinsin mi?`) : root.confirm(`"${ad}" betiği silinsin mi?`);
      if (!ok) return;
      try {
        await o.storage.remove(id);
        const idx = await o.storage.index();
        const items = { ...(idx.items || {}) }; delete items[id];
        await o.storage.setIndex({ ...idx, items, order: (idx.order || []).filter((x) => x !== id) });
        await loadSaved();
        stat.textContent = `${T('Silindi')}: ${ad}`;
      } catch (e) { o.toast(`Betik silinemedi: ${e.message || e}`, 'error'); }
    }

    /* ---------- Eklentiler ---------- */
    const pluginBox = h('div', { class: 'sc-plugins', id: 'sc-plugins' });
    async function loadPlugins() {
      pluginBox.textContent = '';
      if (!o.plugins) return;
      let list = [];
      try { list = await o.plugins.list(); } catch { list = []; }
      if (!list.length) {
        pluginBox.append(h('p', { class: 'pa-note', id: 'sc-plug-empty', text: 'Eklenti yok. Eklentiler kullanıcı klasöründeki "eklentiler" dizininden okunur; her eklenti bir manifest.json ve bir betik dosyasıdır.' }),
          o.plugins.openDir ? h('button', { type: 'button', class: 'btn ghost small', id: 'sc-plug-dir', text: 'Klasörü aç', onclick: () => o.plugins.openDir() }) : null);
        return;
      }
      for (const p of list) {
        pluginBox.append(h('div', { class: 'sc-plug', 'data-plug': p.id },
          h('div', {}, h('strong', { 'data-noi18n': true, text: p.ad }), ' ',
            h('small', { class: 'pa-note', 'data-noi18n': true, text: `${p.surum || ''} ${p.yazar ? `· ${p.yazar}` : ''}`.trim() }),
            p.aciklama ? h('div', { class: 'pa-note', 'data-noi18n': true, text: p.aciklama }) : null,
            p.hata ? h('div', { class: 'pa-note warn', 'data-noi18n': true, text: p.hata }) : null),
          h('button', { type: 'button', class: 'btn ghost small', 'data-run': p.id, disabled: !!p.hata, text: 'Çalıştır', onclick: () => runPlugin(p) })));
      }
      if (o.plugins.openDir) pluginBox.append(h('button', { type: 'button', class: 'btn ghost small', id: 'sc-plug-dir', text: 'Klasörü aç', onclick: () => o.plugins.openDir() }));
    }
    async function runPlugin(p) {
      let code = '';
      try { code = await o.plugins.read(p.id); } catch (e) { o.toast(`Eklenti okunamadı: ${e.message || e}`, 'error'); return; }
      const ok = await o.plugins.trusted(p.id, code);
      if (!ok) { print('warn', `${p.ad}: ${T('çalıştırılmadı (güven verilmedi)')}`); return; }
      print('log', `▶ ${p.ad}`);
      await run(code, p.ad);
    }

    /* ---------- Pencere ---------- */
    /* ---------- Makro kaydı (js/macro.js) ---------- */
    function toggleRecord() {
      if (rec) {
        rec.off();
        const code = M3D.Macro.toScript(rec.events);
        editor.value = editor.value.trim() ? `${editor.value.replace(/\s+$/, '')}\n${code}` : code;
        stat.textContent = `${T('Kayıt bitti')} · ${rec.events.length} ${T('işlem')}`;
        rec = null;
        recBtn.textContent = T('İşlemleri kaydet');
        recBtn.classList.remove('on');
        return;
      }
      if (!M3D.Activity || !M3D.Activity.onLog || !M3D.Macro) { o.toast('Makro kaydı bu ortamda yok.', 'error'); return; }
      const events = [];
      const off = M3D.Activity.onLog((ev) => { if (events.length < 500) events.push(ev); });
      rec = { events, off };
      recBtn.textContent = T('Kaydı bitir');
      recBtn.classList.add('on');
      stat.textContent = T('Kayıt sürüyor: uygulamada yaptığınız işlemler betiğe yazılacak.');
    }

    const recBtn = h('button', { type: 'button', class: 'btn ghost small', id: 'sc-record', text: 'İşlemleri kaydet',
      title: 'Uygulamada yaptığınız işlemleri betik satırlarına çevirir', onclick: toggleRecord });
    const runBtn = h('button', { type: 'button', class: 'btn primary small', id: 'sc-run', text: 'Çalıştır', onclick: () => run(editor.value) });
    const stopBtn = h('button', { type: 'button', class: 'btn ghost small', id: 'sc-stop', text: 'Durdur', disabled: true, onclick: () => { if (host.stop()) print('warn', T('Betik durduruldu.')); } });
    const nameIn = h('input', { type: 'text', class: 'sc-name', id: 'sc-name', placeholder: 'Betik adı' });
    const savedSel = h('select', { id: 'sc-saved', onchange: (e) => openSaved(e.target.value) });
    const ornekSel = h('select', { id: 'sc-example', onchange: (e) => { const x = ORNEK[Number(e.target.value)]; if (x) { editor.value = x[1]; nameIn.value = T(x[0]); } e.target.value = ''; } },
      [h('option', { value: '', text: 'Örnekler…' }), ...ORNEK.map((x, i) => h('option', { value: String(i), text: T(x[0]) }))]);
    const helpBox = h('div', { class: 'sc-help', id: 'sc-help', hidden: true },
      h('p', { class: 'pa-note', text: 'Betik ayrı bir iş parçacığında çalışır: dosya, ağ ve uygulama belleğine erişimi yoktur, yalnız aşağıdaki komutları çağırabilir. Komutlar await ile beklenir.' }),
      h('ul', {}, M3D.ScriptAPI.help().map((line) => {
        // İmza olduğu gibi kalır (kod), açıklama çevrilir
        const i = line.indexOf(' — ');
        if (i < 0) return h('li', {}, h('code', { text: line }));
        return h('li', {}, h('code', { text: line.slice(0, i) }), ' — ', h('span', { text: line.slice(i + 3) }));
      })));

    editor.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(editor.value); }
      if (e.key === 'Tab') { e.preventDefault(); const s = editor.selectionStart; editor.setRangeText('  ', s, editor.selectionEnd, 'end'); }
    });

    dlg = h('dialog', { class: 'export-dialog sc-dialog', 'aria-labelledby': 'sc-title' },
      h('h2', { id: 'sc-title' }, h('span', { text: 'Betik konsolu' })),
      h('div', { class: 'sc-top' }, runBtn, stopBtn, recBtn, ornekSel, savedSel, nameIn,
        h('button', { type: 'button', class: 'btn ghost small', id: 'sc-save', text: 'Kaydet', onclick: saveCurrent }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'sc-del', text: 'Sil', onclick: removeSaved }),
        h('span', { class: 'nw-space' }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'sc-help-btn', text: 'Komutlar', onclick: () => { helpBox.hidden = !helpBox.hidden; } })),
      editor, helpBox, stat, outBox, plotCv,
      h('h3', { class: 'sc-h3', text: 'Eklentiler' }), pluginBox,
      h('div', { class: 'shot-actions' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'sc-clear', text: 'Çıktıyı temizle', onclick: () => { outBox.textContent = ''; plotCv.hidden = true; stat.textContent = ''; } }),
        h('span', { class: 'nw-space' }),
        h('button', { type: 'button', class: 'btn primary small', text: 'Kapat', onclick: () => dlg.close() })));
    dlg.addEventListener('close', () => { host.stop(); if (rec) { rec.off(); rec = null; } dlg.remove(); dlg = null; });
    doc.body.append(dlg);
    dlg.show();
    loadSaved();
    loadPlugins();
    return dlg;
  }

  M3D.ScriptCard = { open, ORNEK };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.ScriptCard;
})(typeof window !== 'undefined' ? window : globalThis);
