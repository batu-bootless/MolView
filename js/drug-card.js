/*
 * "İlaç ve tıbbi bilgiler" kartının gövdesi: js/facts.js'in çözümlediği bölümleri HTML'e çevirir.
 *
 *   DrugCard.html(data, { open })  → kart gövdesi (bütün metinler kaçışlanır)
 *   DrugCard.csv(data)             → bölüm/başlık/metin/kaynak sütunlu CSV
 *   DrugCard.reportHTML(data, ad)  → rapora eklenecek bölüm
 *   DrugCard.NOTE                  → zorunlu bilgilendirme notu
 *
 * Veri kamuya açık kayıtlardan gelir; metinler kaynağın dilindedir, başlıklar ve sayılı değerler
 * Türkçeleştirilir (js/facts.js). Kart tıbbi tavsiye vermez, bunu notta açıkça yazar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr) => (en() && M3D.I18N ? M3D.I18N.t(tr) : tr);

  /* İngilizce arayüzde başlıklar ve alan adları kaynağın kendi dilinde (İngilizce) gösterilir:
     çeviri sözlüğü şişmesin, kayıttaki karşılık birebir görünsün. */
  const L = (tr, raw) => (en() && raw ? raw : tr);

  const NOTE = 'Bu bilgiler kamuya açık kayıtlardan derlenmiştir, bilgi amaçlıdır ve tıbbi tavsiye değildir; '
    + 'tanı ve tedavi kararları için hekime ve ürünün güncel bilgilerine başvurunuz.';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /** Metni kaçışlar ve bağlantıları yerine koyar (bağlantılar baştan sona sıralı işlenir). */
  function linkify(text, links) {
    const s = String(text || '');
    const list = (links || []).filter((l) => l && l.url && l.start >= 0 && l.len > 0 && l.start + l.len <= s.length)
      .sort((a, b) => a.start - b.start);
    let out = '';
    let at = 0;
    for (const l of list) {
      if (l.start < at) continue;                       // üst üste binen bağlantı atlanır
      out += esc(s.slice(at, l.start));
      const label = s.slice(l.start, l.start + l.len);
      out += l.cid
        ? `<button type="button" class="link-btn drug-cid" data-cid="${l.cid}" title="${esc(T('Bu bileşiği aç'))}">${esc(label)}</button>`
        : `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
      at = l.start + l.len;
    }
    return out + esc(s.slice(at));
  }

  const srcLine = (source, url) => {
    if (!source && !url) return '';
    const label = esc(source || T('kaynak'));
    return `<div class="drug-src">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-noi18n>${label}</a>` : `<span data-noi18n>${label}</span>`}</div>`;
  };

  function itemHTML(it) {
    const long = String(it.text || '').length > 280;
    return `<div class="drug-item"><p class="drug-text${long ? ' clamp' : ''}" data-noi18n>${linkify(it.text, it.links)}</p>`
      + (long ? `<button type="button" class="link-btn drug-more">${esc(T('devamı'))}</button>` : '')
      + srcLine(it.source, it.url) + '</div>';
  }

  function fieldsHTML(fields) {
    if (!fields.length) return '';
    return `<dl class="props drug-fields">${fields.map((f) => `<div class="prop"><dt data-noi18n>${esc(L(f.k, f.raw))}</dt><dd data-noi18n>${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.v)}</a>` : esc(f.v)}</dd></div>`).join('')}</dl>`;
  }

  function tablesHTML(tables) {
    if (!tables.length) return '';
    return `<ul class="drug-tables">${tables.map((t) => {
      const rows = t.rows != null ? `<span class="drug-rows">${esc(String(t.rows))} ${esc(T('kayıt'))}</span>` : `<span class="drug-rows muted">${esc(T('liste'))}</span>`;
      const link = t.url ? `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${esc(T('kaydı aç'))}</a>` : '';
      return `<li><span data-noi18n>${esc(L(t.label, t.raw))}</span> ${rows} ${link}</li>`;
    }).join('')}</ul>`;
  }

  function sectionHTML(sec, depth) {
    const body = fieldsHTML(sec.fields) + sec.items.map(itemHTML).join('') + tablesHTML(sec.tables)
      + (sec.children || []).map((c) => sectionHTML(c, depth + 1)).join('');
    const count = sec.items.length + sec.fields.length + sec.tables.length;
    return `<details class="drug-sec${depth ? ' sub' : ''}" data-sec="${esc(sec.id)}"${depth ? '' : ''}>`
      + `<summary><span class="drug-sec-title"${en() && sec.heading ? ' data-noi18n' : ''}>${esc(L(sec.title, sec.heading))}</span>${count ? `<span class="muted drug-count">${esc(String(count))}</span>` : ''}</summary>`
      + (sec.note ? `<p class="pa-note">${esc(sec.note)}</p>` : '') + body + '</details>';
  }

  function html(data, opts = {}) {
    if (!data || data.empty) return `<p class="note">${esc(T('Bu bileşik için ilaç ya da tıbbi bilgi kaydı yok.'))}</p>`;
    const chunks = [];
    if (data.summary.length) {
      chunks.push(`<div class="drug-badges">${data.summary.map((s) => `<span class="drug-badge" title="${esc(s.raw || s.v)}"><span class="k">${esc(s.k)}</span><span class="v" data-noi18n>${esc(L(s.v, s.raw))}</span></span>`).join('')}</div>`);
    }
    chunks.push(data.sections.map((s) => sectionHTML(s, 0)).join(''));
    if (opts.fetchedAt) {
      const d = new Date(opts.fetchedAt);
      const when = Number.isFinite(d.getTime()) ? d.toLocaleDateString(en() ? 'en-GB' : 'tr-TR') : '';
      chunks.push(`<p class="drug-when muted">${esc(T('Kayıt tarihi'))}: <span data-noi18n>${esc(when)}</span>${opts.fromCache ? ` · ${esc(T('bu bilgisayardan'))}` : ''}</p>`);
    }
    return chunks.join('');
  }

  /* ------------------------------------------------------------------ dışa aktarma */

  const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;

  function csv(data) {
    const rows = [['Bölüm', 'Başlık', 'Bilgi', 'Kaynak'].map(q).join(',')];
    const walk = (sec, parent) => {
      const title = parent ? `${parent} › ${sec.title}` : sec.title;
      for (const f of sec.fields) rows.push([title, f.k, f.v, f.source || ''].map(q).join(','));
      for (const it of sec.items) rows.push([title, '', it.text, it.source || ''].map(q).join(','));
      for (const t of sec.tables) rows.push([title, t.label, t.rows != null ? `${t.rows} kayıt` : 'liste', t.source || ''].map(q).join(','));
      for (const c of sec.children || []) walk(c, title);
    };
    for (const s of (data && data.sections) || []) walk(s, '');
    return `\ufeff${rows.join('\r\n')}\r\n`;
  }

  function reportHTML(data, title) {
    if (!data || data.empty) return '';
    const parts = [`<h2>${esc(T('İlaç ve tıbbi bilgiler'))}${title ? ` — <span data-noi18n>${esc(title)}</span>` : ''}</h2>`];
    if (data.summary.length) {
      parts.push(`<table class="rp-table"><tbody>${data.summary.map((s) => `<tr><th>${esc(s.k)}</th><td>${esc(s.v)}</td></tr>`).join('')}</tbody></table>`);
    }
    const walk = (sec, depth) => {
      const h = depth ? 'h4' : 'h3';
      parts.push(`<${h}>${esc(L(sec.title, sec.heading))}</${h}>`);
      if (sec.fields.length) parts.push(`<table class="rp-table"><tbody>${sec.fields.map((f) => `<tr><th>${esc(L(f.k, f.raw))}</th><td>${esc(f.v)}</td></tr>`).join('')}</tbody></table>`);
      for (const it of sec.items) parts.push(`<p>${esc(it.text)}${it.source ? ` <span class="rp-src">(${esc(it.source)})</span>` : ''}</p>`);
      if (sec.tables.length) parts.push(`<ul>${sec.tables.map((t) => `<li>${esc(t.label)}: ${t.rows != null ? `${esc(String(t.rows))} ${esc(T('kayıt'))}` : esc(T('liste'))}</li>`).join('')}</ul>`);
      for (const c of sec.children || []) walk(c, depth + 1);
    };
    for (const s of data.sections) walk(s, 0);
    const refs = refsHTML(data.refs);
    if (refs) parts.push(refs);
    parts.push(`<p class="rp-note">${esc(T(NOTE))}</p>`);
    return parts.join('\n');
  }

  /** Kaynakça: kayıt defterleri, adresleri ve kullanım koşulu notları. */
  function refsHTML(refs, limit = 30) {
    const seen = new Set();
    const rows = [];
    for (const r of Object.values(refs || {})) {
      const key = `${r.source || ''}|${r.url || ''}`;
      if (!r.source || seen.has(key)) continue;
      seen.add(key);
      rows.push(`<li><span data-noi18n>${esc(r.source)}</span>${r.url ? ` — <a href="${esc(r.url)}">${esc(r.url)}</a>` : ''}${r.license ? `<br><small data-noi18n>${esc(String(r.license).slice(0, 400))}</small>` : ''}</li>`);
      if (rows.length >= limit) break;
    }
    return rows.length ? `<h3>${esc(T('Kaynakça'))}</h3><ul class="rp-refs">${rows.join('')}</ul>` : '';
  }

  M3D.DrugCard = { html, csv, reportHTML, refsHTML, linkify, NOTE, esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.DrugCard;
})(typeof window !== 'undefined' ? window : globalThis);
