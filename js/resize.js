/*
 * Kutu kenarlarını sürükleyerek boyutlandırma (pencere mantığı).
 *
 * Her kutunun kenarında ince bir tutamak (role="separator") vardır. Tutup sürükleyince kutu büyür ya da
 * küçülür; sonuna kadar sürüklenince kutu gizlenir. Gizli kutunun kenarında kısa bir tutamak görünür:
 * tıklayınca ya da dışarı sürükleyince kutu geri gelir. Çift tıklama varsayılan boyuta döndürür.
 * Klavye (tutamak odaktayken): ok tuşları 16 px (Shift ile 64 px), Home/End en küçük/en büyük boyut,
 * Enter ya da Boşluk gizle/göster. Boyutlar ve gizlilik bu bilgisayarda saklanır (localStorage).
 *
 *   M3D.Resize.box(o)        tek yönlü kutu kenarı (genişlik ya da yükseklik, piksel)
 *   M3D.Resize.drag(el, o)   alt düzey sürükleme ve klavye (özel bölücüler için)
 *   M3D.Resize.init(o)       uygulamadaki bütün kutu kenarlarını kurar (app.js çağırır)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const KEY = 'molview.yerlesim';

  /* ---------- Saklama ---------- */
  let store = null;
  function load() {
    if (store) return store;
    try { store = JSON.parse(root.localStorage.getItem(KEY) || '{}') || {}; } catch { store = {}; }
    return store;
  }
  const saved = (k) => load()[k] || {};
  function save(k, v) {
    load()[k] = { ...saved(k), ...v };
    try { root.localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* depolama kapalı ya da dolu */ }
  }
  function forget(k) {
    delete load()[k];
    try { root.localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* yoksay */ }
  }

  const clamp = (x, a, b) => Math.max(a, Math.min(Math.max(a, b), x));
  const val = (v) => (typeof v === 'function' ? v() : v);

  /* ---------- Sürükleme ---------- */
  /**
   * @param {HTMLElement} el tutamak
   * @param {object} o { axis:'x'|'y', start(), move(delta), end(moved), click(), reset(), key(ev) → bool }
   */
  function drag(el, o) {
    let st = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || st) return;
      e.preventDefault();
      el.focus({ preventScroll: true });
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch { /* yoksay */ }
      el.classList.add('rz-active');
      el.ownerDocument.body.classList.add('rz-dragging', o.axis === 'y' ? 'rz-dragging-y' : 'rz-dragging-x');
      if (o.start) o.start();
    });
    el.addEventListener('pointermove', (e) => {
      if (!st || e.pointerId !== st.id) return;
      const d = o.axis === 'y' ? e.clientY - st.y : e.clientX - st.x;
      if (!st.moved && Math.abs(d) < 3) return; // titrek tıklama sürükleme sayılmaz
      st.moved = true;
      o.move(d);
    });
    const finish = (e) => {
      if (!st || (e && e.pointerId !== st.id)) return;
      const moved = st.moved;
      st = null;
      el.classList.remove('rz-active');
      el.ownerDocument.body.classList.remove('rz-dragging', 'rz-dragging-x', 'rz-dragging-y');
      if (!moved && e && e.type === 'pointerup' && o.click) o.click();
      if (o.end) o.end(moved);
    };
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', finish);
    el.addEventListener('lostpointercapture', finish);
    el.addEventListener('dblclick', (e) => { e.preventDefault(); if (o.reset) o.reset(); });
    el.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (o.key && o.key(e)) { e.preventDefault(); e.stopPropagation(); }
    });
  }

  function handle(cls, axis, label) {
    const el = doc.createElement('div');
    el.className = `rz ${cls}`;
    el.dataset.axis = axis;
    el.tabIndex = 0;
    el.setAttribute('role', 'separator');
    el.setAttribute('aria-orientation', axis === 'x' ? 'vertical' : 'horizontal');
    el.setAttribute('aria-label', label);
    return el;
  }

  const TITLE = 'Sürükleyerek boyutlandırın; sonuna kadar sürükleyince gizlenir. Çift tıklayınca varsayılan boyut.';
  const TITLE_HIDDEN = 'Gizli kutu: göstermek için tıklayın ya da dışarı sürükleyin.';

  /* ---------- Tek yönlü kutu kenarı ---------- */
  /**
   * @param {object} o
   *   key        saklama anahtarı
   *   cls        tutamak sınıfları (konumu CSS verir)
   *   mount(h)   tutamağı yerine koyar (kutu yeniden çizilirse yeniden çağrılır, bkz. remount)
   *   axis       'x' genişlik | 'y' yükseklik
   *   dir        +1: imleç sağa/aşağı gidince kutu büyür, -1: sola/yukarı gidince
   *   label      erişilebilir ad
   *   min, max   piksel (sayı ya da işlev)
   *   hideBelow  bu boyutun altına sürüklenince kutu gizlenir (yoksa gizlenmez)
   *   measure()  kutunun şimdiki boyutu (px)
   *   apply(px)  boyutu uygular; apply(null) CSS'teki varsayılana döner
   *   isHidden() / hide(bool)
   *   canShow    gizliyken tutamaktan geri açılabilir mi (varsayılan evet)
   *   held()     kutu geçici olarak mı gizleniyor (öyleyse gizliliği saklanmaz)
   *   onChange() her değişiklikten sonra
   */
  function box(o) {
    const el = handle(o.cls, o.axis, o.label);
    if (o.controls) el.setAttribute('aria-controls', o.controls);
    const s = saved(o.key);
    let size = Number.isFinite(s.size) ? s.size : null; // null: CSS varsayılanı
    let startSize = 0;
    let before = null; // sürükleme başındaki boyut: kutu sürüklenerek gizlenirse geri açılınca bu boyutla gelir
    const canShow = o.canShow !== false;

    function sync() {
      const hidden = !!o.isHidden();
      el.classList.toggle('rz-hidden', hidden);
      el.title = hidden && canShow ? TITLE_HIDDEN : TITLE;
      const now = hidden ? 0 : Math.round(o.measure() || 0);
      el.setAttribute('aria-valuemin', String(Math.round(val(o.min))));
      el.setAttribute('aria-valuemax', String(Math.round(Math.max(val(o.min), val(o.max)))));
      el.setAttribute('aria-valuenow', String(now));
    }
    function changed() {
      sync();
      if (o.onChange) o.onChange();
    }
    function setHidden(h) {
      if (!!o.isHidden() === h) return;
      if (!h && !canShow) return;
      o.hide(h);
    }
    // Ham boyut (sürükleme ya da klavye): eşiğin altında gizle, değilse sınırlar içinde uygula
    function setRaw(raw) {
      if (o.hideBelow != null && raw < o.hideBelow) {
        setHidden(true);
      } else {
        setHidden(false);
        size = Math.round(clamp(raw, val(o.min), val(o.max)));
        o.apply(size);
      }
      changed();
    }
    function persist() { save(o.key, { size, hidden: !!o.isHidden() && !(o.held && o.held()) }); }

    drag(el, {
      axis: o.axis,
      start() {
        startSize = o.isHidden() ? 0 : o.measure();
        before = o.isHidden() ? null : (size != null ? size : Math.round(startSize));
      },
      move(d) { setRaw(startSize + o.dir * d); },
      end(moved) {
        if (!moved) return;
        if (o.isHidden() && before != null) size = before; // gizlenirken geçilen en küçük boyut saklanmaz
        persist();
      },
      click() {
        if (o.isHidden() && canShow) {
          setHidden(false);
          if (size != null) {
            // Önce eski boyutuyla açılır ki yerleşim (iki ya da üç sütun) ona göre kurulsun; sınır ondan sonra bellidir
            o.apply(size);
            if (o.onChange) o.onChange();
            o.apply(Math.round(clamp(size, val(o.min), val(o.max))));
          }
          changed();
          persist();
        }
      },
      reset() {
        size = null;
        o.apply(null);
        setHidden(false);
        changed();
        forget(o.key);
      },
      key(e) {
        const grow = o.axis === 'x' ? (o.dir > 0 ? 'ArrowRight' : 'ArrowLeft') : (o.dir > 0 ? 'ArrowDown' : 'ArrowUp');
        const shrink = { ArrowRight: 'ArrowLeft', ArrowLeft: 'ArrowRight', ArrowDown: 'ArrowUp', ArrowUp: 'ArrowDown' }[grow];
        const step = e.shiftKey ? 64 : 16;
        const cur = o.isHidden() ? 0 : o.measure();
        if (e.key === grow) {
          if (o.isHidden() && !canShow) return true;
          setRaw(o.isHidden() ? Math.max(cur + step, size || 0, o.hideBelow || 0) : cur + step);
        } else if (e.key === shrink) {
          if (o.isHidden()) return true;
          // En küçük boyuttayken bir adım daha: kutu gizlenir
          if (o.hideBelow != null && cur - step < val(o.min) && cur <= val(o.min) + 0.5) setRaw(-1);
          else setRaw(Math.max(cur - step, val(o.min)));
        } else if (e.key === 'Home') {
          setRaw(val(o.min));
        } else if (e.key === 'End') {
          setRaw(val(o.max));
        } else if ((e.key === 'Enter' || e.key === ' ') && o.hideBelow != null) {
          if (o.isHidden()) this.click();
          else { setHidden(true); changed(); }
        } else {
          return false;
        }
        persist();
        return true;
      },
    });

    // Başlangıç: saklanan boyut ve gizlilik
    o.mount(el);
    if (size != null) o.apply(size);
    if (s.hidden && o.hideBelow != null) setHidden(true);
    sync();

    return {
      el,
      sync,
      /** Pencere daralınca saklanan boyut sınırların dışına taşmışsa (kaydetmeden) sığdırır. */
      refit() {
        // Kutunun ekranı açık değilse (ölçü 0) sınır hesaplanamaz: saklanan boyut olduğu gibi kalır
        const mx = val(o.max);
        if (size != null && !o.isHidden() && mx >= val(o.min)) o.apply(Math.round(clamp(size, val(o.min), mx)));
        sync();
      },
      remount() { if (!el.isConnected || (o.attached && !o.attached(el))) o.mount(el); sync(); },
      /** Kutu dışarıdan (düğme, kısayol) gizlenip açıldığında durumu saklar. */
      remember() { sync(); persist(); },
    };
  }

  /* ---------- Uygulamadaki kutular ---------- */
  function init({ setView, getView, onLayout } = {}) {
    const $ = (sel, el = doc) => el.querySelector(sel);
    const body = doc.body;
    const html = doc.documentElement;
    const app = $('.app');
    const stage = $('#stage');
    if (!app || !stage) return null;
    const mq = (q) => root.matchMedia && root.matchMedia(q).matches;
    const drawer = () => mq('(max-width: 1180px)');
    const phone = () => mq('(max-width: 760px)');
    const rootPx = (name) => parseFloat(root.getComputedStyle(html).getPropertyValue(name)) || 0;
    const setVar = (el, name, px) => (px == null ? el.style.removeProperty(name) : el.style.setProperty(name, `${px}px`));
    const STAGE_MIN = 380; // sahne bundan dar olmaz
    const leftCol = () => (drawer() || body.classList.contains('lib-collapsed') ? 0 : rootPx('--left-w'));
    const rightCol = () => (phone() || body.classList.contains('info-collapsed') ? 0 : rootPx('--right-w'));
    const ctl = {};

    // Sol: kütüphane kutusu (geniş ekranda; dar ekranda kutu kayan çekmecedir)
    ctl.left = box({
      key: 'left', cls: 'rz-app rz-left', axis: 'x', dir: 1, label: 'Kütüphane kutusunun kenarı', controls: 'library-panel',
      mount: (h) => app.appendChild(h),
      min: 220, max: () => Math.min(560, root.innerWidth - rightCol() - STAGE_MIN), hideBelow: 150,
      measure: () => rootPx('--left-w'),
      apply: (px) => setVar(html, '--left-w', px),
      isHidden: () => body.classList.contains('lib-collapsed'),
      held: () => !!M3D.Panels && M3D.Panels.holds('left'),
      hide: (h) => body.classList.toggle('lib-collapsed', h),
    });

    // Sağ: bilgi kutuları (kartlar ve "Mol" penceresi)
    const right = $('.panel-right');
    ctl.right = box({
      key: 'right', cls: 'rz-app rz-right', axis: 'x', dir: -1, label: 'Bilgi kutusunun kenarı', controls: right && right.id,
      mount: (h) => app.appendChild(h),
      min: 280, max: () => Math.min(760, root.innerWidth - leftCol() - STAGE_MIN), hideBelow: 180,
      measure: () => rootPx('--right-w'),
      apply: (px) => setVar(html, '--right-w', px),
      isHidden: () => body.classList.contains('info-collapsed'),
      held: () => !!M3D.Panels && M3D.Panels.holds('right'),
      hide: (h) => body.classList.toggle('info-collapsed', h),
    });
    // "Mol" penceresi sağ kutunun yerinde açılır: kutu gizliyse geri gelir
    if (right && root.MutationObserver) {
      new root.MutationObserver(() => {
        if (right.classList.contains('as-open') && body.classList.contains('info-collapsed')) {
          body.classList.remove('info-collapsed');
          ctl.right.remember();
        }
      }).observe(right, { attributes: true, attributeFilter: ['class'] });
    }
    // Kütüphane düğmeyle ya da Ctrl+L ile gizlenip açılınca tutamak ve saklanan durum güncellenir
    if (root.MutationObserver) {
      let libWas = body.classList.contains('lib-collapsed');
      let infoWas = body.classList.contains('info-collapsed');
      new root.MutationObserver(() => {
        const now = body.classList.contains('lib-collapsed');
        if (now !== libWas) {
          libWas = now;
          // Geçici gizleme (diyagram açıkken) saklanmaz: uygulama öyle kapanırsa kutu sonraki açılışta yerinde olur
          if (now && M3D.Panels && M3D.Panels.holds('left')) ctl.left.sync(); else ctl.left.remember();
        }
        const info = body.classList.contains('info-collapsed');
        if (info !== infoWas) { infoWas = info; ctl.right.sync(); }
      }).observe(body, { attributes: true, attributeFilter: ['class'] });
    }

    // Alt paneller: Animatör ile Varlıklar aynı yüksekliği paylaşır; Geçmiş'in kendi yüksekliği vardır
    const dockBox = (id, key, k, name, label, min, hideBelow) => {
      const el = $(`#${id}`);
      if (!el || !M3D.Panels) return null;
      return box({
        key, cls: 'rz-in rz-dk', axis: 'y', dir: -1, label, controls: id,
        mount: (h) => el.appendChild(h), canShow: false,
        min, max: () => Math.max(min, app.clientHeight - 420), hideBelow,
        measure: () => el.getBoundingClientRect().height - rootPx('--gap'),
        apply: (px) => setVar(html, name, px),
        isHidden: () => !M3D.Panels.isOpen(k),
        held: () => M3D.Panels.holds(k),
        hide: (h) => { if (M3D.Panels.isOpen(k) === h) M3D.Panels.toggle(k); },
      });
    };
    ctl.anim = dockBox('anim-box', 'dock.h', 'anim', '--dock-h', 'Animatörün üst kenarı', 150, 70);
    ctl.assets = dockBox('assets-box', 'dock.h', 'assets', '--dock-h', 'Varlıklar panelinin üst kenarı', 150, 70);
    ctl.hist = dockBox('hist-box', 'hist.h', 'hist', '--hist-h', 'Geçmiş panelinin üst kenarı', 62, 36);

    // 3B + 2B: iki bölme arasındaki kenar. Sonuna kadar sürüklenince bir bölme gizlenir (yalnız 3B ya da yalnız 2B).
    ctl.split = (() => {
      const el = handle('rz-split', 'x', '3B ve 2B bölmeleri arasındaki kenar');
      el.title = 'Sürükleyerek bölmeleri ayarlayın; sonuna kadar sürükleyince bir bölme gizlenir. Çift tıklayınca varsayılan.';
      stage.appendChild(el);
      const DEF = 0.46;
      let frac = Number.isFinite(saved('split').size) ? saved('split').size : DEF; // 2B bölmesinin payı
      let w = 0; let start = 0; let startFrac = frac;
      const MIN2D = 240; const MIN3D = 220; const HIDE = 110;
      const apply = () => {
        stage.style.setProperty('--split-r', `${(frac * 100).toFixed(2)}%`);
        el.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
        if (onLayout) onLayout();
      };
      el.setAttribute('aria-valuemin', '0');
      el.setAttribute('aria-valuemax', '100');
      const go = (v) => { if (getView && setView && getView() !== v) setView(v); };
      const setRaw = (raw) => { // raw: 2B bölmesinin genişliği (px)
        if (raw < HIDE) return go('3d');
        if (w - raw < HIDE) return go('2d');
        go('split');
        frac = clamp(raw, MIN2D, w - MIN3D) / w;
        apply();
      };
      drag(el, {
        axis: 'x',
        start() { w = stage.clientWidth; start = frac * w; startFrac = frac; },
        move(d) { setRaw(start - d); },
        end(moved) {
          if (!moved) return;
          if (getView && getView() !== 'split') { frac = startFrac; apply(); } // bölme gizlendi: oran korunur
          save('split', { size: frac });
        },
        reset() { frac = DEF; apply(); forget('split'); },
        key(e) {
          const step = e.shiftKey ? 0.08 : 0.02;
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            w = stage.clientWidth;
            setRaw((frac + (e.key === 'ArrowLeft' ? step : -step)) * w);
          } else if (e.key === 'Home' || e.key === 'End') {
            w = stage.clientWidth;
            frac = (e.key === 'Home' ? w - MIN3D : MIN2D) / w;
            apply();
          } else return false;
          save('split', { size: frac });
          return true;
        },
      });
      apply();
      return { el };
    })();

    // Kenetlenme: sol ayar sütunu
    const dockPane = $('#dock-pane');
    const dockSide = dockPane && $('.dock-side', dockPane);
    if (dockSide) {
      ctl.dock = box({
        key: 'dock', cls: 'rz-in rz-dock', axis: 'x', dir: 1, label: 'Yerleştirme ayar sütununun kenarı',
        mount: (h) => dockSide.after(h),
        min: 260, max: () => Math.min(640, dockPane.clientWidth - 280), hideBelow: 150,
        measure: () => dockSide.getBoundingClientRect().width,
        apply: (px) => setVar(dockPane, '--dock-side-w', px),
        isHidden: () => dockPane.classList.contains('side-hidden'),
        hide: (h) => dockPane.classList.toggle('side-hidden', h),
      });
    }

    // Serbest enerji: ayar sütunu, yapı/sonuç sütunu, kare dizisi
    const fel = $('#fel-pane');
    if (fel) {
      const part = (sel) => $(sel, fel);
      const wide = (cls, sel) => (fel.classList.contains(cls) || !part(sel) ? 0 : part(sel).getBoundingClientRect().width);
      const common = { mount: (h) => fel.appendChild(h) };
      ctl.felLeft = box({
        ...common, key: 'fel.left', cls: 'rz-in rz-fel-left', axis: 'x', dir: 1, label: 'Serbest enerji ayar sütununun kenarı',
        min: 250, max: () => Math.min(560, fel.clientWidth - wide('right-hidden', '.fel-right') - 360), hideBelow: 140,
        measure: () => wide('', '.fel-left') || 320,
        apply: (px) => setVar(fel, '--fel-left', px),
        isHidden: () => fel.classList.contains('left-hidden'), hide: (h) => fel.classList.toggle('left-hidden', h),
      });
      ctl.felRight = box({
        ...common, key: 'fel.right', cls: 'rz-in rz-fel-right', axis: 'x', dir: -1, label: 'Yapı ve sonuçlar sütununun kenarı',
        min: 280, max: () => Math.min(760, fel.clientWidth - wide('left-hidden', '.fel-left') - 360), hideBelow: 150,
        measure: () => wide('', '.fel-right') || 380,
        apply: (px) => setVar(fel, '--fel-right', px),
        isHidden: () => fel.classList.contains('right-hidden'), hide: (h) => fel.classList.toggle('right-hidden', h),
      });
      ctl.felBottom = box({
        ...common, key: 'fel.bottom', cls: 'rz-in rz-fel-bottom', axis: 'y', dir: -1, label: 'Kare dizisinin üst kenarı',
        min: 90, max: () => Math.max(90, fel.clientHeight * 0.55), hideBelow: 50,
        measure: () => (part('.fel-bottom') ? part('.fel-bottom').getBoundingClientRect().height : 150),
        apply: (px) => setVar(fel, '--fel-bottom', px),
        isHidden: () => fel.classList.contains('bottom-hidden'), hide: (h) => fel.classList.toggle('bottom-hidden', h),
      });
    }

    // Hesap ekranı: kurulum sütunu, sonuç sütunu (ya da orta genişlikte sonuçların üst kenarı), işler listesi
    const calc = $('#calc-pane');
    if (calc) {
      const part = (sel) => $(sel, calc);
      const cw = () => calc.clientWidth;
      const ch = () => calc.clientHeight - 52;
      const wide = () => !calc.classList.contains('w-md') && !calc.classList.contains('w-sm');
      const shown = (cls, sel) => (calc.classList.contains(cls) ? 0 : part(sel).getBoundingClientRect()[cls === 'jobs-hidden' ? 'height' : 'width']);
      const notify = () => calc.dispatchEvent(new root.CustomEvent('rz-change'));
      const common = { mount: (h) => calc.appendChild(h), onChange: notify };
      ctl.calcSide = box({
        ...common, key: 'calc.side', cls: 'rz-in rz-calc-side', axis: 'x', dir: 1, label: 'Hesap kurulum sütununun kenarı',
        min: 240, max: () => Math.min(620, cw() - (wide() ? shown('res-hidden', '.calc-results') : 0) - 320), hideBelow: 140,
        measure: () => part('.calc-side').getBoundingClientRect().width,
        apply: (px) => setVar(calc, '--calc-side', px),
        isHidden: () => calc.classList.contains('side-hidden'),
        hide: (h) => calc.classList.toggle('side-hidden', h),
      });
      const resHidden = { isHidden: () => calc.classList.contains('res-hidden'), hide: (h) => calc.classList.toggle('res-hidden', h) };
      ctl.calcRes = box({
        ...common, ...resHidden, key: 'calc.res', cls: 'rz-in rz-calc-res', axis: 'x', dir: -1, label: 'Hesap sonuç sütununun kenarı',
        min: 280, max: () => Math.min(760, cw() - shown('side-hidden', '.calc-side') - 320), hideBelow: 140,
        measure: () => part('.calc-results').getBoundingClientRect().width,
        apply: (px) => setVar(calc, '--calc-res', px),
      });
      ctl.calcResH = box({
        ...common, ...resHidden, key: 'calc.resh', cls: 'rz-in rz-calc-resh', axis: 'y', dir: -1, label: 'Hesap sonuçlarının üst kenarı',
        min: 120, max: () => ch() - shown('jobs-hidden', '.calc-jobs') - 140, hideBelow: 70,
        measure: () => part('.calc-results').getBoundingClientRect().height,
        apply: (px) => setVar(calc, '--calc-res-h', px),
      });
      ctl.calcJobs = box({
        ...common, key: 'calc.jobs', cls: 'rz-in rz-calc-jobs', axis: 'y', dir: -1, label: 'Hesap işleri listesinin üst kenarı',
        min: 64, max: () => Math.max(64, ch() * 0.6), hideBelow: 36,
        measure: () => part('.calc-jobs').getBoundingClientRect().height,
        apply: (px) => {
          setVar(calc, '--calc-jobs', px);
          if (px == null) calc.style.removeProperty('--calc-jobs-max');
          else calc.style.setProperty('--calc-jobs-max', 'none'); // elle verilen yükseklik 190 px sınırını aşabilir
        },
        isHidden: () => calc.classList.contains('jobs-hidden'),
        hide: (h) => calc.classList.toggle('jobs-hidden', h),
      });
    }

    // Rapor: sağdaki öğe paneli (gizlenince panelin kendi "Kapat"ı çalışır; seçimle yeniden açılır)
    const rpSide = $('#rp-side');
    if (rpSide) {
      const rpBody = rpSide.parentElement;
      ctl.report = box({
        key: 'report.side', cls: 'rz-in rz-rp', axis: 'x', dir: -1, label: 'Rapor yan panelinin kenarı', controls: 'rp-side',
        mount: (h) => rpSide.before(h),
        min: 240, max: () => Math.min(600, rpBody.clientWidth - 360), hideBelow: 140, canShow: false,
        measure: () => rpSide.getBoundingClientRect().width,
        apply: (px) => setVar(rpBody, '--rp-side-w', px),
        isHidden: () => rpSide.hidden,
        hide: (h) => { if (h) { const c = $('#rp-side-close'); if (c) c.click(); else rpSide.hidden = true; } },
      });
      if (ctl.report.remember && root.MutationObserver) {
        new root.MutationObserver(() => ctl.report.sync()).observe(rpSide, { attributes: true, attributeFilter: ['hidden'] });
      }
    }

    // Protokoller: soldaki liste (içerik protocols.js ile yeniden çizilir; tutamak her çizimde yerine konur)
    const prPane = $('#protocol-pane');
    if (prPane) {
      const body2 = () => $('.pr-body', prPane);
      ctl.protocol = box({
        key: 'protocol.side', cls: 'rz-in rz-pr', axis: 'x', dir: 1, label: 'Protokol listesinin kenarı',
        mount: (h) => { const b = body2(); if (b) b.appendChild(h); },
        attached: (h) => h.parentElement === body2(),
        min: 200, max: () => Math.min(560, prPane.clientWidth - 380), hideBelow: 120,
        measure: () => { const s2 = $('.pr-side', prPane); return s2 ? s2.getBoundingClientRect().width : 0; },
        apply: (px) => setVar(prPane, '--pr-side', px),
        isHidden: () => prPane.classList.contains('side-hidden'),
        hide: (h) => prPane.classList.toggle('side-hidden', h),
      });
      if (root.MutationObserver) {
        new root.MutationObserver(() => { if (body2() && !(ctl.protocol.el.parentElement === body2())) ctl.protocol.remount(); })
          .observe(prPane, { childList: true, subtree: true });
      }
    }

    // Pencere daralınca saklanan genişlikler sahneyi ezmesin
    let raf = 0;
    root.addEventListener('resize', () => {
      if (raf) return;
      raf = root.requestAnimationFrame(() => {
        raf = 0;
        for (const c of Object.values(ctl)) if (c && c.refit) c.refit();
      });
    });
    for (const c of Object.values(ctl)) if (c && c.refit) c.refit();
    return ctl;
  }

  M3D.Resize = { box, drag, init };
})(typeof window !== 'undefined' ? window : globalThis);
