/*
 * Tablo ekranı: birkaç sayfadan oluşur (js/tabs.js sekmeleri). "mol" sayfası molekül listesidir: CSV/Excel/SDF içe
 * aktarma, özellik hesabı (ilaç benzerliği, yapısal uyarılar, çözünürlük), toplu kuantum hesabı, süzme. "data" sayfası
 * kaydedilen sonuç listesidir (titreşimler, uyarılmış durumlar, eğriler…). Binlerce satır için sanal kaydırma.
 * Sayfalar diske saklanır (electron/docstore.js, userData/tablolar).
 *
 *   const T = M3D.TableView.create({ els, resolve, engine, safety, onOpen, storage });
 *   T.importFile(dosya)   T.addFromText(metin)   T.compute(onProgress)   T.setFilter(süzgeç)   T.exportData(biçim)
 *   T.saveRow({ key, name, smiles|input, values: [[başlık, değer]] })  → "Kaydedilen veriler" sayfasına satır
 *   T.saveSheet({ origin, name, head, rows })                          → kendi sayfasına liste
 *   T.bind()  → süren iş için bu sayfaya bağlı arayüz (sayfa değişse de sonuç doğru yere yazılır)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const ROW_H = 30;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const SMILES_CHARS = /^[A-Za-z0-9@+\-[\]()\\/%=#$.:*]+$/;
  const looksLikeSmiles = (q) => q && !/\s/.test(q) && SMILES_CHARS.test(q) && /[=#[\]()@]|^[BCNOPSFIbcnops]/.test(q) && q.length >= 2;
  // Başlık/sütun algısı için daha katı: yapısal kanıt (halka, dal, bağ ya da aromatik küçük harf) ister;
  // böylece "SMILES", "Ad", "Name", "CAS" gibi başlık sözcükleri SMILES sanılmaz.
  const structuralSmiles = (q) => looksLikeSmiles(q) && /[=#()\[\]\/\\%@]|[1-9]|[bcnops]/.test(q);

  // Hesaplanan sütunlar: anahtar, başlık, sayısal, ondalık
  const CALC = [
    ['mw', 'MK', 1, 2], ['clogP', 'clogP', 1, 2], ['tpsa', 'TPSA', 1, 1], ['hbd', 'HBD', 1, 0], ['hba', 'HBA', 1, 0],
    ['rotb', 'DönB', 1, 0], ['arom', 'Ar.halka', 1, 0], ['fsp3', 'Fsp³', 1, 2], ['qed', 'QED', 1, 3], ['logS', 'logS', 1, 2],
    ['lipinskiViol', 'Lipinski ihlal', 1, 0], ['alerts', 'Yapısal uyarı', 1, 0], ['pains', 'PAINS', 0, 0],
    ['aqAcute', 'Sucul akut (tahmini)', 0, 0], ['bioaccum', 'Biyobirikim (tahmini)', 0, 0], ['genotox', 'Genotoks uyarı (tahmini)', 1, 0], ['ghs', 'Tehlike', 0, 0],
  ];

  /* ---------- Ayrıştırıcılar ---------- */
  function parseCSV(text) {
    const delim = (text.match(/\t/g) || []).length > (text.match(/,/g) || []).length ? '\t' : (text.match(/;/g) || []).length > (text.match(/,/g) || []).length ? ';' : ',';
    const rows = [];
    let row = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === delim) {
        row.push(cur);
        cur = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cur);
        cur = '';
        if (row.some((x) => x !== '')) rows.push(row);
        row = [];
      } else cur += c;
    }
    if (cur !== '' || row.length) {
      row.push(cur);
      if (row.some((x) => x !== '')) rows.push(row);
    }
    return rows;
  }
  function parseSDF(text) {
    const out = [];
    for (const block of text.split(/\$\$\$\$\r?\n?/)) {
      if (!block.trim()) continue;
      const endIdx = block.indexOf('M  END');
      const molblock = endIdx >= 0 ? block.slice(0, endIdx + 6) + '\n' : '';
      const title = block.split(/\r?\n/)[0].trim();
      const fields = {};
      for (const fm of block.matchAll(/>\s*<([^>]+)>[^\n]*\n([^\n]*)/g)) fields[fm[1].trim()] = fm[2].trim();
      out.push({ molblock, title, fields });
    }
    return out;
  }

  /* ---------- saf yardımcılar (birim testli) ---------- */
  /** Sayı metni → sayı: "1.234,56", "−3,2", "1,2e-5", "12 %". Sayı değilse null. */
  function toNumber(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    let s = String(v == null ? '' : v).trim().replace(/[\u2212\u2013]/g, '-').replace(/[\u00a0\u202f\s]/g, '');
    if (!s || !/^[+-]?[\d.,]+(e[+-]?\d+)?%?$/i.test(s) || !/\d/.test(s)) return null;
    s = s.replace(/%$/, '');
    const c = s.lastIndexOf(',');
    const d = s.lastIndexOf('.');
    if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (c >= 0) { if (s.indexOf(',') !== c) s = s.replace(/,/g, ''); else s = s.replace(',', '.'); } else if (s.indexOf('.') !== d) s = s.replace(/\./g, '');
    const x = Number(s);
    return Number.isFinite(x) ? x : null;
  }
  /** Sütundaki bütün dolu değerler sayıysa sütun sayısaldır. */
  function isNumeric(values) {
    let n = 0;
    for (const v of values) {
      if (v == null || v === '') continue;
      if (toNumber(v) == null) return false;
      n += 1;
    }
    return n > 0;
  }
  /** Boş değerler yönden bağımsız sonda; sayılar sayı gibi, metinler harf sırasıyla. */
  function compare(x, y, numeric, dir) {
    const nx = numeric ? toNumber(x) : x == null || x === '' ? null : String(x);
    const ny = numeric ? toNumber(y) : y == null || y === '' ? null : String(y);
    if (nx == null || ny == null) return nx == null && ny == null ? 0 : nx == null ? 1 : -1;
    return (numeric ? nx - ny : nx.localeCompare(ny, 'tr', { numeric: true })) * dir;
  }
  /** Yeni ad başka sayfada varsa sıra numarası eklenir. */
  function uniqueName(name, taken) {
    if (!taken.includes(name)) return name;
    let k = 2;
    while (taken.includes(`${name} (${k})`)) k += 1;
    return `${name} (${k})`;
  }

  const tr = (s) => (M3D.I18N ? M3D.I18N.t(s) : s);
  const uid = () => `t${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`;
  const CLOSED_MAX = 20;
  const HEAD_WORD = /^(canonical[ _]?)?(smiles|smi|ad|adı|isim|name|title|id|no|molekül|molecule|compound|bileşik|madde|cas|yapı|structure)$/i;
  const LIVE = ['queued', 'preparing', 'running'];
  const EMPTY = { mol: 'CSV, Excel (.xlsx) ya da SDF dosyası içe aktarın.', data: 'Bu sayfada veri yok.' };
  const KEEP = ['name', 'kind', 'saved', 'origin', 'srcCols', 'qmCols', 'nextId', 'computed', 'sortKey', 'sortDir', 'filterPreset', 'charts'];

  function create({ els, resolve, engine, safety, onOpen, onOpenCalc, onChange, num, toast, storage = null }) {
    /*
     * Sayfa: { id, name, kind, srcCols, rows, view, qmCols, sortKey, sortDir, computed, filterPreset, nextId, status }
     * Satır: { id, name, input, smiles, src: {}, props, ghs, calc, key? }
     */
    const make = (over = {}) => ({
      id: uid(), name: '', kind: 'mol', saved: false, origin: null, srcCols: [], qmCols: [], rows: [], view: [], sortKey: null, sortDir: 1,
      computed: false, filterPreset: '', nextId: 1, status: '', top: 0, left: 0, count: 0, busy: 0, loaded: true, stored: false, ...over,
    });
    let sheets = [];
    let S = null; // etkin sayfa
    const closed = []; // kapatılan sayfaların tanımları; dosyaları diskte durur
    const dirty = new Set();
    let indexDirty = false;
    let timer = 0;

    const nextName = () => { let k = 1; while (sheets.some((s) => s.name === `${tr('Sayfa')} ${k}`)) k += 1; return `${tr('Sayfa')} ${k}`; };
    const nameFor = (name) => uniqueName(String(name || nextName()).trim().slice(0, 60) || nextName(), sheets.map((s) => s.name));

    const srcDefs = (s) => s.srcCols.map((c) => ['src:' + c, c]);
    const allCols = (s = S) => (s.kind === 'data' ? srcDefs(s) : [['name', 'Ad'], ['smiles', 'SMILES'], ...s.qmCols.map((c) => [c[0], c[1]]), ...srcDefs(s), ...(s.saved && !s.computed ? [] : CALC.map((c) => [c[0], c[1]]))]);
    const defOf = (key, s = S) => CALC.find((c) => c[0] === key) || s.qmCols.find((c) => c[0] === key);
    /** İçe aktarılan ya da kaydedilen sütun sayısal mı (sayfa değişince yeniden bakılır)? */
    function numericCol(key, s = S) {
      const d = defOf(key, s);
      if (d) return !!d[2];
      if (!key.startsWith('src:')) return false;
      if (!s.numeric) s.numeric = new Map();
      if (!s.numeric.has(key)) { const k = key.slice(4); s.numeric.set(key, isNumeric(s.rows.map((r) => r.src[k]))); }
      return s.numeric.get(key);
    }

    /* ---------- sayfalar ---------- */
    const bar = els.tabs && M3D.Tabs ? M3D.Tabs.create({
      host: els.tabs,
      label: 'Tablo sayfaları',
      addTitle: 'Yeni sayfa',
      onActivate: (id) => activate(id),
      onClose: (id) => close(id),
      onAdd: () => add(),
      onMove: (ids) => { sheets.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); indexDirty = true; draw(); schedule(); },
      onRename: (id, name) => { const s = byId(id); if (!s) return; s.name = uniqueName(name, sheets.filter((x) => x !== s).map((x) => x.name)); if (s.loaded) dirty.add(s); indexDirty = true; draw(); schedule(); },
      menu: (id) => {
        const i = sheets.findIndex((s) => s.id === id);
        return [
          { label: 'Yeni sayfa', run: () => add() },
          { label: 'Yeniden adlandır', key: 'F2', run: () => bar.rename(id) },
          { label: 'Sayfayı çoğalt', disabled: !sheets[i].count, run: () => duplicate(id) },
          'sep',
          { label: 'Kapat', run: () => close(id) },
          { label: 'Diğer sayfaları kapat', disabled: sheets.length < 2, run: () => { for (const s of sheets.filter((x) => x.id !== id)) close(s.id); } },
          { label: 'Kapatılan sayfayı geri aç', disabled: !closed.length, run: () => reopen() },
        ];
      },
    }) : null;
    const byId = (id) => sheets.find((s) => s.id === id) || null;
    function draw() {
      if (bar) bar.set(sheets.map((s) => ({ id: s.id, title: s.name, tip: `${s.name} · ${num(s.loaded ? s.rows.length : s.count, 0)} ${tr('satır')}`, icon: s.kind === 'data' ? 'data' : 'mol', busy: s.busy > 0 })), S && S.id);
    }
    function touch(s) {
      s.numeric = null;
      s.count = s.rows.length;
      dirty.add(s);
      indexDirty = true;
      schedule();
    }
    function show(s) {
      if (S && S !== s) { S.top = els.scroll.scrollTop; S.left = els.scroll.scrollLeft; }
      S = s;
      els.status.textContent = s.status || (s.rows.length ? `${num(s.rows.length, 0)} satır` : EMPTY[s.kind]);
      els.filter.value = s.filterPreset || '';
      applyFilter(s);
      els.scroll.scrollTop = s.top;
      els.scroll.scrollLeft = s.left;
      drawVisible();
      enable();
      draw();
    }
    async function ensure(s) {
      if (s.loaded) return s;
      let d = null;
      try { d = await storage.read(s.id); } catch { /* aşağıda bildirilir */ }
      if (!d) toast(tr('Tablo sayfası okunamadı; dosyası silinmeden kenara ayrıldı.'), 'error');
      fill(s, d || {});
      return s;
    }
    function fill(s, d) {
      for (const k of KEEP) if (d[k] !== undefined) s[k] = d[k];
      s.rows = Array.isArray(d.rows) ? d.rows : [];
      for (const r of s.rows) {
        if (!r.src) r.src = {};
        // Uygulama kapanınca kuyrukta kalan satır: sonucu bu sayfaya artık kendiliğinden yazılmaz
        if (r.calc && LIVE.includes(r.calc.status)) r.calc = { ...r.calc, status: 'interrupted', text: 'Yarıda kaldı' };
      }
      s.nextId = Math.max(Number(s.nextId) || 1, ...s.rows.map((r) => (Number(r.id) || 0) + 1).slice(-1), 1);
      s.count = s.rows.length;
      s.loaded = true;
      s.numeric = null;
    }
    async function activate(id) {
      const s = byId(id);
      if (!s || s === S) return !!s;
      await ensure(s);
      if (byId(id)) show(s);
      return true;
    }
    function add(over = {}, { quiet = false } = {}) {
      const s = make({ ...over, name: nameFor(over.name) });
      sheets.push(s);
      for (const x of sheets) if (x.loaded && !x.stored) dirty.add(x); // boş ama adlandırılmış sayfa da saklanır
      indexDirty = true;
      if (quiet) draw(); else show(s);
      schedule();
      return s;
    }
    /** İçe aktarma ve ekleme için molekül sayfası: etkin sayfa boşsa o (adıyla birlikte), değilse yenisi. */
    function molSheet(name, { append = false } = {}) {
      if (S.kind === 'mol' && !S.saved && (append || !S.rows.length)) { if (name && !S.rows.length) { S.name = uniqueName(String(name).slice(0, 60), sheets.filter((x) => x !== S).map((x) => x.name)); indexDirty = true; } return S; }
      return add({ name });
    }
    function close(id) {
      const s = byId(id);
      if (!s) return;
      const i = sheets.indexOf(s);
      sheets.splice(i, 1);
      if (s.count || (s.loaded && s.rows.length)) {
        closed.push({ s, i });
        if (closed.length > CLOSED_MAX) { const old = closed.shift().s; dirty.delete(old); if (storage) storage.remove(old.id).catch(() => {}); }
        toast(`“${s.name}” sayfası kapatıldı. Sekmelerin sağ tık menüsünden geri açılabilir.`);
      } else { dirty.delete(s); if (storage && s.stored) storage.remove(s.id).catch(() => {}); }
      if (!sheets.length) sheets.push(make({ name: nameFor() }));
      indexDirty = true;
      if (s === S) activate((sheets[i] || sheets[i - 1] || sheets[0]).id); else draw();
      schedule();
    }
    async function reopen() {
      const c = closed.pop();
      if (!c) return false;
      const only = sheets.length === 1 && !sheets[0].count && sheets[0].kind === 'mol' ? sheets[0] : null;
      c.s.name = uniqueName(c.s.name, sheets.filter((x) => x !== only).map((x) => x.name));
      sheets.splice(Math.min(c.i, sheets.length), 0, c.s);
      if (only) sheets.splice(sheets.indexOf(only), 1);
      indexDirty = true;
      await ensure(c.s);
      show(c.s);
      schedule();
      return true;
    }
    async function duplicate(id) {
      const s = byId(id);
      if (!s) return;
      await ensure(s);
      const n = add({ name: s.name }, { quiet: true });
      const name = n.name;
      fill(n, JSON.parse(pack(s)));
      Object.assign(n, { name, saved: false, origin: null });
      touch(n);
      show(n);
    }

    /* ---------- saklama ---------- */
    const pack = (s) => JSON.stringify({ v: 1, ...Object.fromEntries(KEEP.map((k) => [k, s[k]])), rows: s.rows });
    const info = (s) => ({ title: s.name, kind: s.kind, saved: s.saved || undefined, origin: s.origin || undefined, count: s.count });
    const indexOf = () => ({ active: S && S.id, order: sheets.map((s) => s.id), closed: closed.map((c) => c.s.id), items: Object.fromEntries([...sheets, ...closed.map((c) => c.s)].map((s) => [s.id, info(s)])) });
    function schedule() {
      if (!storage || timer) return;
      timer = setTimeout(() => { timer = 0; flush(); }, 1500);
    }
    let failed = false;
    async function flush() {
      if (!storage) return;
      for (const s of [...dirty]) {
        dirty.delete(s);
        if (!s.loaded) continue;
        try { await storage.write(s.id, pack(s)); s.stored = true; } catch (e) {
          dirty.add(s);
          if (!failed) { failed = true; toast(`Tablo diske yazılamadı: ${(e && e.message) || e}`, 'error'); }
        }
      }
      if (indexDirty) { indexDirty = false; try { await storage.setIndex(indexOf()); } catch { indexDirty = true; } }
    }
    /** Pencere kapanırken: bekleyen sayfalar tek seferde, beklenerek yazılır. */
    function flushSync() {
      if (!storage || !storage.flushSync || (!dirty.size && !indexDirty)) return;
      const list = [...dirty].filter((s) => s.loaded).map((s) => { s.stored = true; return [s.id, pack(s)]; });
      dirty.clear();
      storage.flushSync(list, indexOf());
      indexDirty = false;
    }
    /** Açılış: sayfaların adları gelir, verisi sayfa açılınca okunur. */
    let restoring = null;
    function restore() {
      restoring = restoring || (async () => {
        if (!storage) return 0;
        const idx = await storage.index().catch(() => null);
        if (!idx || !idx.order.length) return 0;
        const from = (id) => { const it = idx.items[id] || {}; return make({ id, name: String(it.title || tr('Sayfa')).slice(0, 60), kind: it.kind === 'data' ? 'data' : 'mol', saved: !!it.saved, origin: it.origin || null, count: Number(it.count) || 0, loaded: false, stored: true }); };
        const mine = sheets.filter((s) => s.rows.length);
        sheets = [...idx.order.map(from), ...mine];
        for (const id of idx.closed || []) closed.push({ s: from(id), i: sheets.length });
        const first = mine[mine.length - 1] || byId(idx.active) || sheets[0];
        await ensure(first);
        show(first);
        return sheets.length;
      })();
      return restoring;
    }

    /* ---------- durum satırı ---------- */
    function setStatus(t, s = S) {
      s.status = t;
      if (s === S) els.status.textContent = t;
    }
    function enable() {
      const has = S.rows.length > 0;
      const mol = S.kind === 'mol';
      els.compute.disabled = !has || !mol || !engine();
      els.compute.hidden = els.filter.hidden = !mol;
      els.exportBtn.disabled = !has;
      if (els.chartsBtn) els.chartsBtn.disabled = !has;
      if (els.sarBtn) els.sarBtn.disabled = !has || !mol;
      els.clear.disabled = !has;
      els.filter.disabled = !S.computed;
      if (onChange) onChange(has && mol);
    }

    /* ---------- Toplu hesap (js/calc-batch.js) ---------- */
    function setCalcColumns(cols, label, s = S) {
      s.qmCols = [['qm:status', `Hesap: ${label}`, 0, 0], ...cols.map((c) => [`qm:${c.key}`, c.label, 1, c.digits])];
      for (const r of s.rows) r.calc = null;
      if (s.sortKey && s.sortKey.startsWith('qm:')) s.sortKey = null;
      touch(s);
      if (s === S) { applyFilter(); render(); }
    }
    let redraw = 0;
    function setCalc(id, value, s = S) {
      const r = s.rows.find((x) => x.id === id);
      if (!r) return;
      r.calc = value;
      touch(s);
      if (s === S && !redraw) redraw = setTimeout(() => { redraw = 0; if (S.sortKey && S.sortKey.startsWith('qm:')) applyFilter(); else drawVisible(); }, 60);
    }
    const setBusy = (s, on) => { s.busy = Math.max(0, s.busy + (on ? 1 : -1)); draw(); };
    /** Süren işin sayfası: sayfa değişse ya da kapatılsa da değerler kendi satırlarına yazılır. */
    function bind(s = S) {
      return {
        id: s.id, batchRows: () => s.view.slice(), setCalcColumns: (c, l) => setCalcColumns(c, l, s), setCalc: (id, v) => setCalc(id, v, s),
        setStatus: (t) => setStatus(t, s), setBusy: (on) => setBusy(s, on),
      };
    }

    /* ---------- İçe aktarma ---------- */
    const newRow = (s, it) => ({ id: s.nextId++, name: it.name || '', input: it.input, smiles: it.smiles || '', src: it.src || {}, props: null, ghs: '', ...(it.cid ? { cid: it.cid } : {}), ...(it.key ? { key: it.key } : {}) });
    function detectCol(body, header, test, names) {
      // Başlık adından
      for (let i = 0; i < header.length; i++) if (names.some((n) => String(header[i]).toLowerCase().includes(n))) return i;
      // İçerikten (test varsa)
      if (test) {
        const sample = body.slice(0, 20);
        for (let i = 0; i < (header.length || 0); i++) if (sample.filter((r) => test(r[i])).length > sample.length / 2) return i;
      }
      return -1;
    }
    const distinct = (heads) => { const seen = []; for (const h of heads) seen.push(uniqueName(h, seen)); return seen; };
    /** Izgara → { cols, list }. SMILES ya da ad sütunu yoksa hata verir (veri sayfası olarak açılabilir). */
    function readGrid(grid) {
      if (!grid.length) throw new Error('Dosya boş.');
      // Başlık satırı: ilk satırda SMILES yoksa başlık kabul edilir
      // ("IC50" gibi sütun adları SMILES'a benzer; bilinen bir başlık sözcüğü varsa satır başlıktır)
      const firstHasSmiles = !grid[0].some((c) => HEAD_WORD.test(String(c == null ? '' : c).trim())) && grid[0].some((c) => structuralSmiles(String(c == null ? '' : c)));
      const header = firstHasSmiles ? grid[0].map((_, i) => `Sütun ${i + 1}`) : grid[0];
      const body = firstHasSmiles ? grid : grid.slice(1);
      const smiCol = detectCol(body, header, (v) => structuralSmiles(String(v == null ? '' : v)), ['smiles', 'smi', 'yapı', 'structure', 'canonical']);
      const nameCol = detectCol(body, header, null, ['name', 'ad', 'isim', 'title', 'id', 'molecule', 'compound', 'cas']);
      if (smiCol < 0 && nameCol < 0) throw new Error('SMILES ya da ad sütunu bulunamadı.');
      const srcIdx = header.map((_, i) => i).filter((i) => i !== smiCol && i !== nameCol);
      const cols = distinct(srcIdx.map((i, k) => String(header[i] || '').trim() || `Sütun ${k + 1}`));
      const cell = (r, i) => String(r[i] == null ? '' : r[i]).trim();
      const list = body.map((r) => {
        const smi = smiCol >= 0 ? cell(r, smiCol) : '';
        const name = nameCol >= 0 ? cell(r, nameCol) : '';
        const src = {};
        srcIdx.forEach((i, k) => (src[cols[k]] = cell(r, i)));
        return { name, input: smi || name, smiles: smi, src };
      });
      return { cols, list };
    }

    async function importFile(file) {
      const name = file.name.toLowerCase();
      const title = file.name.replace(/\.[^.]+$/, '');
      setStatus(`“${file.name}” okunuyor…`);
      let got;
      let grid = null;
      try {
        if (name.endsWith('.sdf') || name.endsWith('.sd')) {
          const mols = parseSDF(await file.text());
          if (!mols.length) throw new Error('SDF’de molekül bulunamadı.');
          const cols = [...new Set(mols.flatMap((m) => Object.keys(m.fields)))].slice(0, 12);
          got = { cols, list: mols.map((m) => ({ name: m.fields.Name || m.fields.name || m.fields.ID || m.title || '', input: m.molblock, src: Object.fromEntries(cols.map((f) => [f, m.fields[f] || ''])) })) };
        } else if (name.endsWith('.smi')) {
          const list = (await file.text()).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const [smi, ...rest] = l.split(/\s+/); return { name: rest.join(' '), input: smi, smiles: looksLikeSmiles(smi) ? smi : '' }; });
          got = { cols: [], list };
        } else {
          grid = name.endsWith('.xlsx') ? (await M3D.Xlsx.parse(await file.arrayBuffer())).rows : parseCSV(await file.text());
          got = readGrid(grid);
        }
      } catch (e) {
        // Molekül listesi değil ama sayı tablosu: veri sayfası olarak açılır
        if (grid && grid.length > 1 && grid[0].length > 1 && /sütunu bulunamadı/.test(e.message)) {
          setStatus('');
          show(dataSheet({ name: title, head: grid[0], rows: grid.slice(1) }));
          return;
        }
        setStatus(`İçe aktarılamadı: ${e.message}`);
        toast(`İçe aktarılamadı: ${e.message}`, 'error');
        return;
      }
      if (S.status && S.rows.length) S.status = '';
      const s = molSheet(title);
      s.srcCols = got.cols;
      s.rows = [];
      s.nextId = 1;
      for (const it of got.list) s.rows.push(newRow(s, it));
      s.computed = false;
      s.filterPreset = '';
      els.filter.value = '';
      afterLoad(s);
    }
    function addFromText(text) {
      const list = [];
      for (const line of text.split(/\r?\n/)) {
        const t = line.trim();
        if (t) list.push({ name: looksLikeSmiles(t) ? '' : t, input: t, smiles: looksLikeSmiles(t) ? t : '' });
      }
      if (!list.length) return;
      const s = molSheet(null, { append: true });
      for (const it of list) s.rows.push(newRow(s, it));
      s.computed = false;
      afterLoad(s);
    }
    function afterLoad(s) {
      if (!s.rows.some((r) => r.calc)) { s.qmCols = []; for (const r of s.rows) r.calc = null; }
      s.sortKey = null;
      touch(s);
      if (s !== S) show(s); else applyFilter();
      setStatus(`${num(s.rows.length, 0)} satır içe aktarıldı. “Özellikleri hesapla” ile ilaç benzerliği, uyarılar ve çözünürlük hesaplanır.`, s);
      if (M3D.Activity && s.rows.length) M3D.Activity.log({ type: 'analysis', action: 'table', title: `${num(s.rows.length, 0)} molekül`, detail: 'Tablo' });
      enable();
      draw();
    }

    /* ---------- Kaydedilen veriler ---------- */
    const cellIn = (v) => (v == null ? '' : typeof v === 'number' ? (Number.isFinite(v) ? v : '') : String(v));
    /** Tek molekülün ya da hesabın değerleri: "Kaydedilen veriler" sayfasında bir satır; aynı anahtarlı satır güncellenir. */
    async function saveRow({ key, name, smiles = '', input = '', cid = null, calcId = null, values: raw }) {
      if (restoring) await restoring;
      const values = raw.map(([k, v]) => [tr(k), typeof v === 'string' ? tr(v) : v]); // başlıklar arayüz dilinde saklanır
      let s = sheets.find((x) => x.saved);
      if (!s) s = add({ name: tr('Kaydedilen veriler'), saved: true }, { quiet: true });
      await ensure(s);
      const vals = values.filter(([, v]) => v != null && v !== '' && !Number.isNaN(v));
      for (const [label] of vals) if (!s.srcCols.includes(label)) s.srcCols.push(label);
      let r = key ? s.rows.find((x) => x.key === key) : null;
      const updated = !!r;
      if (!r) { r = newRow(s, { name, input: smiles || input || name, smiles, cid, key }); s.rows.push(r); }
      if (calcId) r.job = calcId;
      for (const [label, v] of vals) r.src[label] = cellIn(v);
      s.status = '';
      touch(s);
      if (s === S) show(s); else draw();
      return { sheet: s.name, updated };
    }
    function dataSheet({ name, head, rows, origin = null }) {
      const cols = distinct(head.map((h, i) => String(h == null ? '' : h).trim() || `Sütun ${i + 1}`));
      let s = origin ? sheets.find((x) => x.origin === origin) : null;
      const updated = !!s;
      if (!s) s = add({ name, kind: 'data', origin }, { quiet: true });
      Object.assign(s, { kind: 'data', loaded: true, srcCols: cols, qmCols: [], rows: [], nextId: 1, computed: false, filterPreset: '', status: '' });
      if (s.sortKey && !cols.includes(s.sortKey.slice(4))) s.sortKey = null;
      for (const r of rows) s.rows.push({ id: s.nextId++, src: Object.fromEntries(cols.map((c, i) => [c, cellIn(r[i])])) });
      touch(s);
      s.updated = updated;
      return s;
    }
    /** Liste: kendi sayfasına yazılır; aynı kaynaktan (origin) yeniden kaydedilirse o sayfa yenilenir. */
    async function saveSheet(o) {
      if (restoring) await restoring;
      const s = dataSheet(o);
      if (s === S) show(s); else draw();
      return { sheet: s.name, updated: s.updated, id: s.id };
    }

    /* ---------- Hesaplama ---------- */
    async function compute(onProgress) {
      const E = engine();
      if (!E) return toast('Kimya motoru hazır değil.', 'error');
      const s = S;
      setBusy(s, true);
      try {
        // Önce ad/numara-only satırları SMILES’a çöz
        setStatus('Yapılar çözümleniyor…', s);
        for (const r of s.rows) {
          if (!r.smiles && !M3D.ChemCore?.isMolblock?.(r.input)) {
            const res = await resolve(r.input).catch(() => null);
            if (res) {
              r.smiles = res.smiles;
              r.input = res.smiles;
              r.cid = res.cid;
              if (!r.name) r.name = res.name || '';
            }
          }
        }
        const todo = s.rows.filter((r) => r.smiles || M3D.ChemCore?.isMolblock?.(r.input));
        const CH = 150;
        let done = 0;
        for (let i = 0; i < todo.length; i += CH) {
          const chunk = todo.slice(i, i + CH);
          const res = await E.profileBatch(chunk.map((r) => ({ id: r.id, input: r.input }))).catch(() => []);
          const byRow = new Map(res.map((x) => [x.id, x]));
          for (const r of chunk) {
            const p = byRow.get(r.id);
            r.props = p && p.ok ? p : null;
          }
          done += chunk.length;
          if (onProgress) onProgress(done, todo.length);
          setStatus(`Hesaplanıyor… ${num(done, 0)} / ${num(todo.length, 0)}`, s);
          await new Promise((res2) => setTimeout(res2, 0));
        }
        // GHS/tehlike sütunu (varsa kütüphane güvenlik verisinden)
        const SF = safety();
        if (SF) {
          for (const r of s.rows) {
            let cid = r.cid;
            if (!cid && r.smiles) {
              const x = await M3D.Sources.xlLookup(r.smiles).catch(() => null);
              cid = x && x.cid;
            }
            if (cid) {
              const row = await SF.get(cid).catch(() => null);
              r.ghs = row && row.sig ? SF.signal(row.sig) : '';
            }
          }
        }
        s.computed = true;
        touch(s);
        if (s === S) applyFilter();
        const bad = s.rows.filter((r) => !r.props).length;
        setStatus(`${num(s.rows.length - bad, 0)} molekül hesaplandı${bad ? `, ${num(bad, 0)} çözümlenemedi` : ''}. Sütun başlığına tıklayarak sıralayın.`, s);
        if (s === S) enable();
      } finally { setBusy(s, false); }
    }

    /* ---------- Süzme ve sıralama ---------- */
    function cellValue(r, key) {
      if (key === 'name') return r.name;
      if (key === 'smiles') return r.smiles || (M3D.ChemCore?.isMolblock?.(r.input) ? '(yapı)' : r.input);
      if (key.startsWith('src:')) { const v = r.src[key.slice(4)]; return v == null ? '' : v; }
      if (key === 'ghs') return r.ghs || '';
      if (key === 'qm:status') return r.calc ? r.calc.text : '';
      if (key.startsWith('qm:')) return r.calc && r.calc.values ? r.calc.values[key.slice(3)] : null;
      if (key === 'pains') return r.props ? (r.props.pains ? 'var' : '') : '';
      if (key === 'bioaccum') return r.props ? (r.props.bioaccum ? 'var' : '') : '';
      if (key === 'aqAcute') return r.props ? r.props.aqAcute || '' : '';
      return r.props ? r.props[key] : null;
    }
    const PRESETS = {
      lipinski: (r) => r.props && r.props.lipinskiViol <= 1,
      lead: (r) => r.props && r.props.qed >= 0.5,
      nopains: (r) => r.props && !r.props.pains,
      noalert: (r) => r.props && r.props.alerts === 0,
    };
    function applyFilter(s = S) {
      const f = s.kind === 'mol' && PRESETS[s.filterPreset];
      s.view = f ? s.rows.filter(f) : s.rows.slice();
      if (s.pick) s.view = s.view.filter((r) => s.pick.has(r.id));   // haritadan seçim (geçici, diske yazılmaz)
      if (s.sortKey) {
        const n = numericCol(s.sortKey, s);
        s.view.sort((a, b) => compare(cellValue(a, s.sortKey), cellValue(b, s.sortKey), n, s.sortDir));
      }
      if (s !== S) return;
      render();
      els.filter.disabled = !s.computed;
    }
    function setFilter(preset) {
      S.filterPreset = preset;
      dirty.add(S);
      applyFilter();
      schedule();
      setStatus(`${num(S.view.length, 0)} / ${num(S.rows.length, 0)} satır gösteriliyor.`);
    }
    /** Haritadan gelen satır seçimi: yalnız bu satırlar gösterilir (null → süzgeç kalkar). */
    function setPick(ids) {
      S.pick = ids && ids.length ? new Set(ids) : null;
      applyFilter();
      setStatus(S.pick ? `${num(S.view.length, 0)} / ${num(S.rows.length, 0)} satır (haritadan seçildi).` : `${num(S.view.length, 0)} / ${num(S.rows.length, 0)} satır gösteriliyor.`);
    }
    /** SAR ve harita için görünen satırlar: kimlik, ad, yapı ve sayısal sütun değerleri. */
    function sarRows() {
      const cols = allCols().filter(([key]) => key !== 'smiles' && numericCol(key));
      return {
        columns: cols.map(([key, label]) => ({ key, label })),
        rows: S.view.map((r) => ({
          id: r.id, name: r.name || '', smiles: r.smiles || '',
          input: r.smiles || (M3D.ChemCore && M3D.ChemCore.isMolblock && M3D.ChemCore.isMolblock(r.input) ? r.input : ''),
          values: Object.fromEntries(cols.map(([key]) => [key, toNumber(cellValue(r, key))])),
        })),
      };
    }
    function sortBy(key, dir) {
      if (dir) { S.sortKey = key; S.sortDir = dir; } else if (S.sortKey === key) S.sortDir = -S.sortDir;
      else {
        S.sortKey = key;
        S.sortDir = 1;
      }
      dirty.add(S);
      schedule();
      applyFilter();
    }

    /* ---------- Sanal kaydırmalı çizim ---------- */
    const loc = () => (M3D.I18N ? M3D.I18N.locale : 'tr-TR');
    const showRaw = (v) => (typeof v === 'number' ? (v !== 0 && (Math.abs(v) < 1e-4 || Math.abs(v) >= 1e12) ? v.toExponential(6).replace(/\.?0+e/, 'e').replace('.', loc() === 'tr-TR' ? ',' : '.') : v.toLocaleString(loc(), { maximumSignificantDigits: 12, useGrouping: false })) : v);
    const widthOf = (key) => (key === 'name' ? 180 : key === 'smiles' ? 150 : key.startsWith('src:') ? 128 : key.startsWith('qm:') ? 118 : 90);
    function headerHTML(cols) {
      return `<div class="trow thead" role="row">${cols
        .map(([key, label]) => `<div class="tcell${key.startsWith('qm:') ? ' tcell-qm' : ''}${key.startsWith('src:') ? ' tcell-src' : ''}${S.sortKey === key ? ' sorted ' + (S.sortDir > 0 ? 'asc' : 'desc') : ''}" role="columnheader"${key.startsWith('src:') ? ' data-noi18n' : ''} data-sort="${esc(key)}" title="${esc(label)}">${esc(label)}</div>`)
        .join('')}</div>`;
    }
    function render() {
      els.sizer.style.height = `${S.view.length * ROW_H + ROW_H}px`;
      drawVisible();
    }
    function drawVisible() {
      if (!S) return;
      const { view } = S;
      const cols = allCols();
      const min = cols.reduce((a, [k]) => a + widthOf(k), 0);
      els.sizer.style.width = els.rows.style.minWidth = `${min}px`;
      const top = els.scroll.scrollTop;
      const h = els.scroll.clientHeight;
      const start = Math.max(0, Math.floor(top / ROW_H) - 4);
      const end = Math.min(view.length, Math.ceil((top + h) / ROW_H) + 4);
      let html = view.length || S.kind === 'mol' ? headerHTML(cols) : '';
      const number = cols.map(([key]) => numericCol(key));
      for (let i = start; i < end; i++) {
        const r = view[i];
        html += `<div class="trow${canOpen(r) ? '' : ' flat'}" role="row" data-id="${r.id}" style="top:${(i + 1) * ROW_H}px">`;
        cols.forEach(([key], c) => {
          const v = cellValue(r, key);
          const dec = defOf(key);
          let disp = v;
          if (dec && dec[2] && v != null && v !== '') disp = key.startsWith('qm:') && M3D.QMUnits ? M3D.QMUnits.fmt(Number(v), dec[3]) : num(Number(v), dec[3]);
          else if (key.startsWith('src:')) disp = showRaw(v);
          const job = key === 'name' && r.job;
          const cls = (key === 'smiles' ? ' mono small' : number[c] ? ' numeric' : '') + (key.startsWith('qm:') ? ' tcell-qm' : '') + (key.startsWith('src:') ? ' tcell-src' : '');
          const warn =
            (key === 'pains' && v === 'var') ||
            (key === 'alerts' && Number(v) > 0) ||
            (key === 'lipinskiViol' && Number(v) > 1) ||
            (key === 'genotox' && Number(v) > 0) ||
            (key === 'bioaccum' && v === 'var') ||
            (key === 'aqAcute' && v) ||
            (key === 'qm:status' && r.calc && ['error', 'skipped', 'interrupted'].includes(r.calc.status)) ||
            (key === 'qm:imag' && Number(v) > 0)
              ? ' warn'
              : '';
          const qs = key === 'qm:status' && r.calc;
          const calcId = qs ? r.calc.id : job;
          const tip = qs ? [r.calc.note, r.calc.id ? 'Hesabı aç' : ''].filter(Boolean).join(' · ') || disp : job ? `${disp} · ${tr('Hesabı aç')}` : disp;
          html += `<div class="tcell${cls}${warn}${calcId ? ' tcell-open' : ''}" role="cell"${key.startsWith('src:') || key === 'name' || key === 'smiles' ? ' data-noi18n' : ''}${calcId ? ` data-calc="${esc(calcId)}"` : ''} title="${esc(tip)}">${esc(disp)}</div>`;
        });
        html += '</div>';
      }
      els.rows.innerHTML = html;
    }

    /* ---------- Dışa aktarma ---------- */
    function matrix() {
      const cols = allCols();
      const head = cols.map((c) => c[1]);
      const number = cols.map(([key]) => numericCol(key));
      const body = S.view.map((r) =>
        cols.map(([key], c) => {
          const v = cellValue(r, key);
          return number[c] && v != null && v !== '' ? toNumber(v) : v == null ? '' : String(v);
        }),
      );
      return { head, body };
    }
    function exportData(fmt) {
      const { head, body } = matrix();
      if (fmt === 'csv') {
        const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
        return { text: [head, ...body].map((r) => r.map(q).join(',')).join('\r\n'), ext: 'csv', name: 'Metin (CSV)' };
      }
      if (fmt === 'xlsx') return { bytes: M3D.Xlsx.build([head, ...body], 'Analiz'), ext: 'xlsx', name: 'Excel' };
      if (fmt === 'sdf') {
        let sdf = '';
        for (const r of S.view) {
          if (!r.smiles && !M3D.ChemCore?.isMolblock?.(r.input)) continue;
          // Yapı yoksa boş molblock yerine SMILES’ı özellik olarak yaz
          sdf += `${r.name || ''}\n  MolView\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END\n`;
          sdf += `>  <Ad>\n${r.name || ''}\n\n>  <SMILES>\n${r.smiles || ''}\n\n`;
          for (const [key, label] of [...S.qmCols, ...srcDefs(S)]) { const v = cellValue(r, key); if (v != null && v !== '') sdf += `>  <${label}>\n${v}\n\n`; }
          if (r.props) for (const [key, label] of CALC) if (r.props[key] != null) sdf += `>  <${label}>\n${r.props[key]}\n\n`;
          sdf += '$$$$\n';
        }
        return { text: sdf, ext: 'sdf', name: 'SDF yapı dosyası' };
      }
      return { rows: S.view.length, head, body };
    }

    /** Sayfayı boşaltır; önceki hâli kapatılan sayfalar arasında durur ve geri açılabilir. */
    function clear() {
      const old = S;
      const i = sheets.indexOf(old);
      const n = make({ name: old.name, kind: 'mol', saved: old.saved });
      sheets.splice(i, 1, n);
      if (old.rows.length) {
        old.saved = false;
        closed.push({ s: old, i });
        dirty.add(old);
        toast(`“${old.name}” sayfası temizlendi. Eski hâli sekmelerin sağ tık menüsünden geri açılabilir.`);
      }
      dirty.add(n);
      indexDirty = true;
      S = null;
      show(n);
      schedule();
    }

    /* ---------- Satır ve sütun işlemleri ---------- */
    const canOpen = (r) => !!(r && (r.smiles || r.input) && S.kind === 'mol');
    function removeRow(id) {
      S.rows = S.rows.filter((r) => r.id !== id);
      touch(S);
      applyFilter();
      enable();
      draw();
    }
    function removeCol(key) {
      const k = key.slice(4);
      S.srcCols = S.srcCols.filter((c) => c !== k);
      for (const r of S.rows) delete r.src[k];
      if (S.sortKey === key) S.sortKey = null;
      touch(S);
      applyFilter();
    }
    function openRow(r) {
      if (!r || !onOpen) return;
      if (r.smiles || M3D.ChemCore?.isMolblock?.(r.input)) onOpen(r);
      else if (r.input) resolve(r.input).then((x) => { if (x) onOpen({ ...r, smiles: x.smiles, cid: x.cid }); }).catch(() => {});
    }

    els.scroll.addEventListener('scroll', () => drawVisible());
    els.rows.addEventListener('click', (e) => {
      const th = e.target.closest('[data-sort]');
      if (th) return sortBy(th.dataset.sort);
      const cell = e.target.closest('[data-calc]');
      if (cell && onOpenCalc) return onOpenCalc(cell.dataset.calc);
      const row = e.target.closest('.trow[data-id]');
      if (row && canOpen(S.rows[0] || null)) openRow(S.rows.find((x) => x.id === Number(row.dataset.id)));
    });
    els.rows.addEventListener('contextmenu', (e) => {
      if (!bar) return;
      const at = { x: e.clientX, y: e.clientY };
      const th = e.target.closest('[data-sort]');
      const row = e.target.closest('.trow[data-id]');
      if (!th && !row) return;
      e.preventDefault();
      if (th) {
        const key = th.dataset.sort;
        bar.menu([
          { label: 'Artan sırala', run: () => sortBy(key, 1) },
          { label: 'Azalan sırala', run: () => sortBy(key, -1) },
          { label: 'Sırasız', disabled: !S.sortKey, run: () => { S.sortKey = null; dirty.add(S); schedule(); applyFilter(); } },
          'sep',
          { label: 'Sütunu sil', disabled: !key.startsWith('src:'), run: () => removeCol(key) },
        ], at, null);
        return;
      }
      const r = S.rows.find((x) => x.id === Number(row.dataset.id));
      const job = r.job || (r.calc && r.calc.id);
      bar.menu([
        { label: 'Molekülü aç', disabled: !canOpen(r), run: () => openRow(r) },
        { label: 'Hesabı aç', disabled: !job || !onOpenCalc, run: () => onOpenCalc(job) },
        'sep',
        { label: 'Satırı sil', run: () => removeRow(r.id) },
      ], at, null);
    });

    const first = make({ name: nextName() });
    sheets.push(first);
    S = first;
    draw();

    return {
      batchRows: () => S.view.slice(), setCalcColumns, setCalc, setStatus: (t) => setStatus(t), importFile, addFromText, compute, setFilter, sortBy, exportData, clear, bind,
      saveRow, saveSheet, addSheet: () => add().id, activate, close, reopen, restore, flush, flushSync, removeRow, removeCol, show: () => show(S), matrix, setPick, sarRows,
      picked: () => (S.pick ? [...S.pick] : null), openId: (id) => { const r = S.rows.find((x) => x.id === id); if (r && canOpen(r)) openRow(r); }, canOpenId: (id) => { const r = S.rows.find((x) => x.id === id); return !!r && canOpen(r); },
      hasRows: () => S.rows.length > 0, viewCount: () => S.view.length, isComputed: () => S.computed, render,
      numeric: (label) => { const c = allCols().find((x) => x[1] === label); return !!c && numericCol(c[0]); },
      openRow: (i) => openRow(S.view[i]), canOpen: (i) => canOpen(S.view[i]),
      get sheet() { return S; },
      get sheets() { return sheets.map((s) => ({ id: s.id, name: s.name, kind: s.kind, saved: s.saved, count: s.loaded ? s.rows.length : s.count, active: s === S })); },
    };
  }

  M3D.TableView = { create, looksLikeSmiles, parseCSV, parseSDF, toNumber, isNumeric, compare, uniqueName };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.TableView;
})(typeof window !== 'undefined' ? window : globalThis);
