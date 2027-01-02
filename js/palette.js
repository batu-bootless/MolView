/*
 * Komut paleti (Ctrl+K): şeritteki, üst çubuktaki ve görünüm çubuğundaki bütün
 * komutları adıyla aratır. Komutlar ayrı bir listede tutulmaz; palet açılırken
 * arayüzdeki düğmelerden toplanır, böylece yeni eklenen her araç kendiliğinden
 * burada da görünür. Seçilen komut, düğmesine tıklanarak çalıştırılır.
 */
(function () {
  'use strict';
  const M3D = (window.M3D = window.M3D || {});
  const RECENT_KEY = 'molview.palette.recent';
  const MAX = 40;

  let dlg = null;
  let input = null;
  let list = null;
  let items = [];
  let shown = [];
  let sel = 0;

  /* ---------- Metin eşleme ---------- */

  // Türkçe harfleri aramada eşitler: "şekil" yazarken "sekil" de bulsun
  function fold(s) {
    return String(s || '')
      .toLocaleLowerCase('tr')
      .replace(/[ıİi]/g, 'i').replace(/[şŞ]/g, 's').replace(/[ğĞ]/g, 'g')
      .replace(/[üÜ]/g, 'u').replace(/[öÖ]/g, 'o').replace(/[çÇ]/g, 'c')
      .replace(/[âÂ]/g, 'a').replace(/\s+/g, ' ')
      .trim();
  }

  // 0: eşleşme yok. Büyük sayı: daha iyi eşleşme.
  function score(q, text) {
    if (!q) return 1;
    const t = fold(text);
    if (!t) return 0;
    const i = t.indexOf(q);
    if (i === 0) return 1000 - t.length;
    if (i > 0) return (/[\s(.,:·/-]/.test(t[i - 1]) ? 700 : 420) - t.length / 10;
    // harf sırası korunuyorsa (aradan atlayarak) daha düşük puan
    let k = 0;
    let gaps = 0;
    let last = -1;
    for (let j = 0; j < t.length && k < q.length; j++) {
      if (t[j] === q[k]) {
        if (last >= 0 && j - last > 1) gaps += 1;
        last = j;
        k++;
      }
    }
    return k === q.length ? Math.max(40, 220 - gaps * 8 - t.length / 10) : 0;
  }

  function recent() {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; }
  }

  function remember(id) {
    if (!id) return;
    try {
      const r = recent().filter((v) => v !== id);
      r.unshift(id);
      localStorage.setItem(RECENT_KEY, JSON.stringify(r.slice(0, 12)));
    } catch { /* yerel kopya yazılamazsa palet yine çalışır */ }
  }

  /* ---------- Komutları arayüzden toplama ---------- */

  // "Yapı dosyası ya da proje aç (Ctrl+O)" → ad, açıklama ve kısayol
  function split(title) {
    let s = String(title || '').replace(/\s+/g, ' ').trim();
    let keys = '';
    const m = s.match(/\(((?:(?:Ctrl|Alt|Shift|Cmd|⌘)\+[^()\s]+|F\d+|Esc|Del|Boşluk|[A-Z]))\)\s*$/i);
    if (m) { keys = m[1]; s = s.slice(0, m.index).trim(); }
    const c = s.search(/[:·]/);
    const label = c > 0 ? s.slice(0, c).trim() : s;
    const hint = c > 0 ? s.slice(c + 1).trim() : '';
    return { label, hint, keys };
  }

  function push(out, seen, el, group, label, hint, keys) {
    if (!el || !label) return;
    const id = el.id || `${group}:${label}`;
    const k = fold(label); // aynı komutun şeritteki ve araç çubuğundaki kopyası bir kez görünür
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ id, el, group, label, hint: hint || '', keys: keys || '', off: !!el.disabled || el.getAttribute('aria-disabled') === 'true' });
  }

  function collect() {
    const out = [];
    const seen = new Set();
    for (const b of document.querySelectorAll('.ts-btn')) {
      const g = b.closest('.ts-group');
      const { label, hint, keys } = split(b.getAttribute('title') || b.getAttribute('aria-label'));
      push(out, seen, b, (g && g.getAttribute('aria-label')) || 'Araçlar', label, hint, keys);
    }
    for (const [sel, group] of [['.view-switch button', 'Görünüm'], ['.rb-views button', 'Çalışma ekranları']]) {
      for (const b of document.querySelectorAll(sel)) push(out, seen, b, group, (b.textContent || '').trim(), split(b.getAttribute('title')).hint, '');
    }
    for (const b of document.querySelectorAll('.top-item')) {
      const { label, hint, keys } = split(b.getAttribute('title') || b.textContent);
      push(out, seen, b, 'Çalışma alanı', label, hint, keys);
    }
    for (const b of document.querySelectorAll('.toolbar .icon-btn, #open-settings')) {
      const { label, hint, keys } = split(b.getAttribute('title') || b.getAttribute('aria-label'));
      push(out, seen, b, 'Pencere', label, hint, keys);
    }
    return out;
  }

  /* ---------- Pencere ---------- */

  function build() {
    if (dlg) return;
    dlg = document.createElement('dialog');
    dlg.id = 'cmdk';
    dlg.className = 'cmdk';
    dlg.setAttribute('aria-label', 'Komut ara');
    dlg.innerHTML = `
      <div class="cmdk-top">
        <svg class="cmdk-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        <input id="cmdk-q" type="text" autocomplete="off" spellcheck="false" placeholder="Komut ara" aria-label="Komut ara" aria-controls="cmdk-list" aria-expanded="true" role="combobox">
        <kbd>Esc</kbd>
      </div>
      <ul id="cmdk-list" class="cmdk-list" role="listbox" aria-label="Komutlar"></ul>
      <div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> gezin</span><span><kbd>Enter</kbd> çalıştır</span><span class="cmdk-count"></span></div>`;
    document.body.append(dlg);
    input = dlg.querySelector('#cmdk-q');
    list = dlg.querySelector('#cmdk-list');

    input.addEventListener('input', () => { sel = 0; render(); });
    input.addEventListener('keydown', onKey);
    list.addEventListener('mousemove', (e) => {
      const li = e.target.closest('li[data-i]');
      if (li && +li.dataset.i !== sel) { sel = +li.dataset.i; mark(); }
    });
    list.addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]');
      if (li) { sel = +li.dataset.i; run(); }
    });
    dlg.addEventListener('close', () => { items = []; shown = []; });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  }

  function onKey(e) {
    if (e.key === 'ArrowDown' || (e.key === 'n' && e.ctrlKey)) {
      e.preventDefault();
      sel = shown.length ? (sel + 1) % shown.length : 0;
      mark();
    } else if (e.key === 'ArrowUp' || (e.key === 'p' && e.ctrlKey)) {
      e.preventDefault();
      sel = shown.length ? (sel - 1 + shown.length) % shown.length : 0;
      mark();
    } else if (e.key === 'Home') {
      e.preventDefault(); sel = 0; mark();
    } else if (e.key === 'End') {
      e.preventDefault(); sel = Math.max(0, shown.length - 1); mark();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run();
    }
  }

  function mark() {
    for (const li of list.children) li.setAttribute('aria-selected', String(+li.dataset.i === sel));
    const cur = list.children[sel];
    if (cur) cur.scrollIntoView({ block: 'nearest' });
  }

  function render() {
    const q = fold(input.value);
    const rec = recent();
    const hits = [];
    for (const it of items) {
      const s = Math.max(score(q, it.label), score(q, it.hint) * 0.55, score(q, it.group) * 0.4);
      if (!s) continue;
      const r = rec.indexOf(it.id);
      hits.push({ it, s: s + (r >= 0 ? 150 - r * 8 : 0) - (it.off ? 60 : 0) });
    }
    // Arama yokken: önce son kullanılanlar, sonra şeritteki sıra. Aramada: puana göre.
    if (q) hits.sort((a, b) => b.s - a.s || a.it.label.localeCompare(b.it.label, 'tr'));
    else hits.sort((a, b) => (b.s > 1 ? b.s : 0) - (a.s > 1 ? a.s : 0) || items.indexOf(a.it) - items.indexOf(b.it));
    const total = hits.length;
    shown = hits.slice(0, MAX).map((h) => h.it);
    list.textContent = '';
    for (let i = 0; i < shown.length; i++) {
      const it = shown[i];
      const li = document.createElement('li');
      li.dataset.i = String(i);
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === sel));
      li.className = 'cmdk-item' + (it.off ? ' is-off' : '');
      const name = document.createElement('span');
      name.className = 'cmdk-name';
      name.textContent = it.label;
      const grp = document.createElement('span');
      grp.className = 'cmdk-grp';
      grp.textContent = it.group;
      li.append(name, grp);
      if (it.hint) {
        const h = document.createElement('span');
        h.className = 'cmdk-hint';
        h.textContent = it.hint;
        li.append(h);
      }
      if (it.keys) {
        const k = document.createElement('kbd');
        k.className = 'cmdk-keys';
        k.textContent = it.keys;
        li.append(k);
      }
      list.append(li);
    }
    if (!shown.length) {
      const li = document.createElement('li');
      li.className = 'cmdk-empty';
      li.textContent = 'Eşleşen komut yok';
      list.append(li);
    }
    const c = dlg.querySelector('.cmdk-count');
    if (c) c.textContent = total ? (total > shown.length ? `${shown.length} / ${total} komut` : `${total} komut`) : '';
    mark();
  }

  function run() {
    const it = shown[sel];
    if (!it) return;
    if (it.off) return;
    remember(it.id);
    dlg.close();
    // Düğmenin kendi işleyicisi çalışsın: araç durumu ve menüler bozulmaz
    setTimeout(() => { try { it.el.click(); } catch { /* düğme kaldırıldıysa bir şey yapma */ } }, 0);
  }

  function open() {
    build();
    items = collect();
    sel = 0;
    if (!dlg.open) dlg.showModal();
    input.value = '';
    render();
    input.focus();
  }

  function close() { if (dlg && dlg.open) dlg.close(); }

  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = (e.key || '').toLowerCase();
    if (k === 'k' || (k === 'p' && e.shiftKey)) {
      e.preventDefault();
      if (dlg && dlg.open) close(); else open();
    }
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('#open-palette')) open();
  });

  M3D.Palette = { open, close, collect, score, fold, split };
})();
