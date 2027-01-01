/*
 * Hesap ekranı: Kurulum (sol) · 3B görüntüleyici ve kare oynatıcı (orta) · Sonuçlar (sağ) · İşler şeridi (alt).
 *
 * Kurulum modeli js/calc-setup.js, listeler js/calc-data.js, sonuç sekmeleri js/calc-results.js'dedir.
 * Hesaplar masaüstü uygulamasında ana süreçteki iş kuyruğunda (desktop.qm) çalışır; tarayıcı önizlemesinde
 * kurulum paneli görünür, Başlat yerine bilgi notu çıkar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const S = () => M3D.CalcSetup;
  const D = () => M3D.CalcData;
  const R = () => M3D.CalcResults;
  const U = () => M3D.QMUnits;
  const V = () => M3D.CalcVib;
  const EL = () => M3D.CalcElec;
  const PA = () => M3D.CalcPaths;
  const XE = () => M3D.CalcExcited;
  const GU = () => M3D.CalcGuide;
  const MG = () => M3D.CalcMagnetic;
  const AN = () => M3D.CalcAnharm;
  const CF = () => M3D.CalcConformers;
  const CR = () => M3D.CalcCorr;
  const LY = () => M3D.CalcLayers;
  const PB = () => M3D.CalcPeriodic;
  const VIB_FRAMES = 24; // titreşim animasyonunda bir dönemdeki kare

  const LS_SETUP = 'molview.calc.setup';
  const LS_TPL = 'molview.calc.templates';
  const LS_TIMES = 'molview.calc.timings';
  const LS_TOUR = 'molview.calc.tour';
  const TIMES_V = 3; // tahmin modeli ya da motorun hızı değişince artırılır; eski ölçümler tahmine katılmaz
  const LS_VIEW = 'molview.calc.view';
  const ACTIVE = new Set(['queued', 'preparing', 'running']);
  const FINISHED = new Set(['done', 'error', 'cancelled', 'interrupted']);
  const STYLE = { stick: { radius: 0.14, colorscheme: 'Jmol' }, sphere: { scale: 0.24, colorscheme: 'Jmol' } };
  const SPEEDS = [0.5, 1, 2, 4];
  const STRIP_MAX = 40;

  const LS = {
    get(k, def) { try { const v = root.localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch { return def; } },
    set(k, v) { try { root.localStorage.setItem(k, JSON.stringify(v)); } catch { /* kota ya da kapalı */ } },
  };

  function create(ctx) {
    const els = ctx.els || {};
    const desktop = ctx.desktop || null;
    const qm = desktop && desktop.qm ? desktop.qm : null;
    const doc = (els.pane && els.pane.ownerDocument) || root.document;
    const toast = ctx.toast || (() => {});
    const paneWin = () => (els.pane && els.pane.ownerDocument.defaultView) || root; // ekran ayrı pencerede olabilir
    // Gizlenmiş hesap penceresinde kare üretilmez; iş listesi ve bildirimler yine de ilerlemeli
    const raf = (f) => ((ctx.windowHidden && ctx.windowHidden()) || !paneWin().requestAnimationFrame ? setTimeout(f, 16) : paneWin().requestAnimationFrame(f));
    const h = (tag, attrs = {}, ...kids) => {
      const n = doc.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      }
      for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : doc.createTextNode(String(c)));
      return n;
    };

    /* ---------- Durum ---------- */
    let model = S().applyTemplate(S().defaultModel(), { setup: LS.get(LS_SETUP, {}) });
    let mol = null; // {atoms:[[El,x,y,z]], charge, mult, title}
    let molKey = '';
    let engineReady = false;
    let engineJob = null; // motor paketi kuruluyorsa {phase}
    let extAvailable = false; // Ayarlar'da harici kuantum programı tanımlı mı
    let useExt = false;
    let resources = { threads: 4, memMB: 4000 };
    let userTemplates = [];
    let rows = new Map(); // id → liste satırı
    let currentId = null;
    let activated = false;
    let lastVal = null;
    let pendingDup = null;

    /* ---------- Kurulum paneli ---------- */
    const side = els.setup;
    const field = (label, control, attrs = {}) => h('label', { class: `calc-field${attrs.wide ? ' wide' : ''}`, 'data-show': attrs.show || null, title: attrs.title || null },
      h('span', { class: 'calc-label', text: label }), control);
    const sel = (id, opts = {}) => h('select', { id, 'aria-label': opts.aria || null });
    const numIn = (id, o = {}) => h('input', { id, type: 'number', step: o.step || '1', min: o.min != null ? String(o.min) : null, max: o.max != null ? String(o.max) : null, inputmode: o.decimal ? 'decimal' : 'numeric' });
    const opt = (value, label, o = {}) => h('option', { value, disabled: o.disabled || null, title: o.title || null, text: label });

    const molName = h('b', { class: 'calc-mol-name', text: 'Molekül yok' });
    const molMeta = h('span', { class: 'calc-mol-meta muted' });
    const molBtn = h('button', { type: 'button', class: 'btn ghost small', title: 'Ana 3B sahnede açık molekülü hesaba al', text: 'Sahneden al', onclick: () => refreshMolecule(true) });
    const molBox = h('div', { class: 'calc-mol' }, h('div', { class: 'calc-mol-line' }, molName, molBtn), molMeta);

    const tplSel = sel('calc-tpl', { aria: 'Şablon' });
    const tplSave = h('button', { type: 'button', class: 'btn ghost small', text: 'Kaydet…', title: 'Bu kurulumu şablon olarak kaydet', onclick: () => showTplSave(true) });
    const tplDel = h('button', { type: 'button', class: 'btn ghost small', text: 'Sil', title: 'Seçili kullanıcı şablonunu sil', hidden: true, onclick: () => askTplDelete() });
    const tplName = h('input', { type: 'text', id: 'calc-tpl-name', maxlength: '80', placeholder: 'Şablon adı', 'aria-label': 'Şablon adı' });
    const tplSaveRow = h('div', { class: 'calc-inline', hidden: true }, tplName,
      h('button', { type: 'button', class: 'btn primary small', text: 'Kaydet', onclick: () => saveTemplate() }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'Vazgeç', onclick: () => showTplSave(false) }));
    const tplDelRow = h('div', { class: 'calc-inline calc-confirm', hidden: true });

    const jobSel = sel('calc-job');
    const methodSel = sel('calc-method');
    const xcSel = sel('calc-xc');
    const xcCustom = h('input', { type: 'text', id: 'calc-xc-custom', maxlength: '80', placeholder: 'ör. b3lyp, pbe0, hse06', 'aria-label': 'Özel fonksiyonel adı', spellcheck: 'false' });
    const dispSel = sel('calc-disp');
    const basisSel = sel('calc-basis');
    const chargeIn = numIn('calc-charge', { min: -50, max: 50 });
    const multIn = numIn('calc-mult', { min: 1, max: 20 });
    const convSel = sel('calc-conv');
    const optHessSel = sel('calc-opt-hessian');
    const hessFromSel = sel('calc-hess-from', { aria: 'Başlangıç Hessian\'ının alınacağı hesap' });
    const guessFromSel = sel('calc-guess-from', { aria: 'İlk tahminin alınacağı hesap' });
    const optHessN = h('input', { type: 'number', id: 'calc-opt-hessian-every', class: 'calc-num', min: '1', max: '50', step: '1' });
    const maxcIn = numIn('calc-maxcycles', { min: 1, max: 2000 });
    const forcesChk = h('input', { type: 'checkbox', id: 'calc-forces' });
    const refSel = sel('calc-ref');
    const scfConvSel = sel('calc-scf-conv');
    const scfMaxIn = numIn('calc-scf-max', { min: 1, max: 1000 });
    const lsIn = numIn('calc-levelshift', { min: 0, max: 2, step: '0.05', decimal: true });
    const soscfChk = h('input', { type: 'checkbox', id: 'calc-soscf' });
    const smearIn = numIn('calc-smearing', { min: 0, max: 20000, step: '100' });
    const gridSel = sel('calc-grid');
    const dfSel = sel('calc-df');
    const guessSel = sel('calc-guess');
    const etempIn = numIn('calc-etemp', { min: 0, max: 50000, step: '50' });
    const methodDesc = h('p', { class: 'calc-desc muted' });

    // Çözücü
    const solvModelSel = sel('calc-solv-model', { aria: 'Çözücü modeli' });
    const solvSearch = h('input', { type: 'search', id: 'calc-solv-search', placeholder: 'Çözücü ara (ad ya da İngilizce adı)', 'aria-label': 'Çözücü ara', spellcheck: 'false', autocomplete: 'off' });
    const solvSel = sel('calc-solv-name', { aria: 'Çözücü' });
    const solvEps = numIn('calc-solv-eps', { min: 1, max: 1000, step: '0.01', decimal: true });
    const solvDesc = h('p', { class: 'calc-desc muted', id: 'calc-solv-desc' });
    // Frekans ve termokimya
    const tempIn = numIn('calc-temp', { min: 1, max: 10000, step: '0.01', decimal: true });
    const presIn = numIn('calc-pres', { min: 0.000001, max: 1000000, step: '0.1', decimal: true });
    const fscaleIn = numIn('calc-fscale', { min: 0.5, max: 1.5, step: '0.0001', decimal: true });
    const zscaleIn = numIn('calc-zscale', { min: 0.5, max: 1.5, step: '0.0001', decimal: true });
    zscaleIn.placeholder = 'frekans ölçeği';
    const fscaleHint = h('button', { type: 'button', class: 'btn ghost small', id: 'calc-fscale-hint', hidden: true, onclick: () => { const hnt = D().freqScaleFor(model); if (hnt) { model.freqScale = hnt.freq; model.zpeScale = hnt.zpe; changed(); } } });
    const qrrhoChk = h('input', { type: 'checkbox', id: 'calc-qrrho' });
    const qrrhoHChk = h('input', { type: 'checkbox', id: 'calc-qrrho-h' });
    const freq0In = numIn('calc-freq0', { min: 1, max: 1000, step: '1' });
    const symIn = numIn('calc-symnum', { min: 1, max: 120, step: '1' });
    symIn.placeholder = 'kendiliğinden';
    const hessSel = sel('calc-hessian', { aria: 'Hessian' });
    const ramanChk = h('input', { type: 'checkbox', id: 'calc-raman' });
    const roaChk = h('input', { type: 'checkbox', id: 'calc-roa' });
    const laserIn = numIn('calc-raman-nm', { min: 200, max: 100000, step: '1' });
    laserIn.placeholder = 'statik';
    const vcdChk = h('input', { type: 'checkbox', id: 'calc-vcd' });
    const isoIn = h('input', { type: 'text', id: 'calc-isotopes', maxlength: '400', placeholder: 'ör. H:2 ya da 3:2, 1:18', 'aria-label': 'İzotoplar', spellcheck: 'false', autocomplete: 'off' });
    const freqBox = h('details', { class: 'calc-adv calc-freq', id: 'calc-freq', open: true, 'data-show': 'freq' },
      h('summary', { text: 'Frekans ve termokimya' }),
      h('div', { class: 'calc-grid2' },
        field('Sıcaklık (K)', tempIn, { title: 'Termokimyanın hesaplandığı sıcaklık' }),
        field('Basınç (atm)', presIn, { title: 'Öteleme entropisinde kullanılan basınç' }),
        field('Frekans ölçeği', fscaleIn, { show: 'fscale', title: 'Harmonik frekansları deneyle karşılaştırmak için çarpan (1 = ölçeksiz)' }),
        field('ZPE ölçeği', zscaleIn, { show: 'fscale', title: 'Boş bırakılırsa frekans ölçeği kullanılır' }),
        h('div', { class: 'calc-field wide', 'data-show': 'fscale-hint' }, fscaleHint),
        field('Simetri sayısı', symIn, { title: 'Dönme simetri sayısı σ; boş bırakılırsa nokta grubundan bulunur' }),
        field('Hessian', hessSel, { show: 'freq-step', title: 'Analitik ikinci türevler (HF/DFT) ya da gradyanların sonlu farkı' }),
        h('label', { class: 'calc-check wide' }, qrrhoChk, h('span', { text: 'Yarı-RRHO (düşük frekanslı modlarda entropi düzeltmesi)' })),
        field('Yarı-RRHO eşiği (cm⁻¹)', freq0In, { show: 'qrrho' }),
        h('label', { class: 'calc-check', 'data-show': 'qrrho' }, qrrhoHChk, h('span', { text: 'Entalpide de uygula' })),
        h('label', { class: 'calc-check wide', 'data-show': 'freq-ab' }, ramanChk, h('span', { text: 'Raman aktivitelerini de hesapla (kutuplanabilirlik türevleri; süreyi uzatır)' })),
        h('label', { class: 'calc-check wide', 'data-show': 'freq-roa', title: 'Kiral moleküllerde Raman saçılmasının sağ ve sol dairesel polarize bileşenlerinin farkı. Her atom için 6 ek geometri hesaplanır; süre tahmini aşağıda gösterilir.' }, roaChk, h('span', { text: 'ROA spektrumunu da hesapla (Raman optik etkinliği, kiral moleküller; uzun sürer)' })),
        field('Lazer dalga boyu (nm)', laserIn, { show: 'raman-nm', title: 'Kutuplanabilirlik bu dalga boyunda hesaplanır (ör. 532, 785, 1064). Boş: statik sınır, daha hızlı. ROA için boşsa 532 nm.' }),
        h('label', { class: 'calc-check wide', 'data-show': 'freq-vcd', title: 'Mutlak konfigürasyon tayini için: ayna eşi moleküllerin VCD bantları ters işaretlidir' }, vcdChk, h('span', { text: 'VCD spektrumunu da hesapla (titreşimsel dairesel dikroizm, kiral moleküller)' })),
        field('İzotoplar', isoIn, { wide: true, show: 'freq-step', title: 'Atom numarası ya da element : kütle numarası, virgülle. Boşsa her element en bol izotopuyla.' })));

    // Elektronik yapı özellikleri (HF/DFT)
    const propChecks = new Map();
    const propGroups = new Map();
    for (const p of D().PROPERTIES) {
      if (!propGroups.has(p.group)) propGroups.set(p.group, h('fieldset', { class: 'calc-propgroup' }, h('legend', { text: p.group })));
      const cb = h('input', { type: 'checkbox', 'data-prop': p.key });
      propChecks.set(p.key, cb);
      propGroups.get(p.group).append(h('label', { class: 'calc-check', title: p.desc }, cb, h('span', { text: p.label })));
    }
    const espDipChk = h('input', { type: 'checkbox', id: 'calc-esp-dip' });
    const cubesChk = h('input', { type: 'checkbox', id: 'calc-cubes' });
    const cubeGridSel = sel('calc-cube-grid', { aria: 'Hacim verisi ızgarası' });
    cubeGridSel.append(...D().CUBE_GRIDS.map((g) => opt(g.key, g.label)));
    const fieldIn = h('input', { type: 'text', id: 'calc-field', maxlength: '80', placeholder: 'x, y, z — ör. 0, 0, 0.001', 'aria-label': 'Dış elektrik alanı (au)', spellcheck: 'false', autocomplete: 'off' });
    const propBox = h('details', { class: 'calc-adv calc-props', id: 'calc-props', 'data-show': 'props' },
      h('summary', { text: 'Özellikler' }),
      h('p', { class: 'calc-desc muted', text: 'Mulliken ve Löwdin yükleri her hesapta bulunur. Seçilenler zincirin son adımında, son geometride hesaplanır.' }),
      ...propGroups.values(),
      h('label', { class: 'calc-check wide', 'data-show': 'esp-props' }, espDipChk, h('span', { text: 'ESP yüklerini hesaplanan dipol momentine kısıtla' })),
      h('label', { class: 'calc-check wide', title: 'Yüzeyler sonuç ekranında istendiğinde de üretilebilir' }, cubesChk, h('span', { text: 'HOMO, LUMO, yoğunluk ve ESP hacim verilerini hesapla birlikte üret' })),
      field('Hacim verisi ızgarası', cubeGridSel, { show: 'cubes' }),
      field('Dış elektrik alanı (au)', fieldIn, { wide: true, title: 'Sabit dış elektrik alanı: x, y, z bileşenleri, atomik birim (1 au = 5,142·10¹¹ V/m). Boş: alan yok. Büyüklük en çok 0,05 au.' }));
    // Kutuplanabilirlik ve kararlılık
    const betaChk = h('input', { type: 'checkbox', id: 'calc-beta' });
    const gammaChk = h('input', { type: 'checkbox', id: 'calc-gamma' });
    const wavesIn = h('input', { type: 'text', id: 'calc-waves', maxlength: '200', placeholder: 'ör. 1064, 532', 'aria-label': 'Dinamik kutuplanabilirlik dalga boyları (nm)', spellcheck: 'false', autocomplete: 'off' });
    const polarBox = h('details', { class: 'calc-adv', id: 'calc-polar', open: true, 'data-show': 'polar' },
      h('summary', { text: 'Kutuplanabilirlik' }),
      h('p', { class: 'calc-desc muted', text: 'Statik α analitik yanıt denklemiyle hesaplanır. β, HF\'de analitik; DFT\'de ve γ ile birlikte sonlu alanla (altı ek yanıt hesabı).' }),
      h('label', { class: 'calc-check wide' }, betaChk, h('span', { text: 'Birinci hiperkutuplanabilirlik (β)' })),
      h('label', { class: 'calc-check wide' }, gammaChk, h('span', { text: 'İkinci hiperkutuplanabilirlik (γ)' })),
      field('Dinamik α için dalga boyları (nm)', wavesIn, { wide: true, title: 'Virgülle en çok 12 değer, 100–100 000 nm' }));
    const rotChk = h('input', { type: 'checkbox', id: 'calc-optrot' });
    const rotWavesIn = h('input', { type: 'text', id: 'calc-optrot-waves', maxlength: '200', placeholder: '589,3 578 546,1 435,8 365', 'aria-label': 'Optik dönme dalga boyları (nm)', spellcheck: 'false', autocomplete: 'off' });
    polarBox.append(
      h('label', { class: 'calc-check wide', title: 'Kiral moleküllerde özgül dönme; başlangıç noktasından bağımsız orbitallerle (GIAO). Akiral moleküllerde sıfırdır.' }, rotChk, h('span', { text: 'Optik dönme [α] ve dağılımı (ORD)' })),
      field('Optik dönme dalga boyları (nm)', rotWavesIn, { wide: true, show: 'optrot', title: 'Boş: sodyum D ve cıva çizgileri (589,3; 578; 546,1; 435,8; 365 nm)' }));
    const stabExtChk = h('input', { type: 'checkbox', id: 'calc-stab-ext' });
    const stabFollowChk = h('input', { type: 'checkbox', id: 'calc-stab-follow' });
    const stableBox = h('details', { class: 'calc-adv', id: 'calc-stable', open: true, 'data-show': 'stable' },
      h('summary', { text: 'Kararlılık analizi' }),
      h('label', { class: 'calc-check wide' }, stabExtChk, h('span', { text: 'Dış kararlılığı da sına (kısıtlı → kısıtsız çözüm)' })),
      h('label', { class: 'calc-check wide' }, stabFollowChk, h('span', { text: 'Kararsızsa daha düşük enerjili çözüme geç; özellikleri o çözümle hesapla' })));

    // Tepkime yolları ve dinamik: kısıtlar, tarama, geçiş durumu, bant, IRC, MD alanları
    let picked = []; // 3B görüntüde seçilen atomlar (0'dan), en çok 4
    // Kurulum yalnız kendi molekülünün atomlarını alır (açık hesap başka bir molekül olabilir)
    const setupPicks = () => (mol && drawnAtoms && drawnAtoms.length === mol.atoms.length ? picked.slice() : []);
    const pathsUI = PA().buildSetup({
      h, opt,
      model: () => model,
      changed: () => changed(),
      mol: () => mol,
      selection: () => setupPicks(),
      toast: (m, k) => toast(m, k),
      candidates: () => [...rows.values()].filter((r) => r.status === 'done')
        .sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')))
        .slice(0, 60).map((r) => ({ id: r.id, label: [r.title || r.formula || r.id, r.label, R().JOB_LABEL[r.jobType] || r.jobType].filter(Boolean).join(' · ') })),
      loadAtoms: async (id) => {
        const cur = results.current && results.current();
        const r = cur && cur.state && cur.state.id === id ? cur : qm ? await qm.get(id) : null;
        return r ? R().finalAtoms(r) : null;
      },
      pickFile: () => pickStructureFile(),
    });
    const pathsBox = pathsUI.el;
    // Uyarılmış durumlar
    const tdUI = XE().buildSetup({ h, opt, model: () => model, changed: () => changed() });
    // NMR ve EPR
    const magUI = MG().buildSetup({ h, opt, model: () => model, changed: () => changed() });
    // Anharmonik titreşim ve vibronik spektrum
    const anUI = AN().buildSetup({ h, opt, model: () => model, changed: () => changed(), mol: () => mol });
    const confUI = CF().buildSetup({ h, opt, model: () => model, mol: () => mol, changed: () => changed() });
    // Yüksek doğruluk: temel set araçları, donmuş çekirdek, X2C, aktif uzay, parçalar, bileşik enerji
    const corrUI = CR().buildSetup({
      h, opt, model: () => model, mol: () => mol, changed: () => changed(), selection: () => setupPicks(), toast: (m, k) => toast(m, k),
      modal: (cls, title) => modalShell(cls, title),
    });
    // Katmanlı hesap (ONIOM) ve dış nokta yükler
    const layUI = LY().buildSetup({
      h, opt, model: () => model, mol: () => mol, changed: () => changed(), selection: () => setupPicks(), toast: (m, k) => toast(m, k),
      repaint: () => { if (v && drawnAtoms && !currentId) { v.setStyle({}, STYLE); scene.afterDraw(); paintPicks(); v.render(); } },
    });

    // Periyodik hesap: birim hücre, k ağı, bant yolu, durum yoğunluğu
    const pbcUI = PB().buildSetup({
      h, opt, model: () => model, mol: () => mol, changed: () => changed(), toast: (m, k) => toast(m, k),
      source: () => sourceCrystal(), setCrystal: (c) => setCrystal(c), save: (text, name) => save(text, name, 'text'),
      repaint: () => { if (v && drawnAtoms) { scene.afterDraw(); paintPicks(); v.render(); } },
    });

    const msgs = h('div', { class: 'calc-msgs', role: 'status', 'aria-live': 'polite' });
    const estLine = h('p', { class: 'calc-est', id: 'calc-est' });
    const notice = h('div', { class: 'calc-notice', hidden: true });
    const inputBtn = h('button', { type: 'button', class: 'btn ghost', text: 'Girdiyi gör', title: 'Gönderilecek işin özetini ve tanımını göster', onclick: () => showInput() });
    const runBtn = h('button', { type: 'button', class: 'btn primary', id: 'calc-run', text: 'Başlat', title: 'Hesabı başlat (Ctrl+Enter)', onclick: () => submit() });
    const extChk = h('input', { type: 'checkbox', id: 'calc-ext', onchange: () => { useExt = extChk.checked; check(); } });
    const extRow = h('label', { class: 'calc-check wide calc-ext-row', hidden: true, title: 'Kurulumdan girdi dosyası yazılır, Ayarlar › Hesap motorları\'nda tanımlanan programla çalıştırılır; çıktı bitince içe aktarılır' },
      extChk, h('span', { text: 'Harici kuantum programıyla çalıştır' }));

    const adv = h('details', { class: 'calc-adv', id: 'calc-adv' },
      h('summary', { text: 'Gelişmiş' }),
      h('div', { class: 'calc-grid2' },
        field('Referans', refSel, { show: 'basis', title: 'Kısıtlı (R), kısıtsız (U) ya da kısıtlı açık kabuk (RO) dalga fonksiyonu' }),
        field('İlk tahmin', guessSel, { show: 'basis' }),
        field('Kaynak hesap', guessFromSel, { show: 'guess-from', title: 'Aynı molekülün bitmiş HF ve DFT hesapları; atom sırası aynı olmalıdır' }),
        field('SCF yakınsaması', scfConvSel, { show: 'basis', title: 'Enerji değişimi eşiği (Eₕ)' }),
        field('En çok SCF döngüsü', scfMaxIn, { show: 'basis' }),
        field('Seviye kaydırma (Eₕ)', lsIn, { show: 'basis', title: 'Yakınsamayan SCF\'de boş orbitalleri yukarı kaydırır (0,2–0,5 önerilir)' }),
        field('Fermi bulanıklaştırma (K)', smearIn, { show: 'basis', title: 'Metalik ya da küçük aralıklı sistemlerde kesirli doluluk (0 = kapalı)' }),
        field('DFT ızgarası', gridSel, { show: 'grid', title: 'Sayısal tümlev ızgarası; yüksek düzey daha doğru ve yavaş' }),
        field('Yoğunluk uydurma', dfSel, { show: 'basis', title: 'İki elektron tümlevlerini yardımcı temel setle yaklaşıklar; büyük ölçüde hızlandırır' }),
        h('label', { class: 'calc-check', 'data-show': 'basis' }, soscfChk, h('span', { text: 'İkinci derece SCF (zor durumlar için)' })),
        field('Elektronik sıcaklık (K)', etempIn, { show: 'tb', title: 'Sıkı bağlanma yöntemlerinde Fermi sıcaklığı (varsayılan 300 K)' }),
        ...corrUI.advEls,
      ));

    // Ayrı pencerede kurulum sekmelere bölünür (css/workbench.css .in-window); ana pencerede bölümler alt alta akar
    const CTABS = [['job', 'İş türü'], ['method', 'Yöntem'], ['solv', 'Çözücü'], ['props', 'Özellikler'], ['system', 'Sistem'], ['adv', 'Gelişmiş']];
    const tab = (key, ...nodes) => nodes.map((n) => { n.dataset.ctab = key; return n; });
    const ctabBtns = CTABS.map(([key, label]) => h('button', { type: 'button', role: 'tab', id: `calc-ctab-${key}`, 'data-ct': key, 'aria-selected': 'false', tabindex: '-1', text: label, onclick: () => showCtab(key) }));
    const ctabNav = h('div', { class: 'calc-ctabs', role: 'tablist', 'aria-label': 'Kurulum bölümleri' }, ...ctabBtns);
    ctabNav.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const list = ctabBtns.filter((b) => !b.hidden);
      const b = list[(list.findIndex((x) => x.dataset.ct === form.dataset.ctab) + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length];
      e.preventDefault();
      showCtab(b.dataset.ct);
      b.focus();
    });

    const form = h('form', { class: 'calc-form', novalidate: true, onsubmit: (e) => { e.preventDefault(); submit(); } },
      h('div', { class: 'calc-h-row' }, h('h3', { class: 'calc-h', text: 'Kurulum' }),
        h('div', { class: 'calc-inline' },
          h('button', { type: 'button', class: 'btn ghost small', id: 'calc-reset', text: 'Sıfırla', title: 'Bütün ayarları varsayılana döndür (molekül, yük ve çokluk kalır)', onclick: () => resetSetup() }),
          h('button', { type: 'button', class: 'btn ghost small', id: 'calc-guide-open', text: 'Kılavuz', title: 'Hangi hesap, yöntem ve temel set; süreler, sınırlar, sık hatalar, kaynakça', onclick: () => showGuide() }))),
      molBox,
      h('div', { class: 'calc-tpl-row' }, field('Şablon', tplSel, { wide: true }), h('div', { class: 'calc-inline' }, tplSave, tplDel)),
      tplSaveRow, tplDelRow,
      ctabNav,
      h('div', { class: 'calc-body' },
        ...tab('job', field('İş türü', jobSel, { wide: true })),
        ...tab('method', field('Yöntem', methodSel, { wide: true }), methodDesc,
          field('Fonksiyonel', xcSel, { wide: true, show: 'dft' }),
          h('div', { class: 'calc-field wide', 'data-show': 'xc-custom' }, xcCustom),
          field('Dispersiyon', dispSel, { wide: true, show: 'disp' })),
        ...tab('system', pbcUI.el),
        ...tab('method', h('div', { class: 'calc-stack', 'data-show': 'mol' },
          field('Temel set', basisSel, { wide: true, show: 'basis' }),
          ...corrUI.basisEls,
          ...corrUI.levelEls)),
        ...tab('system', layUI.el),
        ...tab('solv', field('Çözücü modeli', solvModelSel, { wide: true, show: 'solv', title: 'Örtük çözücü: molekül sürekli bir dielektrik ortamda hesaplanır' }),
          solvDesc,
          h('div', { class: 'calc-field wide', 'data-show': 'solv-list' }, solvSearch),
          field('Çözücü', solvSel, { wide: true, show: 'solv-list' }),
          field('Dielektrik sabiti (ε)', solvEps, { wide: true, show: 'solv-eps', title: 'Listede olmayan bir ortam için ε (1–1000)' })),
        ...tab('method', h('div', { class: 'calc-grid2' },
          field('Yük', chargeIn, { title: 'Molekülün net yükü' }),
          field('Çokluk', multIn, { show: 'mol', title: '2S+1: kapalı kabukta 1, tek eşleşmemiş elektronda 2' }))),
        ...tab('job', h('div', { class: 'calc-grid2', 'data-show': 'opt' },
          field('Yakınsama ölçütü', convSel, { show: 'opt' }),
          field('En çok döngü', maxcIn, { show: 'opt' })),
        h('div', { class: 'calc-grid2', 'data-show': 'opt-hess' },
          field('Başlangıç Hessian\'ı', optHessSel, { title: 'İyileştirmenin ilk ikinci türev tahmini; yakınsamayan ya da yavaş ilerleyen yapılarda hesaplanmış Hessian daha kararlıdır' }),
          field('Yenileme aralığı (döngü)', optHessN, { show: 'opt-hess-n' })),
        field('Kaynak frekans hesabı', hessFromSel, { wide: true, show: 'hess-from', title: 'Aynı molekülün bitmiş frekans hesapları; atom sırası aynı olmalıdır' }),
        h('label', { class: 'calc-check', 'data-show': 'sp' }, forcesChk, h('span', { text: 'Atomlara etkiyen kuvvetleri de hesapla' })),
        freqBox,
        polarBox,
        stableBox,
        pathsBox,
        tdUI.el,
        ...magUI.els,
        ...anUI.els,
        ...confUI.els,
        ...corrUI.jobEls),
        ...tab('system', h('div', { class: 'calc-stack', 'data-show': 'mol' }, layUI.ptEl)),
        ...tab('props', propBox),
        ...tab('adv', adv)),
      h('div', { class: 'calc-foot' },
        msgs,
        estLine,
        notice,
        extRow,
        h('div', { class: 'calc-actions' }, inputBtn, runBtn)));
    /** Kurulum sekmesini gösterir (yalnız ayrı pencerede görünür etkisi vardır). */
    function showCtab(key) {
      form.dataset.ctab = key;
      for (const b of ctabBtns) { const on = b.dataset.ct === key; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
    }
    /** O anki iş ve yöntemde boş kalan sekmeler gizlenir. */
    function syncCtabs() {
      for (const b of ctabBtns) b.hidden = ![...form.querySelectorAll(`[data-ctab="${b.dataset.ct}"]`)].some((n) => !n.hidden);
      const cur = ctabBtns.find((b) => b.dataset.ct === form.dataset.ctab);
      if (!cur || cur.hidden) showCtab('job');
    }
    const revealField = (el) => { const t = el && el.closest('[data-ctab]'); if (t) showCtab(t.dataset.ctab); };
    showCtab('job');

    // Ayrı pencerenin üst şeridi: hesabın tek satırlık özeti ve pencere düğmeleri
    const sumLine = h('div', { class: 'calc-win-sum' });
    if (els.pane && ctx.window) {
      els.pane.prepend(h('div', { class: 'calc-win-bar' }, sumLine,
        h('button', { type: 'button', class: 'btn ghost small', id: 'calc-to-main', text: 'Ana pencere', title: 'Molekül sahnesine dön (hesap penceresi açık kalır)', onclick: () => ctx.window.focusMain() }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'calc-dock', text: 'Ana pencereye yerleştir', title: 'Hesap ekranını ana pencerenin içinde kullan', onclick: () => ctx.setDocked && ctx.setDocked(true) })));
    }
    function syncSummary() {
      if (!ctx.window) return;
      const sv = S().solventOf(model);
      const parts = [mol ? mol.title || S().formula(mol.atoms.map((a) => a[0])) : 'Molekül yok', (D().JOB[model.jobType] || {}).label || model.jobType, S().methodLabel(model), sv ? S().solventLabel(sv) : null];
      sumLine.textContent = '';
      for (const t of parts.filter(Boolean)) sumLine.append(h('span', { text: t }));
      ctx.window.title(mol ? mol.title || '' : '');
    }
    /** Molekül, yük ve çokluk dışında her şeyi varsayılana döndürür. */
    function resetSetup() {
      model = { ...S().defaultModel(), charge: model.charge, mult: model.mult };
      tplSel.value = '';
      solvSearch.value = '';
      changed();
      toast('Kurulum varsayılana döndü.', 'info');
    }
    side.textContent = '';
    side.append(form);

    function fillStatic() {
      jobSel.append(...D().JOB_TYPES.map((j) => opt(j.key, j.label, { title: j.desc })));
      const groups = new Map();
      for (const m of D().METHODS) {
        if (!groups.has(m.group)) groups.set(m.group, h('optgroup', { label: m.group }));
        groups.get(m.group).append(opt(m.key, m.label, { title: m.desc }));
      }
      methodSel.append(...groups.values());
      for (const rung of D().RUNGS) {
        const g = h('optgroup', { label: rung });
        for (const f of D().FUNCTIONALS.filter((x) => x.rung === rung)) g.append(opt(f.key, f.label));
        xcSel.append(g);
      }
      xcSel.append(h('optgroup', { label: 'Diğer' }, opt('__custom', 'Özel (ad yazın)…')));
      convSel.append(...D().OPT_CONV.map((c) => opt(c.key, c.label, { title: c.desc })));
      refSel.append(...D().REFERENCES.map((r) => opt(r.key, r.label, { title: r.desc })));
      scfConvSel.append(...D().SCF_CONV.map((c) => opt(c.key, c.label)));
      guessSel.append(...D().GUESSES.map((g) => opt(g.key, g.label, { title: g.desc })));
      for (let i = 0; i <= 9; i++) gridSel.append(opt(String(i), i === 3 ? `${i} (varsayılan)` : String(i)));
      dfSel.append(opt('auto', 'Kendiliğinden (DFT\'de açık)'), opt('on', 'Açık'), opt('off', 'Kapalı'));
      optHessSel.append(...D().OPT_HESSIANS.map((x) => opt(x.key, x.label, { title: x.desc })));
      hessSel.append(...D().HESSIANS.map((x) => opt(x.key, x.label, { title: x.desc || null })));
    }

    /** Yöntemin ailesine uyan çözücü modelleri. */
    function fillSolvModels() {
      const fam = S().solventFamily(model.method);
      const cur = (model.solvent && model.solvent.model) || 'none';
      solvModelSel.textContent = '';
      for (const m of D().SOLVENT_MODELS) {
        if (m.families.includes(fam)) solvModelSel.append(opt(m.key, m.label, { title: m.desc || null }));
      }
      if (![...solvModelSel.options].some((o) => o.value === cur)) {
        const m = D().SOLVENT_MODEL[cur];
        solvModelSel.append(opt(cur, `${m ? m.label : cur} (bu yöntemle kullanılamaz)`));
      }
      solvModelSel.value = cur;
    }
    const trLow = (t) => String(t || '').toLocaleLowerCase('tr');
    /** Seçili modelin çözücü listesi: sık kullanılanlar önce, sonra bütün liste (aramayla süzülür). */
    function fillSolvents() {
      const sv = model.solvent || {};
      const m = D().SOLVENT_MODEL[sv.model];
      solvSel.textContent = '';
      if (!m || !m.list) return;
      const { common, rest } = D().solventsFor(sv.model);
      const q = trLow(solvSearch.value.trim());
      const hit = (r) => !q || trLow(r.tr).includes(q) || trLow(r.en).includes(q) || trLow(r.key).includes(q);
      const lab = (r) => `${r.tr} (ε ${U().fmt(r.eps, r.eps < 10 ? 2 : 1)})`;
      const c = common.filter(hit);
      const rr = rest.filter(hit);
      if (c.length) solvSel.append(h('optgroup', { label: 'Sık kullanılanlar' }, c.map((r) => opt(r.key, lab(r)))));
      if (rr.length) solvSel.append(h('optgroup', { label: q ? 'Eşleşenler' : 'Bütün çözücüler' }, rr.map((r) => opt(r.key, lab(r)))));
      if (m.customEps) solvSel.append(h('optgroup', { label: 'Diğer' }, opt('__eps', 'Özel dielektrik sabiti (ε)…')));
      const curKey = sv.eps != null && m.customEps ? '__eps' : sv.name;
      if (curKey && ![...solvSel.options].some((o) => o.value === curKey)) {
        const row = M3D.SOLVENTS && M3D.SOLVENTS.byKey[curKey];
        const o = opt(curKey, row ? lab(row) : curKey);
        o.dataset.cur = '1';
        solvSel.prepend(o);
      }
      solvSel.value = curKey || '';
      if (!c.length && !rr.length && q) solvSel.append(opt('', 'Eşleşen çözücü yok', { disabled: true }));
    }

    function fillBasis() {
      const syms = mol ? mol.atoms.map((a) => a[0]) : [];
      const cur = model.basis;
      basisSel.textContent = '';
      const groups = new Map();
      for (const b of D().BASES) {
        if (!groups.has(b.group)) groups.set(b.group, h('optgroup', { label: b.group }));
        const miss = syms.length ? D().basisMissing(b.key, syms) : [];
        const nbf = syms.length && !miss.length ? D().basisFunctions(b.key, syms) : null;
        const label = miss.length ? `${b.label} — ${miss.slice(0, 4).join(', ')}${miss.length > 4 ? '…' : ''} yok` : nbf != null ? `${b.label}  (${nbf} TF)` : b.label;
        groups.get(b.group).append(opt(b.key, label, { title: b.desc || null }));
      }
      basisSel.append(...groups.values());
      if (!D().BASIS[cur]) basisSel.append(opt(cur, S().basisLabel(cur)));
      basisSel.value = cur;
    }

    function fillDisp() {
      const allowed = model.method === 'dft' || CR().isDouble(model.method) ? S().allowedDisp(model) : D().DISPERSION.map((d) => d.key);
      dispSel.textContent = '';
      const f = model.method === 'dft' ? D().FUNCTIONAL[String(model.xc || '').toLowerCase()] : null;
      for (const d of D().DISPERSION) {
        if (!allowed.includes(d.key)) continue;
        let label = d.label;
        if (d.key === 'none' && f && f.builtin) label = `Yok (${D().BUILTIN_NOTE[f.builtin]})`;
        dispSel.append(opt(d.key, label));
      }
      if (!allowed.includes(model.disp)) dispSel.append(opt(model.disp, `${D().DISP_LABEL[model.disp] || model.disp} (uygun değil)`));
      dispSel.value = model.disp || 'none';
    }

    /** Aynı molekülün bitmiş hesapları (en yenisi önce): başlangıç Hessian'ı ve ilk tahmin seçicileri. */
    function fillFrom(select, picked, ok, none) {
      const f = mol ? S().formula(mol.atoms.map((a) => a[0])) : '';
      const list = [...rows.values()].filter((r) => r.status === 'done' && ok(r) && !r.external && (!f || r.formula === f))
        .sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || ''))).slice(0, 60);
      const cur = picked && picked.id;
      select.textContent = '';
      select.append(opt('', list.length ? '— Hesap seçin —' : none),
        ...list.map((r) => opt(r.id, [r.title || r.formula || r.id, r.label].filter(Boolean).join(' · '))));
      if (cur && !list.some((r) => r.id === cur)) select.append(opt(cur, picked.title || cur));
      select.value = cur || '';
    }

    // Ad ile açıklama tek metin düğümünde birleşir; çeviri parça parça yapılır
    const tr = (s) => (M3D.I18N && M3D.I18N.t ? M3D.I18N.t(s) : s);
    function fillTemplates() {
      const cur = tplSel.value;
      tplSel.textContent = '';
      tplSel.append(opt('', '— Şablon seçin —'));
      tplSel.append(h('optgroup', { label: 'Hazır şablonlar' }, D().TEMPLATES.map((t) => opt(t.id, `${tr(t.name)} · ${tr(t.desc)}`))));
      if (userTemplates.length) tplSel.append(h('optgroup', { label: 'Şablonlarım' }, userTemplates.map((t) => opt(t.id, `${t.name} · ${S().templateDesc(t.setup)}`))));
      tplSel.value = [...tplSel.options].some((o) => o.value === cur) ? cur : '';
      tplDel.hidden = !tplSel.value.startsWith('u-');
    }

    /** Modeli denetimlere yazar; görünürlükleri ve bağımlı listeleri günceller. */
    function sync() {
      const ab = S().isAb(model.method);
      const basis = S().usesBasis(model.method);
      const fam = S().family(model.method);
      const xc = String(model.xc || '').toLowerCase();
      const custom = model.method === 'dft' && !D().FUNCTIONAL[xc];
      const dh = CR().isDouble(model.method);
      const fq = S().hasThermo(model.jobType);
      const fqStep = S().hasFreq(model.jobType);
      const an = model.jobType === 'vpt2';
      const sv = model.solvent || { model: 'none' };
      const sm = D().SOLVENT_MODEL[sv.model] || {};
      const hint = fq ? D().freqScaleFor(model) : null;
      const pbc = PB().on(model);
      const lay = LY().on(model) || pbc;
      const show = {
        pbc, mol: !pbc, solv: !lay, ab, basis, props: ab && !pbc && !CR().NO_PROPS.includes(model.jobType), dft: model.method === 'dft', grid: model.method === 'dft' || dh, disp: ab || dh, tb: fam === 'tb', opt: S().hasOpt(model.jobType) || (pbc && model.pbcRelax === 'atoms') || (model.jobType === 'casscf' && model.casOpt) || (model.jobType === 'bsse' && (model.bsseOpt || model.bsseRelax)) || (model.jobType === 'composite' && model.cbsOpt !== false) || ['ts', 'neb'].includes(model.jobType) || (model.jobType === 'scan' && model.scanMode !== 'rigid') || (model.jobType === 'td' && ['opt', 'meci'].includes(model.tdTarget)), sp: model.jobType === 'sp', 'xc-custom': custom,
        freq: fq, 'freq-step': fqStep || an, fscale: !an, 'freq-ab': (fqStep || an) && ab, 'freq-vcd': (fqStep || an) && ab && !lay, 'freq-roa': fqStep && ab && !lay, 'raman-nm': fqStep && ab && !lay && !!(model.raman || model.roa), qrrho: fq && !!model.qrrho,
        'solv-list': !lay && !!sm.list, 'solv-eps': !lay && !!sm.customEps && sv.eps != null,
        'fscale-hint': !an && !!hint && (Number(model.freqScale) !== hint.freq || Number(model.zpeScale ?? model.freqScale) !== hint.zpe),
        'opt-hess': S().hasOpt(model.jobType) && !lay, 'opt-hess-n': model.optHessian === 'each', optrot: !!model.polarRot, 'hess-from': S().usesPrevHessian(model), 'guess-from': S().usesPrevGuess(model),
        polar: model.jobType === 'polar', stable: model.jobType === 'stable', td: model.jobType === 'td', vpt2: an, vibronic: model.jobType === 'vibronic', nmr: model.jobType === 'nmr', epr: model.jobType === 'epr', conformers: model.jobType === 'conformers', cubes: ab && !!model.cubes,
        'esp-props': ab && Array.isArray(model.props) && model.props.some((k) => k === 'mk' || k === 'chelpg' || k === 'resp'),
      };
      for (const n of form.querySelectorAll('[data-show]')) n.hidden = !show[n.dataset.show];
      adv.hidden = pbc || !(basis || fam === 'tb');
      jobSel.value = model.jobType;
      methodSel.value = model.method;
      const m = D().METHOD[model.method];
      methodDesc.textContent = m ? m.desc : '';
      xcSel.value = custom ? '__custom' : xc;
      if (custom && xcCustom.ownerDocument.activeElement !== xcCustom) xcCustom.value = model.xc || '';
      fillDisp();
      if (basisSel.value !== model.basis || !basisSel.options.length) fillBasis();
      chargeIn.value = String(model.charge);
      multIn.value = String(model.mult);
      convSel.value = model.convergence;
      maxcIn.value = String(model.maxcycles);
      forcesChk.checked = !!model.forces;
      refSel.value = model.ref || 'auto';
      const sc = model.scf || {};
      scfConvSel.value = sc.conv || 'normal';
      scfMaxIn.value = String(sc.maxcycle ?? 128);
      lsIn.value = String(sc.levelshift ?? 0);
      soscfChk.checked = !!sc.soscf;
      smearIn.value = String(sc.smearing ?? 0);
      gridSel.value = String(model.grid ?? 3);
      dfSel.value = model.df == null ? 'auto' : model.df ? 'on' : 'off';
      guessSel.value = model.guess || 'auto';
      etempIn.value = String(model.etemp ?? 300);
      fillSolvModels();
      if (solvSel.dataset.for !== `${sv.model}|${sv.name}|${sv.eps != null}|${solvSearch.value}`) {
        fillSolvents();
        solvSel.dataset.for = `${sv.model}|${sv.name}|${sv.eps != null}|${solvSearch.value}`;
      }
      if (solvEps.ownerDocument.activeElement !== solvEps) solvEps.value = sv.eps != null ? String(sv.eps) : '';
      solvDesc.textContent = sm.desc || '';
      solvDesc.hidden = lay || !sm.desc;
      const setNum = (el, val) => { if (el.ownerDocument.activeElement !== el) el.value = val == null || val === '' ? '' : String(val); };
      setNum(tempIn, model.temperature);
      setNum(presIn, model.pressure);
      setNum(fscaleIn, model.freqScale);
      setNum(zscaleIn, model.zpeScale);
      setNum(freq0In, model.freq0);
      setNum(symIn, model.symmetryNumber);
      qrrhoChk.checked = !!model.qrrho;
      qrrhoHChk.checked = !!model.qrrhoEnthalpy;
      ramanChk.checked = !!model.raman;
      vcdChk.checked = !!model.vcd;
      roaChk.checked = !!model.roa;
      setNum(laserIn, model.ramanNm);
      laserIn.placeholder = model.roa ? '532' : 'statik';
      for (const o of hessSel.options) o.disabled = o.value === 'analytic' && (!ab || !!S().hessianNote(model));
      hessSel.value = model.hessian || 'auto';
      optHessSel.value = model.optHessian || 'auto';
      if (show['hess-from']) fillFrom(hessFromSel, model.hessFrom, (r) => S().hasFreq(r.jobType), 'Bu molekülün bitmiş frekans hesabı yok');
      if (show['guess-from']) fillFrom(guessFromSel, model.guessFrom, (r) => !/^(GFN|AM1|PM\d|RM1)/.test(r.label || ''), 'Bu molekülün bitmiş HF ya da DFT hesabı yok');
      optHessN.value = String(model.optHessianEvery ?? 5);
      if (isoIn.ownerDocument.activeElement !== isoIn) isoIn.value = model.isotopes || '';
      const props = Array.isArray(model.props) ? model.props : D().DEFAULT_PROPERTIES;
      for (const [k, cb] of propChecks) cb.checked = props.includes(k);
      espDipChk.checked = !!model.espDipole;
      cubesChk.checked = !!model.cubes;
      cubeGridSel.value = model.cubeGrid || 'medium';
      if (fieldIn.ownerDocument.activeElement !== fieldIn) fieldIn.value = model.field || '';
      betaChk.checked = !!model.polarBeta;
      gammaChk.checked = !!model.polarGamma;
      if (wavesIn.ownerDocument.activeElement !== wavesIn) wavesIn.value = model.polarWaves || '';
      rotChk.checked = !!model.polarRot;
      if (rotWavesIn.ownerDocument.activeElement !== rotWavesIn) rotWavesIn.value = model.polarRotWaves || '';
      stabExtChk.checked = model.stableExternal !== false;
      stabFollowChk.checked = model.stableFollow !== false;
      pathsUI.sync();
      tdUI.sync();
      magUI.sync();
      anUI.sync();
      confUI.sync();
      corrUI.sync();
      layUI.sync();
      pbcUI.sync();
      syncCtabs();
      syncSummary();
      if (hint) {
        fscaleHint.textContent = `Önerilen ölçek: ${U().fmt(hint.freq, 4)} (ZPE ${U().fmt(hint.zpe, 4)})`;
        fscaleHint.title = `${hint.label || ''} için ${hint.ref}`.trim();
      }
      check();
    }

    const intOr = (v, def) => { const n = Number(v); return Number.isFinite(n) ? n : def; };
    const numOrNull = (v) => { if (v == null || String(v).trim() === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
    /** Denetimden modele okuma. */
    function readField(t) {
      const prevMethod = model.method;
      if (t === jobSel) { model.jobType = jobSel.value; if (PB().on(model)) enterPeriodic(); }
      else if (t === methodSel) {
        model.method = methodSel.value;
        if (model.method === 'dft' && !model.xc) model.xc = 'b3lyp';
        if (S().usesBasis(model.method) && !model.basis) model.basis = 'def2-svp';
        if (CR().isDouble(model.method) && (!CR().isDouble(prevMethod) || !S().allowedDisp(model).includes(model.disp))) model.disp = D().METHOD[model.method].defDisp;
        if (model.method === 'hf' && prevMethod === 'dft' && !['none', 'd3zero', 'd3bj', 'd4'].includes(model.disp)) model.disp = 'none';
      } else if (t === xcSel) {
        if (xcSel.value === '__custom') { model.xc = xcCustom.value.trim() || ''; setTimeout(() => xcCustom.focus(), 0); } else {
          model.xc = xcSel.value;
          const f = D().FUNCTIONAL[model.xc];
          if (f && !S().allowedDisp(model).includes(model.disp)) model.disp = f.defDisp;
        }
      } else if (t === xcCustom) model.xc = xcCustom.value.trim().toLowerCase();
      else if (t === dispSel) model.disp = dispSel.value;
      else if (t === basisSel) model.basis = basisSel.value;
      else if (t === chargeIn) model.charge = intOr(chargeIn.value, 0);
      else if (t === multIn) model.mult = intOr(multIn.value, 1);
      else if (t === convSel) model.convergence = convSel.value;
      else if (t === maxcIn) model.maxcycles = intOr(maxcIn.value, 200);
      else if (t === forcesChk) model.forces = forcesChk.checked;
      else if (t === refSel) model.ref = refSel.value;
      else if (t === scfConvSel) model.scf = { ...model.scf, conv: scfConvSel.value };
      else if (t === scfMaxIn) model.scf = { ...model.scf, maxcycle: intOr(scfMaxIn.value, 128) };
      else if (t === lsIn) model.scf = { ...model.scf, levelshift: intOr(lsIn.value, 0) };
      else if (t === soscfChk) model.scf = { ...model.scf, soscf: soscfChk.checked };
      else if (t === smearIn) model.scf = { ...model.scf, smearing: intOr(smearIn.value, 0) };
      else if (t === gridSel) model.grid = intOr(gridSel.value, 3);
      else if (t === dfSel) model.df = dfSel.value === 'auto' ? null : dfSel.value === 'on';
      else if (t === guessSel) model.guess = guessSel.value;
      else if (t === etempIn) model.etemp = intOr(etempIn.value, 300);
      else if (t === solvModelSel) {
        const key = solvModelSel.value;
        const m = D().SOLVENT_MODEL[key] || {};
        const prev = model.solvent || {};
        let name = prev.name || 'water';
        if (m.list && m.list !== 'db') {
          const row = M3D.SOLVENTS && M3D.SOLVENTS.byKey[name];
          if (!row || !row[m.list]) name = 'water';
        }
        model.solvent = { model: key, name, eps: m.customEps && prev.eps != null ? prev.eps : null };
        solvSearch.value = '';
      } else if (t === solvSel) {
        if (solvSel.value === '__eps') {
          const row = M3D.SOLVENTS && M3D.SOLVENTS.byKey[model.solvent.name];
          model.solvent = { ...model.solvent, eps: model.solvent.eps ?? (row ? row.eps : 20) };
          setTimeout(() => solvEps.focus(), 0);
        } else model.solvent = { ...model.solvent, name: solvSel.value, eps: null };
      } else if (t === solvEps) model.solvent = { ...model.solvent, eps: numOrNull(solvEps.value) ?? model.solvent.eps };
      else if (t === tempIn) model.temperature = numOrNull(tempIn.value) ?? 298.15;
      else if (t === presIn) model.pressure = numOrNull(presIn.value) ?? 1;
      else if (t === fscaleIn) model.freqScale = numOrNull(fscaleIn.value) ?? 1;
      else if (t === zscaleIn) model.zpeScale = numOrNull(zscaleIn.value);
      else if (t === freq0In) model.freq0 = numOrNull(freq0In.value) ?? 100;
      else if (t === symIn) model.symmetryNumber = numOrNull(symIn.value);
      else if (t === qrrhoChk) model.qrrho = qrrhoChk.checked;
      else if (t === qrrhoHChk) model.qrrhoEnthalpy = qrrhoHChk.checked;
      else if (t === ramanChk) model.raman = ramanChk.checked;
      else if (t === vcdChk) model.vcd = vcdChk.checked;
      else if (t === roaChk) model.roa = roaChk.checked;
      else if (t === laserIn) model.ramanNm = numOrNull(laserIn.value);
      else if (t === hessSel) model.hessian = hessSel.value;
      else if (t === optHessSel) model.optHessian = optHessSel.value;
      else if (t === hessFromSel || t === guessFromSel) {
        const r = rows.get(t.value);
        model[t === hessFromSel ? 'hessFrom' : 'guessFrom'] = r ? { id: r.id, title: r.title || r.id, formula: r.formula || '' } : null;
      } else if (t === optHessN) model.optHessianEvery = intOr(optHessN.value, 5);
      else if (t === rotChk) model.polarRot = rotChk.checked;
      else if (t === rotWavesIn) model.polarRotWaves = rotWavesIn.value.trim();
      else if (t === isoIn) model.isotopes = isoIn.value.trim();
      else if (t.dataset && t.dataset.prop && propChecks.get(t.dataset.prop) === t) model.props = [...propChecks].filter(([, cb]) => cb.checked).map(([k]) => k);
      else if (t === espDipChk) model.espDipole = espDipChk.checked;
      else if (t === cubesChk) model.cubes = cubesChk.checked;
      else if (t === cubeGridSel) model.cubeGrid = cubeGridSel.value;
      else if (t === fieldIn) model.field = fieldIn.value.trim();
      else if (t === betaChk) model.polarBeta = betaChk.checked;
      else if (t === gammaChk) model.polarGamma = gammaChk.checked;
      else if (t === wavesIn) model.polarWaves = wavesIn.value.trim();
      else if (t === stabExtChk) model.stableExternal = stabExtChk.checked;
      else if (t === stabFollowChk) model.stableFollow = stabFollowChk.checked;
      else return false;
      return true;
    }

    let saveTimer = null;
    function changed({ keepTemplate = false } = {}) {
      if (!keepTemplate) { tplSel.value = ''; tplDel.hidden = true; }
      pendingDup = null;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => LS.set(LS_SETUP, { ...S().pickSetup(model), points: '' }), 300);
      sync();
    }

    form.addEventListener('change', (e) => {
      if (e.target === tplSel) { applyTpl(tplSel.value); return; }
      if (e.target === tplName || e.target === solvSearch) return;
      if (readField(e.target)) changed();
    });
    form.addEventListener('input', (e) => {
      if (e.target === solvSearch) { fillSolvents(); solvSel.dataset.for = ''; return; }
      // Sayılar ve özel fonksiyonel yazılırken denetim anında güncellenir; liste yeniden kurulmaz
      if (e.target === xcCustom || e.target.type === 'number') {
        if (readField(e.target)) {
          pendingDup = null;
          clearTimeout(saveTimer);
          saveTimer = setTimeout(() => LS.set(LS_SETUP, { ...S().pickSetup(model), points: '' }), 300);
          if (e.target === xcCustom) fillDisp();
          check();
        }
      }
    });
    solvSearch.addEventListener('keydown', (e) => {
      // Enter: süzülen ilk çözücüyü seç
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = [...solvSel.options].find((o) => o.value && o.value !== '__eps' && !o.disabled && !o.dataset.cur);
      if (first) { solvSel.value = first.value; readField(solvSel); changed(); }
    });
    tplName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); saveTemplate(); }
      if (e.key === 'Escape') { e.preventDefault(); showTplSave(false); }
    });

    /* ---------- Doğrulama ve tahmin ---------- */
    function timingScale() {
      const list = LS.get(LS_TIMES, []);
      if (!Array.isArray(list) || list.length < 2) return {};
      const rowsIn = list.filter((r) => r && r.v === TIMES_V && r.setup && Array.isArray(r.els)).map((r) => ({
        model: S().applyTemplate({ ...S().defaultModel(), charge: r.charge || 0, mult: r.mult || 1 }, { setup: r.setup }),
        mol: { atoms: r.els.map((e) => [e, 0, 0, 0]) },
        seconds: r.seconds, threads: r.threads, est: r.est,
      }));
      try { return S().calibrate(rowsIn); } catch { return {}; }
    }

    function check() {
      const v = S().validate(model, mol);
      lastVal = v;
      msgs.textContent = '';
      for (const e of v.errors) {
        const row = h('div', { class: 'calc-msg bad' }, h('span', { text: e.msg }));
        if (e.fix) row.append(h('button', { type: 'button', class: 'btn ghost small', text: 'Düzelt', title: fixTitle(e.fix), onclick: () => { applyFix(e.fix); } }));
        msgs.append(row);
      }
      for (const w of v.warnings) msgs.append(h('div', { class: 'calc-msg warn' }, h('span', { text: w.msg })));
      if (pendingDup) msgs.append(pendingDup);
      const est = mol && !v.errors.length ? S().estimate(model, mol, { threads: resources.threads, memMB: resources.memMB, scale: timingScale() }) : null;
      estLine.textContent = est ? `Tahmini: ${S().estimateText(est)}${est.outOfCore ? ' · bellek sınırında disk kullanılır' : ''}` : '';
      estLine.title = est ? `Süre aralığı ${U().duration(est.low)} – ${U().duration(est.high)}; ${resources.threads} iş parçacığıyla. Geçmiş hesaplar biriktikçe tahmin iyileşir.` : '';
      const ext = useExt && extAvailable;
      let extBad = 0;
      if (ext && mol && !v.errors.length) {
        const xi = extInput();
        extBad = xi.unsupported.length;
        for (const u of xi.unsupported) msgs.append(h('div', { class: 'calc-msg bad' }, h('span', { text: `Harici girdiye yazılamıyor: ${u.msg}` })));
        for (const n of xi.notes) msgs.append(h('div', { class: 'calc-msg warn' }, h('span', { text: n })));
      }
      const blocked = !qm || (!engineReady && !ext);
      runBtn.disabled = blocked || !!v.errors.length || extBad > 0;
      runBtn.textContent = ext ? 'Harici programla başlat' : 'Başlat';
      runBtn.title = !qm ? 'Hesap masaüstü uygulamasında çalışır' : blocked ? 'Önce Ayarlar › Hesap motorları\'ndan motor paketini kurun' : v.errors.length ? v.errors[0].msg : extBad ? 'Kurulumdaki bazı seçimler harici girdiye yazılamıyor' : 'Hesabı başlat (Ctrl+Enter)';
      renderNotice();
      return v;
    }

    function fixTitle(fix) {
      const k = Object.keys(fix)[0];
      const val = fix[k];
      if (k === 'mult') return `Çokluğu ${val} yap`;
      if (k === 'basis') return `Temel seti ${S().basisLabel(val)} yap`;
      if (k === 'method') return `Yöntemi ${(D().METHOD[val] || {}).label || val} yap`;
      if (k === 'disp') return `Dispersiyonu ${D().DISP_LABEL[val] || val} yap`;
      if (k === 'ref') return `Referansı ${(D().REFERENCES.find((r) => r.key === val) || {}).label || val} yap`;
      if (k === 'jobType') return `İş türünü ${(D().JOB[val] || {}).label || val} yap`;
      if (k === 'solvent') {
        if (!val || val.model === 'none') return 'Çözücüyü kaldır (gaz fazı)';
        const m = D().SOLVENT_MODEL[val.model];
        const row = val.name && M3D.SOLVENTS ? M3D.SOLVENTS.byKey[val.name] : null;
        return `Çözücüyü ${m ? m.label : val.model}${row ? ` · ${row.tr}` : ''} yap`;
      }
      const lf = LY().fixTitle(k, val);
      if (lf) return lf;
      const cf = CR().fixTitle(k, val);
      if (cf) return cf;
      if (k === 'xc') return `Fonksiyoneli ${(D().FUNCTIONAL[val] || {}).label || val} yap`;
      if (k === 'guess') return `İlk tahmini ${(D().GUESSES.find((x) => x.key === val) || {}).label || val} yap`;
      if (k === 'field') return 'Dış elektrik alanını kaldır';
      if (k === 'tdKind') return `Uyarılmış durum yöntemini ${(XE().KIND[val] || {}).label || val} yap`;
      if (k === 'raman') return val ? 'Raman hesabını aç' : 'Raman hesabını kapat';
      if (k === 'roa') return val ? 'ROA hesabını aç' : 'ROA hesabını kapat';
      if (k === 'ramanNm') return val ? `Lazer dalga boyunu ${val} nm yap` : 'Statik Raman hesapla';
      if (k === 'vcd') return val ? 'VCD hesabını aç' : 'VCD hesabını kapat';
      if (k === 'hessian') return `Hessian'ı ${(D().HESSIANS.find((x) => x.key === val) || {}).label || val} yap`;
      if (k === 'convergence') return `Yakınsama ölçütünü ${(D().OPT_CONV.find((c) => c.key === val) || {}).label || val} yap`;
      return 'Düzelt';
    }
    function applyFix(fix) {
      if (fix.solvent) fix = { ...fix, solvent: { model: 'none', name: 'water', eps: null, ...model.solvent, eps: null, ...fix.solvent } };
      Object.assign(model, fix);
      if (fix.solvent) solvSearch.value = '';
      if (fix.method && S().usesBasis(fix.method) && !model.basis) model.basis = 'def2-svp';
      changed();
      const ft = fixTitle(fix);
      toast(/ yap$/.test(ft) ? ft.replace(/ yap$/, ' olarak değiştirildi') : `Düzeltildi: ${ft}`, 'info');
    }

    function renderNotice() {
      notice.textContent = '';
      if (!qm) {
        notice.hidden = false;
        notice.append(h('p', { text: 'Hesap masaüstü uygulamasında çalışır. Bu önizlemede kurulumu hazırlayıp tahmini süreyi görebilirsiniz.' }));
        return;
      }
      if (!engineReady && engineJob) {
        notice.hidden = false;
        const PH = { verify: 'paket doğrulanıyor', extract: 'dosyalar açılıyor', unpack: 'yollar ayarlanıyor', selftest: 'sınama hesabı yapılıyor', download: 'indiriliyor' };
        notice.append(h('p', { role: 'status', text: `Hesap motorları hazırlanıyor (${PH[engineJob.phase] || 'başlıyor'})… Bu ilk açılışta bir kez yapılır, birkaç dakika sürebilir.` }));
        return;
      }
      if (!engineReady) {
        notice.hidden = false;
        notice.append(h('p', { text: 'Hesap motorları bu bilgisayarda kurulu değil.' }),
          h('button', { type: 'button', class: 'btn ghost small', text: 'Ayarlar › Hesap motorları', onclick: () => ctx.openSettings && ctx.openSettings('engines') }));
        return;
      }
      notice.hidden = true;
    }

    /* ---------- Molekül ---------- */
    const sceneKeyOf = (m) => (m && m.atoms && m.atoms.length ? `${m.title || ''}|${m.atoms.length}|${m.atoms.slice(0, 4).map((a) => `${a.elem}${(+a.x).toFixed(3)}`).join(',')}` : '');
    let sceneKey = ''; // hesaba en son bakıldığında sahnede açık olan molekül
    /** Sahnedeki molekülü alır. force değilse yalnız sahne değiştiyse: işten ya da kümeden alınan yapı ekrana dönünce kaybolmaz. */
    function refreshMolecule(force) {
      const m = ctx.getMolecule ? ctx.getMolecule() : null;
      if (!m || !m.atoms || !m.atoms.length) {
        mol = null;
        molKey = '';
        molName.textContent = 'Molekül yok';
        molMeta.textContent = 'Kütüphaneden bir molekül açın ya da dosya yükleyin; sonra "Sahneden al" deyin.';
        fillBasis();
        check();
        if (!currentId) showSetupMolecule();
        return false;
      }
      const key = sceneKeyOf(m);
      if (!force && mol && (key === molKey || key === sceneKey)) return false;
      sceneKey = key;
      molKey = key;
      clearPicks();
      cifText = typeof m.cif === 'string' ? m.cif : '';
      if (PB().on(model) && sourceCrystal()) { setCrystal(sourceCrystal()); molKey = key; if (force) toast(`${mol.title} hesaba alındı.`, 'info'); return true; }
      model.pbcCell = null;
      const before = mol ? mol.atoms.map((a) => a[0]).join() : null;
      mol = S().fromAtoms(m.atoms, { charge: m.charge || 0, title: m.title || '' });
      model.charge = mol.charge;
      model.mult = mol.mult;
      // Başka bir molekülün parçaları, aktif orbitalleri ve spin atomları yeni moleküle taşınmaz
      if (before !== mol.atoms.map((a) => a[0]).join()) { CR().resetStructure(model); LY().resetStructure(model); }
      renderMol();
      fillBasis();
      sync();
      if (!currentId || force) showSetupMolecule();
      if (force) toast(`${mol.title || S().formula(mol.atoms.map((a) => a[0]))} hesaba alındı.`, 'info');
      return true;
    }
    function setMolecule(m, { charge, mult, title } = {}) {
      mol = { atoms: m.atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]), charge: charge ?? m.charge ?? 0, mult: mult ?? m.mult ?? 1, title: title || m.title || '' };
      molKey = `job|${mol.title}|${mol.atoms.length}`;
      sceneKey = sceneKeyOf(ctx.getMolecule ? ctx.getMolecule() : null);
      model.pbcCell = null;
      clearPicks();
      model.charge = mol.charge;
      model.mult = mol.mult;
      renderMol();
      fillBasis();
      sync();
    }
    /* Sahnede açık kristalin birim hücresi (CIF); metin değişmedikçe yeniden çözülmez */
    let cifText = '';
    let cifCache = { text: null, crystal: null };
    function sourceCrystal() {
      if (!cifText) return null;
      if (cifCache.text !== cifText) {
        let crystal = null;
        try { crystal = M3D.Crystal.fromCif(cifText); } catch { crystal = null; }
        cifCache = { text: cifText, crystal };
      }
      const c = cifCache.crystal;
      if (c && !c.title) { const m = ctx.getMolecule ? ctx.getMolecule() : null; if (m && m.title) c.title = m.title; }
      return c;
    }
    /** Birim hücreyi hesaba alır: atomlar hücredeki konumlarıyla molekül olur, hücre modelde durur. */
    function setCrystal(c) {
      if (currentId) { currentId = null; results.clear(); renderStrip(); }
      setMolecule({ atoms: M3D.Crystal.cart(c) }, { charge: 0, mult: 1, title: c.title || M3D.Crystal.formula(c.atoms) });
      model.pbcCell = { lattice: c.lattice.map((x) => x.slice()), dim: c.dim || 3, title: c.title || '', spaceGroup: c.spaceGroup || '' };
      const now = PB().crystalOf(model, mol);
      if (model.pbcPath && now && PB().pathOf(model, now).error) model.pbcPath = '';
      if (model.pbcMoments && PB().parseMoments(model.pbcMoments, mol.atoms).error) model.pbcMoments = '';
      LY().resetStructure(model);
      CR().resetStructure(model);
      changed();
      showSetupMolecule();
    }
    /** Kristal işine geçiş: yöntem periyodik hesaba uygun değilse PBE; hücre yoksa sahnedeki kristal alınır. */
    function enterPeriodic() {
      const f = D().FUNCTIONAL[model.xc];
      if (!S().isAb(model.method) || (model.method === 'dft' && f && (f.builtin || PB().isHybrid(model)))) Object.assign(model, { method: 'dft', xc: 'pbe', disp: 'none' });
      if (!model.pbcCell && sourceCrystal()) setCrystal(sourceCrystal());
    }
    /** 3B görünümde kenarları çizilecek hücre: kurulumdaki ya da açık hesaptaki. */
    function shownCell() {
      if (!currentId) return PB().on(model) ? PB().crystalOf(model, mol) : null;
      const rec = results.current();
      const st = rec && PB().extract(rec);
      const o = rec && rec.job && rec.job.steps && rec.job.steps[0] && rec.job.steps[0].options;
      const cell = st ? { lattice: st.pbc.lattice, dim: st.pbc.dim } : o && o.cell ? o.cell : null;
      return cell && drawnAtoms ? M3D.Crystal.fromCart(cell.lattice, drawnAtoms, { dim: cell.dim }) : null;
    }

    function renderMol() {
      const syms = mol.atoms.map((a) => a[0]);
      molName.textContent = mol.title || S().formula(syms);
      const nel = S().electrons(syms, mol.charge);
      molMeta.textContent = `${S().formula(syms)} · ${mol.atoms.length} atom${nel != null ? ` · ${nel} elektron` : ''}`;
    }

    /* ---------- Şablonlar ---------- */
    async function loadTemplates() {
      let list = null;
      if (qm && qm.templates) { try { list = await qm.templates(); } catch { list = null; } }
      if (!Array.isArray(list)) list = LS.get(LS_TPL, []);
      userTemplates = (Array.isArray(list) ? list : []).map((t) => S().cleanUserTemplate(t)).filter(Boolean).slice(0, 100);
      fillTemplates();
    }
    async function storeTemplates() {
      const list = userTemplates.map((t) => ({ id: t.id, name: t.name, desc: t.desc, setup: t.setup }));
      if (qm && qm.saveTemplates) {
        const r = await qm.saveTemplates(list).catch((e) => ({ error: String(e && e.message) }));
        if (r && r.error) { toast(`Şablonlar kaydedilemedi: ${r.error}`, 'error'); return false; }
      } else LS.set(LS_TPL, list);
      return true;
    }
    function applyTpl(id) {
      tplDelRow.hidden = true;
      if (!id) { tplDel.hidden = true; return; }
      const t = D().TEMPLATES.find((x) => x.id === id) || userTemplates.find((x) => x.id === id);
      if (!t) return;
      model = S().applyTemplate(model, t);
      if (PB().on(model)) enterPeriodic();
      tplDel.hidden = !id.startsWith('u-');
      changed({ keepTemplate: true });
    }
    function showTplSave(on) {
      tplSaveRow.hidden = !on;
      tplDelRow.hidden = true;
      if (on) { tplName.value = ''; tplName.focus(); }
    }
    async function saveTemplate() {
      const name = tplName.value.trim();
      if (!name) { tplName.focus(); return; }
      const existing = userTemplates.find((t) => t.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'));
      const t = S().cleanUserTemplate({ id: existing ? existing.id : undefined, name, setup: S().pickSetup(model) });
      if (existing) Object.assign(existing, t); else userTemplates.push(t);
      if (await storeTemplates()) {
        fillTemplates();
        tplSel.value = t.id;
        tplDel.hidden = false;
        showTplSave(false);
        toast(`"${name}" şablonu kaydedildi.`, 'info');
      }
    }
    function askTplDelete() {
      const t = userTemplates.find((x) => x.id === tplSel.value);
      if (!t) return;
      tplSaveRow.hidden = true;
      tplDelRow.textContent = '';
      tplDelRow.append(h('span', { text: `"${t.name}" silinsin mi?` }),
        h('button', { type: 'button', class: 'btn danger small', text: 'Sil', onclick: async () => {
          userTemplates = userTemplates.filter((x) => x.id !== t.id);
          if (await storeTemplates()) { fillTemplates(); tplDelRow.hidden = true; toast('Şablon silindi.', 'info'); }
        } }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Vazgeç', onclick: () => { tplDelRow.hidden = true; } }));
      tplDelRow.hidden = false;
    }

    /* ---------- Görüntüleyici ve kare oynatıcı ---------- */
    let v = null;
    let frames = []; // [{atoms, label}]
    let fi = 0;
    let playing = false;
    let playTimer = null;
    let speed = 1;
    let loop = LS.get(LS_VIEW, {}).loop !== false;
    let shownKey = '';
    let liveFollow = true;
    let drawnAtoms = null;

    /* ---------- Sahne katmanları: yüzeyler, yük renkleri/etiketleri, dipol oku, H-bağları ---------- */
    const scene = (() => {
      const empty = () => ({ surfaces: [], charges: null, dipole: null, hbonds: null, marks: null, overlay: null, bonds: null, vectors: null, clip: null, cavity: null, plane: null, qtaim: null });
      const SF = () => M3D.CalcSurfaces;
      let want = empty();
      const vols = new Map(); // anahtar → {text, vd, id} (son kullanılan sonda)
      const VOL_MAX = 8;
      let volId = 0;
      let surf = new Map(); // imza → [şekil]
      let extra = []; // dipol oku, H-bağı silindirleri
      let labels = [];
      let colored = false;
      let dirty = false;
      const P = (p) => ({ x: p[0], y: p[1], z: p[2] });
      const A3 = (a) => ({ x: a[1], y: a[2], z: a[3] });
      function volume(key, text) {
        let e = vols.get(key);
        if (e && e.text === text) { vols.delete(key); vols.set(key, e); return e; }
        e = { text, vd: new root.$3Dmol.VolumeData(text, 'cube'), id: ++volId };
        vols.set(key, e);
        while (vols.size > VOL_MAX) vols.delete(vols.keys().next().value);
        return e;
      }
      function build(s, A, M) {
        const iso = Math.abs(Number(s.iso)) || 0.02;
        const base = { opacity: s.style === 'transparent' ? Math.max(0.05, Math.min(1, Number(s.opacity) || 0.6)) : 1, wireframe: s.style === 'wire' };
        const out = [];
        const lobes = !s.signed ? [1] : s.lobe === 'pos' ? [1] : s.lobe === 'neg' ? [-1] : [1, -1];
        for (const sg of lobes) {
          const look = s.map && s.map.cube ? painted(s.map) : M ? { voldata: M.vd, volscheme: new root.$3Dmol.Gradient.RWB(-s.map.range, s.map.range) } : { color: sg > 0 ? s.colorPos : s.colorNeg };
          out.push(v.addIsosurface(A.vd, { ...base, isoval: sg * iso, ...look }));
        }
        return out;
      }
      /** Renkleri verilen işlevden alan ölçek (kitaplığın gradyan sınıfından türer). */
      function scheme(toHex) {
        const g = new root.$3Dmol.Gradient.RWB(-1, 1);
        g.valueToHex = toHex;
        return g;
      }
      const mapIds = new WeakMap();
      function mapSig(m) { if (!mapIds.has(m.cube)) mapIds.set(m.cube, ++volId); return `c${mapIds.get(m.cube)}|${m.lo}|${m.hi}|${m.palette}`; }
      function painted(m) {
        const f = M3D.Cube.sampler(m.cube);
        const b = M3D.Cube.BOHR_ANG;
        return { voldata: { getVal: (x, y, z) => f(x / b, y / b, z / b) }, volscheme: scheme((val) => SF().rgbNumber(SF().paletteColor(m.palette, val, m.lo, m.hi))) };
      }
      function addMesh(mesh, o = {}) { return SF().chunks(mesh).map((m) => v.addCustom({ ...m, color: m.colorArr, ...o })); }
      /** Küp nesnesinden (metinden geçmeden) kitaplığın hacim verisi. */
      function volumeOf(c) {
        const vd = new root.$3Dmol.VolumeData('', 'cube');
        const b = M3D.Cube.BOHR_ANG;
        const V3 = root.$3Dmol.Vector3;
        vd.origin = new V3(...c.origin.map((x) => x * b));
        vd.unit = new V3(c.axes[0][0] * b, c.axes[1][1] * b, c.axes[2][2] * b);
        vd.size = { x: c.n[0], y: c.n[1], z: c.n[2] };
        vd.data = c.data;
        return vd;
      }
      let layer = { cavity: { sig: '', shapes: [] }, plane: { sig: '', shapes: [] } };
      /** Tek katman (kovuk, kontur düzlemi): imzası değişmedikçe yeniden kurulmaz. */
      function single(name, sig, make) {
        const l = layer[name];
        if (l.sig === sig) return;
        for (const sh of l.shapes) v.removeShape(sh);
        l.sig = sig; l.shapes = [];
        if (sig) { try { l.shapes = make(); } catch (e) { if (root.console) root.console.warn('Katman çizilemedi:', e); } }
      }
      function cavity() {
        const c = want.cavity;
        const atoms = drawnAtoms || [];
        if (!c || !atoms.length) { single('cavity', '', null); return; }
        single('cavity', [c.key, c.data.n, c.style, c.color, c.style === 'transparent' ? c.opacity : '', c.range].join('|'), () => {
          const cols = SF().cavityColors(c.data, c.color, c.range, (i) => (atoms[i] && M3D.elementColorHex ? M3D.elementColorHex(atoms[i][0]) : '#94a3b8'));
          if (c.style === 'points') return addMesh(SF().cavityMesh(c.data, cols));
          const vol = SF().cavityVolume(c.data, cols, atoms);
          return [v.addIsosurface(volumeOf(vol.cube), { isoval: 0.0001, wireframe: c.style === 'wire', opacity: c.style === 'transparent' ? c.opacity : 1, voldata: { getVal: (x, y, z) => vol.colorAt(x, y, z) }, volscheme: scheme((x) => x) })];
        });
      }
      function contourPlane() {
        const p = want.plane;
        single('plane', p ? p.key : '', () => [...(p.lines ? addMesh(p.lines) : []), ...(p.mesh ? addMesh(p.mesh, { opacity: 0.82 }) : []),
          ...p.corners.map((a, i) => v.addCylinder({ start: a, end: p.corners[(i + 1) % 4], radius: 0.02, color: '#94a3b8' }))]);
      }
      /** Önden/arkadan kesme: 0 … 1, molekülü saran kürenin çapına göre. */
      let slab0 = null;
      function clip() {
        const c = want.clip;
        if (!c || !(c.near > 0 || c.far > 0)) { if (slab0) { v.setSlab(slab0.near, slab0.far); slab0 = null; } return; }
        if (!slab0) slab0 = v.getSlab();
        const at = drawnAtoms || [];
        const m = [1, 2, 3].map((k) => at.reduce((s, a) => s + a[k], 0) / Math.max(1, at.length));
        const r = at.reduce((s, a) => Math.max(s, Math.hypot(a[1] - m[0], a[2] - m[1], a[3] - m[2])), 0) + 2.5;
        v.setSlab(-r + 2 * r * Math.min(0.98, c.near), r - 2 * r * Math.min(0.98, c.far));
      }
      function surfaces() {
        const next = new Map();
        for (const s of want.surfaces || []) {
          if (!s || !s.text) continue;
          try {
            const A = volume(s.key, s.text);
            const M = s.map && s.map.text ? volume(s.map.key, s.map.text) : null;
            const sig = [s.key, A.id, M ? M.id : '', s.iso, s.style, s.opacity, s.colorPos, s.colorNeg, s.signed ? 1 : 0, s.lobe || '', M ? s.map.range : '', s.map && s.map.cube ? mapSig(s.map) : ''].join('|');
            if (surf.has(sig)) { next.set(sig, surf.get(sig)); surf.delete(sig); } else next.set(sig, build(s, A, M));
          } catch (e) {
            if (root.console) root.console.warn('Yüzey çizilemedi:', e);
          }
        }
        for (const shapes of surf.values()) for (const sh of shapes) v.removeShape(sh);
        surf = next;
      }
      /** Etiket: zemin kutusu yerine harflerin çevresinde beyaz hale; altındaki atom ve bağ örtülmez. */
      function note(text, position, color = '#111827', size = 11, up = 0) {
        const c = document.createElement('canvas');
        const g = c.getContext('2d');
        const font = `600 ${size}px sans-serif`;
        g.font = font;
        c.width = Math.ceil(g.measureText(text).width) + 8;
        c.height = Math.ceil(size * 1.25) + 6;
        Object.assign(g, { font, textAlign: 'center', textBaseline: 'middle', lineJoin: 'round', lineWidth: 3.5, strokeStyle: 'rgba(255, 255, 255, 0.9)', fillStyle: color });
        g.strokeText(text, c.width / 2, c.height / 2);
        g.fillText(text, c.width / 2, c.height / 2);
        labels.push(v.addLabel('', { position, backgroundImage: c, showBackground: false, backgroundColor: '#ffffff', backgroundOpacity: 0, inFront: true, alignment: 'center', screenOffset: { x: 0, y: up } }, undefined, true));
      }
      function atomLayers() {
        for (const sh of extra) v.removeShape(sh);
        for (const l of labels) v.removeLabel(l);
        extra = [];
        labels = [];
        const atoms = drawnAtoms || [];
        if (!atoms.length) return;
        const ch = want.charges;
        if (colored) { v.setStyle({}, STYLE); colored = false; }
        if (ch && Array.isArray(ch.colors)) {
          ch.colors.forEach((c, i) => { if (c && i < atoms.length) v.setStyle({ index: i }, { stick: { radius: STYLE.stick.radius, color: c }, sphere: { scale: STYLE.sphere.scale, color: c } }); });
          colored = true;
        }
        if (ch && Array.isArray(ch.labels)) {
          ch.labels.forEach((t, i) => {
            if (t == null || i >= atoms.length) return;
            note(String(t), A3(atoms[i]), '#111827', 11, 11);
          });
        }
        for (const b of want.bonds || []) {
          if (!atoms[b.i] || !atoms[b.j]) continue;
          if (b.color) extra.push(v.addCylinder({ start: A3(atoms[b.i]), end: A3(atoms[b.j]), radius: STYLE.stick.radius * 1.35, color: b.color, fromCap: 2, toCap: 2 }));
          if (b.label != null) note(b.label, { x: (atoms[b.i][1] + atoms[b.j][1]) / 2, y: (atoms[b.i][2] + atoms[b.j][2]) / 2, z: (atoms[b.i][3] + atoms[b.j][3]) / 2 }, '#1e3a8a', 10);
        }
        for (const a of want.vectors || []) extra.push(v.addArrow({ start: P(a.start), end: P(a.end), radius: 0.06, radiusRatio: 2.1, mid: 0.75, color: '#ea580c' }));
        const dw = want.dipole;
        const dp = !dw ? null : M3D.CalcProps3D ? M3D.CalcProps3D.dipoleArrow(atoms, dw.mu, dw) : EL().dipoleArrow(atoms, dw.mu);
        if (dp) {
          extra.push(v.addArrow({ start: P(dp.start), end: P(dp.end), radius: 0.07, radiusRatio: 2.2, mid: 0.78, color: dw.color || '#7c3aed' }));
          note(`μ = ${U().fmt(dp.total, 2)} D`, P(dp.end), '#5b21b6', 12);
        }
        const cell = shownCell();
        if (cell && cell.atoms.length === atoms.length) {
          const g = PB().sceneOf(cell, PB().wideView());
          for (const [p, q] of g.edges) extra.push(v.addCylinder({ start: P(p), end: P(q), radius: 0.025, color: '#64748b', fromCap: 1, toCap: 1 }));
          for (const [p, q] of g.bonds) extra.push(v.addCylinder({ start: P(p), end: P(q), radius: 0.06, color: '#94a3b8', opacity: 0.55, fromCap: 0, toCap: 0 }));
          for (const a of g.atoms) extra.push(v.addSphere({ center: A3(a), radius: 0.3, color: M3D.elementColorHex ? M3D.elementColorHex(a[0]) : '#94a3b8', opacity: 0.55 }));
        }
        for (const i of want.marks || []) if (atoms[i]) extra.push(v.addSphere({ center: A3(atoms[i]), radius: 0.55, color: '#f59e0b', opacity: 0.45 }));
        // Çakıştırılan konformerler: ince renkli çubuklar
        for (const m of want.overlay || []) {
          if (!m.xyz || m.xyz.length !== atoms.length) continue;
          for (const [i, j] of m.bonds) extra.push(v.addCylinder({ start: P(m.xyz[i]), end: P(m.xyz[j]), radius: 0.07, color: m.color, fromCap: 2, toCap: 2 }));
        }
        if (want.qtaim) {
          for (const c of want.qtaim.points || []) {
            extra.push(v.addSphere({ center: P(c.center), radius: c.radius || 0.12, color: c.color }));
            if (c.label != null) note(String(c.label), P(c.center), '#7f1d1d', 10);
          }
          for (const L of want.qtaim.lines || []) extra.push(v.addCylinder({ start: P(L.start), end: P(L.end), radius: 0.028, color: '#9f1239', fromCap: 1, toCap: 1 }));
        }
        if (want.hbonds && want.hbonds.on && EL()) {
          for (const b of EL().hbonds(atoms)) {
            const H = atoms[b.h];
            const X = atoms[b.a];
            extra.push(v.addCylinder({ start: A3(H), end: A3(X), radius: 0.035, color: '#0891b2', dashed: true, dashLength: 0.16, gapLength: 0.12, fromCap: 1, toCap: 1 }));
            note(`${U().fmt(b.dist, 2)} Å`, { x: (H[1] + X[1]) / 2, y: (H[2] + X[2]) / 2, z: (H[3] + X[3]) / 2 }, '#0e7490', 10);
          }
        }
      }
      const api = {
        set(key, val) { if (key in want) want[key] = val; },
        get: (key) => want[key],
        /** Katmanları görüntüleyiciye uygular (titreşim animasyonu sürerken bekler). */
        apply() {
          if (!ensureViewer() || vib.active) { dirty = true; return; }
          dirty = false;
          surfaces();
          cavity();
          contourPlane();
          atomLayers();
          clip();
          v.render();
        },
        /** Görünüm sığdırıldı: kitaplık kesme düzlemlerini sıfırlar, yeniden uygulanır. */
        refit() { slab0 = null; clip(); },
        /** Başka bir hesaba geçildi: bütün katmanlar kalkar. */
        clear() { want = empty(); if (v && !vib.active) api.apply(); else dirty = true; },
        /** Görüntüleyici şekilleri toptan sildi (titreşim): kayıtlar düşer, sonraki çizimde yeniden kurulur. */
        invalidate() {
          surf = new Map();
          layer = { cavity: { sig: '', shapes: [] }, plane: { sig: '', shapes: [] } };
          extra = [];
          if (v) for (const l of labels) v.removeLabel(l);
          labels = [];
          colored = false;
          dirty = true;
        },
        /** draw() sonrası: model yeniden kuruldu, renk/etiket/ok yeniden uygulanır. */
        afterDraw() {
          colored = false;
          if (dirty) { dirty = false; surfaces(); }
          atomLayers();
        },
        pngURI: () => (v ? v.pngURI() : null),
        state: () => ({ surfaces: (want.surfaces || []).map((x) => ({ key: x.key, kind: x.kind, iso: x.iso, style: x.style, map: !!x.map, lobe: x.lobe || 'both', range: x.map && x.map.cube ? [x.map.lo, x.map.hi, x.map.palette] : null })), cavity: want.cavity ? { style: want.cavity.style, color: want.cavity.color, shapes: layer.cavity.shapes.length } : null, plane: want.plane ? { segs: want.plane.segs, shapes: layer.plane.shapes.length } : null, slab: v ? v.getSlab() : null, clip: want.clip, bonds: want.bonds ? want.bonds.length : 0, vectors: want.vectors ? want.vectors.length : 0, dipole: want.dipole ? { ...want.dipole } : null, atomColors: want.charges && want.charges.colors ? want.charges.colors.slice() : null, atomLabels: want.charges && want.charges.labels ? want.charges.labels.slice() : null, shapes: [...surf.values()].reduce((n, a) => n + a.length, 0), labels: labels.length, extra: extra.length, colored }),
      };
      return api;
    })();

    function ensureViewer() {
      if (v || !els.viewer || !root.$3Dmol) return v;
      v = root.$3Dmol.createViewer(els.viewer, { backgroundColor: '#ffffff', antialias: true });
      return v;
    }
    /** Yapıyı sığdırır; dar ve uzun alanda en kısıtlayıcı kenar genişliktir. */
    function fitView() {
      v.zoomTo();
      scene.refit();
      const c = v.getCanvas();
      if (c && c.clientWidth && c.clientWidth < c.clientHeight) v.zoom(c.clientWidth / c.clientHeight);
    }
    function draw(atoms, { zoom = false } = {}) {
      if (!ensureViewer()) return;
      v.removeAllModels();
      drawnAtoms = atoms && atoms.length ? atoms : null;
      if (drawnAtoms) {
        v.addModel(R().toXYZ(atoms), 'xyz');
        v.setStyle({}, STYLE);
        v.setClickable({}, true, (atom) => togglePick(atom.index));
      }
      scene.afterDraw();
      paintPicks();
      if (zoom) fitView();
      v.render();
    }
    /* Atom seçimi (kısıt ve tarama koordinatları için): tıklanan atomlar sırayla, en çok 4 */
    let pickLabels = [];
    function togglePick(i) {
      if (!Number.isInteger(i) || !drawnAtoms || i >= drawnAtoms.length) return;
      const k = picked.indexOf(i);
      if (k >= 0) picked.splice(k, 1);
      else { picked.push(i); if (picked.length > 4) picked.shift(); }
      paintPicks();
      v.render();
      const sel = picked.map((j) => `${drawnAtoms[j][0]}${j + 1}`).join(' – ');
      plCaption.textContent = picked.length ? `Seçili atomlar: ${sel}${picked.length > 1 ? ` · ${pickMeasure()}` : ''}` : '';
    }
    function pickMeasure() {
      const kind = ({ 2: 'distance', 3: 'angle', 4: 'dihedral' })[picked.length];
      if (!kind) return '';
      const val = PA().measure(drawnAtoms, kind, picked);
      return `${PA().KIND_LABEL[kind]} ${U().fmt(val, kind === 'distance' ? 3 : 1)} ${PA().UNIT[kind]}`;
    }
    function paintPicks() {
      if (!v) return;
      for (const l of pickLabels) v.removeLabel(l);
      pickLabels = [];
      if (!drawnAtoms) return;
      // Kurulumdaki molekülde katmanlar: yüksek top–çubuk, orta çubuk, düşük tel
      const lay = currentId || !mol || drawnAtoms.length !== mol.atoms.length ? null : LY().styles(model, mol);
      if (lay) for (const g of lay) v.setStyle({ index: g.atoms }, g.style);
      picked = picked.filter((i) => i < drawnAtoms.length);
      picked.forEach((i, n) => {
        const a = drawnAtoms[i];
        v.setStyle({ index: i }, { stick: { radius: STYLE.stick.radius, colorscheme: 'Jmol' }, sphere: { scale: 0.36, color: '#f59e0b' } });
        pickLabels.push(v.addLabel(`${n + 1}: ${a[0]}${i + 1}`, { position: { x: a[1], y: a[2], z: a[3] }, fontSize: 11, fontColor: '#92400e', backgroundColor: '#fffbeb', backgroundOpacity: 0.9, borderThickness: 0, inFront: true, showBackground: true }));
      });
    }
    function clearPicks() {
      if (!picked.length) return;
      picked = [];
      if (v && drawnAtoms) { v.setStyle({}, STYLE); scene.afterDraw(); paintPicks(); v.render(); }
    }

    const frameBtn = (label, title, fn) => h('button', { type: 'button', class: 'btn ghost small calc-pl-btn', title, 'aria-label': title, text: label, onclick: fn });
    const plFirst = frameBtn('⏮', 'İlk kare', () => go(0));
    const plPrev = frameBtn('◂', 'Önceki kare (←)', () => go(fi - 1));
    const plPlay = frameBtn('▶', 'Oynat (Boşluk)', () => togglePlay());
    const plNext = frameBtn('▸', 'Sonraki kare (→)', () => go(fi + 1));
    const plLast = frameBtn('⏭', 'Son kare', () => go(frames.length - 1));
    const plLabel = h('span', { class: 'calc-pl-label', 'aria-live': 'polite' });
    const plSpeed = h('select', { 'aria-label': 'Oynatma hızı', title: 'Oynatma hızı' }, SPEEDS.map((s) => opt(String(s), `${String(s).replace('.', ',')}×`)));
    plSpeed.value = '1';
    plSpeed.addEventListener('change', () => { speed = Number(plSpeed.value) || 1; if (playing) { stopPlay(); startPlay(); } });
    const plLoop = h('input', { type: 'checkbox', 'aria-label': 'Döngüde oynat' });
    plLoop.checked = loop;
    plLoop.addEventListener('change', () => { loop = plLoop.checked; LS.set(LS_VIEW, { loop }); });
    const plCaption = h('span', { class: 'calc-pl-caption muted' });
    const plSave = h('button', { type: 'button', class: 'btn ghost small', text: 'Kaydet…', title: 'Kareleri GIF, video, görüntü ya da koordinat olarak kaydet', 'data-player': 'save', onclick: () => saveAnimation() });
    const player = els.player;
    if (player) {
      player.textContent = '';
      player.append(h('div', { class: 'calc-pl-ctl', role: 'group', 'aria-label': 'Kare oynatıcı' }, plFirst, plPrev, plPlay, plNext, plLast, plLabel,
        h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Hız' }), plSpeed),
        h('label', { class: 'calc-pl-opt' }, plLoop, h('span', { text: 'Döngü' })), plSave), plCaption);
    }

    function setFrames(list, { index = null, zoom = false, key = '' } = {}) {
      stopPlay();
      if (vib.active) { vib.active = false; if (v) { v.stopAnimate(); v.removeAllShapes(); scene.invalidate(); } }
      frames = list || [];
      if (!frames.length) { syncPlayer(); return; }
      fi = index == null ? frames.length - 1 : Math.max(0, Math.min(frames.length - 1, index));
      draw(frames[fi].atoms, { zoom: zoom || key !== shownKey });
      shownKey = key || shownKey;
      syncPlayer();
    }
    function go(i) {
      if (!frames.length) return;
      if (vib.active) vib.stop();
      if (i < 0 || i >= frames.length) {
        if (!loop) return;
        i = (i + frames.length) % frames.length;
      }
      fi = i;
      liveFollow = fi === frames.length - 1;
      draw(frames[fi].atoms);
      syncPlayer();
      if (results && frames[fi].cycleIndex != null) results.highlight && results.highlight(frames[fi].cycleIndex);
    }
    function syncPlayer() {
      const n = frames.length;
      const multi = n > 1;
      if (player) player.hidden = !n;
      for (const b of [plFirst, plPrev, plPlay, plNext, plLast, plSpeed, plLoop, plSave]) b.disabled = !multi;
      plLabel.textContent = n ? `Kare ${fi + 1}/${n}` : '';
      plCaption.textContent = n ? frames[fi].label || '' : '';
      plPlay.textContent = playing ? '⏸' : '▶';
      plPlay.title = playing ? 'Durdur (Boşluk)' : 'Oynat (Boşluk)';
      plPlay.setAttribute('aria-label', plPlay.title);
    }
    function startPlay() {
      if (frames.length < 2) return;
      playing = true;
      if (fi >= frames.length - 1 && !loop) fi = -1;
      playTimer = setInterval(() => {
        if (fi >= frames.length - 1 && !loop) { stopPlay(); return; }
        go(fi + 1);
      }, Math.max(60, 400 / speed));
      syncPlayer();
    }
    function stopPlay() {
      playing = false;
      if (playTimer) clearInterval(playTimer);
      playTimer = null;
      syncPlayer();
    }
    function togglePlay() { if (playing) stopPlay(); else startPlay(); }

    function showSetupMolecule() {
      if (!mol) { setFrames([], {}); draw([], {}); return; }
      setFrames([{ atoms: mol.atoms, label: 'Hesaba girecek yapı' }], { zoom: true, key: `mol|${molKey}` });
    }

    function framesFromRec(rec) {
      const opt = R().extractOpt(rec.events, rec.result, rec.job);
      const out = [];
      const init = rec.job && rec.job.molecule && rec.job.molecule.atoms;
      if (opt && opt.hasFrames) {
        if (init && (!opt.cycles[0] || opt.cycles[0].cycle > 0)) out.push({ atoms: init, label: 'Başlangıç geometrisi' });
        opt.cycles.forEach((c, i) => { if (c.atoms) out.push({ atoms: c.atoms, cycleIndex: i, label: `Döngü ${c.cycle} · ΔE ${U().fmt(opt.dEkcal[i], 3)} kcal/mol${c.converged ? ' · yakınsadı' : ''}` }); });
      }
      if (!out.length) {
        const fin = R().finalAtoms(rec) || init;
        if (fin) out.push({ atoms: fin, label: rec.state && rec.state.status === 'done' ? 'Son geometri' : 'Girdi geometrisi' });
      }
      return out;
    }

    /* ---------- Titreşim animasyonu (3B görüntüleyicide) ---------- */
    const vib = {
      active: false,
      label: '',
      /** Modu oynatır: x(t) = x₀ + A·sin(2πt)·d kareleri, isteğe bağlı yer değiştirme oklarıyla. */
      play(atoms, mode, o = {}) {
        if (!ensureViewer() || !V()) return false;
        stopPlay();
        v.stopAnimate();
        v.removeAllModels();
        v.removeAllShapes();
        scene.invalidate();
        const amp = Number(o.amplitude) || 0.25;
        const fr = V().vibFrames(atoms, mode, { amplitude: amp, frames: o.frames || VIB_FRAMES });
        v.addModelsAsFrames(fr.map((f) => R().toXYZ(f, '')).join(''), 'xyz');
        v.setStyle({}, STYLE);
        if (o.arrows) addArrows(atoms, mode, amp);
        if (o.dipole) addDipoleDerivative(atoms, o.dipole);
        if (!vib.active) fitView();
        v.render();
        v.animate({ loop: 'forward', reps: 0, interval: Math.max(16, Math.round(1000 / (VIB_FRAMES * (Number(o.speed) || 1)))) });
        vib.active = true;
        vib.now = { atoms, mode, o };
        vib.begin(o.label);
        return true;
      },
      begin(label) {
        vib.label = label || '';
        for (const b of [plFirst, plPrev, plPlay, plNext, plLast, plSpeed, plLoop]) b.disabled = true;
        plSave.disabled = false;
        if (player) player.hidden = false;
        plLabel.textContent = 'Titreşim';
        plCaption.textContent = vib.label;
      },
      /** Mod boyunca x Å itilmiş yapıyı durağan gösterir. */
      still(atoms, mode, x, o = {}) {
        if (!ensureViewer() || !V()) return false;
        stopPlay();
        v.stopAnimate();
        v.removeAllModels();
        v.removeAllShapes();
        scene.invalidate();
        v.addModel(R().toXYZ(V().displacedAtoms(atoms, mode, x), ''), 'xyz');
        v.setStyle({}, STYLE);
        if (o.arrows) addArrows(atoms, mode, Number(o.amplitude) || 0.25);
        if (o.dipole) addDipoleDerivative(atoms, o.dipole);
        if (!vib.active) fitView();
        v.render();
        vib.active = true;
        vib.now = { atoms, mode, o, x };
        vib.begin(o.label);
        return true;
      },
      /** Biçim, kare ve boyut seçilen kayıt penceresi. */
      save(atoms, mode, o, base) {
        const prev = vib.active ? vib.now : null;
        return M3D.CalcAnim.dialog(animIO(), {
          base, period: VIB_FRAMES, delay: Math.round(1000 / (VIB_FRAMES * (Number(o.speed) || 1)) / 10) * 10,
          frames: async ({ period }) => V().vibFrames(atoms, mode, { amplitude: Number(o.amplitude) || 0.25, frames: period }).map((a) => ({ atoms: a, label: o.label })),
          shoot: (list, { width }) => vib.capture(atoms, mode, { ...o, frames: list.length, width }),
          after: () => { if (prev) { if (prev.x != null) vib.still(prev.atoms, prev.mode, prev.x, prev.o); else vib.play(prev.atoms, prev.mode, prev.o); } },
        });
      },
      stop() {
        if (!vib.active) return;
        vib.active = false;
        if (v) { v.stopAnimate(); v.removeAllShapes(); scene.invalidate(); }
        if (frames.length) draw(frames[fi].atoms); else draw([]);
        syncPlayer();
      },
      /** Bir dönemin karelerini GIF olarak kodlar. */
      async gif(atoms, mode, o = {}) {
        const shots = await vib.capture(atoms, mode, o);
        const delay = Math.max(20, Math.round(1000 / (VIB_FRAMES * (Number(o.speed) || 1))));
        return M3D.GIF.encode(shots.map((im) => ({ width: im.width, height: im.height, data: im.data, delay })), { loop: 0, maxColors: 256, background: [255, 255, 255] });
      },
      /** Bir dönemi üç kez tekrarlayan WebM video. */
      async webm(atoms, mode, o = {}) {
        const shots = await vib.capture(atoms, mode, o);
        const c = doc.createElement('canvas');
        c.width = shots[0].width;
        c.height = shots[0].height;
        const g = c.getContext('2d');
        const fps = Math.max(8, Math.min(60, Math.round(VIB_FRAMES * (Number(o.speed) || 1))));
        const blob = await M3D.GIF.recordWebM(c, { fps, frames: shots.length * 3, draw: (i) => g.putImageData(shots[i % shots.length], 0, 0) });
        return new Uint8Array(await blob.arrayBuffer());
      },
      /** Kareleri sırayla çizip görüntüleyici tuvalinden alır (en çok 640 px genişlik). */
      async capture(atoms, mode, o = {}) {
        if (!ensureViewer()) throw new Error('3B görüntüleyici hazır değil');
        const wasActive = vib.active;
        vib.play(atoms, mode, { ...o });
        v.stopAnimate();
        try {
          return await grab(o.frames || VIB_FRAMES, async (i) => { await v.setFrame(i); }, o.width);
        } finally {
          if (!wasActive) vib.stop();
        }
      },
    };

    /** n kareyi sırayla gösterip görüntüleyici tuvalinden alır (genişlik en çok width; video için çift sayılı boyut). */
    async function grab(n, show, width = 640) {
      const gl = v.getCanvas();
      const sc = Math.min(1, width / Math.max(1, gl.width));
      const even = (x) => Math.max(2, 2 * Math.round(x / 2));
      const w = even(gl.width * sc);
      const hh = even(gl.height * sc);
      const c = doc.createElement('canvas');
      c.width = w;
      c.height = hh;
      const g = c.getContext('2d', { willReadFrequently: true });
      const out = [];
      for (let i = 0; i < n; i++) {
        await show(i);
        v.render();
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, w, hh);
        g.drawImage(gl, 0, 0, w, hh);
        out.push(g.getImageData(0, 0, w, hh));
      }
      return out;
    }
    const animIO = () => ({
      h, doc, toast, modal: modalShell, saveText: (text, name) => save(text, name, 'text'),
      saveBytes: (bytes, name, ext, filterName) => (ctx.saveOutput ? ctx.saveOutput({ name, bytes, filterName, ext }) : null),
    });
    /** Oynatıcıdaki kareleri (iyileştirme, tarama, tepkime yolu, bant, dinamik) ya da oynayan titreşimi kaydeder. */
    function saveAnimation() {
      const cur = results.current();
      const base = String((cur && cur.state && (cur.state.title || cur.state.formula)) || 'animasyon').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'animasyon';
      if (vib.active && vib.now) return vib.save(vib.now.atoms, vib.now.mode, vib.now.o, `${base}-titresim`);
      if (frames.length < 2) return null;
      stopPlay();
      const list = frames.slice();
      const at = fi;
      return M3D.CalcAnim.dialog(animIO(), {
        base: `${base}-kareler`, delay: Math.round(Math.max(60, 400 / speed) / 10) * 10, count: () => list.length, frames: async () => list,
        shoot: (use, { width }) => grab(use.length, async (i) => draw(use[i].atoms), width),
        after: () => { if (frames.length === list.length) go(at); },
      });
    }

    function addArrows(atoms, mode, amp) {
      const u = V().unitMode(mode);
      atoms.forEach((a, k) => {
        const d = u[k];
        const len = Math.hypot(d[0], d[1], d[2]);
        if (len < 0.08) return;
        const s = 1.1 + 1.6 * amp; // kısa ok atomun küresinde kaybolur
        v.addArrow({ start: { x: a[1], y: a[2], z: a[3] }, end: { x: a[1] + s * d[0], y: a[2] + s * d[1], z: a[3] + s * d[2] }, radius: 0.06, radiusRatio: 2.2, mid: 0.72, color: '#db2777' });
      });
    }

    /** Dipol türevinin yönü: atomların ortasından 2,4 Å'luk ok. */
    function addDipoleDerivative(atoms, d) {
      const n = atoms.length || 1;
      const c = [1, 2, 3].map((k) => atoms.reduce((s, a) => s + a[k], 0) / n);
      const len = Math.hypot(...d) || 1;
      v.addArrow({ start: { x: c[0], y: c[1], z: c[2] }, end: { x: c[0] + (2.4 * d[0]) / len, y: c[1] + (2.4 * d[1]) / len, z: c[2] + (2.4 * d[2]) / len }, radius: 0.08, radiusRatio: 2.2, mid: 0.74, color: '#7c3aed' });
    }

    /* ---------- İçe aktarılan hesaplar: yerel yüzey üretimi ---------- */
    // Tarayıcı önizlemesinde içe aktarılan kayıtlar bellekte tutulur (kimlik → {rec, files: Map(ad → metin)}).
    const memRecs = new Map();
    const wfnCache = new Map(); // kimlik → CubeGen kaynağı
    const recCache = new Map(); // kimlik → kayıt (içe aktarılmış mı sorusu için)
    const isImported = (rec) => !!(rec && ((rec.result && rec.result.driver === 'import') || (rec.state && rec.state.imported)));
    async function recordOf(id) {
      if (memRecs.has(id)) return memRecs.get(id).rec;
      if (recCache.has(id)) return recCache.get(id);
      const cur = results.current();
      let rec = cur && cur.state && cur.state.id === id ? cur : null;
      if (!rec && qm) rec = await qm.get(id).catch(() => null);
      if (rec && !rec.error && rec.state && FINISHED.has(rec.state.status)) recCache.set(id, rec);
      return rec && !rec.error ? rec : null;
    }
    async function readText(id, name, maxBytes) {
      const m = memRecs.get(id);
      if (m) {
        if (!m.files.has(name)) throw new Error('Dosya bulunamadı');
        return m.files.get(name);
      }
      const t = await qm.readFile(id, name, { maxBytes });
      if (t && typeof t === 'object' && t.error) throw new Error(t.error);
      return t;
    }
    async function localSource(id, rec) {
      if (wfnCache.has(id)) return wfnCache.get(id);
      const ws = M3D.QmImport && M3D.QmImport.wavefunctionSource(rec.result);
      if (!ws) throw Object.assign(new Error('Bu hesapta dalga fonksiyonu dosyası yok'), { code: 'E_INPUT' });
      const text = await readText(id, ws.name, 400 * 1024 * 1024);
      const CG = M3D.CubeGen;
      const src = ws.kind === 'wfn' ? CG.fromWfnFile(M3D.Wfn.parse(text)) : CG.fromWavefunction(M3D.Molden.toWavefunction(M3D.Molden.parse(text)));
      wfnCache.set(id, src);
      return src;
    }
    async function localCubes(id, rec, req) {
      const src = await localSource(id, rec);
      const title = String((rec.state && (rec.state.title || rec.state.formula)) || 'MolView');
      const out = await M3D.CubeGen.generate(src, (req && req.items) || [], {
        quality: (req && req.grid) || 'medium',
        title,
        onProgress: (f) => results.auxEvent(id, { ev: 'cube', done: Math.round(f * 100), total: 100 }),
      });
      for (const c of out.cubes) {
        const text = out.texts.get(c.name);
        const m = memRecs.get(id);
        if (m) { m.files.set(c.name, text); continue; }
        const w = await qm.writeFile(id, c.name, text);
        if (w && w.error) throw new Error(w.error);
      }
      return { cubes: out.cubes };
    }
    /** Sonuç ekranına verilen iş kuyruğu: içe aktarılan kayıtların küpleri bu bilgisayarda üretilir. */
    const qmx = {
      ...(qm || {}),
      async readFile(id, name, o) {
        if (memRecs.has(id)) {
          const m = memRecs.get(id);
          if (!m.files.has(name)) return { error: 'Dosya bulunamadı' };
          return m.files.get(name);
        }
        if (!qm) return { error: 'Dosya okunamıyor' };
        return qm.readFile(id, name, o);
      },
      async cubes(id, req) {
        const rec = await recordOf(id);
        if (isImported(rec)) return localCubes(id, rec, req);
        if (!qm || !qm.cubes) throw new Error('Yüzeyler masaüstü uygulamasında üretilir');
        return qm.cubes(id, req);
      },
      async cancelCubes(id) {
        if (M3D.CubeGen && M3D.CubeGen.cancel()) return { ok: true };
        return qm && qm.cancelCubes ? qm.cancelCubes(id) : { ok: false };
      },
    };

    /* ---------- Sonuçlar ---------- */
    const results = R().create(els.results, {
      selection: () => picked.slice(),
      // Tarayıcıda yalnız bellekteki (içe aktarılmış) kayıt gösterilirken dosya okunabilir
      get qm() { return qm || memRecs.has(currentId) ? qmx : null; },
      desktop: !!qm,
      unit: LS.get(LS_VIEW, {}).unit || 'kcal/mol',
      onUnit: (u) => LS.set(LS_VIEW, { ...LS.get(LS_VIEW, {}), unit: u }),
      onFrame: (atoms, label) => {
        const i = frames.findIndex((f) => f.atoms === atoms);
        if (i >= 0) { stopPlay(); fi = i; liveFollow = fi === frames.length - 1; draw(atoms); syncPlayer(); } else { draw(atoms); plCaption.textContent = label || ''; }
      },
      setFrames: (list, index) => setFrames(list, { index }),
      onAction: (kind, rec, extra) => action(kind, rec, extra),
      saveOutput: (data, name, kind) => save(data, name, kind),
      saveBytes: (bytes, name, ext, filterName) => (ctx.saveOutput ? ctx.saveOutput({ name, bytes, filterName, ext }) : null),
      table: ctx.table ? {
        job: (rec) => ctx.table.job(rec).then(savedToast, saveFailed),
        sheet: (rec, tab, g) => ctx.table.sheet({ origin: `${rec.state.id}|${tab}|${g.title}`, title: [g.title, rec.state.title || rec.state.formula].filter(Boolean).join(' – '), head: g.head, rows: g.rows }).then(savedToast, saveFailed),
      } : null,
      vib,
      toast,
      scene,
      svgToPNG,
      reportOrbital: (rec, item, iso) => action('reportOrbital', rec, { item, iso }),
    });

    const savedToast = (r) => toast(r.updated ? `Tablo ekranındaki “${r.sheet}” sayfası güncellendi.` : `Tablo ekranındaki “${r.sheet}” sayfasına kaydedildi.`, 'ok');
    const saveFailed = (e) => toast(`Tabloya kaydedilemedi: ${(e && e.message) || e}`, 'error');

    /** SVG metnini PNG veri adresine çevirir (beyaz zemin, ×2). */
    function svgToPNG(svg, w = 640, hh = 480) {
      return new Promise((resolve, reject) => {
        const img = new root.Image();
        img.onload = () => {
          const c = doc.createElement('canvas');
          c.width = Math.round(w * 2);
          c.height = Math.round(hh * 2);
          const g = c.getContext('2d');
          g.fillStyle = '#ffffff';
          g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/png'));
        };
        img.onerror = () => reject(new Error('Çizim görüntüye çevrilemedi'));
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      });
    }

    if (M3D.Plot && M3D.Plot.host) {
      Object.assign(M3D.Plot.host, {
        save: (data, name, kind) => save(data, name, kind),
        copy: async (text) => { try { await paneWin().navigator.clipboard.writeText(text); toast('Veriler kopyalandı.', 'ok'); } catch { toast('Kopyalanamadı.', 'error'); } },
        scope: () => { const r = results && results.current(); return (r && r.state && r.state.id) || ''; },
        toTable: ctx.table ? (g) => ctx.table.sheet({ origin: `plot|${g.title}`, ...g }).then(savedToast, saveFailed) : null,
      });
    }

    async function save(data, name, kind) {
      if (!ctx.saveOutput) return;
      const ext = name.split('.').pop();
      if (kind === 'dataurl') await ctx.saveOutput({ name, dataUrl: data, filterName: 'PNG resmi', ext: 'png' });
      else if (kind === 'bytes') await ctx.saveOutput({ name, bytes: data, filterName: { tif: 'TIFF görüntüsü', jpg: 'JPEG görüntüsü' }[ext] || 'PNG resmi', ext });
      else await ctx.saveOutput({ name, text: data, filterName: { svg: 'SVG çizimi', csv: 'CSV tablosu', eps: 'EPS çizimi' }[ext] || 'Metin', ext });
    }

    async function open(id, { quiet = false } = {}) {
      if (!qm) return null;
      const rec = await qm.get(id).catch(() => null);
      if (!rec || rec.error || !rec.state) { if (!quiet) toast('Hesap bulunamadı.', 'error'); return null; }
      currentId = id;
      results.show(rec);
      setFrames(framesFromRec(rec), { key: `job|${id}` });
      liveFollow = true;
      renderStrip();
      return rec;
    }

    /** Projeden gelen (bu bilgisayarda klasörü olmayan) hesap kaydını salt okunur açar. */
    function openRecord(rec) {
      if (!rec || !rec.state) return;
      currentId = rec.state.id;
      results.show(rec);
      setFrames(framesFromRec(rec), { key: `rec|${rec.state.id}` });
      renderStrip();
    }

    async function action(kind, rec, extra) {
      const id = rec && rec.state && rec.state.id;
      try {
        if (kind === 'cancel' && qm) {
          const r = await qm.cancel(id);
          if (r && r.error) toast(r.error, 'error');
        } else if (kind === 'scene') {
          const atoms = R().finalAtoms(rec);
          if (!atoms || !ctx.showStructure) return;
          const title = `${rec.state.title || rec.state.formula || 'Hesap'} (${rec.state.label || 'hesap'})`;
          await ctx.showStructure(title, R().toXYZ(atoms, title), { charge: rec.job && rec.job.molecule ? rec.job.molecule.charge : 0 });
          toast('Hesaplanan geometri ana sahneye yüklendi.', 'info');
        } else if (kind === 'fel') {
          if (!ctx.openFel) return;
          const P = extra.P;
          const frames = async () => (M3D.Xyz.parse(await readText(id, P.trajectory, 512 * 1024 * 1024)).frames || []).map((f) => f.atoms);
          await ctx.openFel(await M3D.CalcBias.payload(P, { title: rec.state.title || rec.state.formula || 'Dinamik', atoms: rec.job && rec.job.molecule ? rec.job.molecule.atoms : null, frames, read: (n) => readText(id, n, 256 * 1024 * 1024) }));
        } else if (kind === 'project') {
          if (ctx.addToProject) ctx.addToProject(projectRecord(rec));
        } else if (kind === 'report') {
          await addToReport(rec);
        } else if (kind === 'fullReport') {
          await openFullReport(rec);
        } else if (kind === 'resume' && qm) {
          const r = await qm.resume(id);
          if (r && r.error) toast(r.error, 'error');
          else if (r && r.id) { toast('Hesap son geometriden sürdürülüyor.', 'info'); await refreshList(); open(r.id); }
        } else if (kind === 'export') {
          await showExport(rec);
        } else if (kind === 'setup') {
          loadSetup(rec);
        } else if (kind === 'advice') {
          applyAdvice(rec, extra || {});
        } else if (kind === 'pbcNext') {
          loadSetup(rec);
          Object.assign(model, { pbcRelax: 'none', pbcBands: true, pbcDos: true });
          setCrystal({ ...extra.crystal, title: rec.state.title || '' });
        } else if (kind === 'casscf') {
          casscfFrom(rec, extra || {});
        } else if (kind === 'folder' && qm) {
          await qm.openFolder(id);
        } else if (kind === 'saveFile' && qm) {
          const r = await qm.saveFile(id, extra);
          if (r && r.error) toast(r.error, 'error');
        } else if (kind === 'displace') {
          await displaceAndRun(rec, extra || {});
        } else if (kind === 'reaction') {
          await openReaction(rec);
        } else if (kind === 'reportThermo') {
          appendReport(V().thermoBlock(rec, extra.thermo, extra.settings, extra.std1M || 0, results.unit ? results.unit() : 'kcal/mol'), 'Termokimya tablosu');
        } else if (kind === 'reportModes') {
          appendReport(V().modesBlock(rec, (extra && extra.scale) || 1), 'Titreşim tablosu');
        } else if (kind === 'reportSpectrum') {
          appendReport(V().spectrumBlock(rec, extra.png, extra.kind), V().specTitle(extra.kind));
        } else if (kind === 'reportOrbital') {
          if (vib.active) vib.stop();
          scene.apply();
          appendReport(EL().orbitalBlock(rec, { item: extra.item, iso: extra.iso, pngDataUrl: scene.pngURI() }), 'Orbital görüntüsü');
        } else if (kind === 'startTS') {
          await chainJob(rec, 'ts', extra.atoms, extra.title);
        } else if (kind === 'startIRC') {
          await chainJob(rec, 'irc', R().finalAtoms(rec), 'geçiş durumu');
        } else if (kind === 'endsFreq') {
          for (const [k, a] of (extra.ends || []).entries()) await chainJob(rec, 'optfreq', a, k === 0 ? 'yol başı' : 'yol sonu', { open: false });
          await refreshList();
        } else if (kind === 'sceneAtoms') {
          if (!ctx.showStructure) return;
          const title = `${rec.state.title || rec.state.formula || 'Hesap'} (${extra.title})`;
          await ctx.showStructure(title, R().toXYZ(extra.atoms, title), { charge: rec.job && rec.job.molecule ? rec.job.molecule.charge : 0 });
          toast('Yapı ana sahneye yüklendi.', 'info');
        } else if (kind === 'sideBySide') {
          await openSideBySide(rec, extra);
        } else if (kind === 'diagram') {
          await openDiagram(rec);
        } else if (kind === 'specMix') {
          await openSpecMix(rec, extra && extra.kind);
        } else if (kind === 'reportCharges') {
          appendReport(EL().chargesBlock(rec, Array.isArray(extra) ? extra : extra && extra.keys), 'Yük tablosu');
        }
      } catch (e) {
        toast(String((e && e.message) || e), 'error');
      }
    }

    /** Sanal mod boyunca itilmiş geometriyle aynı kurulumda İyileştirme + frekans işi. */
    async function displaceAndRun(rec, { mode = 0, step = 0.1 } = {}) {
      if (!qm) { toast('Hesap masaüstü uygulamasında çalışır.', 'error'); return null; }
      const fd = V().extractFreq(rec);
      if (!fd) throw new Error('Bu hesapta frekans sonucu yok');
      let modes = fd.modes;
      if (!modes && fd.has.modes) modes = V().normModes(JSON.parse(await qm.readFile(rec.state.id, 'modes.json', { maxBytes: 200 * 1024 * 1024 })).modes, fd.n);
      if (!modes || !modes[mode]) throw new Error('Mod vektörü bulunamadı');
      const job = rec.job || {};
      const setup = setupOfJob(job, rec.state);
      const m2 = S().applyTemplate(S().defaultModel(), { setup });
      m2.jobType = 'optfreq';
      m2.charge = job.molecule ? job.molecule.charge || 0 : 0;
      m2.mult = job.molecule ? job.molecule.mult || 1 : 1;
      m2.isotopes = isotopesOfJob(job);
      const title = `${rec.state.title || rec.state.formula || 'Hesap'} · mod ${mode + 1} ${step < 0 ? '(−)' : '(+)'}`;
      const mol2 = { atoms: V().displacedAtoms(fd.atoms, modes[mode], step), charge: m2.charge, mult: m2.mult, title };
      const val = S().validate(m2, mol2);
      if (val.errors.length) throw new Error(val.errors[0].msg);
      const r = await qm.submit(S().buildSpec(m2, mol2, { force: true }));
      if (r && r.error) throw new Error(r.error);
      toast(`Geometri mod ${mode + 1} boyunca ${U().fmt(Math.abs(step), 2)} Å itildi; İyileştirme + frekans başladı.`, 'info');
      await refreshList();
      if (r && r.id) await open(r.id);
      return r;
    }
    /** Aynı kurulumla (yöntem, temel set, çözücü) başka bir iş türü: tarama tepesinden TS, TS'den IRC, uçlardan opt+freq. */
    async function chainJob(rec, jobType, atoms, what, { open: doOpen = true } = {}) {
      if (!qm) { toast('Hesap masaüstü uygulamasında çalışır.', 'error'); return null; }
      if (!atoms || !atoms.length) throw new Error('Geometri bulunamadı');
      const job = rec.job || {};
      const setup = setupOfJob(job, rec.state);
      const m2 = S().applyTemplate(S().defaultModel(), { setup });
      m2.jobType = jobType;
      m2.charge = job.molecule ? job.molecule.charge || 0 : 0;
      m2.mult = job.molecule ? job.molecule.mult || 1 : 1;
      m2.isotopes = isotopesOfJob(job);
      if (jobType !== 'scan') { m2.scanCoords = []; }
      if (jobType === 'ts' || jobType === 'irc' || jobType === 'optfreq') m2.constraints = [];
      const title = `${rec.state.title || rec.state.formula || 'Hesap'} · ${what}`;
      const mol2 = { atoms: atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]), charge: m2.charge, mult: m2.mult, title };
      const val = S().validate(m2, mol2);
      if (val.errors.length) throw new Error(val.errors[0].msg);
      const r = await qm.submit(S().buildSpec(m2, mol2, { force: true }));
      if (r && r.error) throw new Error(r.error);
      toast(`${D().JOB[jobType].label} işi başladı (${what}).`, 'info');
      if (doOpen) { await refreshList(); if (r && r.id) await open(r.id); }
      return r;
    }

    /** Orbitaller sekmesinde işaretlenen orbitallerle çok başvurulu hesap kurulumu (başlatılmaz; kullanıcı gözden geçirir). */
    function casscfFrom(rec, { orbitals = [], nel = 0, basis = '' } = {}) {
      const atoms = R().finalAtoms(rec);
      if (!atoms || !orbitals.length) return;
      loadSetup(rec);
      const m0 = { charge: model.charge, mult: model.mult };
      setMolecule({ atoms }, { ...m0, title: rec.state.title });
      Object.assign(model, { jobType: 'casscf', casSelect: 'list', casOrbs: CR().rangeText(orbitals.map((i) => i - 1)), casNel: nel, casNcas: orbitals.length,
        casStart: { id: rec.state.id, title: rec.state.title || rec.state.formula || rec.state.id, formula: S().formula(atoms.map((a) => a[0])), basis: basis || String(model.basis).toLowerCase() } });
      if (!S().isAb(model.method)) model.method = 'hf';
      if (model.ref === 'u') model.ref = 'auto';
      changed();
      showSetupMolecule();
      toast('Aktif uzay kurulumu hazır: seçilen orbitaller ve elektron sayısı kuruluma yazıldı.', 'info');
    }

    /** Dosyadan yapı (xyz, mol, sdf) — iki uçtan geçiş durumunda ürün ya da tahmin için. */
    function pickStructureFile() {
      return new Promise((resolve) => {
        const inp = h('input', { type: 'file', accept: '.xyz,.mol,.sdf', hidden: true });
        inp.addEventListener('change', async () => {
          const f = inp.files && inp.files[0];
          inp.remove();
          if (!f) { resolve(null); return; }
          try {
            const text = await f.text();
            let atoms;
            if (/\.xyz$/i.test(f.name)) atoms = M3D.Xyz.parse(text).frames.slice(-1)[0].atoms;
            else atoms = M3D.Build.fromMolblock(text).atoms.map((a) => [a.el, a.x, a.y, a.z]);
            resolve({ atoms, title: f.name });
          } catch (e) { toast(`Dosya okunamadı: ${String((e && e.message) || e)}`, 'error'); resolve(null); }
        });
        (els.pane || doc.body).append(inp);
        inp.click();
      });
    }

    function isotopesOfJob(job) {
      const fs = (job.steps || []).find((x) => ['freq', 'vpt2', 'vibronic'].includes(x.type));
      const iso = fs && fs.options && fs.options.isotopes;
      return iso ? S().isotopesText(Object.fromEntries(Object.entries(iso).map(([k, val]) => [Number(k), Number(val)]))) : '';
    }

    function appendReport(html, label) {
      if (!M3D.Report || !M3D.Report.appendBlock) { toast('Rapor düzenleyicisi hazır değil.', 'error'); return; }
      const r = M3D.Report.appendBlock(html, { name: 'Hesap raporu' });
      if (r) toast(r.appended ? `${label} "${r.name}" raporuna eklendi.` : `"${r.name}" raporu oluşturuldu; Rapor ekranından açabilirsiniz.`, 'info');
    }

    /** Yakınsama panosundaki öneriyi hesabın kurulumuna uygular (kurulum ekranına geçer, iş başlatmaz). */
    function applyAdvice(rec, a) {
      loadSetup(rec);
      const patch = { ...(a.patch || {}) };
      if (patch.convergence === 'looser') {
        const keys = D().OPT_CONV.map((c) => c.key);
        const i = Math.max(0, keys.indexOf(model.convergence || 'normal') - 1);
        patch.convergence = keys[i];
      }
      for (const [k, v] of Object.entries(patch)) {
        if (v && typeof v === 'object' && !Array.isArray(v)) model[k] = { ...(model[k] || {}), ...v };
        else if (k === 'maxcycles' || k === 'grid') model[k] = Math.max(Number(model[k]) || 0, Number(v));
        else model[k] = v;
      }
      if (patch.scf && patch.scf.maxcycle) model.scf.maxcycle = Math.max(Number(model.scf.maxcycle) || 0, patch.scf.maxcycle);
      changed();
      showSetupMolecule();
      toast(`Öneri kuruluma uygulandı: ${a.label || ''}`.trim(), 'info');
    }

    function loadSetup(rec) {
      const job = rec.job || {};
      const setup = setupOfJob(job, rec.state);
      model = S().applyTemplate(model, { setup });
      model.isotopes = isotopesOfJob(job);
      if (job.molecule && Array.isArray(job.molecule.atoms) && job.molecule.atoms.length) {
        setMolecule(job.molecule, { charge: job.molecule.charge, mult: job.molecule.mult, title: rec.state.title });
        Object.assign(model, PB().setupOfStep(job.steps && job.steps[0]) || {});
      }
      changed();
      showSetupMolecule();
      toast('Hesabın kurulumu ve molekülü yüklendi.', 'info');
    }
    const setupOfJob = (job, state) => S().setupOfJob(job, setupFromJob(job, state));
    // Eski işlerde (kurulum kaydı yok) adım tanımlarından kurulum çıkarılır
    function setupFromJob(job, state) {
      const steps = (job && job.steps) || [];
      const s = setupFromLevel(steps[0], state);
      const types = steps.map((x) => x.type);
      if (types.length === 2 && types[0] === 'opt' && types[1] === 'freq') s.jobType = 'optfreq';
      const fs = steps.find((x) => x.type === 'freq');
      if (fs) {
        const o = fs.options || {};
        const map = { temperature: 'temperature', pressure: 'pressure', qrrho: 'qrrho', qrrho_enthalpy: 'qrrhoEnthalpy', qrrho_freq0: 'freq0', raman: 'raman', raman_nm: 'ramanNm', roa: 'roa', vcd: 'vcd', freq_scale: 'freqScale', zpe_scale: 'zpeScale', symmetry_number: 'symmetryNumber', hessian: 'hessian' };
        for (const [k, mk] of Object.entries(map)) if (o[k] !== undefined) s[mk] = o[k];
        if (o.etemp != null) s.etemp = o.etemp;
      }
      const sv = steps.map((x) => x.solvent).find(Boolean);
      if (sv) s.solvent = { model: sv.model, name: sv.name || 'water', eps: sv.eps ?? null };
      return s;
    }
    function setupFromLevel(step, state) {
      if (!step || !step.level || typeof step.level !== 'object') return {};
      const lv = step.level;
      const o = step.options || {};
      const s = { jobType: step.type || (state && state.jobType) || 'sp', method: lv.method };
      for (const k of ['xc', 'disp', 'basis', 'ref', 'grid', 'guess']) if (lv[k] !== undefined) s[k] = lv[k];
      if (lv.df !== undefined) s.df = D().METHOD[lv.method] && D().METHOD[lv.method].family === 'corr' && !lv.df && !lv.exact ? null : lv.df;
      if (lv.rel === 'x2c') s.rel = 'x2c';
      Object.assign(s, LY().setupFromLevel(lv));
      if (lv.fc !== undefined && lv.fc !== 'auto') Object.assign(s, Number(lv.fc) > 0 ? { corrFc: 'custom', corrFcN: Number(lv.fc) } : { corrFc: 'none' });
      if (lv.scf) s.scf = { ...lv.scf };
      if (o.convergence) s.convergence = o.convergence;
      if (o.maxcycles) s.maxcycles = o.maxcycles;
      if (o.forces) s.forces = true;
      if (o.etemp != null) s.etemp = o.etemp;
      // İçe aktarılan dosyalarda yöntem bilinmeyebilir ("external"): kurulumdaki seçim korunur
      if (!D().METHOD[s.method]) delete s.method;
      if (!D().JOB[s.jobType]) delete s.jobType;
      return s;
    }

    /* ---------- Proje ve rapor ---------- */
    function slimResult(result) {
      if (!result) return null;
      const steps = (result.steps || []).map((st) => {
        const o = { ...st };
        if (Array.isArray(o.atoms) && o.atoms.length > 3000) delete o.atoms;
        if (o.charges) o.charges = Object.fromEntries(Object.entries(o.charges).filter(([, v]) => Array.isArray(v) && v.length <= 3000));
        if (o.orbitals) {
          const ob = { ...o.orbitals };
          for (const k of ['eps_Eh', 'eps_eV', 'occ']) if (Array.isArray(ob[k]) && ob[k].length > 400) delete ob[k];
          o.orbitals = ob;
        }
        delete o.trajectory_xyz;
        return o;
      });
      return { ...result, steps };
    }
    function projectRecord(rec) {
      const s = rec.state || {};
      const atoms = R().finalAtoms(rec);
      const job = rec.job ? { title: rec.job.title, setup: rec.job.setup || null, molecule: rec.job.molecule && rec.job.molecule.atoms && rec.job.molecule.atoms.length <= 3000 ? rec.job.molecule : { charge: rec.job.molecule ? rec.job.molecule.charge : 0, mult: rec.job.molecule ? rec.job.molecule.mult : 1, atoms: [] }, steps: rec.job.steps, resources: rec.job.resources, app: rec.job.app } : null;
      const opt = R().extractOpt(rec.events, rec.result, rec.job);
      return {
        id: s.id, title: s.title || '', label: s.label || '', jobType: s.jobType || '', status: s.status,
        createdAt: s.createdAt, startedAt: s.startedAt, finishedAt: s.finishedAt, createdBy: s.createdBy || '', formula: s.formula || '', natoms: s.natoms || 0,
        summary: s.summary || null, job, result: slimResult(rec.result),
        optEnergies: opt ? opt.Eh : null,
        finalXyz: atoms && atoms.length <= 3000 ? R().toXYZ(atoms, s.title || '') : '',
        engine: rec.result && rec.result.engine ? rec.result.engine : null,
        savedAt: new Date().toISOString(),
      };
    }
    /** Projede saklanan kaydı sonuç paneli kaydına çevirir. */
    function recordToRec(p) {
      const evs = [];
      return {
        state: { id: p.id, title: p.title, label: p.label, jobType: p.jobType, status: p.status, createdAt: p.createdAt, startedAt: p.startedAt, finishedAt: p.finishedAt, createdBy: p.createdBy, formula: p.formula, natoms: p.natoms, summary: p.summary },
        job: p.job, result: p.result, events: evs, files: [], fromProject: true,
      };
    }

    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    /** Rapor için "Hesap özeti" bloğu (HTML). */
    function reportBlock(rec, { unit = 'kcal/mol' } = {}) {
      const s = rec.state || {};
      const sum = R().extractSummary(rec);
      const info = R().extractInfo(rec).filter(([k]) => !['Gönderildi', 'Kaynak'].includes(k));
      const eRows = sum.map((r) => {
        let val;
        if (r.kind === 'energy') {
          const eh = `${U().fmt(r.value, 8)} Eₕ`;
          val = ['total', 'H', 'G'].includes(r.key) ? eh : `${eh} (${U().fmt(U().fromEh(r.value, unit), 3)} ${unit})`;
        } else val = `${U().fmt(r.value, r.digits || 3)}${r.unit ? ` ${r.unit}` : ''}${r.detail ? ` <span class="rp-muted">(${esc(r.detail)})</span>` : ''}`;
        return `<tr><th>${esc(r.label)}</th><td>${r.kind === 'energy' ? esc(val) : val}</td></tr>`;
      });
      const iRows = info.map(([k, val]) => `<tr><th>${esc(k)}</th><td>${esc(val)}</td></tr>`);
      const eng = rec.result && rec.result.engine && rec.result.engine.pack ? `Hesap motoru paketi ${esc(rec.result.engine.pack.packVersion)}` : '';
      const appV = rec.job && rec.job.app ? `MolView ${esc(rec.job.app)}` : '';
      const notes = [];
      const st = R().lastStep(rec.result);
      if (st && st.energy && Number.isFinite(st.energy.hof_kcal)) notes.push('Yarı-ampirik (NDDO) toplam enerjiler yöntem içi karşılaştırma içindir; termokimyada oluşum ısısı kullanılır.');
      if (S().family((st && st.level && st.level.method) || '') === 'tb') notes.push('Sıkı bağlanma (GFN) enerjileri yalnızca aynı yöntemle hesaplanmış yapılar arasında karşılaştırılabilir.');
      const meta = [appV, eng, s.id ? `Hesap kimliği ${esc(s.id)}` : ''].filter(Boolean).join(' · ');
      return `<h2>${esc('Hesap özeti')}: ${esc(s.title || s.formula || '')}</h2>`
        + `<table class="rp-kv"><tbody>${iRows.join('')}${eRows.join('')}</tbody></table>`
        + (notes.length ? `<p class="rp-note">${notes.map(esc).join(' ')}</p>` : '')
        + (meta ? `<p class="rp-meta">${meta}</p>` : '')
        + '<p><br></p>';
    }
    async function addToReport(rec) {
      if (!M3D.Report || !M3D.Report.appendBlock) { toast('Rapor düzenleyicisi hazır değil.', 'error'); return; }
      const html = reportBlock(rec, { unit: results.unit ? results.unit() : 'kcal/mol' });
      const r = M3D.Report.appendBlock(html, { name: 'Hesap raporu' });
      if (r) toast(r.appended ? `Hesap özeti "${r.name}" raporuna eklendi.` : `"${r.name}" raporu oluşturuldu; Rapor ekranından açabilirsiniz.`, 'info');
    }
    /** Tam hesap raporu: yeni belge olarak oluşturulur ve Rapor ekranında açılır. */
    async function openFullReport(rec) {
      if (!M3D.Report || !M3D.Report.fromCalc) { toast('Rapor düzenleyicisi hazır değil.', 'error'); return null; }
      const unit = results.unit ? results.unit() : 'kcal/mol';
      const name = `${M3D.I18N ? M3D.I18N.t('Hesap raporu') : 'Hesap raporu'}: ${rec.state.title || rec.state.formula || rec.state.id}`;
      const r = await M3D.Report.fromCalc(name, (frame) => M3D.CalcReport.build(rec, { ...frame, unit }));
      if (r && ctx.openReport) ctx.openReport(r.id);
      return r;
    }
    /** Rapor düzenleyicisinin Ekle › Hesap özeti düğmesi: açık ya da son biten hesap. */
    async function doneRecord() {
      let rec = results.current();
      if ((!rec || rec.state.status !== 'done') && qm) {
        const done = [...rows.values()].filter((r) => r.status === 'done').sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt)));
        if (done[0]) rec = await qm.get(done[0].id).catch(() => null);
      }
      if (!rec || !rec.state || rec.state.status !== 'done') throw new Error(M3D.I18N ? M3D.I18N.t('Tamamlanmış bir hesap yok; önce Hesap ekranında bir hesap çalıştırın.') : 'Tamamlanmış bir hesap yok; önce Hesap ekranında bir hesap çalıştırın.');
      return rec;
    }

    const reportBlockForCurrent = async () => reportBlock(await doneRecord());
    const fullReport = async (frame) => M3D.CalcReport.build(await doneRecord(), { ...frame, unit: results.unit ? results.unit() : 'kcal/mol' });

    /** Rapor düzenleyicisinin Ekle › Termokimya / Titreşim / Spektrum düğmeleri: açık ya da son biten frekans hesabı. */
    async function reportFreqBlock(kind) {
      let rec = results.current();
      if (!rec || !rec.state || rec.state.status !== 'done' || !V().extractFreq(rec)) {
        rec = null;
        if (qm) {
          const done = [...rows.values()].filter((r) => r.status === 'done' && S().hasFreq(r.jobType)).sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt)));
          if (done[0]) rec = await qm.get(done[0].id).catch(() => null);
        }
      }
      const fd = rec && rec.state && rec.state.status === 'done' ? V().extractFreq(rec) : null;
      if (!fd) throw new Error('Frekans hesabı yapılmış tamamlanmış bir hesap yok; önce Hesap ekranında İyileştirme + frekans çalıştırın.');
      const cur = results.current();
      const st = cur && cur.state && cur.state.id === rec.state.id ? results.vibState() : null;
      const unit = results.unit ? results.unit() : 'kcal/mol';
      const hint = V().scaleHint(fd);
      const vs = (st && st.vib) || null;
      const scale = vs ? vs.scale : (fd.options.freq_scale && fd.options.freq_scale !== 1 ? fd.options.freq_scale : (hint && hint.freq) || 1);
      if (kind === 'thermo') {
        if (!fd.thermo) throw new Error('Bu hesapta termokimya yok.');
        const s = (st && st.thermo && st.thermo.settings) || V().defaultSettings(fd);
        const res = (st && st.thermoResult) || V().recompute(fd, s, null);
        return V().thermoBlock(rec, res.thermo, s, res.std1M || 0, unit);
      }
      if (kind === 'modes') return V().modesBlock(rec, scale);
      if (kind === 'spectrum') {
        const sk = vs ? vs.kind : fd.ir ? 'ir' : 'raman';
        const o = vs ? { ...vs, exp: null } : { kind: sk, scale, fwhm: 10, shape: 'lorentz', irMode: 'kmmol', ramanMode: 'activity', laserNm: 532 };
        o.T = (st && st.thermo && st.thermo.settings && st.thermo.settings.temperature) || 298.15;
        const png = V().spectrumPNG(fd, o);
        if (!png) throw new Error('Bu hesapta IR ya da Raman şiddeti yok.');
        return V().spectrumBlock(rec, png, sk);
      }
      throw new Error(`Bilinmeyen blok: ${kind}`);
    }

    /** Rapor › Ekle › Hesap: açık ya da son biten hesaptan orbital görüntüsü / yük tablosu. */
    async function reportElecBlock(kind) {
      const fits = (r) => {
        const ed = r && r.state && r.state.status === 'done' ? EL().extractElec(r) : null;
        return !!(ed && (kind === 'charges' ? ed.hasCharges : ed.hasOrbitals));
      };
      let rec = results.current();
      if (!fits(rec)) {
        rec = null;
        if (qm) {
          const done = [...rows.values()].filter((r) => r.status === 'done').sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt))).slice(0, 12);
          for (const d of done) {
            const r = await qm.get(d.id).catch(() => null);
            if (fits(r)) { rec = r; break; }
          }
        }
      }
      if (!rec) throw new Error(kind === 'charges' ? 'Atom yükleri olan tamamlanmış bir hesap yok.' : 'Orbital enerjileri olan tamamlanmış bir hesap yok.');
      if (kind === 'charges') return EL().chargesBlock(rec);
      if (kind !== 'orbital') throw new Error(`Bilinmeyen blok: ${kind}`);
      // Hesap ekranında bu hesabın bir orbital yüzeyi gösteriliyorsa görüntüsüyle; yoksa yalnız HOMO enerjisiyle
      const cur = results.current();
      const es = cur && cur.state && cur.state.id === rec.state.id ? results.elecState() : null;
      const shown = es ? [...es.surf.shown.values()].filter((x) => x.visible && x.kind === 'orbital' && EL().indexOfItem(EL().extractElec(rec).sets, x.item)) : [];
      const pick = shown.find((x) => x.item === (es && es.selected)) || shown[0];
      if (!pick) return EL().orbitalBlock(rec, { item: (es && es.selected) || 'homo' });
      if (vib.active) vib.stop();
      scene.apply();
      return EL().orbitalBlock(rec, { item: pick.item, iso: pick.iso, pngDataUrl: scene.pngURI() });
    }

    /* ---------- Gönderme ---------- */
    /** Kurulumdan harici program girdisi (.gjf): yöntem, iş türü, molekül, kaynaklar. */
    function extInput() {
      if (!mol || !M3D.Gjf) return { text: '', notes: [], unsupported: [{ key: '', msg: 'Molekül yok' }] };
      return M3D.Gjf.write({
        model, atoms: mol.atoms, title: mol.title || S().formula(mol.atoms.map((a) => a[0])), charge: mol.charge, mult: mol.mult,
        chk: 'girdi.chk', nproc: resources.threads, memMB: resources.memMB,
      });
    }
    async function submit({ force = false } = {}) {
      const val = check();
      if (!qm) { toast('Hesap masaüstü uygulamasında çalışır.', 'error'); return null; }
      const ext = useExt && extAvailable;
      if (!engineReady && !ext) { toast(engineJob ? 'Hesap motorları hazırlanıyor; kurulum bitince hesabı başlatabilirsiniz.' : 'Önce Ayarlar › Hesap motorları\'ndan motor paketini kurun.', 'error'); return null; }
      if (val.errors.length) { toast(val.errors[0].msg, 'error'); return null; }
      const spec = S().buildSpec(model, mol, { force });
      if (ext) {
        const xi = extInput();
        if (xi.unsupported.length) { toast(`Harici girdiye yazılamıyor: ${xi.unsupported[0].msg}`, 'error'); return null; }
        spec.external = { input: xi.text };
      }
      runBtn.disabled = true;
      try {
        if (model.jobType === 'conformers' && model.cfChem !== false && !ext) {
          const seeds = await CF().chemSeeds(mol);
          if (seeds.length) spec.steps[0].options.seeds = seeds;
        }
        const r = await qm.submit(spec);
        if (r && r.error) { toast(r.error, 'error'); return null; }
        if (r && r.duplicate) {
          const st = (R().STATUS[r.status] || {}).label || r.status;
          pendingDup = h('div', { class: 'calc-msg info' },
            h('span', { text: `Aynı molekül ve ayarla bir hesap zaten var (${st}).` }),
            h('button', { type: 'button', class: 'btn ghost small', text: 'Onu aç', onclick: () => { pendingDup = null; check(); open(r.duplicate); } }),
            h('button', { type: 'button', class: 'btn ghost small', text: 'Yine de başlat', onclick: () => { pendingDup = null; submit({ force: true }); } }));
          check();
          return { duplicate: r.duplicate };
        }
        pendingDup = null;
        await refreshList();
        await open(r.id);
        return { id: r.id };
      } finally {
        check();
      }
    }

    /* ---------- İşler şeridi ---------- */
    const strip = els.jobs;
    const stripHead = h('div', { class: 'calc-jobs-head' });
    const stripList = h('div', { class: 'calc-jobs-list', role: 'list', 'aria-label': 'Hesap işleri' });
    if (strip) { strip.textContent = ''; strip.append(stripHead, stripList); }
    let confirmDel = null;
    let projectRecs = [];
    let tick = null;
    let stripQueued = false;

    function elapsed(r) {
      const t0 = Date.parse(r.startedAt || '');
      if (!Number.isFinite(t0)) return '';
      const t1 = r.finishedAt ? Date.parse(r.finishedAt) : Date.now();
      return U().clock((t1 - t0) / 1000);
    }
    function scheduleStrip() {
      if (stripQueued) return;
      stripQueued = true;
      raf(() => { stripQueued = false; renderStrip(); });
    }
    function renderStrip() {
      if (!strip) return;
      const all = [...rows.values()].sort((a, b) => {
        const aa = ACTIVE.has(a.status) ? 0 : 1;
        const bb = ACTIVE.has(b.status) ? 0 : 1;
        if (aa !== bb) return aa - bb;
        if (a.status === 'queued' && b.status === 'queued') return (a.queuePos ?? 0) - (b.queuePos ?? 0);
        return String(b.createdAt).localeCompare(String(a.createdAt));
      });
      const known = new Set(all.map((r) => r.id));
      const extra = projectRecs.filter((p) => !known.has(p.id)).map((p) => ({ ...recordToRec(p).state, fromProject: true }));
      const list = all.slice(0, STRIP_MAX).concat(extra);
      const running = all.filter((r) => ACTIVE.has(r.status) && r.status !== 'queued').length;
      const queued = all.filter((r) => r.status === 'queued').length;
      stripHead.textContent = '';
      stripHead.append(h('h3', { class: 'calc-h', text: 'İşler' }),
        h('span', { class: 'muted', text: all.length ? `${all.length} hesap${running ? ` · ${running} sürüyor` : ''}${queued ? ` · ${queued} sırada` : ''}` : '' }));
      if (list.some((r) => r.status === 'done')) stripHead.append(h('button', { type: 'button', class: 'btn ghost small', id: 'calc-table', text: 'Sonuç tablosu…', title: 'Bitmiş hesapların enerji, termokimya, dipol ve orbital değerlerini tek tabloda karşılaştır', onclick: () => openTable() }));
      if (list.some((r) => r.status === 'done')) stripHead.append(h('button', { type: 'button', class: 'btn ghost small', id: 'calc-kinetics', text: 'Kinetik…', title: 'Bitmiş frekans hesaplarından hız sabiti (geçiş durumu kuramı, tünelleme), k(T) eğrisi ve kinetik model çözümü', onclick: () => openKinetics() }));
      stripHead.append(h('button', { type: 'button', class: 'btn ghost small', id: 'calc-study', text: 'Yakınsama çalışması…', title: 'Temel seti, ızgarayı ya da k noktası ağını basamak basamak artırıp enerjinin ne zaman oturduğunu bulur', onclick: () => openStudy() }));
      stripHead.append(h('button', { type: 'button', class: 'btn ghost small', id: 'calc-import', text: 'İçe aktar…', title: 'Harici hesap çıktısı, orbital, hacim verisi ya da girdi dosyası', onclick: () => importFile() }));
      stripHead.append(h('button', { type: 'button', class: 'btn ghost small', id: 'calc-convert', text: 'Dönüştür…', title: 'Geometri dosyasını başka bir biçime çevir (xyz, Z-matris, mol, sdf, pdb, harici program girdisi)', onclick: () => showConvert() }));
      if (ctx.window && ctx.window.available() && !ctx.window.isOpen()) stripHead.append(h('button', { type: 'button', class: 'btn ghost small', id: 'calc-undock', text: 'Ayrı pencerede aç', title: 'Hesap ekranını kendi penceresinde kullan', onclick: () => ctx.setDocked && ctx.setDocked(false) }));
      if (all.length > STRIP_MAX && ctx.openWorkspace) stripHead.append(h('button', { type: 'button', class: 'btn ghost small', text: 'Tümü (Çalışma Alanı)', onclick: () => ctx.openWorkspace('calcs') }));
      stripList.textContent = '';
      if (ctx.onJobs) ctx.onJobs({ running, queued });
      if (!list.length) {
        stripList.append(h('p', { class: 'muted calc-jobs-empty', text: qm ? 'Henüz hesap yok. Kurulumu yapıp Başlat\'a basın.' : 'Hesaplar masaüstü uygulamasında listelenir.' }));
        return;
      }
      for (const r of list) stripList.append(stripRow(r));
      const anyRunning = all.some((r) => r.status === 'running' || r.status === 'preparing');
      if (anyRunning && !tick) tick = setInterval(() => renderStrip(), 1000);
      if (!anyRunning && tick) { clearInterval(tick); tick = null; }
    }
    function stripRow(r) {
      const st = r.fromProject ? { label: 'Projede', cls: 'muted' } : (R().STATUS[r.status] || { label: r.status, cls: 'muted' });
      const row = h('div', { class: `calc-job${r.id === currentId ? ' on' : ''}`, role: 'listitem', 'data-id': r.id, 'data-status': r.status });
      const openIt = () => {
        if (r.fromProject) { const p = projectRecs.find((x) => x.id === r.id); if (p) openRecord(recordToRec(p)); } else open(r.id);
      };
      const main = h('button', { type: 'button', class: 'calc-job-main', title: 'Sonucu aç', onclick: openIt },
        h('span', { class: `calc-badge ${st.cls}`, text: st.label }),
        h('b', { class: 'calc-job-title', text: r.title || r.formula || r.id }),
        r.imported ? h('span', { class: 'calc-badge info calc-imp-badge', text: 'İçe aktarıldı', title: r.source ? `Kaynak dosya: ${r.source}` : null }) : null,
        r.external ? h('span', { class: 'calc-badge info calc-imp-badge', text: 'Harici program' }) : null,
        h('span', { class: 'calc-job-label muted', text: [r.label, R().jobLabel(r.jobType)].filter(Boolean).join(' · ') }));
      row.append(main);
      const info = h('span', { class: 'calc-job-info muted' });
      if (r.status === 'running' || r.status === 'preparing') info.textContent = [elapsed(r), R().liveText(r.live)].filter(Boolean).join(' · ');
      else if (r.status === 'queued') info.textContent = r.queuePos > 0 ? `${r.queuePos + 1}. sırada` : 'sırada';
      else if (r.status === 'error' && r.error) info.textContent = r.error.code || '';
      else info.textContent = elapsed(r);
      row.append(info);
      const acts = h('span', { class: 'calc-job-acts' });
      if (!r.fromProject && qm) {
        if (ACTIVE.has(r.status)) acts.append(h('button', { type: 'button', class: 'btn ghost small', text: 'İptal', title: 'Hesabı durdur', onclick: () => action('cancel', { state: r }) }));
        if (r.status === 'queued') {
          acts.append(h('button', { type: 'button', class: 'btn ghost small', text: '↑', title: 'Sırada öne al', 'aria-label': 'Sırada öne al', onclick: () => qm.move(r.id, -1).then(refreshList) }),
            h('button', { type: 'button', class: 'btn ghost small', text: '↓', title: 'Sırada geriye al', 'aria-label': 'Sırada geriye al', onclick: () => qm.move(r.id, 1).then(refreshList) }));
        }
        if (!ACTIVE.has(r.status)) {
          if (confirmDel === r.id) {
            acts.append(h('span', { class: 'calc-confirm-text', text: 'Hesap klasörü silinsin mi?' }),
              h('button', { type: 'button', class: 'btn danger small', text: 'Sil', onclick: () => removeJob(r.id) }),
              h('button', { type: 'button', class: 'btn ghost small', text: 'Vazgeç', onclick: () => { confirmDel = null; renderStrip(); } }));
          } else {
            acts.append(h('button', { type: 'button', class: 'btn ghost small', text: 'Sil', title: 'Hesabı ve dosyalarını sil', onclick: () => { confirmDel = r.id; renderStrip(); } }));
          }
        }
      }
      row.append(acts);
      return row;
    }
    async function removeJob(id) {
      confirmDel = null;
      const r = await qm.remove(id);
      if (r && r.error) { toast(r.error, 'error'); renderStrip(); return; }
      rows.delete(id);
      if (currentId === id) { currentId = null; results.clear(); showSetupMolecule(); }
      renderStrip();
    }

    async function refreshList() {
      if (!qm) { renderStrip(); return []; }
      const list = await qm.list().catch(() => []);
      if (Array.isArray(list)) { rows = new Map(list.map((r) => [r.id, r])); }
      renderStrip();
      return list;
    }
    async function refreshStatus() {
      if (!qm) { engineReady = false; check(); return; }
      try {
        const s = await qm.status();
        engineReady = !!(s && s.ready);
        extAvailable = !!(s && s.external);
      } catch { engineReady = false; extAvailable = false; }
      if (!engineReady && desktop.engines && desktop.engines.status) {
        try { const es = await desktop.engines.status(); engineJob = es && es.job ? { phase: es.job.phase } : null; } catch { /* yoksay */ }
      }
      extRow.hidden = !extAvailable;
      if (desktop.engines && desktop.engines.status) {
        try {
          const es = await desktop.engines.status();
          if (es && es.resources) resources = es.resources;
          // Öğrenmeli kuvvet alanı modeli ayarlarda seçilidir; yolu arayüze gelmez, yalnız seçili mi bilgisi
          S().setMlModel(es && es.mlModel);
        } catch { /* yoksay */ }
      }
      check();
    }

    function recordTiming(rec) {
      try {
        const s = rec.state || {};
        if (s.status !== 'done' || !rec.job || !rec.job.setup) return;
        const atoms = rec.job.molecule && rec.job.molecule.atoms;
        if (!atoms || atoms.length > 400) return;
        const secs = rec.result && Number.isFinite(rec.result.timing_s) ? rec.result.timing_s : (Date.parse(s.finishedAt) - Date.parse(s.startedAt)) / 1000;
        if (!(secs > 0)) return;
        const list = LS.get(LS_TIMES, []);
        const arr = Array.isArray(list) ? list.filter((x) => x && x.id !== s.id) : [];
        const m2 = S().applyTemplate({ ...S().defaultModel(), charge: rec.job.molecule.charge || 0, mult: rec.job.molecule.mult || 1 }, { setup: setupOfJob(rec.job, s) });
        const threads = (rec.job.resources && rec.job.resources.threads) || resources.threads;
        const special = ['pbc', 'oniom'].includes(S().timeFamily(m2));
        const est = special ? S().estimate(m2, { atoms }, { threads }) : null;
        if (special && !est) return;
        arr.push({ ...(est ? { est: est.seconds } : {}), v: TIMES_V, id: s.id, setup: rec.job.setup, els: atoms.map((a) => a[0]), charge: rec.job.molecule.charge || 0, mult: rec.job.molecule.mult || 1, seconds: secs, threads });
        LS.set(LS_TIMES, arr.slice(-60));
      } catch { /* yoksay */ }
    }

    /* ---------- Canlı olaylar ---------- */
    if (qm && qm.onProgress) {
      qm.onProgress((m) => {
        if (!m) return;
        if (m.kind === 'event') {
          if (m.id !== currentId) return;
          results.event(m.id, m.ev);
          if (m.ev && m.ev.ev === 'opt' && Array.isArray(m.ev.xyz)) {
            const rec = results.current();
            const els0 = rec && rec.job && rec.job.molecule ? rec.job.molecule.atoms.map((a) => a[0]) : null;
            const atoms = parseXyzEvent(m.ev.xyz, els0);
            if (atoms) {
              const atEnd = liveFollow || fi === frames.length - 1;
              frames.push({ atoms, label: `Döngü ${m.ev.cycle}${Number.isFinite(m.ev.E) ? ` · E = ${U().fmt(m.ev.E, 6)} Eₕ` : ''}` });
              if (atEnd && !playing) { fi = frames.length - 1; draw(atoms); }
              syncPlayer();
            }
          }
        } else if (m.kind === 'aux') {
          if (m.id === currentId && results.auxEvent) results.auxEvent(m.id, m.ev);
        } else if (m.kind === 'update' && m.row) {
          const prev = rows.get(m.row.id);
          rows.set(m.row.id, { ...(prev || {}), ...m.row });
          if (m.row.id === currentId) {
            results.state(m.row);
            if (FINISHED.has(m.row.status) && (!prev || !FINISHED.has(prev.status))) {
              open(m.row.id, { quiet: true }).then((rec) => { if (rec) recordTiming(rec); });
            }
          } else if (m.row.status === 'done' && prev && !FINISHED.has(prev.status)) {
            qm.get(m.row.id).then((rec) => rec && !rec.error && recordTiming(rec)).catch(() => {});
          }
          if (!(M3D.calcBatch && M3D.calcBatch.owns(m.row.id)) && prev && !FINISHED.has(prev.status) && FINISHED.has(m.row.status) && els.pane && els.pane.closest('.stage') && (els.pane.closest('.stage').dataset.view !== 'calc' || (ctx.windowHidden && ctx.windowHidden()))) {
            const st = (R().STATUS[m.row.status] || {}).label || m.row.status;
            toast(`Hesap: ${m.row.title || m.row.formula} — ${st}`, m.row.status === 'done' ? 'info' : m.row.status === 'error' ? 'error' : 'info');
          }
          scheduleStrip();
        } else if (m.kind === 'removed') {
          rows.delete(m.id);
          if (m.id === currentId) { currentId = null; results.clear(); showSetupMolecule(); }
          scheduleStrip();
        }
      });
    }
    function parseXyzEvent(xyz, els0) {
      if (!Array.isArray(xyz) || !xyz.length) return null;
      if (Array.isArray(xyz[0]) && typeof xyz[0][0] === 'string') return xyz.map((a) => [a[0], +a[1], +a[2], +a[3]]);
      if (!els0 || els0.length !== xyz.length) return null;
      return xyz.map((p, i) => [els0[i], +p[0], +p[1], +p[2]]);
    }
    if (desktop && desktop.engines && desktop.engines.onProgress) {
      desktop.engines.onProgress((p) => {
        if (!p) return;
        if (p.phase === 'end' || p.state === 'ready' || p.state === 'none' || p.phase === 'done') { engineJob = null; refreshStatus(); return; }
        const was = engineJob;
        engineJob = { phase: p.phase, done: p.done, total: p.total };
        if (!was || was.phase !== p.phase) renderNotice();
      });
    }

    /* ---------- Klavye ---------- */
    if (els.pane) {
      els.pane.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submit(); return; }
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f' && results.find()) { e.preventDefault(); return; }
        const t = e.target;
        const typing = t && (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(t.tagName));
        if (typing && !(t.closest && t.closest('.calc-player') && t.tagName === 'BUTTON')) return;
        if (t && t.closest && !t.closest('.calc-center')) return;
        if (vib.active && e.key === ' ') { e.preventDefault(); vib.stop(); return; }
        if (e.key === ' ') { e.preventDefault(); togglePlay(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); stopPlay(); go(fi - 1); } else if (e.key === 'ArrowRight') { e.preventDefault(); stopPlay(); go(fi + 1); } else if (e.key === 'Home') { e.preventDefault(); go(0); } else if (e.key === 'End') { e.preventDefault(); go(frames.length - 1); }
      });
    }

    /* ---------- Girdiyi gör ---------- */
    function showInput() {
      const val = check();
      const dlg = h('dialog', { class: 'calc-input-dlg', 'aria-label': 'Hesap girdisi' });
      const close = () => { dlg.close(); dlg.remove(); };
      const head = h('div', { class: 'calc-dlg-head' }, h('h3', { text: 'Hesap girdisi' }), h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close }));
      const tabsEl = h('div', { class: 'calc-tabs', role: 'tablist' });
      const body = h('div', { class: 'calc-dlg-body' });
      const lines = inputSummary(val);
      const spec = mol ? S().buildSpec(model, mol) : null;
      const json = spec ? JSON.stringify({ title: spec.title, molecule: spec.molecule, steps: spec.steps }, null, 2) : '';
      const xi = mol ? extInput() : null;
      const gjfName = `${String((mol && mol.title) || 'girdi').replace(/[\\/:*?"<>|\r\n\t]+/g, '-').replace(/\s+/g, '_').slice(0, 80) || 'girdi'}.gjf`;
      const views = {
        summary: () => h('table', { class: 'calc-table' }, h('tbody', {}, lines.map(([k, val2]) => h('tr', {}, h('th', { text: k }), h('td', { text: val2 }))))),
        gjf: () => {
          if (!xi) return h('p', { class: 'muted', text: 'Molekül yok.' });
          const pv = previewPane();
          const notes = [...xi.unsupported.map((u) => `Harici girdiye yazılamadı: ${u.msg}`), ...xi.notes];
          pv.show({ name: gjfName, ext: 'gjf', text: xi.text, filterName: 'Harici kuantum programı girdisi', notes }, { title: (mol && mol.title) || '', format: 'gjf' });
          return h('div', {}, h('p', { class: 'muted', text: 'Kurulumun harici kuantum programı için eşdeğer girdisi. Yöntem, iş türü, çözücü ve kaynaklar anahtar kelime satırına çevrilir.' }), pv.el);
        },
        json: () => h('div', {}, h('pre', { class: 'calc-log-text mono', tabindex: '0', text: json || 'Molekül yok.' }),
          h('button', { type: 'button', class: 'btn ghost small', text: 'Kopyala', onclick: async (e) => {
            try { await paneWin().navigator.clipboard.writeText(json); e.target.textContent = 'Kopyalandı'; } catch { toast('Kopyalanamadı.', 'error'); }
          } })),
      };
      let cur = 'summary';
      const renderD = () => {
        tabsEl.textContent = '';
        for (const [k, l] of [['summary', 'İş özeti'], ['json', 'İş tanımı'], ['gjf', 'Harici program girdisi']]) {
          tabsEl.append(h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === cur), class: k === cur ? 'on' : '', text: l, onclick: () => { cur = k; renderD(); } }));
        }
        body.textContent = '';
        body.append(views[cur]());
      };
      renderD();
      dlg.append(head, tabsEl, body);
      dlg.addEventListener('close', () => dlg.remove());
      (els.pane || doc.body).append(dlg);
      dlg.showModal();
    }
    /* ---------- Harici dosyaları içe aktarma ---------- */
    const IMP = () => M3D.QmImport;
    const EL_SYM = (a) => String(a[0]);
    function importedToast(kindLabel, notes) {
      const extra = Array.isArray(notes) && notes.length ? ` ${notes[0]}` : '';
      toast(`${kindLabel || 'Dosya'} içe aktarıldı.${extra}`, 'info');
    }
    /**
     * Harici hesap çıktısını ya da hacim/orbital dosyasını içe aktarır; girdi dosyası (.gjf/.com) kuruluma yüklenir.
     * file verilmezse masaüstünde dosya penceresi, tarayıcıda dosya seçici açılır.
     */
    async function importFile(file) {
      if (!file && qm && qm.importFile) {
        const r = await qm.importFile().catch((e) => ({ error: String((e && e.message) || e) }));
        if (!r || r.canceled) return null;
        if (r.error) { toast(`İçe aktarılamadı: ${r.error}`, 'error'); return null; }
        if (r.kind === 'gjf') return loadGjf(r.name, r.text);
        await refreshList();
        await open(r.id);
        importedToast(r.label, r.notes);
        return r;
      }
      if (!file) { pickFile(); return null; }
      return importText(file.name, file.text);
    }
    function pickFile() {
      const inp = h('input', { type: 'file', accept: IMP().EXTENSIONS.map((e) => `.${e}`).join(','), hidden: true });
      inp.addEventListener('change', async () => {
        const f = inp.files && inp.files[0];
        inp.remove();
        if (!f) return;
        if (f.size > 512 * 1024 * 1024) { toast('Dosya çok büyük (en çok 512 MB).', 'error'); return; }
        try { await importText(f.name, await f.text()); } catch (e) { toast(`İçe aktarılamadı: ${(e && e.message) || e}`, 'error'); }
      });
      (els.pane || doc.body).append(inp);
      inp.click();
    }
    async function importText(name, text) {
      const d = IMP().detect(name, text);
      if (!d) { toast('Dosya biçimi tanınmadı.', 'error'); return null; }
      if (d.kind === 'gjf') return loadGjf(name, text);
      let r;
      try { r = IMP().toRecord(name, text, { kind: d.kind }); } catch (e) { toast(`İçe aktarılamadı: ${(e && e.message) || e}`, 'error'); return null; }
      if (qm && qm.importRecord) {
        const out = await qm.importRecord({ ...r, source: name }).catch((e) => ({ error: String((e && e.message) || e) }));
        if (!out || out.error) { toast(`İçe aktarılamadı: ${(out && out.error) || ''}`, 'error'); return null; }
        await refreshList();
        await open(out.id);
        importedToast(r.label, r.notes);
        return { ...out, kind: r.kind, label: r.label, notes: r.notes };
      }
      // Tarayıcı önizlemesi: kayıt yalnız bu oturumda, bellekte tutulur
      const id = `m-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();
      const atoms = r.job.molecule.atoms;
      const ok = r.result.ok !== false;
      const last = r.result.steps[r.result.steps.length - 1] || {};
      const e = (last.energy && last.energy.total_Eh) ?? null;
      const state = {
        id, status: ok ? 'done' : 'error', title: r.job.title || name, label: last.method_label || r.label || '',
        jobType: r.result.steps.map((s) => s && s.type).filter(Boolean).join('+') || 'sp',
        createdAt: now, finishedAt: now, natoms: atoms.length, formula: S().formula(atoms.map(EL_SYM)),
        imported: r.kind, source: name, summary: { energy: typeof e === 'number' ? e : null, label: last.method_label || '', steps: r.result.steps.length },
        error: ok ? null : (r.result.error || { code: 'E_EXTERNAL', msg: 'Harici hesap hatayla sonlanmış' }),
      };
      const files = new Map(Object.entries(r.files || {}));
      files.set('log.txt', [`İçe aktarıldı: ${name} · ${now}`, ...(r.notes || []).map((n) => `· ${n}`)].join('\n') + '\n');
      const rec = {
        state, job: { ...r.job, id, imported: { kind: r.kind, source: name, at: now } }, result: { ...r.result, imported: { ...(r.result.imported || {}), kind: r.kind, source: name } },
        events: r.events || [], files: [...files.keys()],
      };
      memRecs.set(id, { rec, files });
      openRecord(rec);
      importedToast(r.label, r.notes);
      return { id, kind: r.kind, label: r.label, notes: r.notes };
    }

    /** Girdi dosyası (.gjf/.com): yöntem, iş türü, yük/çokluk ve molekül kuruluma alınır; desteklenmeyenler raporlanır. */
    function loadGjf(name, text) {
      let p;
      try { p = M3D.Gjf.parse(text); } catch (e) { toast(`Girdi dosyası okunamadı: ${(e && e.message) || e}`, 'error'); return null; }
      const sum = M3D.Gjf.summarize(p);
      const j = p.jobs[0];
      model = S().applyTemplate(model, { setup: { ...sum.patch } });
      const title = j.title && !/^(title card required|no ?title|untitled|title)$/i.test(j.title.trim()) ? j.title.trim().slice(0, 120) : String(name || '').replace(/\.[^.]+$/, '');
      const hasAtoms = Array.isArray(j.atoms) && j.atoms.length > 0;
      if (hasAtoms) setMolecule({ atoms: j.atoms }, { charge: j.charge || 0, mult: j.mult || 1, title });
      else if (mol) { mol.charge = j.charge ?? mol.charge; mol.mult = j.mult ?? mol.mult; model.charge = mol.charge; model.mult = mol.mult; renderMol(); }
      Object.assign(model, sum.structure || {}); // kısıtlar, ürün, parçalar, nokta yükler: molekülden sonra
      changed();
      if (hasAtoms) { currentId = null; results.clear(); showSetupMolecule(); renderStrip(); }
      const notes = [...sum.notes];
      if (!hasAtoms) notes.unshift('Dosyada molekül yok (geometri başka bir dosyadan okunuyor); kurulumdaki molekül korundu.');
      if (sum.jobs > 1) notes.unshift(`Dosyada ${sum.jobs} ardışık iş var; kuruluma ilki alındı.`);
      showGjfReport(name, sum, notes);
      return { kind: 'gjf', name, natoms: hasAtoms ? j.atoms.length : 0, unsupported: sum.unsupported.length, notes: notes.length };
    }
    function showGjfReport(name, sum, notes) {
      const dlg = h('dialog', { class: 'calc-input-dlg calc-gjf-dlg', 'aria-label': 'Girdi dosyası yüklendi' });
      const close = () => { dlg.close(); dlg.remove(); };
      const head = h('div', { class: 'calc-dlg-head' }, h('h3', { text: 'Girdi dosyası kuruluma yüklendi' }), h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close }));
      const body = h('div', { class: 'calc-dlg-body' });
      const rowsT = [
        ['Dosya', String(name || '')],
        ['Anahtar kelimeler', sum.route || '—'],
        ['Başlık', sum.title || '—'],
        ['Yük / çokluk', `${sum.charge ?? 0} / ${sum.mult ?? 1}`],
        ['Atom', String(sum.natoms || 0) + (sum.zmatrix ? ' (Z-matris)' : '')],
      ];
      body.append(h('table', { class: 'calc-table' }, h('tbody', {}, rowsT.map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { class: k === 'Anahtar kelimeler' ? 'mono' : null, text: v }))))));
      if (sum.unsupported.length) {
        body.append(h('h4', { text: 'Kuruluma alınamayanlar' }),
          h('ul', { class: 'calc-gjf-list bad' }, sum.unsupported.map((u) => h('li', {}, h('b', { class: 'mono', text: u.key }), ` — ${u.msg}`))));
      } else body.append(h('p', { class: 'calc-msg good', text: 'Bütün anahtar kelimeler kuruluma alındı.' }));
      if (notes.length) body.append(h('h4', { text: 'Notlar' }), h('ul', { class: 'calc-gjf-list' }, notes.map((n) => h('li', { text: n }))));
      body.append(h('p', { class: 'muted', text: 'Kurulumu gözden geçirip Başlat\'a basın.' }));
      dlg.append(head, body);
      dlg.addEventListener('close', () => dlg.remove());
      (els.pane || doc.body).append(dlg);
      dlg.showModal();
    }

    /* ---------- Dışa aktarma ve biçim dönüştürme ---------- */
    const EXP = () => M3D.QmExport;
    const CONV = () => M3D.QmConvert;
    // textarea çeviri dışında (i18n SKIP): yer tutucu elle çevrilir
  const tx = (v) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(v) : v);
  const fmtSize = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${U().fmt(n / 1048576, 1)} MB`);
    /** Hesabın kurulumu (harici girdi için); yöntem kurulum modeline çevrilemiyorsa null. */
    function modelOfRec(rec) {
      const job = (rec && rec.job) || {};
      const setup = setupOfJob(job, rec && rec.state);
      if (!setup || !setup.method) return null;
      const m = S().applyTemplate(S().defaultModel(), { setup });
      m.charge = job.molecule ? job.molecule.charge || 0 : 0;
      m.mult = job.molecule ? job.molecule.mult || 1 : 1;
      return m;
    }
    /** Metni kullanıcının seçtiği dosyaya yazar; vazgeçilirse null. */
    async function saveText(out, meta) {
      if (qm && qm.exportText) {
        const r = await qm.exportText(out.name, out.text, [{ name: out.filterName || 'Metin', extensions: [out.ext] }], meta || null);
        if (r && r.error) throw new Error(r.error);
        return r && !r.canceled ? r : null;
      }
      if (ctx.saveOutput) { await ctx.saveOutput({ name: out.name, text: out.text, filterName: out.filterName || 'Metin', ext: out.ext }); return { ok: true }; }
      throw new Error('Bu ortamda dosya kaydedilemiyor');
    }
    /** Önizleme, notlar, Kopyala ve Kaydet düğmeli ortak pencere gövdesi. */
    function previewPane(onSaved) {
      const info = h('p', { class: 'muted calc-exp-info', 'aria-live': 'polite' });
      const notesEl = h('ul', { class: 'calc-gjf-list' });
      const pre = h('pre', { class: 'calc-log-text mono calc-exp-pre', tabindex: '0', 'aria-label': 'Önizleme' });
      let cur = null;
      const copyBtn = h('button', { type: 'button', class: 'btn ghost small', text: 'Kopyala', disabled: true, onclick: async () => {
        if (!cur) return;
        try { await paneWin().navigator.clipboard.writeText(cur.out.text); copyBtn.textContent = 'Kopyalandı'; } catch { toast('Kopyalanamadı.', 'error'); }
      } });
      const saveBtn = h('button', { type: 'button', class: 'btn primary small', text: 'Kaydet…', disabled: true, onclick: async () => {
        if (!cur) return;
        try {
          const r = await saveText(cur.out, cur.meta);
          if (r) { toast(`${cur.out.name} kaydedildi.`, 'info'); if (onSaved) onSaved(cur.out); }
        } catch (e) { toast(`Kaydedilemedi: ${(e && e.message) || e}`, 'error'); }
      } });
      const actions = h('div', { class: 'calc-actions' }, copyBtn, saveBtn);
      return {
        el: h('div', { class: 'calc-exp-preview' }, info, notesEl, pre, actions),
        busy() { cur = null; info.textContent = 'Hazırlanıyor…'; notesEl.textContent = ''; pre.textContent = ''; copyBtn.disabled = saveBtn.disabled = true; copyBtn.textContent = 'Kopyala'; },
        show(out, meta) {
          cur = { out, meta };
          info.textContent = `${out.name} · ${fmtSize(out.text.length)}`;
          notesEl.textContent = '';
          for (const n of out.notes || []) notesEl.append(h('li', { text: n }));
          pre.textContent = out.text.length > 8000 ? `${out.text.slice(0, 8000)}\n…` : out.text;
          copyBtn.disabled = saveBtn.disabled = false;
        },
        fail(msg) { cur = null; info.textContent = ''; pre.textContent = ''; notesEl.textContent = ''; notesEl.append(h('li', { class: 'bad', text: msg })); copyBtn.disabled = saveBtn.disabled = true; },
      };
    }
    function modalShell(cls, title, extraHead) {
      const dlg = h('dialog', { class: `calc-input-dlg ${cls}`, 'aria-label': title });
      const close = () => { dlg.close(); dlg.remove(); };
      const head = h('div', { class: 'calc-dlg-head' }, h('h3', { text: title }), h('div', { class: 'calc-dlg-tools' }, extraHead || null, h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close })));
      const body = h('div', { class: 'calc-dlg-body' });
      dlg.append(head, body);
      dlg.addEventListener('close', () => dlg.remove());
      return { dlg, body, close, open() { (els.pane || doc.body).append(dlg); dlg.showModal(); } };
    }

    const EXPORT_GROUP = { input: 'Harici program', geom: 'Geometri', wfn: 'Dalga fonksiyonu', cube: 'Hacim verisi' };
    /** Hesap kaydını başka biçimlere dışa aktarma penceresi. */
    async function showExport(rec, preset) {
      if (!rec || !rec.state || !EXP()) return null;
      const id = rec.state.id;
      const frames = framesFromRec(rec);
      const list = EXP().options(rec, { frames });
      if (!list.length) { toast('Bu hesapta dışa aktarılacak veri yok.', 'error'); return null; }
      const io = {
        readText: (n) => readText(id, n, 512 * 1024 * 1024),
        readBinary: qm && !memRecs.has(id) ? async (n) => {
          const t = await qm.readFile(id, n, { encoding: 'base64', maxBytes: 400 * 1024 * 1024 });
          if (t && typeof t === 'object' && t.error) throw new Error(t.error);
          return t;
        } : null,
        model: modelOfRec(rec), frames, zmatrix: false,
      };
      const m = modalShell('calc-exp-dlg', 'Dışa aktar');
      const sel = h('select', { id: 'calc-exp-fmt', 'aria-label': 'Biçim', onchange: () => run() });
      for (const g of Object.keys(EXPORT_GROUP)) {
        const items = list.filter((o) => o.group === g);
        if (items.length) sel.append(h('optgroup', { label: EXPORT_GROUP[g] }, items.map((o) => opt(o.key, o.label))));
      }
      const pick = preset && list.find((o) => o.key === preset || o.ext === preset || (preset === 'cube' && o.group === 'cube'));
      sel.value = pick ? pick.key : list[0].key;
      const zm = h('input', { type: 'checkbox', id: 'calc-exp-zmat', onchange: () => { io.zmatrix = zm.checked; run(); } });
      const zRow = h('label', { class: 'calc-check' }, zm, ' Z-matris olarak yaz');
      const pv = previewPane();
      m.body.append(h('div', { class: 'calc-exp-row' }, h('label', { for: 'calc-exp-fmt', text: 'Biçim' }), sel, zRow), pv.el);
      let seq = 0;
      async function run() {
        const key = sel.value;
        zRow.hidden = key !== 'gjf';
        const my = ++seq;
        pv.busy();
        try {
          const out = await EXP().build(rec, key, io);
          if (my === seq) pv.show(out, { id, title: rec.state.title || rec.state.formula || '', format: key.split(':')[0] });
        } catch (e) {
          if (my === seq) pv.fail(`Hazırlanamadı: ${(e && e.message) || e}`);
        }
      }
      m.open();
      await run();
      return { formats: list.map((o) => o.key), selected: sel.value };
    }
    /** Mol aracı: dışa aktarma penceresini istenen biçimle açar. */
    async function exportCurrent(fmt) {
      const rec = results.current();
      if (!rec || !rec.state) return { error: 'Açık hesap yok; önce Hesap ekranında bir hesap açın.' };
      const r = await showExport(rec, fmt);
      return r ? { opened: true, ...r } : { error: 'Bu hesapta dışa aktarılacak veri yok.' };
    }

    /** Biçim dönüştürücü: bir dosyanın geometrisini başka biçimde yazar; isteğe bağlı kuruluma alır. */
    function showConvert() {
      if (!CONV()) return;
      const m = modalShell('calc-conv-dlg', 'Biçim dönüştürücü');
      const src = { name: '', text: '' };
      let read = null;
      const fileInp = h('input', { type: 'file', id: 'calc-conv-file', accept: '.xyz,.zmat,.zmt,.gjf,.com,.gjc,.log,.out,.fchk,.fch,.molden,.wfn,.cube,.cub,.mol,.sdf,.sd,.pdb,.ent,.txt' });
      const ta = h('textarea', { id: 'calc-conv-text', class: 'mono calc-conv-text', rows: '7', spellcheck: 'false', 'aria-label': 'Dosya içeriği', placeholder: tx('Dosya seçin ya da içeriği buraya yapıştırın (xyz, Z-matris, mol, pdb, harici program girdisi veya çıktısı…)') });
      const nameInp = h('input', { type: 'text', id: 'calc-conv-name', class: 'calc-conv-name', value: 'yapi.xyz', 'aria-label': 'Dosya adı (biçimi uzantı belirler)' });
      const status = h('p', { class: 'calc-msg', role: 'status', 'aria-live': 'polite' });
      const toSel = h('select', { id: 'calc-conv-to', 'aria-label': 'Hedef biçim', onchange: () => convert() }, Object.entries(CONV().FORMATS).map(([k, f]) => opt(k, f.label)));
      const pv = previewPane();
      const useBtn = h('button', { type: 'button', class: 'btn ghost small', id: 'calc-conv-use', text: 'Kuruluma al', disabled: true, title: 'Okunan geometriyi Hesap kurulumuna molekül olarak yükle', onclick: () => {
        if (!read) return;
        setMolecule({ atoms: read.atoms }, { charge: read.charge || 0, mult: read.mult || 1, title: read.title });
        changed();
        currentId = null; results.clear(); showSetupMolecule(); renderStrip();
        toast('Geometri kuruluma yüklendi.', 'info');
      } });
      fileInp.addEventListener('change', async () => {
        const f = fileInp.files && fileInp.files[0];
        if (!f) return;
        if (f.size > 256 * 1024 * 1024) { status.textContent = 'Dosya çok büyük (en çok 256 MB).'; status.className = 'calc-msg bad'; return; }
        src.name = f.name;
        src.text = await f.text();
        nameInp.value = f.name;
        ta.value = src.text.length > 200000 ? '' : src.text;
        ta.placeholder = src.text.length > 200000 ? tx(`${f.name} (${fmtSize(src.text.length)}) yüklendi; içerik gösterilmiyor.`) : ta.placeholder;
        parse();
      });
      let tmr = 0;
      ta.addEventListener('input', () => { src.text = ta.value; src.name = nameInp.value; clearTimeout(tmr); tmr = setTimeout(parse, 250); });
      nameInp.addEventListener('change', () => { src.name = nameInp.value; parse(); });
      function parse() {
        read = null;
        useBtn.disabled = true;
        if (!src.text.trim()) { status.textContent = ''; pv.fail('Önce bir dosya seçin ya da içerik yapıştırın.'); return; }
        try {
          read = CONV().read(src.name || nameInp.value, src.text);
          const el = S().formula(read.atoms.map((a) => a[0]));
          status.className = 'calc-msg good';
          status.textContent = `${read.atoms.length} atom · ${el} · yük ${read.charge}${read.mult ? ` · çokluk ${read.mult}` : ''}${read.frames > 1 ? ` · ${read.frames} karenin sonuncusu` : ''}`;
          useBtn.disabled = false;
          convert();
        } catch (e) {
          status.className = 'calc-msg bad';
          status.textContent = `Okunamadı: ${(e && e.message) || e}`;
          pv.fail('Geometri okunamadı.');
        }
      }
      function convert() {
        if (!read) return;
        try {
          const fmt = toSel.value;
          const out = CONV().write(fmt, read, fmt.startsWith('gjf') ? { model: { ...model, charge: read.charge, mult: read.mult || 1 } } : {});
          const base = (src.name || nameInp.value || 'yapi').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || 'yapi';
          const notes = [...out.notes];
          if (fmt.startsWith('gjf')) notes.unshift('Yöntem ve iş türü Hesap kurulumundan alındı');
          pv.show({ name: `${base}.${out.ext}`, ext: out.ext, text: out.text, filterName: CONV().FORMATS[fmt].label, notes }, { title: base, format: fmt });
        } catch (e) { pv.fail(`Dönüştürülemedi: ${(e && e.message) || e}`); }
      }
      m.body.append(
        h('div', { class: 'calc-exp-row' }, h('label', { for: 'calc-conv-file', text: 'Kaynak' }), fileInp),
        h('div', { class: 'calc-exp-row' }, h('label', { for: 'calc-conv-name', text: 'Ad' }), nameInp),
        ta, status,
        h('div', { class: 'calc-exp-row' }, h('label', { for: 'calc-conv-to', text: 'Hedef' }), toSel, useBtn),
        pv.el);
      m.open();
      pv.fail('Önce bir dosya seçin ya da içerik yapıştırın.');
      return { formats: Object.keys(CONV().FORMATS) };
    }

    /* ---------- Tepkime termokimyası ---------- */
    /** Tepkime enerji diyagramı: bitmiş hesaplardan seviyeler (girdi, ara ürün, geçiş durumu, ürün). */
    /** Çoklu spektrum penceresi: rec0'ın spektrumuyla açılır; bitmiş işler ve proje kayıtları eklenebilir. */
    async function openSpecMix(rec0, kind) {
      const cands = [...rows.values()].filter((r) => r.status === 'done').sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')));
      const known = new Set(cands.map((r) => r.id));
      for (const p of projectRecs) if (!known.has(p.id) && p.status === 'done') { cands.push({ ...recordToRec(p).state, fromProject: true }); known.add(p.id); }
      if (!known.has(rec0.state.id)) cands.unshift(rec0.state);
      const spectral = (r) => !['sp', 'opt', 'scan', 'neb', 'irc', 'md', 'stable', 'polar', 'epr', 'ipea', 'composite', 'bsse', 'bs', 'pbc'].includes(r.jobType);
      return M3D.CalcSpecMix.open({
        h, modal: modalShell, toast, save, start: { id: rec0.state.id, kind },
        records: cands.filter((r) => r.id === rec0.state.id || spectral(r)).slice(0, 200).map((r) => ({ id: r.id, label: [r.title || r.formula || r.id, r.label, R().JOB_LABEL[r.jobType] || r.jobType].filter(Boolean).join(' · ') })),
        load: async (id) => {
          if (id === rec0.state.id) return rec0;
          const p = projectRecs.find((x) => x.id === id);
          const r = qm && rows.has(id) ? await qm.get(id).catch(() => null) : null;
          return r && !r.error ? r : p ? recordToRec(p) : null;
        },
        report: (png, label, names) => appendReport(M3D.CalcSpecMix.reportBlock(png, label, names), `${label} spektrumu`),
      });
    }

    /** Kinetik penceresi (js/kinetics-card.js): bitmiş frekans hesaplarından hız sabiti ve kinetik model. */
    async function openKinetics() {
      await refreshList();
      const list = [...rows.values()].filter((r) => r.status === 'done').sort((a2, b2) => String(b2.finishedAt || '').localeCompare(String(a2.finishedAt || '')));
      const known = new Set(list.map((r) => r.id));
      for (const p of projectRecs) if (!known.has(p.id) && p.status === 'done') list.push({ ...recordToRec(p).state, fromProject: true });
      if (!list.length) { toast('Kinetik için bitmiş hesap yok.', 'error'); return null; }
      return M3D.KineticsCard.open({
        h, modal: modalShell, toast, save, unit: results.unit(),
        records: list.map((r) => ({ id: r.id, label: [r.title || r.formula || r.id, r.label, R().JOB_LABEL[r.jobType] || r.jobType, r.fromProject ? 'projede' : ''].filter(Boolean).join(' · ') })),
        load: async (id) => {
          if (memRecs.has(id)) return memRecs.get(id).rec;
          const cur = results.current();
          if (cur && cur.state && cur.state.id === id) return cur;
          const p = projectRecs.find((x) => x.id === id);
          const r = qm && rows.has(id) ? await qm.get(id).catch(() => null) : null;
          return r && !r.error ? r : p ? recordToRec(p) : null;
        },
        report: (html, title) => appendReport(html, title),
      });
    }

    const tableRows = new Map(); // okunmuş satırlar: iş kimliği ve bitiş anı → satır
    /** Bitmiş hesapların sonuç tablosu (js/calc-table.js). ids: yalnız bu hesaplar (çalışma alanındaki seçim). */
    async function openTable({ ids = null } = {}) {
      await refreshList(); // hesap ekranı ilk kez açılıyorsa liste henüz okunmamış olabilir
      const list = [...rows.values()].filter((r) => r.status === 'done');
      const known = new Set(list.map((r) => r.id));
      for (const p of projectRecs) if (!known.has(p.id) && p.status === 'done') list.push({ ...recordToRec(p).state, fromProject: true });
      const key = (id) => `${id}|${(list.find((r) => r.id === id) || {}).finishedAt || ''}`;
      return M3D.CalcTable.open({
        h, modal: modalShell, toast, save, unit: results.unit(),
        toTable: ctx.table ? (g) => ctx.table.sheet({ origin: 'jobs', ...g }).then(savedToast, saveFailed) : null,
        records: ids ? list.filter((r) => ids.includes(r.id)) : list,
        cache: { has: (id) => tableRows.has(key(id)), get: (id) => tableRows.get(key(id)), set: (id, r) => tableRows.set(key(id), r) },
        load: async (id) => {
          if (memRecs.has(id)) return memRecs.get(id).rec;
          const p = projectRecs.find((x) => x.id === id);
          const r = qm && rows.has(id) ? await qm.get(id, { maxEvents: 1 }).catch(() => null) : null;
          return r && !r.error ? r : p ? recordToRec(p) : null;
        },
        clipboard: (text) => paneWin().navigator.clipboard.writeText(text),
        openRec: (id) => { const p = rows.has(id) ? null : projectRecs.find((x) => x.id === id); if (p) openRecord(recordToRec(p)); else open(id); },
      });
    }

    /**
     * Yakınsama çalışması (js/calc-study.js): seçilen ayarı basamak basamak artıran tek nokta hesapları.
     * Her basamak kurulumun kopyasıyla gönderilir; açık kurulum ancak kullanıcı isterse değişir.
     */
    function openStudy() {
      if (!M3D.CalcStudy || !M3D.ConvStudy) return null;
      if (!mol) { toast('Önce bir molekül alın.', 'error'); return null; }
      if (!qm) { toast('Hesap masaüstü uygulamasında çalışır.', 'error'); return null; }
      return M3D.CalcStudy.open({
        h, modal: modalShell, toast, save, unit: results.unit(),
        model: () => ({ ...model }),
        molecule: () => mol,
        crystal: PB().on(model) ? PB().crystalOf(model, mol) : null,
        submit: async (patch, label) => {
          const m2 = { ...model, ...patch, jobType: 'sp' };
          const spec = S().buildSpec(m2, { ...mol, title: `${mol.title || 'Molekül'} · ${label}` }, { force: true });
          const r = await qm.submit(spec);
          if (r && r.error) throw new Error(r.error);
          await refreshList();
          return { id: r.id || r.duplicate };
        },
        watch: (id) => new Promise((done) => {
          const t0 = Date.now();
          const tick = async () => {
            const row = rows.get(id);
            if (!row || ACTIVE.has(row.status)) { setTimeout(tick, 400); return; }
            if (row.status !== 'done') { done({ error: (row.error && row.error.msg) || R().STATUS[row.status]?.label || 'Hesap bitmedi' }); return; }
            const rec = await qm.get(id, { maxEvents: 1 }).catch(() => null);
            const st = rec && rec.result ? R().lastStep(rec.result) : null;
            const E = st && st.energy && Number.isFinite(st.energy.total_Eh) ? st.energy.total_Eh : null;
            done({ E, seconds: (rec && rec.state && rec.state.seconds) || (Date.now() - t0) / 1000 });
          };
          tick();
        }),
        toTable: ctx.table ? (g) => ctx.table.sheet({ origin: `study|${g.title}`, ...g }).then(savedToast, saveFailed) : null,
        apply: (patch) => { Object.assign(model, patch); changed(); },
      });
    }

    /** Bitmiş hesapların son yapıları (js/multi-view.js); veri, yapı seçilince okunur. */
    function jobStructures() {
      const list = [...rows.values()].filter((r) => r.status === 'done').sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')));
      const known = new Set(list.map((r) => r.id));
      for (const p of projectRecs) if (!known.has(p.id) && p.status === 'done') list.push({ ...recordToRec(p).state });
      return list.slice(0, 200).map((s) => ({
        id: `job:${s.id}`, group: 'Hesaplar', label: s.title || s.formula || s.id, sub: [R().JOB_LABEL[s.jobType] || s.jobType, s.label].filter(Boolean).join(' · '),
        load: async () => {
          const p = projectRecs.find((x) => x.id === s.id);
          const rec = (await recordOf(s.id)) || (p ? recordToRec(p) : null);
          const atoms = (rec && (R().finalAtoms(rec) || (rec.job && rec.job.molecule && rec.job.molecule.atoms))) || null;
          if (!atoms) throw new Error('Bu hesabın yapısı okunamadı.');
          return { data: R().toXYZ(atoms, s.title || ''), format: 'xyz' };
        },
      }));
    }
    /** Konformerler (ya da verilen yapılar) yan yana: extra = { items: [{ label, sub, atoms }], on? } */
    function openSideBySide(rec, extra) {
      const items = extra.items.map((x, i) => ({ id: `part:${i}`, group: extra.group || 'Yapılar', label: x.label, sub: x.sub, entry: { data: R().toXYZ(x.atoms, x.label), format: 'xyz' } }));
      return M3D.MultiView.open({ mount: els.pane || doc.body, items, on: (extra.on || items.slice(0, 4).map((_x, i) => i)).map((i) => `part:${i}`), jobs: async () => jobStructures(), save, toast });
    }

    /**
     * Tepkime enerji profili: çok basamaklı, birkaç yol. Seviyeler bitmiş hesaplardan (ΔE, ΔE₀, ΔH, ΔG)
     * ya da elle girilen değerlerden gelir; engeller ve hız belirleyen aralık yazılır (js/rxn-profile.js).
     * Profil projeye kaydedilebilir, SVG/PNG/CSV olarak dışa aktarılır, rapora eklenir.
     */
    async function openDiagram(rec0) {
      const RP = () => M3D.RxnProfile;
      const cands = [...rows.values()].filter((r) => r.status === 'done')
        .sort((a, b) => String(a.finishedAt || '').localeCompare(String(b.finishedAt || '')));
      const known = new Set(cands.map((r) => r.id));
      for (const p of projectRecs) if (!known.has(p.id) && p.status === 'done') cands.push({ ...recordToRec(p).state, fromProject: true });
      const cache = new Map();
      async function sp(id) {
        if (cache.has(id)) return cache.get(id);
        let r = null;
        const cur = results.current();
        if (cur && cur.state && cur.state.id === id) r = cur;
        else if (qm && rows.has(id)) r = await qm.get(id).catch(() => null);
        if (!r) { const p = projectRecs.find((x) => x.id === id); if (p) r = recordToRec(p); }
        const x = r && !r.error ? V().speciesOf(r) : null;
        if (x) x.isTS = !!(x.thermo && x.thermo.imag === 1) || ['ts', 'neb'].includes(r.state.jobType || (r.job && r.job.jobType));
        cache.set(id, x);
        return x;
      }
      const MANUAL = '__elle';
      const first = rec0 && rec0.state && rec0.state.status === 'done' ? rec0.state.id : (cands[0] && cands[0].id) || MANUAL;
      const paths = [{ name: 'Yol 1', levels: [{ id: first, label: 'Girenler', kind: null, manual: 0 }] }];
      let active = 0;
      let qty = 'G';
      let unit = results.unit ? results.unit() : 'kcal/mol';
      let svg = '';
      let csv = '';
      const dlg = h('dialog', { class: 'calc-input-dlg calc-diagram-dlg', 'aria-label': 'Tepkime enerji profili' });
      const close = () => { dlg.close(); dlg.remove(); };
      const tabs = h('div', { class: 'calc-diag-tabs', role: 'tablist', 'aria-label': 'Yollar' });
      const list = h('div', { class: 'calc-diag-list' });
      const view = h('div', { class: 'calc-diag-view', role: 'img', 'aria-label': 'Profil önizlemesi' });
      const note = h('p', { class: 'calc-note', 'aria-live': 'polite' });
      const sum = h('div', { class: 'calc-diag-sum' });
      const titleIn = h('input', { type: 'text', value: '', placeholder: 'Başlık (isteğe bağlı)', 'aria-label': 'Profil başlığı', id: 'diag-title', oninput: () => paint() });
      const qSel = h('select', { 'aria-label': 'Nicelik', id: 'diag-qty', onchange: () => { qty = qSel.value; paint(); } },
        opt('E', 'ΔE (elektronik)'), opt('E0', 'ΔE₀ (ZPE dahil)'), opt('H', 'ΔH'), opt('G', 'ΔG'));
      qSel.value = qty;
      const uSel = h('select', { 'aria-label': 'Birim', id: 'diag-unit', onchange: () => { unit = uSel.value; paint(); } }, U().UNITS.filter((x) => x !== 'cm⁻¹').map((x) => opt(x, x === 'Eh' ? 'Eₕ' : x)));
      uSel.value = unit === 'cm⁻¹' ? 'kcal/mol' : unit;
      unit = uSel.value;
      const candLabel = (c) => [c.title || c.formula || c.id, c.label, R().JOB_LABEL[c.jobType] || c.jobType].filter(Boolean).join(' · ');

      /** Yol şeridi: seçme, yeniden adlandırma, ekleme, kaldırma. */
      function tabsUI() {
        tabs.textContent = '';
        paths.forEach((p, i) => {
          tabs.append(h('button', {
            type: 'button', role: 'tab', class: `calc-diag-tab${i === active ? ' on' : ''}`, 'aria-selected': String(i === active), 'data-path': String(i),
            onclick: () => { active = i; tabsUI(); rowsUI(); paint(); },
          }, h('span', { class: 'dot', style: `background:${RP().COLORS[i % RP().COLORS.length]}`, 'aria-hidden': 'true' }), h('span', { text: p.name })));
        });
        tabs.append(
          h('button', { type: 'button', class: 'btn ghost small', id: 'diag-add-path', text: '+ Yol', title: 'Aynı eksende ikinci bir tepkime yolu', onclick: () => {
            paths.push({ name: `Yol ${paths.length + 1}`, levels: paths[active].levels.map((l) => ({ ...l })) });
            active = paths.length - 1;
            tabsUI(); rowsUI(); paint();
          } }),
          h('input', { type: 'text', class: 'calc-diag-name', id: 'diag-path-name', value: paths[active].name, 'aria-label': 'Yolun adı', oninput: (e) => { paths[active].name = e.target.value; tabsUI(); paint(); } }),
          h('button', { type: 'button', class: 'btn ghost small', id: 'diag-del-path', text: 'Yolu kaldır', disabled: paths.length < 2, onclick: () => {
            paths.splice(active, 1);
            active = Math.max(0, active - 1);
            tabsUI(); rowsUI(); paint();
          } }));
      }

      function rowsUI() {
        list.textContent = '';
        const lv = paths[active].levels;
        lv.forEach((l, k) => {
          const cs = h('select', { 'aria-label': `${k + 1}. seviyenin kaynağı`, onchange: () => { l.id = cs.value; man.hidden = l.id !== MANUAL; paint(); } },
            [...cands.map((c) => opt(c.id, candLabel(c))), opt(MANUAL, 'Elle değer')]);
          cs.value = cands.some((c) => c.id === l.id) ? l.id : MANUAL;
          l.id = cs.value;
          const man = h('input', { type: 'number', step: 'any', class: 'calc-num', value: String(l.manual == null ? '' : l.manual), 'aria-label': `${k + 1}. seviyenin değeri`, hidden: l.id !== MANUAL, oninput: () => { l.manual = man.value === '' ? null : Number(man.value); paint(); } });
          const li = h('input', { type: 'text', value: l.label, 'aria-label': `${k + 1}. seviyenin etiketi`, oninput: () => { l.label = li.value; paint(); } });
          const ks = h('select', { 'aria-label': `${k + 1}. seviyenin türü`, onchange: () => { l.kind = ks.value || null; paint(); } }, opt('', 'Kendiliğinden'), opt('min', 'Minimum'), opt('ts', 'Geçiş durumu'));
          ks.value = l.kind || '';
          const up = h('button', { type: 'button', class: 'btn ghost small', text: '↑', title: 'Yukarı', 'aria-label': 'Yukarı taşı', disabled: k === 0, onclick: () => { lv.splice(k - 1, 0, lv.splice(k, 1)[0]); rowsUI(); paint(); } });
          const del = h('button', { type: 'button', class: 'btn ghost small', text: '✕', title: 'Kaldır', 'aria-label': 'Seviyeyi kaldır', disabled: lv.length < 2, onclick: () => { lv.splice(k, 1); rowsUI(); paint(); } });
          list.append(h('div', { class: 'calc-diag-row' }, h('span', { class: 'muted', text: `${k + 1}.` }), cs, man, li, ks, up, del));
        });
        list.append(h('button', { type: 'button', class: 'btn ghost small', id: 'diag-add-level', text: '+ Seviye ekle', onclick: () => {
          const used = new Set(lv.map((l) => l.id));
          const next = cands.find((c) => !used.has(c.id)) || cands[0];
          lv.push({ id: next ? next.id : MANUAL, label: lv.length === 1 ? 'Geçiş durumu' : lv.length === 2 ? 'Ürünler' : `Ara ürün ${lv.length - 1}`, kind: null, manual: null });
          rowsUI();
          paint();
        } }));
      }

      const valOf = (x) => {
        if (!x) return null;
        if (qty === 'E') return x.E0;
        if (!x.thermo) return null;
        return qty === 'E0' ? x.thermo.E_0K : qty === 'H' ? x.thermo.H : x.thermo.G;
      };

      async function paint() {
        const all = [];
        for (const p of paths) all.push(await Promise.all(p.levels.map((l) => (l.id === MANUAL ? null : sp(l.id)))));
        // Hesaptan gelen değerler ilk hesaplı seviyeye göre, elle girilenler olduğu gibi alınır
        let ref = null;
        for (const sps of all) for (const x of sps) { const v = valOf(x); if (ref == null && v != null) ref = v; }
        const raw = paths.map((p, pi) => p.levels.map((l, k) => {
          if (l.id === MANUAL) return Number.isFinite(l.manual) ? l.manual : NaN;
          const v = valOf(all[pi][k]);
          return v == null || ref == null ? NaN : U().fromEh(v - ref, unit);
        }));
        const base = Number.isFinite(raw[0][0]) ? raw[0][0] : 0;
        const data = paths.map((p, pi) => ({
          name: p.name,
          color: RP().COLORS[pi % RP().COLORS.length],
          levels: p.levels.map((l, k) => ({ label: l.label || `${k + 1}`, value: raw[pi][k] - base, kind: l.kind || ((all[pi][k] && all[pi][k].isTS) ? 'ts' : 'min') })),
        }));
        note.className = 'calc-note';
        note.textContent = '';
        const miss = [];
        paths.forEach((p, pi) => p.levels.forEach((l, k) => { if (!Number.isFinite(raw[pi][k])) miss.push(`${p.name} ${k + 1}.`); }));
        if (miss.length) {
          note.className = 'calc-msg warn';
          note.textContent = `${miss.join(', ')} seviyede ${qty === 'E' ? 'enerji' : 'frekans (termokimya) sonucu'} yok; ${qty === 'E' ? '' : 'ΔE seçin, '}elle değer girin ya da hesabı değiştirin.`;
        } else {
          const labels = all.flat().map((x) => (x ? x.label : '')).filter(Boolean);
          if (new Set(labels).size > 1) { note.className = 'calc-msg warn'; note.textContent = 'Seviyeler farklı yöntem ya da temel setle hesaplanmış; enerjiler karşılaştırılamaz.'; }
        }
        const qname = { E: 'ΔE', E0: 'ΔE₀', H: 'ΔH', G: 'ΔG' }[qty];
        const uLab = unit === 'Eh' ? 'Eₕ' : unit;
        const dec = unit === 'Eh' ? 5 : 1;
        svg = RP().svg(data, { unit: uLab, title: titleIn.value.trim(), quantity: qname, decimals: dec, width: 760, height: 460 });
        csv = RP().csv(data, { unit: uLab });
        view.innerHTML = svg;
        // Engel çizelgesi (başlıklar duruyor, hücreler sayı: çeviri bozulmaz)
        sum.textContent = '';
        const many = data.length > 1;
        const head = [many ? 'Yol' : null, 'Engeller (ileri / geri)', 'Hız belirleyen aralık', 'Tepkime enerjisi'].filter(Boolean);
        const body = [];
        data.forEach((p) => {
          const m = RP().metrics(p.levels);
          if (!m.barriers.length && m.overall == null) return;
          const cells = m.barriers.map((b) => `${b.from} → ${b.at}: ${U().fmt(b.value, dec)}${b.back != null ? ` / ${U().fmt(b.back, dec)}` : ''}`);
          body.push([many ? p.name : null, cells.join(' · ') || '—', m.rate ? U().fmt(m.rate.value, dec) : '—', m.overall != null ? U().fmt(m.overall, dec) : '—'].filter((x) => x !== null));
        });
        if (body.length) {
          sum.append(h('table', { class: 'calc-table calc-diag-tbl' },
            h('thead', {}, h('tr', {}, head.map((x) => h('th', {}, h('span', { text: x }), h('span', { class: 'unit', text: x === 'Yol' ? '' : ` (${uLab})` }))))),
            h('tbody', {}, body.map((r) => h('tr', {}, r.map((c, i) => h('td', { class: i && i > (many ? 1 : 0) ? 'num' : '', text: c })))))));
        }
      }

      const esc2 = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      /** Kaydedilmiş profiller (proje belgesinde durur). */
      const saved = h('select', { id: 'diag-saved', 'aria-label': 'Kaydedilmiş profil', onchange: () => { if (saved.value) load(saved.value); } });
      function savedUI() {
        const have = M3D.profiles ? M3D.profiles.list() : [];
        saved.textContent = '';
        saved.append(opt('', have.length ? 'Kaydedilmiş profil…' : 'Kaydedilmiş profil yok'));
        for (const p of have) saved.append(opt(p.name, p.name));
        saved.disabled = !have.length;
      }
      function load(name) {
        const rec = (M3D.profiles ? M3D.profiles.list() : []).find((p) => p.name === name);
        if (!rec) return;
        paths.length = 0;
        for (const p of rec.paths) paths.push({ name: p.name, levels: p.levels.map((l) => ({ ...l })) });
        active = 0;
        qty = rec.qty || qty;
        qSel.value = qty;
        if (rec.unit) { unit = rec.unit === 'Eₕ' ? 'Eh' : rec.unit; uSel.value = unit; }
        titleIn.value = rec.title || '';
        tabsUI(); rowsUI(); paint();
      }
      savedUI();

      dlg.append(
        h('div', { class: 'calc-dlg-head' }, h('h3', { text: 'Tepkime enerji profili' }), h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close })),
        tabs, list,
        h('div', { class: 'calc-inline wrap' }, h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Nicelik' }), qSel), h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Birim' }), uSel), titleIn, saved),
        note, view, sum,
        h('div', { class: 'calc-actions wrap' },
          h('button', { type: 'button', class: 'btn ghost', id: 'diag-svg', text: 'SVG kaydet', onclick: () => save(svg, 'enerji-profili.svg', 'text') }),
          h('button', { type: 'button', class: 'btn ghost', id: 'diag-png', text: 'PNG kaydet', onclick: async () => save(await svgToPNG(svg, 760, 460), 'enerji-profili.png', 'dataurl') }),
          h('button', { type: 'button', class: 'btn ghost', id: 'diag-csv', text: 'CSV kaydet', onclick: () => save(csv, 'enerji-profili.csv', 'text') }),
          ctx.table ? h('button', { type: 'button', class: 'btn ghost', id: 'diag-table', text: 'Tabloya kaydet', onclick: () => {
            const lines = csv.split('\n').map((r) => r.split(','));
            ctx.table.sheet({ origin: `profil|${titleIn.value.trim() || 'enerji profili'}`, title: titleIn.value.trim() || 'Enerji profili', head: lines[0], rows: lines.slice(1) }).then(savedToast, saveFailed);
          } }) : null,
          M3D.profiles ? h('button', { type: 'button', class: 'btn ghost', id: 'diag-save', text: 'Projeye kaydet', onclick: () => {
            const name = (titleIn.value.trim() || `Profil ${(M3D.profiles.list().length || 0) + 1}`).slice(0, 80);
            M3D.profiles.save({ name, title: titleIn.value.trim(), qty, unit, paths: paths.map((p) => ({ name: p.name, levels: p.levels.map((l) => ({ ...l })) })) });
            savedUI();
            saved.value = name;
            toast(`Profil projeye kaydedildi: ${name}`, 'ok');
          } }) : null,
          h('button', { type: 'button', class: 'btn primary', id: 'diag-report', text: 'Rapora ekle', onclick: async () => {
            const png = await svgToPNG(svg, 760, 460);
            const src = [];
            for (const p of paths) {
              const sps = await Promise.all(p.levels.map((l) => (l.id === MANUAL ? null : sp(l.id))));
              src.push(`${esc2(p.name)}: ${p.levels.map((l, k) => (sps[k] ? `${esc2(l.label)} = ${esc2(sps[k].title)} (${esc2(sps[k].label)})` : `${esc2(l.label)} = elle`)).join('; ')}`);
            }
            appendReport(`<h2>${esc2(titleIn.value.trim() || 'Tepkime enerji profili')}</h2><p><img src="${png}" alt="Tepkime enerji profili" style="max-width:100%"></p><p class="rp-meta">${src.join('<br>')}</p><p><br></p>`, 'Enerji profili');
          } })),
        h('p', { class: 'calc-note muted', text: 'Seviyeler ilk yolun ilk seviyesine göre çizilir. Geçiş durumları (tek sanal frekanslı hesaplar) kendiliğinden ‡ ile işaretlenir; engel okları her geçiş durumunu kendinden önceki minimumla karşılaştırır. Hız belirleyen aralık, bir minimumdan sonraki bir geçiş durumuna en büyük tırmanıştır. Bütün hesaplar aynı yöntemle yapılmalıdır.' }));
      dlg.addEventListener('close', () => dlg.remove());
      (els.pane || doc.body).append(dlg);
      dlg.showModal();
      tabsUI();
      rowsUI();
      await paint();
      return dlg;
    }

    async function openReaction(rec0) {
      const cands = [...rows.values()].filter((r) => r.status === 'done')
        .sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')));
      const known = new Set(cands.map((r) => r.id));
      for (const p of projectRecs) if (!known.has(p.id) && p.status === 'done') cands.push({ ...recordToRec(p).state, fromProject: true });
      if (rec0 && rec0.state && rec0.state.status === 'done' && !cands.some((c) => c.id === rec0.state.id)) cands.unshift(rec0.state);
      if (!cands.length) { toast('Tepkime için bitmiş hesap yok.', 'error'); return; }
      const cache = new Map();
      async function speciesFor(id) {
        if (cache.has(id)) return cache.get(id);
        let r = null;
        const cur = results.current();
        if (cur && cur.state && cur.state.id === id) r = cur;
        else if (qm && rows.has(id)) r = await qm.get(id).catch(() => null);
        if (!r) { const p = projectRecs.find((x) => x.id === id); if (p) r = recordToRec(p); }
        const sp = r && !r.error ? V().speciesOf(r) : null;
        cache.set(id, sp);
        return sp;
      }
      const sides = { r: [], p: [] };
      if (rec0 && rec0.state && rec0.state.status === 'done') sides.r.push({ id: rec0.state.id, coef: 1 });
      else sides.r.push({ id: cands[0].id, coef: 1 });
      sides.p.push({ id: (cands.find((c) => !sides.r.some((x) => x.id === c.id)) || cands[0]).id, coef: 1 });
      let unit = results.unit ? results.unit() : 'kcal/mol';
      let std1M = false;
      let last = null;

      const dlg = h('dialog', { class: 'calc-input-dlg calc-rxn-dlg', 'aria-label': 'Tepkime termokimyası' });
      const close = () => { dlg.close(); dlg.remove(); };
      const head = h('div', { class: 'calc-dlg-head' }, h('h3', { text: 'Tepkime termokimyası' }), h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close }));
      const colR = h('div', { class: 'calc-rxn-side' });
      const colP = h('div', { class: 'calc-rxn-side' });
      const eq = h('p', { class: 'calc-rxn-eq', 'aria-live': 'polite' });
      const out = h('div', { class: 'calc-rxn-out', role: 'status', 'aria-live': 'polite' });
      const unitSel = h('select', { 'aria-label': 'Enerji birimi', onchange: () => { unit = unitSel.value; paint(); } },
        U().UNITS.map((u) => opt(u, u === 'Eh' ? 'Eₕ' : u)));
      unitSel.value = unit;
      const m1 = h('input', { type: 'checkbox', onchange: () => { std1M = m1.checked; compute(); } });
      const candLabel = (c) => [c.title || c.formula || c.id, c.formula && c.title ? c.formula : '', c.label, R().JOB_LABEL[c.jobType] || c.jobType, c.fromProject ? 'projede' : ''].filter(Boolean).join(' · ');
      function sideRows(key, col) {
        col.textContent = '';
        col.append(h('h4', { text: key === 'r' ? 'Girenler' : 'Ürünler' }));
        sides[key].forEach((row, i) => {
          const cs = h('select', { 'aria-label': `${key === 'r' ? 'Giren' : 'Ürün'} ${i + 1}`, onchange: () => { row.id = cs.value; compute(); } }, cands.map((c) => opt(c.id, candLabel(c))));
          cs.value = row.id;
          const ci = h('input', { type: 'number', min: '0.01', max: '1000', step: '1', value: String(row.coef), class: 'calc-num', 'aria-label': 'Katsayı', onchange: () => { const n = Number(ci.value); row.coef = n > 0 ? n : 1; ci.value = String(row.coef); compute(); } });
          const del = h('button', { type: 'button', class: 'btn ghost small', text: '✕', title: 'Kaldır', 'aria-label': 'Kaldır', disabled: sides[key].length < 2, onclick: () => { sides[key].splice(i, 1); sideRows(key, col); compute(); } });
          col.append(h('div', { class: 'calc-rxn-row' }, ci, cs, del));
        });
        col.append(h('button', { type: 'button', class: 'btn ghost small', text: key === 'r' ? '+ Giren ekle' : '+ Ürün ekle', onclick: () => { sides[key].push({ id: cands[0].id, coef: 1 }); sideRows(key, col); compute(); } }));
      }
      const fmtCoef = (c) => (c === 1 ? '' : `${U().fmt(c, Number.isInteger(c) ? 0 : 2)} `);
      async function compute() {
        const load = async (list) => Promise.all(list.map(async (x) => ({ sp: await speciesFor(x.id), coef: x.coef })));
        const rs = await load(sides.r);
        const ps = await load(sides.p);
        const name = (x) => (x.sp ? x.sp.formula || x.sp.title : '?');
        eq.textContent = `${rs.map((x) => fmtCoef(x.coef) + name(x)).join(' + ')}  →  ${ps.map((x) => fmtCoef(x.coef) + name(x)).join(' + ')}`;
        const missing = [...rs, ...ps].filter((x) => !x.sp).length;
        last = missing ? { missing } : { ...V().reaction(rs, ps, { std1M }), rs, ps };
        paint();
      }
      function paint() {
        out.textContent = '';
        if (!last) return;
        if (last.missing) { out.append(h('p', { class: 'calc-msg bad', text: 'Seçilen hesaplardan biri okunamadı.' })); return; }
        const u = unit === 'Eh' ? 'Eₕ' : unit;
        const dig = unit === 'Eh' ? 6 : unit === 'cm⁻¹' ? 1 : 2;
        const val = (x) => (x == null ? '—' : `${U().fmt(U().fromEh(x, unit), dig)} ${u}`);
        const T = last.T ? ` (${U().fmt(last.T, 2)} K)` : '';
        const rowsT = [
          ['ΔE (elektronik)', val(last.dE)],
          ['ΔE₀ (0 K, ZPE dahil)', val(last.dE0K)],
          [`ΔH${T}`, val(last.dH)],
          [`ΔG${T}${std1M ? ', 1 M' : ''}`, val(last.dG)],
        ];
        if (last.dHof != null) rowsT.push(['ΔH (oluşum ısılarından, 298 K)', `${U().fmt(U().convert(last.dHof, 'kcal/mol', unit), dig)} ${u}`]);
        out.append(h('table', { class: 'calc-table' }, h('tbody', {}, rowsT.map(([k, v2]) => h('tr', {}, h('th', { text: k }), h('td', { class: 'num', text: v2 }))))));
        const b = last.balance;
        const diff = Object.entries(b.diff).map(([el, n]) => `${el} ${n > 0 ? '+' : ''}${U().fmt(n, Number.isInteger(n) ? 0 : 2)}`);
        if (Math.abs(b.charge) > 1e-9) diff.push(`yük ${b.charge > 0 ? '+' : ''}${b.charge}`);
        out.append(h('p', { class: `calc-msg ${b.ok ? 'good' : 'bad'}`, text: b.ok ? 'Denklem denkleşmiş: atom sayıları ve yük eşit.' : `Denklem denkleşmemiş (ürünler − girenler): ${diff.join(', ')}` }));
        for (const w of last.warnings) out.append(h('p', { class: 'calc-msg warn', text: w }));
      }
      function reportHtml() {
        const esc2 = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const trs = [...out.querySelectorAll('tr')].map((tr) => `<tr><th>${esc2(tr.children[0].textContent)}</th><td>${esc2(tr.children[1].textContent)}</td></tr>`).join('');
        const notes = [...out.querySelectorAll('.calc-msg')].map((p) => esc2(p.textContent)).join(' ');
        const src = [...last.rs, ...last.ps].map((x) => `${esc2(x.sp.title)} (${esc2(x.sp.label)}, ${esc2(x.sp.id)})`).join('; ');
        return `<h2>Tepkime termokimyası</h2><p><b>${esc2(eq.textContent)}</b></p><table class="rp-kv"><tbody>${trs}</tbody></table>`
          + (notes ? `<p class="rp-note">${notes}</p>` : '') + `<p class="rp-meta">Hesaplar: ${src}</p><p><br></p>`;
      }
      sideRows('r', colR);
      sideRows('p', colP);
      dlg.append(head,
        h('div', { class: 'calc-rxn-cols' }, colR, h('div', { class: 'calc-rxn-arrow', 'aria-hidden': 'true', text: '→' }), colP),
        eq,
        h('div', { class: 'calc-inline wrap' }, h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Birim' }), unitSel),
          h('label', { class: 'calc-check', title: 'Çözeltide tür sayısı değişen tepkimelerde G\'ye Δn·RT·ln(24,46) eklenir' }, m1, h('span', { text: '1 M standart durum' }))),
        out,
        h('div', { class: 'calc-actions' },
          h('button', { type: 'button', class: 'btn ghost', text: 'Rapora ekle', onclick: () => { if (last && !last.missing) appendReport(reportHtml(), 'Tepkime termokimyası'); } }),
          h('button', { type: 'button', class: 'btn primary', text: 'Kapat', onclick: close })),
        h('p', { class: 'calc-note muted', text: 'Δ = Σ ürünler − Σ girenler. Bütün hesaplar aynı yöntem, temel set ve ortamla yapılmalıdır; ΔH ve ΔG için her türde frekans hesabı gerekir.' }));
      dlg.addEventListener('close', () => dlg.remove());
      (els.pane || doc.body).append(dlg);
      dlg.showModal();
      await compute();
      return dlg;
    }

    function inputSummary(val) {
      const out = [];
      const job = D().JOB[model.jobType];
      out.push(['İş türü', job ? job.label : model.jobType]);
      out.push(['Yöntem', S().methodLabel(model)]);
      if (mol) {
        const syms = mol.atoms.map((a) => a[0]);
        out.push(['Molekül', `${mol.title ? `${mol.title} · ` : ''}${S().formula(syms)} · ${mol.atoms.length} atom`]);
      }
      out.push(['Yük · çokluk', `${model.charge} · ${model.mult}`]);
      if (val && val.nel != null) out.push(['Elektron sayısı', String(val.nel)]);
      if (val && val.nbf != null) out.push(['Temel fonksiyon', String(val.nbf)]);
      if (S().usesBasis(model.method)) {
        out.push(['Referans', (D().REFERENCES.find((r) => r.key === model.ref) || {}).label || model.ref]);
        const sc = model.scf || {};
        out.push(['SCF', `${(D().SCF_CONV.find((c) => c.key === sc.conv) || {}).label || sc.conv} · en çok ${sc.maxcycle} döngü${sc.levelshift ? ` · seviye kaydırma ${sc.levelshift}` : ''}${sc.soscf ? ' · ikinci derece' : ''}${sc.smearing ? ` · Fermi ${sc.smearing} K` : ''}`]);
        if (model.method === 'dft' || CR().isDouble(model.method)) out.push(['DFT ızgarası', String(model.grid)]);
        out.push(['Yoğunluk uydurma', S().useDf(model) ? 'Açık' : 'Kapalı']);
        out.push(['İlk tahmin', `${(D().GUESSES.find((g) => g.key === model.guess) || {}).label || model.guess}${S().usesPrevGuess(model) && model.guessFrom ? ` · ${model.guessFrom.title}` : ''}`]);
      }
      if (S().hasOpt(model.jobType)) out.push(['Yakınsama', `${(D().OPT_CONV.find((c) => c.key === model.convergence) || {}).label} · en çok ${model.maxcycles} döngü`]);
      if (S().hasOpt(model.jobType) && !LY().on(model) && model.optHessian && model.optHessian !== 'auto') {
        const oh = D().OPT_HESSIANS.find((x) => x.key === model.optHessian);
        out.push(["Başlangıç Hessian'ı", `${oh ? oh.label : model.optHessian}${model.optHessian === 'each' ? ` · ${model.optHessianEvery} döngüde bir` : ''}${S().usesPrevHessian(model) && model.hessFrom ? ` · ${model.hessFrom.title}` : ''}`]);
      }
      if (model.jobType === 'polar') {
        if (model.polarBeta || model.polarGamma) out.push(['Hiperkutuplanabilirlik', [model.polarBeta ? 'β' : null, model.polarGamma ? 'γ' : null].filter(Boolean).join(', ')]);
        if (model.polarWaves) out.push(['Dinamik kutuplanabilirlik', `${model.polarWaves} nm`]);
        if (model.polarRot) out.push(['Optik dönme', `${model.polarRotWaves || '589,3 578 546,1 435,8 365'} nm`]);
      }
      if (model.jobType === 'td') out.push(...XE().inputRows(model));
      if (AN().JOBS.includes(model.jobType)) out.push(...AN().inputRows(model, mol));
      const sv = S().solventOf(model);
      out.push(['Ortam', sv ? S().solventLabel(sv) : 'Gaz fazı']);
      if (S().hasThermo(model.jobType)) {
        const th = [`T = ${U().fmt(Number(model.temperature), 2)} K`, `P = ${U().fmt(Number(model.pressure), 4)} atm`];
        if (model.symmetryNumber) th.push(`σ = ${model.symmetryNumber}`);
        if (model.qrrho) th.push(`yarı-RRHO (${model.freq0} cm⁻¹${model.qrrhoEnthalpy ? ', entalpide de' : ''})`);
        out.push(['Termokimya', th.join(' · ')]);
        if (model.jobType !== 'vpt2' && (Number(model.freqScale) !== 1 || model.zpeScale != null)) out.push(['Ölçek', `frekans ${U().fmt(Number(model.freqScale), 4)} · ZPE ${U().fmt(Number(model.zpeScale ?? model.freqScale), 4)}`]);
        if (S().hasFreq(model.jobType)) out.push(['Hessian', S().numericHessian(model) ? 'Sayısal (gradyanların sonlu farkı)' : 'Analitik']);
        if ((model.raman || model.roa) && S().isAb(model.method)) out.push([model.roa ? 'Raman ve ROA' : 'Raman', model.ramanNm || model.roa ? `Hesaplanır (${String(model.ramanNm || 532).replace('.', ',')} nm)` : 'Hesaplanır']);
        if (model.vcd && S().hasFreq(model.jobType) && S().isAb(model.method) && !LY().on(model)) out.push(['VCD', 'Hesaplanır']);
        if (model.isotopes) out.push(['İzotoplar', model.isotopes]);
      }
      if (model.jobType === 'sp' && model.forces) out.push(['Kuvvetler', 'Hesaplanır']);
      out.push(...CR().inputRows(model, mol));
      if (mol) out.push(...LY().inputRows(model, mol), ...PB().inputRows(model, mol));
      out.push(['Kaynak', `${resources.threads} iş parçacığı · ${U().fmt(resources.memMB / 1024, 1)} GB bellek`]);
      const est = mol && val && !val.errors.length ? S().estimate(model, mol, { threads: resources.threads, memMB: resources.memMB, scale: timingScale() }) : null;
      if (est) out.push(['Tahmini', S().estimateText(est)]);
      return out;
    }

    /* ---------- Yerleşim: sahne genişliğine göre üç, iki ya da tek sütun ---------- */
    function fitLayout() {
      const pane = els.pane;
      if (!pane || !pane.getBoundingClientRect) return;
      const w = pane.getBoundingClientRect().width;
      if (!w) return;
      // Sütunlar kenarından sürüklenip genişletildiyse (js/resize.js) üç sütun için daha geniş alan gerekir
      const col = (name, def, hiddenCls) => {
        if (pane.classList.contains(hiddenCls)) return 0;
        const x = parseFloat(pane.style.getPropertyValue(name));
        return Number.isFinite(x) ? x : def;
      };
      const md = w < Math.max(1080, col('--calc-side', 320, 'side-hidden') + col('--calc-res', 400, 'res-hidden') + 360);
      const sm = w < 640;
      if (pane.classList.contains('w-md') !== (md && !sm) || pane.classList.contains('w-sm') !== sm) {
        pane.classList.toggle('w-md', md && !sm);
        pane.classList.toggle('w-sm', sm);
        if (v) raf(() => { v.resize(); v.render(); });
      }
    }
    if (els.pane && typeof root.ResizeObserver === 'function') new root.ResizeObserver(fitLayout).observe(els.pane);
    if (els.pane) els.pane.addEventListener('rz-change', fitLayout);

    /* ---------- Başlangıç ---------- */
    fillStatic();
    fillBasis();
    sync();
    syncPlayer();
    loadTemplates();
    renderStrip();

    /* ---------- Kılavuz ve tanıtım turu ---------- */
    function showGuide(section) {
      const modelOf = (t) => S().applyTemplate({ ...S().defaultModel(), charge: model.charge, mult: model.mult }, t);
      return GU().open({
        h, modal: modalShell, mol: () => mol,
        estimate: (t) => S().estimate(modelOf(t), mol, { threads: resources.threads, memMB: resources.memMB, scale: timingScale() }),
        valid: (t) => !S().validate(modelOf(t), mol).errors.length,
        apply: (id) => { applyTpl(id); tplSel.value = id; tplSel.focus(); },
        pick: (jobType) => { model.jobType = jobType; changed(); revealField(jobSel); jobSel.focus(); },
        refs: () => (mol ? M3D.CalcRefs.forJob(S().buildSpec(model, mol)) : []),
        tour: () => startTour(),
      }, section);
    }
    function startTour() {
      LS.set(LS_TOUR, 1);
      return GU().tour({ h, pane: els.pane || side.closest('.calc-pane') });
    }

    /** Pencere boyutu değişti ya da ekran başka pencereye taşındı. */
    function relayout() {
      fitLayout();
      renderStrip();
      if (v) raf(() => { v.resize(); v.render(); });
    }

    async function activate() {
      fitLayout();
      ensureViewer();
      if (!activated) {
        activated = true;
        await refreshStatus();
        if (!mol) refreshMolecule(false); // ekran açılırken bir küme gönderilmiş olabilir
        await refreshList();
        // İlk açılışta bir kez; hesap yapmış kullanıcıya gösterilmez
        if (!LS.get(LS_TOUR, 0) && !rows.size && !(root.desktop && root.desktop.noTour)) startTour();
        // Görüntüleyici ilk kez yerleşti: molekül yeni alana sığdırılır
        if (v) raf(() => { v.resize(); if (!vib.active) fitView(); v.render(); });
      } else {
        refreshStatus();
        if (!mol) refreshMolecule(false);
        refreshList();
      }
      if (v) raf(() => { v.resize(); v.render(); });
    }

    return {
      activate,
      relayout,
      setDocked: (on) => ctx.setDocked && ctx.setDocked(on),
      /** Kurulumun ilk sekmesi (menüden ya da araç şeridinden gelindiğinde) */
      showSetup() { showCtab('job'); },
      pickJob(jobType) { if (!D().JOB[jobType]) return; model.jobType = jobType; if (PB().on(model)) enterPeriodic(); changed(); showCtab('job'); jobSel.focus(); },
      /** Bitmiş son hesabı açar; yoksa false. */
      async openLatest() {
        const cur = results.current && results.current();
        if (cur) return true;
        await refreshList();
        const last = [...rows.values()].filter((r) => r.status === 'done').sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')))[0];
        if (!last) return false;
        await open(last.id);
        return true;
      },
      guide: showGuide,
      tour: startTour,
      refreshMolecule,
      submit,
      open,
      openRecord: (p) => openRecord(recordToRec(p)),
      refreshList,
      loadSetup,
      reportBlock: reportBlockForCurrent,
      fullReport,
      openFullReport,
      reportFreqBlock,
      reportElecBlock,
      reportBlockFor: reportBlock,
      projectRecord,
      setProjectRecords(list) { projectRecs = Array.isArray(list) ? list.filter((p) => p && typeof p.id === 'string') : []; renderStrip(); },
      projectRecords: () => projectRecs.slice(),
      getModel: () => ({ ...model, scf: { ...model.scf }, solvent: { ...model.solvent } }),
      /** Şablonun açık molekül için tahmini (şablon bu moleküle uygun değilse null). */
      estimateTemplate(id) {
        const t = D().TEMPLATES.find((x) => x.id === id);
        if (!t || !mol) return null;
        const m = S().applyTemplate({ ...S().defaultModel(), charge: model.charge, mult: model.mult }, t);
        return S().validate(m, mol).errors.length ? null : S().estimate(m, mol, { threads: resources.threads, memMB: resources.memMB, scale: timingScale() });
      },
      /** Sahnedeki kristalin birim hücresiyle Kristal işi kurar. */
      useCrystal() {
        model.jobType = 'pbc';
        model.pbcCell = null;
        refreshMolecule(true);
        enterPeriodic();
        changed();
        if (!model.pbcCell) toast('Dosyadaki birim hücre okunamadı.', 'error');
        return !!model.pbcCell;
      },
      setModel(patch) {
        const p = patch || {};
        if (p.template) {
          const t = D().TEMPLATES.find((x) => x.id === p.template) || userTemplates.find((x) => x.id === p.template);
          if (t) model = S().applyTemplate(model, t);
        }
        for (const k of ['jobType', 'method', 'xc', 'disp', 'basis', 'charge', 'mult', 'convergence', 'maxcycles', 'ref', 'forces', 'grid', 'df', 'guess', 'etemp',
          'temperature', 'pressure', 'qrrho', 'qrrhoEnthalpy', 'freq0', 'raman', 'ramanNm', 'roa', 'vcd', 'freqScale', 'zpeScale', 'symmetryNumber', 'hessian', 'isotopes',
          'props', 'cubes', 'cubeGrid', 'espDipole', 'field', 'polarBeta', 'polarGamma', 'polarWaves', 'polarRot', 'polarRotWaves', 'optHessian', 'optHessianEvery', 'stableExternal', 'stableFollow', ...PA().SETUP_KEYS, ...XE().SETUP_KEYS, ...MG().SETUP_KEYS, ...AN().SETUP_KEYS, ...CF().SETUP_KEYS, ...CR().SETUP_KEYS, ...LY().SETUP_KEYS, ...PB().SETUP_KEYS]) if (p[k] !== undefined) model[k] = Array.isArray(p[k]) ? JSON.parse(JSON.stringify(p[k])) : p[k];
        if (p.scf) model.scf = { ...model.scf, ...p.scf };
        if (p.solvent) model.solvent = { model: 'none', name: 'water', eps: null, ...model.solvent, ...(p.solvent.eps === undefined ? { eps: null } : {}), ...p.solvent };
        if (model.method === 'dft' && !model.xc) model.xc = 'b3lyp';
        if (S().usesBasis(model.method) && !model.basis) model.basis = 'def2-svp';
        if (model.method === 'dft' && D().FUNCTIONAL[model.xc] && !S().allowedDisp(model).includes(model.disp) && p.disp === undefined) model.disp = D().FUNCTIONAL[model.xc].defDisp;
        if (CR().isDouble(model.method) && !S().allowedDisp(model).includes(model.disp) && p.disp === undefined) model.disp = D().METHOD[model.method].defDisp;
        changed();
        return check();
      },
      validation: () => check(),
      model: () => ({ ...model }),
      estimate: () => (mol ? S().estimate(model, mol, { threads: resources.threads, memMB: resources.memMB, scale: timingScale() }) : null),
      estimateFor: (m, x) => S().estimate(m, x, { threads: resources.threads, memMB: resources.memMB, scale: timingScale() }),
      molecule: () => (mol ? { title: mol.title, natoms: mol.atoms.length, formula: S().formula(mol.atoms.map((a) => a[0])), charge: mol.charge, mult: mol.mult } : null),
      jobs: () => [...rows.values()],
      currentId: () => currentId,
      current: () => results.current(),
      engineReady: () => engineReady,
      frames: () => ({ count: frames.length, index: fi, playing, vib: vib.active, vibLabel: vib.label }),
      results: () => results,
      viewer: () => v,
      displace: (rec, o) => displaceAndRun(rec, o),
      scene: () => scene.state(),
      showOrbital: (item) => results.showOrbital(item),
      /** Protein cebinden kurulan küme: ligand yüksek katman, omurga yerinde (js/calc-layers.js pocketCluster). */
      openCluster: (c, title) => {
        const nel = S().electrons(c.atoms.map((a) => a[0]), c.charge);
        if (currentId) { currentId = null; results.clear(); renderStrip(); }
        setMolecule({ atoms: c.atoms }, { charge: c.charge, mult: c.mult > 1 && c.mult % 2 !== nel % 2 ? c.mult : nel % 2 ? 2 : 1, title });
        LY().resetStructure(model);
        CR().resetStructure(model);
        Object.assign(model, { layersOn: true, layHigh: CR().rangeText(c.high), layCharge: c.ligandCharge, layMult: c.mult || 1, layLow: c.atoms.length > 250 ? 'gfnff' : 'gfn2', constraints: c.frozen.length ? [{ type: 'atom', atoms: c.frozen.slice(), value: null }] : [] });
        if (!LY().JOBS.includes(model.jobType)) model.jobType = 'opt';
        changed();
        showSetupMolecule();
        return { natoms: c.atoms.length, high: c.high.length };
      },
      setCrystal: (c) => { setCrystal(c); return { natoms: mol.atoms.length, title: mol.title }; },
      crystal: () => PB().crystalOf(model, mol),
      setMolecule: (m, o) => { setMolecule(m, o || {}); return { natoms: mol.atoms.length, charge: mol.charge, mult: mol.mult }; },
      openReaction: (rec) => openReaction(rec || results.current()),
      openDiagram: (rec) => openDiagram(rec || results.current()),
      openTable: (o) => openTable(o),
      openKinetics: () => openKinetics(),
      structures: jobStructures,
      openSpecMix: (kind, rec) => openSpecMix(rec || results.current(), kind),
      importFile: (file) => importFile(file),
      refreshStatus: () => refreshStatus(),
      extInput: () => extInput(),
      loadGjf: (name, text) => loadGjf(name, text),
      showExport: (rec, fmt) => showExport(rec || results.current(), fmt),
      exportCurrent: (fmt) => exportCurrent(fmt),
      showConvert: () => showConvert(),
      go,
      togglePlay,
    };
  }

  M3D.CalcUI = { create };
})(typeof window !== 'undefined' ? window : globalThis);
