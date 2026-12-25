/*
 * Hesap penceresi. Hesap ekranı ayrı bir uygulama penceresinde açılır.
 *
 * İkinci pencere (hesap.html) aynı süreçte, ana pencereye bağlı açılır; #calc-pane öğesi oraya taşınır. Böylece
 * sahnedeki molekül, proje, rapor, çalışma alanı ve Mol bağlantıları tek bellekte kalır. Pencere kapatılınca ana
 * süreç onu yalnız gizler; süren hesap, açık sonuç ve 3B görünüm korunur (electron/main.js setupCalcWindow).
 * Pencere gerçekten yok edilirse (ana sayfanın yenilenmesi, "ana pencereye al") ekran eski yerine döner.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const KEY = 'molview.calc.window'; // 'main': kullanıcı ekranı ana pencerede istiyor
  const URL_ = 'hesap.html';

  /**
   * @param {object} o { pane, bridge (desktop.calcWindow), toast(msg, kind), onResize(), onHome(), onHidden() }
   */
  function create(o) {
    const { pane, bridge } = o;
    const doc = root.document;
    const home = doc.createComment('hesap ekranı');
    pane.before(home);
    let child = null;
    let opening = null;
    let shown = false;
    let toastTimer = 0;

    const alive = () => !!(child && !child.closed && pane.ownerDocument !== doc);
    const pref = () => { try { return root.localStorage.getItem(KEY); } catch { return null; } };
    const setPref = (v) => { try { if (v) root.localStorage.setItem(KEY, v); else root.localStorage.removeItem(KEY); } catch { /* depolama kapalı */ } };
    const wanted = () => !!(bridge && !bridge.embed && pref() !== 'main');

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
      w.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'w') { e.preventDefault(); bridge.hide(); } });
      w.addEventListener('keydown', (e) => { if (!e.defaultPrevented && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f' && o.onFind && o.onFind()) e.preventDefault(); });
      w.addEventListener('resize', () => o.onResize && o.onResize());
      w.addEventListener('pagehide', bringHome);
      shown = true;
      title(lastTitle);
    }

    function open() {
      if (alive()) {
        shown = true;
        return Promise.resolve(bridge.show()).then(() => child);
      }
      if (opening) return opening;
      opening = new Promise((resolve, reject) => {
        const w = root.open(URL_, 'molview-hesap');
        if (!w) { reject(new Error('Hesap penceresi açılamadı.')); return; }
        const t0 = Date.now();
        const wait = () => {
          let ok = false;
          try { ok = w.document.readyState === 'complete' && !!w.document.getElementById('cw-stage'); } catch { ok = false; }
          if (ok) { adopt(w); resolve(w); } else if (w.closed || Date.now() - t0 > 20000) reject(new Error('Hesap penceresi açılamadı.'));
          else setTimeout(wait, 12);
        };
        wait();
      }).finally(() => { opening = null; });
      return opening;
    }

    /** Ekranı ana pencereye alır ya da yeniden ayırır; tercih saklanır. */
    async function dock(toMain) {
      setPref(toMain ? 'main' : null);
      if (toMain && alive()) {
        bringHome();
        await bridge.destroy();
      }
    }

    let lastTitle = '';
    function title(t) {
      lastTitle = t || '';
      if (!alive()) return;
      const T = M3D.I18N ? M3D.I18N.t : (x) => x;
      child.document.title = [lastTitle, T('Hesap')].filter(Boolean).join(' — ');
    }

    function toast(msg, kind = 'info') {
      if (!alive() || !shown) { o.toast(msg, kind); return; }
      const el = child.document.getElementById('cw-toast');
      el.textContent = msg;
      el.dataset.kind = kind;
      el.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { el.hidden = true; }, kind === 'error' ? 6500 : 3500);
    }

    if (bridge && bridge.onState) bridge.onState((s) => { if (s && s.state === 'hidden') { shown = false; if (o.onHidden) o.onHidden(); } });

    return {
      available: () => !!(bridge && !bridge.embed),
      wanted, open, dock, title, toast,
      isOpen: () => alive(),
      isShown: () => alive() && shown,
      window: () => (alive() ? child : null),
      hide: () => (alive() ? bridge.hide() : null),
      focusMain: () => (alive() && shown ? bridge.focusMain() : null),
    };
  }

  M3D.CalcWindow = { create };
})(typeof window !== 'undefined' ? window : globalThis);
