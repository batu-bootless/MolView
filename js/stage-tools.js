/*
 * Sahnenin çevresindeki araçlar: sol üstte seçim süzgeci, sağ üstte etkin araca göre değişen hızlı erişim, iki yanda
 * sık kullanılan araç şeritleri, sağ altta ölçek çubuğu, ipucu kartı ve "Yenilikler" penceresi. Ekran görüntüsüne girmez.
 *
 *   M3D.StageTools.init({ viewer, run, toast, view, empty })
 *   shown(k) / toggle(k)     k: 'filter' | 'quick' | 'strips' | 'tips'
 *   sync()                   şerit düğmelerinin durumu değişince (js/workbench.js çağırır)
 *   pinMenu(anahtar, olay)   şerit düğmesine sağ tık: sol/sağ şeride ekle ya da çıkar
 *   tip(ad), news()
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const doc = root.document;
  const KEY = 'molview.sahne';
  const LEFT = ['select', 'box', 'move', 'twist', 'style', 'surface', 'h-get'];
  const RIGHT = ['label', 'measure', 'h-note', 'views'];
  const QUICK = {
    select: ['element', 'h-add', 'bond', 'charge', 'addh', 'remh', 'clean', 'surface', 'color', 'rfx'],
    build: ['element', 'ring', 'group', 'residue', 'bond', 'charge', 'addh', 'remh', 'clean', 'select'],
    measure: ['measure', 'bond', 'angle', 'dihedral', 'label', 'select'],
    move: ['move', 'twist', '|grid', '|angle', 'clean', 'h-store', 'select'],
    sim: ['sim-add', 'sim-stop', '|temp'],
  };

  /** Saklanan durum (saf): bilinmeyen anahtarlar atılır, sıra korunur. */
  function clean(raw, known = null) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const keys = (l, d) => (Array.isArray(l) ? [...new Set(l.filter((k) => typeof k === 'string' && /^[a-z0-9-]{1,24}$/.test(k) && (!known || known(k))))].slice(0, 14) : d.slice());
    const on = (v) => v !== false;
    return { filter: on(r.filter), quick: on(r.quick), strips: on(r.strips), tips: on(r.tips), tip: Number.isInteger(r.tip) && r.tip >= 0 ? r.tip : 0, left: keys(r.left, LEFT), right: keys(r.right, RIGHT) };
  }

  /* ---------- ipuçları ---------- */
  const home = (tab) => () => M3D.Workbench.tab(tab);
  const TIPS = [
    ['bloom', 'Parlama işlemesi', 'Açıkken görüntünün en parlak yerlerinin çevresine ışık yayılır; metal ve parlak yüzeyler daha canlı görünür. Geçiş sayısı, eşik ve güç Ayarlar › İşleme bölümünden değiştirilir.', () => { const f = env.viewer.rfx; if (!f.available) env.toast(T(f.reason), 'error'); else f.set({ bloom: true }); }],
    ['suzgec', 'Seçim süzgeci', 'Sol üstteki listeden neyin seçileceğini belirleyin: atom, bağ, halka, kalıntı, zincir ya da molekül. Ctrl ile eklenir, Alt ile çıkarılır.', () => { M3D.Selection.setFilter('ring'); }],
    ['animator', 'Animatör', 'Sağdaki listeden bir efekte çift tıklayın: yapı belirir, döner, kamera yol alır. Anahtar kareleri izde sürükleyip sunumu video olarak kaydedin.', () => { M3D.Panels.show('anim'); if (M3D.AnimUI) M3D.AnimUI.demo(); }],
    ['tasi', 'Taşı ve Bük', 'Taşı aracında oklar öteler, halkalar döndürür. Bük aracında dönebilen bağın ortasındaki tutamak burulma açısını değiştirir.', () => M3D.Workbench.press('move')],
    ['benzetim', 'Canlı benzetim', 'Yapı sahnede hareket eder; bir atomu tutup çekebilirsiniz. Sıcaklık Benzetici menüsündedir. Durdurunca yeni konum geçmişe yazılır.', () => M3D.Workbench.press('sim-run')],
    ['varliklar', 'Varlıklar', 'Halkalar, fonksiyonel gruplar, amino asitler ve kütüphane yapıları küçük resimleriyle burada. Çift tıklayın ya da sahneye sürükleyin.', () => M3D.Panels.show('assets')],
    ['gecmis', 'Geçmiş', 'Yaptığınız her işlem adıyla listelenir. Bir satıra tıklayınca belge o ana döner.', () => M3D.Panels.show('hist')],
    ['belge', 'Belgede arama', 'Belge panelindeki kutuya ad ya da sorgu yazın: “zincir A”, “kalıntı 3-20”, “5 Å ligand”. Bulunanlar tek tıkla seçilir.', () => env.run('tree-find')],
  ];
  /** Son sürümlerin yenilikleri (yeni olan üstte): başlık, metin, ilgili şerit sekmesi. */
  const NEWS = [
    ['Etkileşim diyagramı', 'Ligandın çevresiyle etkileşimlerini 2B kâğıda çizer; 3B sahneyle birlikte çalışır, çizimde düzenlenir ve kaydedilir.', 'home'],
    ['Yeni ana pencere', 'Belge ağacı, Denetçi, Geçmiş, Varlıklar ve Animatör panelleri; her biri iğnelenir, gizlenir, kenarından boyutlanır.', 'iface'],
    ['Animatör', 'Sahnedeki yapılardan ve kameradan sunum hazırlayın: 34 efekt, anahtar kareler, 31 hız eğrisi, video ve GIF kaydı.', 'anim'],
    ['İşleme efektleri', 'Parlama, alan derinliği, zemin ızgarası ve zemine düşen yumuşak gölge.', 'view'],
    ['Seçim süzgeci ve sorgular', 'Atomdan moleküle on iki süzgeç; “5 Å ligand” gibi sorgular; üst düzey, benzer ve çevre seçimi.', 'edit'],
    ['Taşı, Bük ve canlı benzetim', 'Yapıyı oklarla taşıyın, bağları tutamakla bükün, hareketini canlı izleyin.', 'home'],
    ['Belge geçmişi', 'Bütün işlemler adlarıyla listelenir; tıklayınca o ana dönülür.', 'home'],
  ];

  let env = null;
  let state = clean(null);
  try { state = clean(JSON.parse(root.localStorage.getItem(KEY) || 'null')); } catch { /* bozuk kayıt */ }
  const keep = () => { try { root.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* depolama kapalı */ } };
  const $ = (id) => doc.getElementById(id);
  let hud = null;
  let mode = '';

  const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

  /** Şerit düğmesinin küçük kopyası. */
  function mini(key) {
    const t = M3D.Workbench.tool(key);
    if (!t) return null;
    return M3D.h('button', { type: 'button', class: 'sg-btn', 'data-key': key, title: T(t.title), 'aria-label': T(t.name), html: t.html, onclick: (e) => { M3D.Workbench.press(key, e.currentTarget); } });
  }
  const pick = (id, label, list, unit, k) => M3D.h('label', { class: 'sg-snap', title: T(label) }, M3D.h('span', { text: T(k === 'grid' ? 'Izgara' : 'Açı') }), M3D.h('select', { id, 'aria-label': T(label), onchange: (e) => M3D.Snap.set({ [k]: Number(e.target.value) }) }, ...list.map((v) => M3D.h('option', { value: String(v), prop: { selected: v === M3D.Snap[k] }, text: v ? `${v.toLocaleString(M3D.I18N ? M3D.I18N.locale : 'tr-TR')}${unit}` : T('Kapalı') }))));
  const PART = {
    '|grid': () => pick('snap-grid', 'Taşırken ızgaraya yakala', M3D.Snap.GRID, ' Å', 'grid'),
    '|angle': () => pick('snap-angle', 'Döndürürken açıya yakala', M3D.Snap.ANGLE, '°', 'angle'),
    '|temp': () => M3D.h('span', { class: 'sg-temp', id: 'sim-temp' }),
  };
  function quickMode() {
    if (M3D.LiveSim && M3D.LiveSim.on) return 'sim';
    if (M3D.MoveTool && M3D.MoveTool.on) return 'move';
    if (env.viewer.measure.mode) return 'measure';
    const t = M3D.BuilderUI.tool;
    return ['element', 'ring', 'group', 'residue', 'delete'].includes(t) ? 'build' : ['bond', 'angle', 'dihedral'].includes(t) ? 'measure' : 'select';
  }
  function fill(box, keys) { box.replaceChildren(...keys.map((k) => (PART[k] ? PART[k]() : mini(k))).filter(Boolean)); }
  function build() {
    if (!hud) return;
    fill($('sg-left'), state.left);
    fill($('sg-right'), state.right);
    mode = '';
    sync();
  }
  function sync() {
    if (!hud) return;
    const m = quickMode();
    if (m !== mode) { mode = m; fill($('sg-quick-b'), QUICK[m]); $('sg-quick').dataset.mode = m; }
    for (const b of hud.querySelectorAll('.sg-btn[data-key]')) {
      const t = M3D.Workbench.tool(b.dataset.key);
      b.disabled = t.disabled;
      if (t.pressed == null) b.removeAttribute('aria-pressed'); else b.setAttribute('aria-pressed', t.pressed);
      if (b.innerHTML !== t.html) b.innerHTML = t.html;
    }
    $('sg-filter').hidden = !state.filter;
    $('sg-quick').hidden = !state.quick;
    $('sg-left').hidden = $('sg-right').hidden = !state.strips;
    const f = $('sg-filter-sel');
    if (f.value !== M3D.Selection.filter) f.value = M3D.Selection.filter;
    const n = M3D.BuilderUI._sel().length;
    for (const [id, off] of [['sg-none', !n], ['sg-up', !n], ['sg-group', !n], ['btn-fitsel', !n]]) if ($(id)) $(id).disabled = off;
    const fx = env.viewer.rfx;
    for (const [id, on] of [['btn-grid', fx && fx.on('grid')], ['btn-scale', fx && fx.opts.scale]]) if ($(id)) $(id).setAttribute('aria-pressed', String(!!on));
    if ($('btn-hidden')) $('btn-hidden').disabled = !env.viewer.hiddenAtoms.size;
    scale();
  }

  let lastScale = '';
  function scale() {
    const box = $('scale-bar');
    if (!box) return;
    const v = env.viewer;
    const on = !!v.model && !!(v.rfx && v.rfx.opts.scale);
    box.hidden = !on;
    if (!on) return;
    const s = M3D.RenderFx.scaleBar(v.pxPerA(), 130, M3D.I18N ? M3D.I18N.locale : 'tr-TR');
    const key = s ? `${s.text}|${Math.round(s.px)}` : '';
    if (!s || key === lastScale) return;
    lastScale = key;
    box.style.width = `${Math.round(s.px)}px`;
    box.querySelector('span').textContent = s.text;
  }

  /* ---------- şerit düğmesine sağ tık ---------- */
  function pinMenu(key, e) {
    const t = M3D.Workbench.tool(key);
    if (!t) return;
    const flip = (side) => () => { const l = state[side]; state[side] = l.includes(key) ? l.filter((k) => k !== key) : [...l, key]; state.strips = true; keep(); build(); };
    M3D.ctxMenu(e.clientX, e.clientY, [
      { head: T(t.name) },
      { label: state.left.includes(key) ? 'Sol şeritten çıkar' : 'Sol şeride ekle', run: flip('left') },
      { label: state.right.includes(key) ? 'Sağ şeritten çıkar' : 'Sağ şeride ekle', run: flip('right') },
      { sep: true },
      { label: 'Şeritleri ilk haline getir', run: () => { state.left = LEFT.slice(); state.right = RIGHT.slice(); keep(); build(); } },
    ]);
  }

  /* ---------- ipucu kartı ---------- */
  function tip(name) {
    const i = Math.max(0, name ? TIPS.findIndex((t) => t[0] === name) : state.tip % TIPS.length);
    const [id, title, text, go] = TIPS[i];
    const card = $('tip-card');
    const step = (d) => () => { state.tip = (i + d + TIPS.length) % TIPS.length; keep(); tip(); };
    card.dataset.tip = id;
    card.replaceChildren(
      M3D.h('button', { type: 'button', class: 'dk-btn tip-x', id: 'tip-close', title: T('İpucunu kapat'), 'aria-label': T('İpucunu kapat'), html: ico('<path d="m6 6 12 12M18 6 6 18"/>'), onclick: () => { card.hidden = true; state.tip = (i + 1) % TIPS.length; keep(); } }),
      M3D.h('h3', { text: T(title) }),
      M3D.h('img', { src: `assets/tips/${id}.webp`, alt: '', width: '300', height: '150', onerror: (e) => e.target.remove() }),
      M3D.h('p', { text: T(text) }),
      M3D.h('div', { class: 'tip-foot' },
        M3D.h('button', { type: 'button', class: 'btn primary small', id: 'tip-try', text: T('Dene'), onclick: () => { card.hidden = true; state.tip = (i + 1) % TIPS.length; keep(); go(); } }),
        M3D.h('span', { class: 'tip-nav' },
          M3D.h('button', { type: 'button', class: 'dk-btn', title: T('Önceki ipucu'), 'aria-label': T('Önceki ipucu'), html: ico('<path d="m14.500 6-6 6 6 6"/>'), onclick: step(-1) }),
          M3D.h('span', { class: 'muted', text: `${i + 1}/${TIPS.length}` }),
          M3D.h('button', { type: 'button', class: 'dk-btn', id: 'tip-next', title: T('Sonraki ipucu'), 'aria-label': T('Sonraki ipucu'), html: ico('<path d="m9.500 6 6 6-6 6"/>'), onclick: step(1) }))),
      M3D.h('label', { class: 'check tip-off' }, M3D.h('input', { type: 'checkbox', id: 'tip-startup', prop: { checked: state.tips }, onchange: (e) => { state.tips = e.target.checked; keep(); } }), ` ${T('Açılışta ipucu göster')}`),
    );
    card.hidden = false;
  }

  /* ---------- Yenilikler ---------- */
  function news() {
    let d = $('news-dialog');
    if (!d) { d = M3D.h('dialog', { id: 'news-dialog', class: 'modal news-dialog', 'data-noi18n': true, 'aria-labelledby': 'news-h' }); doc.body.append(d); }
    d.replaceChildren(
      M3D.h('div', { class: 'modal-head' }, M3D.h('h2', { id: 'news-h', text: T('Yenilikler') }), M3D.h('button', { type: 'button', class: 'dk-btn', id: 'news-close', title: T('Kapat'), 'aria-label': T('Kapat'), html: ico('<path d="m6 6 12 12M18 6 6 18"/>'), onclick: () => d.close() })),
      M3D.h('div', { class: 'news-list' }, ...NEWS.map(([t, p, tab]) => M3D.h('article', {}, M3D.h('h3', { text: T(t) }), M3D.h('p', { text: T(p) }), M3D.h('button', { type: 'button', class: 'btn ghost small', text: T('Göster'), onclick: () => { d.close(); home(tab)(); } })))),
    );
    d.showModal();
  }

  function init(o) {
    env = o;
    const stage = $('stage');
    if (!stage || !M3D.Workbench || !M3D.Selection) return;
    const h = M3D.h;
    const cmd = (id, title, icon, run) => h('button', { type: 'button', class: 'sg-btn', id, title, 'aria-label': title, html: M3D.Workbench.icon(icon), onclick: run });
    const sel = h('select', { id: 'sg-filter-sel', 'aria-label': 'Seçim süzgeci', title: 'Seçim süzgeci: tıklayınca ne seçilsin', onchange: (e) => M3D.Selection.setFilter(e.target.value) }, ...M3D.Selection.FILTERS.map(([id, name]) => h('option', { value: id, text: name })));
    hud = h('div', { class: 'stage-hud', id: 'stage-hud' },
      h('div', { class: 'sg-box sg-filter', id: 'sg-filter', role: 'toolbar', 'aria-label': 'Seçim süzgeci' }, h('b', { class: 'sg-cap', text: 'Seçim süzgeci' }), sel, h('div', { class: 'sg-row' },
        cmd('sg-all', 'Tümünü seç (Ctrl+A)', 'all', () => M3D.Selection.run('all')), cmd('sg-none', 'Seçimi kaldır (Esc)', 'none', () => M3D.Selection.run('none')),
        cmd('sg-up', 'Üst düzeyi seç', 'up', () => M3D.Selection.run('up')), cmd('sg-group', 'Seçimi grupla (Ctrl+G)', 'grouping', () => o.run('sel-group')), cmd('sg-find', 'Belgede bul', 'find', () => o.run('tree-find')))),
      h('div', { class: 'sg-box sg-quick', id: 'sg-quick', role: 'toolbar', 'aria-label': 'Hızlı erişim' }, h('b', { class: 'sg-cap', text: 'Hızlı erişim' }), h('div', { class: 'sg-row', id: 'sg-quick-b', 'data-noi18n': true })),
      h('div', { class: 'sg-strip left', id: 'sg-left', role: 'toolbar', 'aria-label': T('Sol araç şeridi'), 'data-noi18n': true }),
      h('div', { class: 'sg-strip right', id: 'sg-right', role: 'toolbar', 'aria-label': T('Sağ araç şeridi'), 'data-noi18n': true }),
      h('aside', { class: 'tip-card', id: 'tip-card', 'aria-label': T('İpucu'), 'data-noi18n': true, hidden: true }),
      h('div', { class: 'scale-bar', id: 'scale-bar', 'data-noi18n': true, hidden: true }, h('span'), h('i', { 'aria-hidden': 'true' })));
    stage.append(hud);
    if (M3D.viewer) M3D.viewer.padBottom = () => { const t = stage.querySelector('.toolbar'); const c = M3D.viewer.v.getCanvas().getBoundingClientRect(); return t && t.offsetHeight ? Math.max(0, c.bottom - t.getBoundingClientRect().top + 4) : 0; };
    // Dar sahne (yan yana görünüm, küçük pencere): alt çubuk kısalır, sağa yaslanır
    if (root.ResizeObserver) new root.ResizeObserver(([e]) => { const w = e.contentRect.width; if (!w) return; stage.classList.toggle('is-narrow', w < 600); stage.classList.toggle('is-mid', w < 720); }).observe(hud);
    hud.addEventListener('contextmenu', (e) => { const b = e.target.closest('.sg-btn[data-key]'); if (b) { e.preventDefault(); pinMenu(b.dataset.key, e); } });
    const on = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', fn); };
    on('btn-fitsel', () => o.run('zoom-selection'));
    on('btn-ground', (e) => M3D.Workbench.press('color', e.currentTarget));
    on('btn-grid', () => { M3D.Workbench.press('p-grid'); sync(); });
    on('btn-scale', () => { M3D.Workbench.press('p-scale'); sync(); });
    on('btn-label', (e) => M3D.Workbench.press('label', e.currentTarget));
    on('btn-hidden', () => { o.showAll(); sync(); });
    M3D.Selection.onFilter(sync);
    M3D.Snap.onChange(() => { for (const [id, k] of [['snap-grid', 'grid'], ['snap-angle', 'angle']]) if ($(id)) $(id).value = String(M3D.Snap[k]); });
    o.viewer.onView(scale);
    if (o.viewer.rfx) o.viewer.rfx.onChange(sync);
    if (M3D.LiveSim) M3D.LiveSim.onFrame = () => { const t = $('sim-temp'); if (t && M3D.LiveSim.steps % 5 < 2) t.textContent = M3D.LiveSim.opts.mode === 'md' ? `${Math.round(M3D.LiveSim.T)} K` : T('İyileştiriliyor'); };
    build();
  }

  M3D.StageTools = {
    init, clean, sync, pinMenu, tip, news, TIPS, NEWS, QUICK,
    shown: (k) => !!state[k],
    toggle(k) { state[k] = !state[k]; keep(); sync(); },
    set(k, v) { state[k] = !!v; keep(); sync(); },
    /** Açılışta bir kez: ipuçları kapalı değilse ve sahnede yapı varsa. */
    startup() { if (state.tips && hud) tip(); },
    closeTip() { const c = $('tip-card'); if (c) c.hidden = true; },
    reset() { state = { ...clean(null), tip: state.tip, tips: state.tips }; keep(); build(); },
    relabel: build,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.StageTools;
})(typeof window !== 'undefined' ? window : globalThis);
