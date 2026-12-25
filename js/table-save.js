/*
 * "Tabloya kaydet": hesaplanan verileri Tablo ekranının sayfalarına yazar.
 *   gridOf(tablo)          → ekrandaki tablonun { head, rows } ızgarası (birimler ayrı sütunda ya da başlıkta)
 *   gridOfCSV(metin)       → CSV dışa aktarımının ızgarası (tam duyarlıklı değerler)
 *   summaryValues(rec)     → hesabın özet değerleri [[başlık (birim), değer]]
 *   decorate(kök, { save, csv }) → her sonuç tablosunun altına ve CSV düğmesinin yanına düğme koyar
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const TV = () => M3D.TableView;
  const clean = (s) => String(s == null ? '' : s).replace(/[▲▼]/g, '').replace(/\s+/g, ' ').trim();

  /** Hücre metni: ayrıntı satırı, birim ve düğmeler ayrı tutulur. */
  function cellOf(el) {
    const c = el.cloneNode(true);
    const unit = clean([...c.querySelectorAll('.unit')].map((x) => x.textContent).join(' '));
    const note = clean([...c.querySelectorAll('.calc-detail')].map((x) => x.textContent).join(' · '));
    for (const x of c.querySelectorAll('.unit, .calc-detail, select, svg, [aria-hidden="true"], input[type="checkbox"], input[type="radio"]')) x.remove();
    for (const x of c.querySelectorAll('input')) x.replaceWith(x.getAttribute('value') || '');
    return { text: clean(c.textContent), unit, note };
  }
  /** "−12,34 kcal/mol" → [-12.34, 'kcal/mol']; sayı değilse metin olduğu gibi. */
  function split(text) {
    const n = TV().toNumber(text);
    if (n != null) return [/%$/.test(text) ? text : n, /%$/.test(text) ? '' : ''];
    const m = /^([+\-−]?[\d.,]+(?:[eE][+\-−]?\d+)?)\s+([^\d\s][^\s]*(?:\s[^\d\s]\S*)?)$/.exec(text);
    const v = m && TV().toNumber(m[1]);
    return v != null ? [v, m[2]] : [text, ''];
  }
  /** Çok satırlı ve birleşik başlıkları tek satıra indirir. */
  function heads(trs, width) {
    const cols = Array.from({ length: width }, () => []);
    const busy = []; // satır birleştirme: sütun → kalan satır
    for (const r of trs) {
      let c = 0;
      for (const th of r.children) {
        while (busy[c] > 0) { busy[c] -= 1; c += 1; }
        const t = cellOf(th);
        const label = [t.text, t.unit].filter(Boolean).join(' ');
        for (let k = 0; k < (th.colSpan || 1); k++, c++) {
          if (cols[c] && label && !cols[c].includes(label)) cols[c].push(label);
          if ((th.rowSpan || 1) > 1) busy[c] = th.rowSpan - 1;
        }
      }
      while (c < width && busy[c] > 0) { busy[c] -= 1; c += 1; }
    }
    return cols.map((c) => c.join(' '));
  }
  function gridOf(table) {
    const body = [...table.querySelectorAll('tbody tr')].filter((r) => !r.closest('thead') && r.children.length > 1);
    const headRows = [...table.querySelectorAll('thead tr')];
    // Başlıksız "ad – değer" tablosu
    if (!headRows.length) {
      const rows = [];
      let units = false;
      let notes = false;
      for (const r of body) {
        const k = cellOf(r.children[0]).text;
        const c = cellOf(r.children[1]);
        const [v, u] = split(c.text);
        const unit = c.unit || u;
        units = units || !!unit;
        notes = notes || !!c.note;
        rows.push([k, v, unit, c.note, ...[...r.children].slice(2).map((x) => split(cellOf(x).text)[0])]);
      }
      const extra = Math.max(0, ...rows.map((r) => r.length - 4));
      const keep = [true, true, units, notes, ...Array(extra).fill(true)];
      const head = ['Nicelik', 'Değer', 'Birim', 'Not', ...Array.from({ length: extra }, (_, i) => `Değer ${i + 2}`)].map((s) => (M3D.I18N ? M3D.I18N.t(s) : s));
      return { head: head.filter((_, i) => keep[i]), rows: rows.map((r) => keep.map((k, i) => (k ? r[i] ?? '' : null)).filter((_, i) => keep[i])) };
    }
    const width = Math.max(...body.map((r) => [...r.children].reduce((a, c) => a + (c.colSpan || 1), 0)), 1);
    const head = heads(headRows, width).map((t, i) => t || (i ? `Sütun ${i + 1}` : '#'));
    const rows = body.map((r) => {
      const out = [];
      for (const c of r.children) {
        const t = cellOf(c);
        const n = TV().toNumber(t.text);
        out.push(n != null && !/%$/.test(t.text) ? n : [t.text, t.unit].filter(Boolean).join(' '));
        for (let k = 1; k < (c.colSpan || 1); k++) out.push('');
      }
      return out;
    });
    // Bütünüyle boş sütunlar (yalnız düğme taşıyanlar) alınmaz
    const full = head.map((_, i) => rows.some((r) => r[i] !== '' && r[i] != null));
    return { head: head.filter((_, i) => full[i]), rows: rows.map((r) => r.filter((_, i) => full[i])) };
  }

  function gridOfCSV(text) {
    const lines = String(text).split(/\r?\n/).filter((l) => l.trim() && !/^\s*#/.test(l));
    const all = TV().parseCSV(lines.join('\n'));
    if (!all.length) return { head: [], rows: [] };
    const width = Math.max(...all.map((r) => r.length));
    const head = Array.from({ length: width }, (_, i) => clean(all[0][i]) || `Sütun ${i + 1}`);
    const rows = all.slice(1).map((r) => head.map((_, i) => { const v = r[i] == null ? '' : r[i].trim(); const n = v === '' ? NaN : Number(v); return Number.isFinite(n) ? n : v; }));
    return { head, rows };
  }

  /** Bir hesabın tek satırlık özeti: yöntem, iş türü, yük ve bütün özet değerleri (enerjiler Eₕ). */
  function summaryValues(rec) {
    const R = M3D.CalcResults;
    const r = M3D.CalcTable.rowOf(rec) || {};
    const out = [['Formül', r.formula], ['Yöntem', r.method], ['Çözücü', r.solvent], ['İş türü', r.job], ['Yük', r.charge], ['Çokluk', r.mult]];
    for (const s of R.extractSummary(rec)) {
      const unit = s.kind === 'energy' ? 'Eₕ' : s.unit || '';
      out.push([unit ? `${s.label} (${unit})` : s.label, s.value]);
    }
    return out;
  }

  /* ---------- düğmeler ---------- */
  const WRAPS = '.calc-table-wrap, .calc-scroll, .calc-modes-wrap';
  const blockOf = (t) => t.closest(WRAPS) || t;
  const isCSV = (b) => /CSV/.test(b.textContent) && !b.classList.contains('to-table');
  /** Tablonun hemen ardında (sonraki başlığa ya da tabloya kadar) kendi CSV düğmesi var mı? */
  function coveredByCSV(block) {
    for (let n = block.nextElementSibling; n; n = n.nextElementSibling) {
      if (n.matches('h3, h4, .calc-sec-head, table, details, .calc-plot') || n.matches(WRAPS)) return false;
      if (n.matches('.calc-export')) { const L = [...n.querySelectorAll('button')]; if (L.some((b) => b.textContent.trim() === 'PNG')) return false; if (L.some(isCSV)) return true; }
    }
    return false;
  }
  /** Tablonun adı: kendi etiketi, üstündeki en yakın başlık ya da açılır bölümün özeti. */
  function titleOf(block, table) {
    const d = block.closest('details');
    if (d) { const s = d.querySelector('summary'); if (s) return clean(s.textContent); }
    for (let n = block.previousElementSibling, k = 0; n && k < 12; n = n.previousElementSibling, k++) {
      const h = n.matches('h3, h4') ? n : n.querySelector && n.matches('.calc-sec-head') ? n.querySelector('h3, h4') : null;
      if (h) return clean(h.textContent);
    }
    return clean((table && table.getAttribute('aria-label')) || '');
  }

  function decorate(host, { save, csv }) {
    const doc = host.ownerDocument;
    const button = (label, title) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'btn ghost small to-table';
      b.textContent = label;
      b.title = title;
      return b;
    };
    for (const t of host.querySelectorAll('table.calc-table')) {
      if (t.closest('[data-no-table]') || !t.querySelector('tbody tr')) continue;
      const block = blockOf(t);
      const next = block.nextElementSibling;
      if ((next && next.classList.contains('to-table-row')) || coveredByCSV(block)) continue;
      const row = doc.createElement('div');
      row.className = 'to-table-row';
      const b = button('Tabloya kaydet', 'Bu değerleri Tablo ekranında bir sayfaya yazar');
      b.addEventListener('click', () => {
        const el = row.previousElementSibling; // yeniden çizilen tabloda da ekrandaki değerler alınır
        const now = el && (el.matches('table') ? el : el.querySelector('table.calc-table'));
        if (now) save({ title: titleOf(el, now), ...gridOf(now) });
      });
      row.append(b);
      block.after(row);
    }
    for (const src of [...host.querySelectorAll('.calc-export button')].filter(isCSV)) {
      if (src.nextElementSibling && src.nextElementSibling.classList.contains('to-table')) continue;
      const many = [...src.parentElement.querySelectorAll('button')].filter(isCSV).length > 1;
      const what = clean(src.textContent.replace(/\(?CSV\)?/g, ''));
      const b = button(many && what ? `${what} → Tablo` : 'Tabloya kaydet', 'Bu değerleri Tablo ekranında bir sayfaya yazar');
      b.addEventListener('click', () => csv(src, (text, name) => save({ title: what || titleOf(src.closest('.calc-export')) || clean(name.replace(/\.csv$/, '')), ...gridOfCSV(text) })));
      src.after(b);
    }
  }
  /** Bölüm sonradan çizildikçe düğmeler yeniden konur. */
  function watch(host, opts) {
    const run = () => { queued = false; decorate(host, opts); };
    let queued = false;
    const MO = host.ownerDocument.defaultView.MutationObserver;
    new MO(() => { if (!queued) { queued = true; Promise.resolve().then(run); } }).observe(host, { childList: true, subtree: true });
    run();
  }

  M3D.TableSave = { gridOf, gridOfCSV, summaryValues, decorate, watch };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.TableSave;
})(typeof window !== 'undefined' ? window : globalThis);
