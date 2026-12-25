/*
 * Ekran pencereleri. Hesap ve Rapor ekranları ayrı birer uygulama penceresinde açılır.
 *
 * İkinci pencere (hesap.html, rapor.html) aynı süreçte, ana pencereye bağlı açılır; ekranın öğesi oraya taşınır. Böylece
 * sahnedeki molekül, proje, rapor, çalışma alanı ve Mol bağlantıları tek bellekte kalır. Pencere kapatılınca ana
 * süreç onu yalnız gizler; süren hesap, açık sonuç, yazılan rapor korunur (electron/panes.js).
 * Pencere gerçekten yok edilirse (ana sayfanın yenilenmesi, "ana pencereye al") ekran eski yerine döner.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  // { calc: 'main', report: 'main' }: kullanıcı o ekranı kendi isteğiyle ana pencereye aldı. Açılamayan pencere buraya yazılmaz.
  const KEY = 'molview.windows';
  const prefs = () => { try { const v = JSON.parse(root.localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const setPref = (kind, v) => {
    const p = prefs();
    if (v) p[kind] = v; else delete p[kind];
    try { root.localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* depolama kapalı */ }
  };

  /**
   * @param {object} o { kind ('calc' | 'report'), url, label, failed, pane, bridge (desktop.paneWindows), toast(msg, kind),
   *                     onAdopt(pencere), onResize(), onHome(), onHidden(), onFind() → bool, onKey(e) → bool }
   */
  function create(o) {
    const { pane, bridge, kind } = o;
    const doc = root.document;
    const home = doc.createComment(`${kind} ekranı`);
    pane.before(home);
    let child = null;
    let opening = null;
    let shown = false;
    let toastTimer = 0;
    let lastTitle = '';

    const available = () => !!(bridge && !bridge.embed);
    const alive = () => !!(child && !child.closed && pane.ownerDocument !== doc);
    const wanted = () => available() && prefs()[kind] !== 'main';

    function bringHome() {
      if (pane.ownerDocument === doc) return;
      pane.classList.remove('in-window');
      home.after(pane);
      child = null;
      shown = false;
      if (o.onHome) o.onHome();
    }

    function adopt(w) {
      child = w;
      const d = w.document;
      d.documentElement.lang = doc.documentElement.lang || 'tr';
      if (M3D.I18N && M3D.I18N.watch) M3D.I18N.watch(d);
      pane.classList.add('in-window');
      d.getElementById('cw-stage').append(pane);
      // Sürüklemenin bitişini ana pencereden dinleyen bileşenler (3B görüntüleyici, grafikler) için
      const relay = (e) => {
        doc.body.dispatchEvent(new root.MouseEvent(e.type, {
          bubbles: true, cancelable: true, view: root, detail: e.detail, button: e.button, buttons: e.buttons,
          clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY,
          ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey,
        }));
      };
      w.addEventListener('mouseup', relay);
      w.addEventListener('keydown', (e) => {
        if (e.defaultPrevented) return;
        const cmd = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey ? e.key.toLowerCase() : '';
        if (cmd === 'w') { e.preventDefault(); bridge.hide(kind); return; }
        if ((cmd === 'f' && o.onFind && o.onFind()) || (o.onKey && o.onKey(e))) e.preventDefault();
      });
      w.addEventListener('resize', () => o.onResize && o.onResize());
      w.addEventListener('pagehide', bringHome);
      shown = true;
      title(lastTitle);
      if (o.onAdopt) o.onAdopt(w);
    }

    const attempt = () => new Promise((resolve, reject) => {
      const fail = () => reject(new Error(o.failed));
      const w = root.open(o.url, `molview-${kind}`);
      if (!w) { fail(); return; }
      const t0 = Date.now();
      const wait = () => {
        let ok = false;
        try { ok = w.document.readyState === 'complete' && !!w.document.getElementById('cw-stage'); } catch { ok = false; }
        if (ok) { adopt(w); resolve(w); } else if (w.closed || Date.now() - t0 > 15000) fail();
        else setTimeout(wait, 12);
      };
      wait();
    });

    function open() {
      if (alive()) {
        shown = true;
        return Promise.resolve(bridge.show(kind)).then(() => child);
      }
      if (!opening) {
        // Yavaş bilgisayarda ilk deneme yarım kalabilir: pencere kapatılıp bir kez daha açılır
        opening = attempt()
          .catch(() => Promise.resolve(bridge.destroy(kind)).then(attempt))
          .finally(() => { opening = null; });
      }
      return opening;
    }

    /** Ekranı ana pencereye alır ya da yeniden ayırır; tercih saklanır. */
    async function dock(toMain) {
      setPref(kind, toMain ? 'main' : null);
      if (toMain && alive()) {
        bringHome();
        await bridge.destroy(kind);
      }
    }

    function title(t) {
      lastTitle = t || '';
      if (!alive()) return;
      const T = M3D.I18N ? M3D.I18N.t : (x) => x;
      child.document.title = [lastTitle, T(o.label)].filter(Boolean).join(' — ');
    }

    function toast(msg, tone = 'info') {
      if (!alive() || !shown) { o.toast(msg, tone); return; }
      const el = child.document.getElementById('cw-toast');
      el.textContent = msg;
      el.dataset.kind = tone;
      el.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { el.hidden = true; }, tone === 'error' ? 6500 : 3500);
    }

    /** "Hazırlanıyor" perdesi; pencere kapalıysa false döner (ana penceredeki kullanılır). */
    function busy(on, msg) {
      const el = alive() && child.document.getElementById('cw-busy');
      if (!el) return false;
      el.hidden = !on;
      if (on && msg) el.lastElementChild.textContent = msg;
      return shown;
    }

    if (bridge && bridge.onState) {
      bridge.onState((s) => {
        if (!s || s.kind !== kind || s.state !== 'hidden') return;
        shown = false;
        if (o.onHidden) o.onHidden();
      });
    }

    return {
      kind, available, wanted, open, dock, title, toast, busy,
      isOpen: () => alive(),
      isShown: () => alive() && shown,
      window: () => (alive() ? child : null),
      hide: () => (alive() ? bridge.hide(kind) : null),
      focusMain: () => (alive() && shown ? bridge.focusMain() : null),
    };
  }

  M3D.PaneWindow = { create };
})(typeof window !== 'undefined' ? window : globalThis);
