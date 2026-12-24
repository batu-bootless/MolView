/*
 * Toplu molekül analizi tablosu: CSV/Excel/SDF içe aktarma, özellik hesabı (ilaç benzerliği, yapısal
 * uyarılar, çözünürlük), sıralama, süzme, dışa aktarma. Binlerce satır için sanal kaydırma.
 *
 *   const T = M3D.TableView.create({ els, resolve, engine, safety, onOpen });
 *   T.importRows(rows, { smiles, name })   T.compute(onProgress)   T.filter(preset)   T.exportData(fmt)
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

  function create({ els, resolve, engine, safety, onOpen, onOpenCalc, onChange, num, toast }) {
    let srcCols = []; // içe aktarılan ek sütun başlıkları
    let rows = []; // { id, name, input, smiles, src:{}, props:{}, ghs, filtered }
    let view = []; // süzülmüş + sıralı satır dizisi
    let sortKey = null;
    let sortDir = 1;
    let computed = false;
    let filterPreset = '';
    let nextId = 1;

    let qmCols = []; // toplu hesabın sütunları: [anahtar, başlık, sayısal, ondalık] (js/calc-batch.js)

    const allCols = () => [['name', 'Ad'], ['smiles', 'SMILES'], ...qmCols.map((c) => [c[0], c[1]]), ...srcCols.map((c) => ['src:' + c, c]), ...CALC.map((c) => [c[0], c[1]])];
    const defOf = (key) => CALC.find((c) => c[0] === key) || qmCols.find((c) => c[0] === key);

    function setStatus(t) {
      els.status.textContent = t;
    }
    function enable() {
      const has = rows.length > 0;
      els.compute.disabled = !has || !engine();
      els.exportBtn.disabled = !has;
      els.clear.disabled = !has;
      els.filter.disabled = !computed;
      if (onChange) onChange(has);
    }

    /* ---------- Toplu hesap (js/calc-batch.js) ---------- */
    function setCalcColumns(cols, label) {
      qmCols = [['qm:status', `Hesap: ${label}`, 0, 0], ...cols.map((c) => [`qm:${c.key}`, c.label, 1, c.digits])];
      for (const r of rows) r.calc = null;
      if (sortKey && sortKey.startsWith('qm:')) sortKey = null;
      render();
    }
    let redraw = 0;
    function setCalc(id, value) {
      const r = rows.find((x) => x.id === id);
      if (!r) return;
      r.calc = value;
      if (!redraw) redraw = setTimeout(() => { redraw = 0; if (sortKey && sortKey.startsWith('qm:')) applyFilter(); else drawVisible(); }, 60);
    }
    function dropCalc() { qmCols = []; for (const r of rows) r.calc = null; }

    /* ---------- İçe aktarma ---------- */
    function addStructures(list) {
      // list: [{ name, input(smiles ya da molblock), src:{} }]
      for (const it of list) rows.push({ id: nextId++, name: it.name || '', input: it.input, smiles: looksLikeSmiles(it.input) ? it.input : '', src: it.src || {}, props: null, ghs: '' });
    }
    function importFromGrid(grid) {
      if (!grid.length) throw new Error('Dosya boş.');
      // Başlık satırı: ilk satırda SMILES yoksa başlık kabul edilir
      const firstHasSmiles = grid[0].some((c) => structuralSmiles(c));
      const header = firstHasSmiles ? grid[0].map((_, i) => `Sütun ${i + 1}`) : grid[0];
      const body = firstHasSmiles ? grid : grid.slice(1);
      // SMILES ve ad sütunlarını bul
      const smiCol = detectCol(body, header, (v) => structuralSmiles(v), ['smiles', 'smi', 'yapı', 'structure', 'canonical']);
      const nameCol = detectCol(body, header, null, ['name', 'ad', 'isim', 'title', 'id', 'molecule', 'compound', 'cas']);
      if (smiCol < 0 && nameCol < 0) throw new Error('SMILES ya da ad sütunu bulunamadı.');
      srcCols = header.filter((_, i) => i !== smiCol && i !== nameCol).map((h, idx) => h || `Sütun ${idx + 1}`);
      const srcIdx = header.map((_, i) => i).filter((i) => i !== smiCol && i !== nameCol);
      const list = body.map((r) => {
        const smi = smiCol >= 0 ? (r[smiCol] || '').trim() : '';
        const name = nameCol >= 0 ? (r[nameCol] || '').trim() : '';
        const src = {};
        srcIdx.forEach((i, k) => (src[srcCols[k]] = (r[i] || '').trim()));
        return { name, input: smi || name, smiles: smi, src };
      });
      rows = [];
      nextId = 1;
      for (const it of list) rows.push({ id: nextId++, name: it.name, input: it.input, smiles: it.smiles, src: it.src, props: null, ghs: '' });
    }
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

    async function importFile(file) {
      const name = file.name.toLowerCase();
      setStatus(`“${file.name}” okunuyor…`);
      try {
        if (name.endsWith('.xlsx')) {
          const buf = await file.arrayBuffer();
          const sheet = await M3D.Xlsx.parse(buf);
          importFromGrid(sheet.rows);
        } else if (name.endsWith('.sdf') || name.endsWith('.sd')) {
          const text = await file.text();
          const mols = parseSDF(text);
          if (!mols.length) throw new Error('SDF’de molekül bulunamadı.');
          const fieldNames = [...new Set(mols.flatMap((m) => Object.keys(m.fields)))].slice(0, 12);
          srcCols = fieldNames;
          rows = [];
          nextId = 1;
          for (const m of mols) {
            const src = {};
            fieldNames.forEach((f) => (src[f] = m.fields[f] || ''));
            const nm = m.fields.Name || m.fields.name || m.fields.ID || m.title || '';
            rows.push({ id: nextId++, name: nm, input: m.molblock, smiles: '', src, props: null, ghs: '' });
          }
        } else {
          const text = await file.text();
          if (name.endsWith('.smi')) {
            srcCols = [];
            rows = [];
            nextId = 1;
            for (const line of text.split(/\r?\n/)) {
              const t = line.trim();
              if (!t) continue;
              const [smi, ...rest] = t.split(/\s+/);
              rows.push({ id: nextId++, name: rest.join(' '), input: smi, smiles: looksLikeSmiles(smi) ? smi : '', src: {}, props: null, ghs: '' });
            }
          } else importFromGrid(parseCSV(text));
        }
      } catch (e) {
        setStatus(`İçe aktarılamadı: ${e.message}`);
        toast(`İçe aktarılamadı: ${e.message}`, 'error');
        return;
      }
      computed = false;
      filterPreset = '';
      els.filter.value = '';
      afterLoad();
    }
    function addFromText(text) {
      srcCols = srcCols.length ? srcCols : [];
      const add = [];
      for (const line of text.split(/\r?\n/)) {
        const t = line.trim();
        if (t) add.push({ name: looksLikeSmiles(t) ? '' : t, input: t, smiles: looksLikeSmiles(t) ? t : '', src: {} });
      }
      if (!add.length) return;
      if (!rows.length) {
        rows = [];
        nextId = 1;
      }
      for (const it of add) rows.push({ id: nextId++, name: it.name, input: it.input, smiles: it.smiles, src: it.src, props: null, ghs: '' });
      computed = false;
      afterLoad();
    }
    function afterLoad() {
      if (!rows.some((r) => r.calc)) dropCalc();
      sortKey = null;
      applyFilter();
      setStatus(`${num(rows.length, 0)} satır içe aktarıldı. “Özellikleri hesapla” ile ilaç benzerliği, uyarılar ve çözünürlük hesaplanır.`);
      if (M3D.Activity && rows.length) M3D.Activity.log({ type: 'analysis', action: 'table', title: `${num(rows.length, 0)} molekül`, detail: 'Tablo' });
      enable();
    }

    /* ---------- Hesaplama ---------- */
    async function compute(onProgress) {
      const E = engine();
      if (!E) return toast('Kimya motoru hazır değil.', 'error');
      // Önce ad/numara-only satırları SMILES’a çöz
      setStatus('Yapılar çözümleniyor…');
      for (const r of rows) {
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
      const todo = rows.filter((r) => r.smiles || M3D.ChemCore?.isMolblock?.(r.input));
      const CH = 150;
      let done = 0;
      for (let i = 0; i < todo.length; i += CH) {
        const chunk = todo.slice(i, i + CH);
        const res = await E.profileBatch(chunk.map((r) => ({ id: r.id, input: r.input }))).catch(() => []);
        const byId = new Map(res.map((x) => [x.id, x]));
        for (const r of chunk) {
          const p = byId.get(r.id);
          r.props = p && p.ok ? p : null;
        }
        done += chunk.length;
        if (onProgress) onProgress(done, todo.length);
        setStatus(`Hesaplanıyor… ${num(done, 0)} / ${num(todo.length, 0)}`);
        await new Promise((res2) => setTimeout(res2, 0));
      }
      // GHS/tehlike sütunu (varsa kütüphane güvenlik verisinden)
      const S = safety();
      if (S) {
        for (const r of rows) {
          let cid = r.cid;
          if (!cid && r.smiles && E.xlFind) {
            const x = await E.xlFind(r.smiles).catch(() => null);
            cid = x && x.cid;
          }
          if (cid) {
            const row = await S.get(cid).catch(() => null);
            r.ghs = row && row.sig ? S.signal(row.sig) : '';
          }
        }
      }
      computed = true;
      applyFilter();
      const failed = rows.filter((r) => !r.props).length;
      setStatus(`${num(rows.length - failed, 0)} molekül hesaplandı${failed ? `, ${num(failed, 0)} çözümlenemedi` : ''}. Sütun başlığına tıklayarak sıralayın.`);
      enable();
    }

    /* ---------- Süzme ve sıralama ---------- */
    function cellValue(r, key) {
      if (key === 'name') return r.name;
      if (key === 'smiles') return r.smiles || (M3D.ChemCore?.isMolblock?.(r.input) ? '(yapı)' : r.input);
      if (key.startsWith('src:')) return r.src[key.slice(4)] || '';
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
    function applyFilter() {
      const f = PRESETS[filterPreset];
      view = f ? rows.filter(f) : rows.slice();
      if (sortKey) {
        const num2 = defOf(sortKey)?.[2];
        view.sort((a, b) => {
          let x = cellValue(a, sortKey);
          let y = cellValue(b, sortKey);
          if (num2) {
            x = x == null || x === '' ? -Infinity : Number(x);
            y = y == null || y === '' ? -Infinity : Number(y);
            return (x - y) * sortDir;
          }
          return String(x).localeCompare(String(y), 'tr') * sortDir;
        });
      }
      render();
      els.filter.disabled = !computed;
    }
    function setFilter(preset) {
      filterPreset = preset;
      applyFilter();
      setStatus(`${num(view.length, 0)} / ${num(rows.length, 0)} satır gösteriliyor.`);
    }
    function sortBy(key) {
      if (sortKey === key) sortDir = -sortDir;
      else {
        sortKey = key;
        sortDir = 1;
      }
      applyFilter();
    }

    /* ---------- Sanal kaydırmalı çizim ---------- */
    function headerHTML() {
      return `<div class="trow thead">${allCols()
        .map(([key, label]) => `<div class="tcell${key.startsWith('qm:') ? ' tcell-qm' : ''}${sortKey === key ? ' sorted ' + (sortDir > 0 ? 'asc' : 'desc') : ''}" data-sort="${key}" title="${esc(label)}">${esc(label)}</div>`)
        .join('')}</div>`;
    }
    function render() {
      els.sizer.style.height = `${view.length * ROW_H + ROW_H}px`;
      drawVisible();
    }
    function drawVisible() {
      const cols = allCols();
      const top = els.scroll.scrollTop;
      const h = els.scroll.clientHeight;
      const start = Math.max(0, Math.floor(top / ROW_H) - 4);
      const end = Math.min(view.length, Math.ceil((top + h) / ROW_H) + 4);
      let html = headerHTML();
      for (let i = start; i < end; i++) {
        const r = view[i];
        html += `<div class="trow" data-id="${r.id}" style="top:${(i + 1) * ROW_H}px">`;
        for (const [key] of cols) {
          const v = cellValue(r, key);
          const dec = defOf(key);
          let disp = v;
          if (dec && dec[2] && v != null && v !== '') disp = key.startsWith('qm:') && M3D.QMUnits ? M3D.QMUnits.fmt(Number(v), dec[3]) : num(Number(v), dec[3]);
          const cls = (key === 'smiles' ? ' mono small' : dec && dec[2] ? ' numeric' : '') + (key.startsWith('qm:') ? ' tcell-qm' : '');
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
          const tip = qs ? [r.calc.note, r.calc.id ? 'Hesabı aç' : ''].filter(Boolean).join(' · ') || disp : disp;
          html += `<div class="tcell${cls}${warn}${qs && r.calc.id ? ' tcell-open' : ''}"${qs && r.calc.id ? ` data-calc="${esc(r.calc.id)}"` : ''} title="${esc(tip)}">${esc(disp)}</div>`;
        }
        html += '</div>';
      }
      els.rows.innerHTML = html;
    }

    /* ---------- Dışa aktarma ---------- */
    function matrix() {
      const cols = allCols();
      const head = cols.map((c) => c[1]);
      const body = view.map((r) =>
        cols.map(([key]) => {
          const v = cellValue(r, key);
          const dec = defOf(key);
          return dec && dec[2] && v != null && v !== '' ? Number(v) : v == null ? '' : String(v);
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
        for (const r of view) {
          if (!r.smiles && !M3D.ChemCore?.isMolblock?.(r.input)) continue;
          // Yapı yoksa boş molblock yerine SMILES’ı özellik olarak yaz
          sdf += `${r.name || ''}\n  MolView\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END\n`;
          sdf += `>  <Ad>\n${r.name || ''}\n\n>  <SMILES>\n${r.smiles || ''}\n\n`;
          for (const [key, label] of qmCols) { const v = cellValue(r, key); if (v != null && v !== '') sdf += `>  <${label}>\n${v}\n\n`; }
          if (r.props) for (const [key, label] of CALC) if (r.props[key] != null) sdf += `>  <${label}>\n${r.props[key]}\n\n`;
          sdf += '$$$$\n';
        }
        return { text: sdf, ext: 'sdf', name: 'SDF yapı dosyası' };
      }
      return { rows: view.length, head, body };
    }

    function clear() {
      rows = [];
      view = [];
      srcCols = [];
      qmCols = [];
      computed = false;
      sortKey = null;
      filterPreset = '';
      els.filter.value = '';
      render();
      enable();
      setStatus('CSV, Excel (.xlsx) ya da SDF dosyası içe aktarın.');
    }

    els.scroll.addEventListener('scroll', () => drawVisible());
    els.rows.addEventListener('click', (e) => {
      const th = e.target.closest('[data-sort]');
      if (th) return sortBy(th.dataset.sort);
      const cell = e.target.closest('[data-calc]');
      if (cell && onOpenCalc) return onOpenCalc(cell.dataset.calc);
      const tr = e.target.closest('.trow[data-id]');
      if (tr && onOpen) {
        const r = rows.find((x) => x.id === Number(tr.dataset.id));
        if (r && (r.smiles || M3D.ChemCore?.isMolblock?.(r.input))) onOpen(r);
      }
    });

    return { batchRows: () => view.slice(), setCalcColumns, setCalc, setStatus, importFile, addFromText, compute, setFilter, sortBy, exportData, clear, hasRows: () => rows.length > 0, viewCount: () => view.length, isComputed: () => computed, render };
  }

  M3D.TableView = { create, looksLikeSmiles, parseCSV, parseSDF };
})(typeof window !== 'undefined' ? window : globalThis);
