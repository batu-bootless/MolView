/*
 * Pencere içi menü çubuğu (Mac).
 * Windows'ta Dosya / Düzen / Görünüm / Yardım menüleri pencerenin sol üstünde yan yana durur; Mac'te ise
 * ekranın üst kenarındaki sistem çubuğundadır ve pencerede görünmez. Aynı menüler pencerede de bulunsun diye
 * ana süreç menü adlarını verir; bir ada tıklanınca yerel alt menü düğmenin hemen altında açılır.
 * Windows'ta ve tarayıcıda çubuk oluşturulmaz (ana süreç boş döner).
 */
(() => {
  'use strict';
  const api = window.desktop && window.desktop.menuBar;
  if (!api) return;

  let bar = null;
  let openIndex = -1;

  const buttons = () => (bar ? [...bar.querySelectorAll('button[data-menu]')] : []);

  function render(labels) {
    if (!Array.isArray(labels) || !labels.length) {
      if (bar) bar.remove();
      bar = null;
      document.body.classList.remove('has-menubar');
      return;
    }
    if (!bar) {
      bar = document.createElement('nav');
      bar.id = 'menubar';
      bar.className = 'menubar';
      bar.setAttribute('role', 'menubar');
      bar.setAttribute('data-noi18n', '');
      bar.addEventListener('click', onClick);
      bar.addEventListener('keydown', onKey);
      document.body.prepend(bar);
      document.body.classList.add('has-menubar');
    }
    bar.setAttribute('aria-label', document.documentElement.lang === 'en' ? 'Menu' : 'Menü');
    const focused = buttons().indexOf(document.activeElement);
    bar.replaceChildren(
      ...labels.map((label, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.menu = String(i);
        b.setAttribute('role', 'menuitem');
        b.setAttribute('aria-haspopup', 'menu');
        b.setAttribute('aria-expanded', 'false');
        b.tabIndex = i === Math.max(0, focused) ? 0 : -1;
        b.textContent = String(label);
        return b;
      }),
    );
    if (focused >= 0) buttons()[focused]?.focus();
  }

  async function popup(btn) {
    const i = Number(btn.dataset.menu);
    if (openIndex === i) return;
    openIndex = i;
    btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect();
    try {
      await api.popup(i, r.left, r.bottom);
    } catch {
      /* menü açılamadıysa çubuk yine kullanılabilir kalır */
    }
    btn.setAttribute('aria-expanded', 'false');
    if (openIndex === i) openIndex = -1;
  }

  function onClick(e) {
    const btn = e.target.closest('button[data-menu]');
    if (btn) popup(btn);
  }

  // Ok tuşlarıyla menü adları arasında gezilir; Enter, Boşluk ya da Aşağı ok menüyü açar
  function onKey(e) {
    const list = buttons();
    const cur = list.indexOf(e.target);
    if (cur < 0) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (cur + 1) % list.length;
    else if (e.key === 'ArrowLeft') next = (cur - 1 + list.length) % list.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = list.length - 1;
    else if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      popup(list[cur]);
      return;
    } else return;
    e.preventDefault();
    list.forEach((b, i) => (b.tabIndex = i === next ? 0 : -1));
    list[next].focus();
  }

  api.get().then(render).catch(() => {});
  api.onChange(render);
})();
