/* Hesap kılavuzu penceresi ve Hesap ekranının tanıtım turu.
 *
 * Kılavuz: başlangıç adımları, amaca göre hesap seçimi (şablon tek tıkla kurulur), yöntem, temel set, açık
 * moleküle göre süreler, sınırlar, sık hatalar ve kaynakça. Turu ilk açılışta bir kez gösterir; atlanabilir.
 * Uzun metinler burada iki dilde durur (T); liste adları sözlükten çevrilir (js/i18n-en.js).
 */
'use strict';
(function (root) {
  const M3D = (root.M3D = root.M3D || {});
  const D = () => M3D.CalcData || (typeof require === 'function' ? require('./calc-data.js') : null);
  const RF = () => M3D.CalcRefs || (typeof require === 'function' ? require('./calc-refs.js') : null);
  const isEn = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr, en) => (isEn() ? en : tr);

  /* ---------- İçerik ---------- */
  // Amaca göre hesap: [amaç, öneri, şablonlar]
  const goals = () => [
    [T('Yapıyı düzeltmek, en uygun geometriyi bulmak', 'Clean up a structure, find its best geometry'),
      T('Önce GFN2 ile ön iyileştirme, sonra DFT ile standart iyileştirme.', 'Pre-optimize with GFN2, then run the standard DFT optimization.'), ['quick-opt', 'std-opt']],
    [T('Serbest enerji, IR ve Raman spektrumu', 'Free energy, IR and Raman spectra'),
      T('Frekans ancak en düşük enerjili geometride anlamlıdır; iyileştirme ile aynı düzeyde yapılır.', 'Frequencies are meaningful only at a minimum and must use the same level as the optimization.'), ['quick-freq', 'std-optfreq']],
    [T('Çözeltideki molekül', 'A molecule in solution'),
      T('Örtük çözücü modeli (SMD) geometriyi, enerjiyi ve frekansları birlikte etkiler.', 'The implicit solvent model (SMD) acts on geometry, energy and frequencies alike.'), ['solv-optfreq']],
    [T('Tepkime enerjisi, daha doğru enerji', 'Reaction energies, more accurate energies'),
      T('DFT geometrisinde daha büyük temel setle tek nokta. Çift melezler ve CCSD(T) daha doğru, daha yavaştır.', 'A single point with a larger basis set at the DFT geometry. Double hybrids and CCSD(T) are more accurate and slower.'), ['accurate-sp', 'dh-sp', 'ccsdt-sp', 'cbs-comp']],
    [T('Tepkime engeli ve mekanizma', 'Reaction barrier and mechanism'),
      T('Tarama ya da iki uçtan arama ile başlangıç bulun, Geçiş durumu ile inceltin, frekansla tek sanal modu ve IRC ile iki ucu doğrulayın.', 'Find a guess with a scan or a two-ended search, refine it with Transition state, then confirm one imaginary mode with frequencies and both ends with IRC.'), [], ['scan', 'neb', 'ts', 'irc']],
    [T('Renk, UV-Vis ve ışıma', 'Colour, UV-Vis and emission'),
      T('Aralık ayrımlı fonksiyonel yük aktarımı geçişlerini daha güvenilir verir.', 'A range-separated functional treats charge-transfer transitions more reliably.'), ['uvvis', 'emission', 'vibronic', 'soc']],
    [T('Kiral molekülün mutlak yapısı', 'Absolute configuration of a chiral molecule'),
      T('ECD, optik dönme ve VCD ölçümle karşılaştırılır; esnek moleküllerde konformer ortalaması gerekir.', 'Compare ECD, optical rotation and VCD with experiment; flexible molecules need a conformer average.'), ['ecd', 'optrot']],
    [T('NMR kaymaları ve eşleşmeleri', 'NMR shifts and couplings'),
      T('İyileştirilmiş geometride, NMR için hazırlanmış temel setle.', 'At an optimized geometry with a basis set made for NMR.'), ['nmr-hc']],
    [T('Radikaller', 'Radicals'), T('Çokluğu doğru girin (bir eşleşmemiş elektron: 2); EPR g ve A değerlerini verir.', 'Enter the right multiplicity (one unpaired electron: 2); EPR gives g and A values.'), ['epr-rad']],
    [T('Esnek molekül', 'A flexible molecule'), T('Konformer araması en düşük yapıları ve Boltzmann paylarını bulur.', 'A conformer search finds the lowest structures and their Boltzmann weights.'), ['conf-gfn2', 'conf-dft']],
    [T('İki molekül arasındaki etkileşim', 'Interaction between two molecules'), T('Temel set hatası düzeltilmiş etkileşim enerjisi.', 'Interaction energy corrected for basis-set superposition error.'), ['bsse-mp2']],
    [T('Yüzlerce atom', 'Hundreds of atoms'), T('Kuvvet alanı ya da GFN2; önemli bölge için Katmanlar kutusuyla iki düzeyli hesap.', 'A force field or GFN2; use the Layers box for a two-level calculation when one region matters.'), ['large-ff']],
    [T('Kristal, katman, nanotüp', 'Crystal, layer, nanotube'), T('Bant yapısı, durum yoğunluğu ve örgü sabiti. Kristal dosyası açın ya da hazır yapı seçin.', 'Band structure, density of states and lattice constant. Open a crystal file or pick a ready-made structure.'), ['bands', 'eos']],
    [T('Çok sayıda yapıyı hızlıca taramak', 'Screening many structures quickly'),
      T('Öğrenmeli kuvvet alanı: eğitilmiş bir modelden enerji ve kuvvet, kuantum yöntemlerinden kat kat hızlı. Modeli Ayarlar › Hesap motorları bölümünde gösterirsiniz; elektronik özellikler (orbital, dipol, yük) bu yöntemde yoktur, son sonuçları kuantum yöntemiyle doğrulayın.',
        'A machine-learned force field: energies and forces from a trained model, many times faster than quantum methods. You point to the model in Settings \u203a Calculation engines; electronic properties (orbitals, dipole, charges) are not available, so confirm final results with a quantum method.'), ['quick-opt']],
  ];
  const basisRows = () => [
    ['STO-3G, 3-21G', T('Yalnız deneme ve çok kaba geometri', 'Trials and very rough geometries only')],
    ['def2-SVP, 6-31G(d)', T('Geometri ve frekans için iyi başlangıç', 'A good start for geometries and frequencies')],
    ['def2-TZVP, cc-pVTZ', T('Enerji farkları, son sonuçlar', 'Energy differences, final results')],
    ['def2-SVPD, aug-cc-pVDZ', T('Yayılgan işlevli: anyonlar, uyarılmış durumlar, kutuplanabilirlik, optik dönme', 'With diffuse functions: anions, excited states, polarizability, optical rotation')],
    ['pcSseg-1, IGLO-III', T('NMR kaymaları, EPR değerleri', 'NMR shifts, EPR values')],
    ['def2-QZVP, cc-pVQZ', T('Küçük moleküllerde sınır doğruluk; CCSD(T) ve çift melezler', 'Limiting accuracy for small molecules; CCSD(T) and double hybrids')],
  ];
  const limits = () => [
    T('Kuantum hesapları gaz fazında ya da örtük çözücüde tek bir geometriyi verir; oda sıcaklığındaki esnek molekül birçok yapının karışımıdır.', 'A quantum calculation describes one geometry in the gas phase or an implicit solvent; a flexible molecule at room temperature is a mixture of many structures.'),
    T('Farklı düzeylerin toplam enerjileri birbirinden çıkarılmaz: bir tepkimedeki bütün türler aynı yöntem, temel set ve çözücüyle hesaplanır.', 'Never subtract total energies from different levels: all species in a reaction must use the same method, basis set and solvent.'),
    T('DFT serbest enerjilerinde birkaç kcal/mol belirsizlik olağandır; küçük farklara anlam yüklemeyin.', 'A few kcal/mol of uncertainty is normal for DFT free energies; do not read meaning into small differences.'),
    T('Geçiş metalleri, bağ kopması ve ikiz radikallerde tek başvurulu yöntemler yanılabilir: Kararlılık analizi yapın, gerekirse CASSCF / NEVPT2 kullanın.', 'Single-reference methods can fail for transition metals, bond breaking and diradicals: run a stability analysis and use CASSCF / NEVPT2 if needed.'),
    T('Ağır elementlerde def2 setleri çekirdek potansiyeliyle göreli etkileri kapsar; bütün elektronlu hesap için X2C seçin.', 'For heavy elements the def2 sets cover relativistic effects with core potentials; choose X2C for all-electron calculations.'),
  ];
  const steps = () => [
    T('Molekülü arayın, çizin ya da dosyadan açın; Hesap ekranı açık yapıyı kullanır.', 'Search for, draw or open a molecule; the Calculation screen uses the open structure.'),
    T('Yük ve çokluğu denetleyin. Kapalı kabuklu moleküllerde çokluk 1, radikallerde 2 olur.', 'Check charge and multiplicity: 1 for closed-shell molecules, 2 for radicals.'),
    T('Bir şablon seçin ya da iş türü, yöntem ve temel seti kendiniz belirleyin. Tahmini süre Başlat düğmesinin üstünde yazar.', 'Pick a template or choose the job type, method and basis set yourself. The estimated time is shown above the Start button.'),
    T('Başlat\'a basın (Ctrl+Enter). İş arka planda sürer; bu sırada programı kullanabilirsiniz.', 'Press Start (Ctrl+Enter). The job runs in the background while you keep working.'),
    T('Sonuç sekmelerinden enerji, spektrum, orbital ve yüzeylere bakın; Rapora ekle ya da Hesap raporu şablonuyla belge oluşturun.', 'Read energies, spectra, orbitals and surfaces in the result tabs; use Add to report or the Calculation report template to make a document.'),
  ];

  const sections = () => [
    ['start', T('Başlangıç', 'Getting started')], ['goal', T('Hangi hesap?', 'Which calculation?')], ['method', T('Yöntem', 'Method')],
    ['basis', T('Temel set', 'Basis set')], ['time', T('Süreler', 'Run times')], ['limits', T('Sınırlar', 'Limits')],
    ['errors', T('Sık hatalar', 'Common errors')], ['refs', T('Kaynakça', 'References')],
  ];

  /** Bütün kaynaklar, ilk yazarın soyadına göre: [{text, doi}] */
  function allRefs() {
    const f = RF();
    return Object.keys(f.REFS).map((k) => f.entry(k)).sort((a, b) => refName(a).localeCompare(refName(b), 'en'));
  }
  const refName = (e) => String(e.text).split(',')[0].replace(/^(?:\S+\.[\s-]?)+/, '').trim();

  /* ---------- Pencere ---------- */
  /**
   * ctx: { h, modal(cls, title), mol(), estimate(şablon) → {seconds}|null, valid(şablon) → bool, apply(şablon kimliği), pick(iş türü),
   *        tour(), refs() → [{topic, refs}] }
   */
  function open(ctx, section = 'start') {
    const { h } = ctx;
    const m = ctx.modal('calc-guide-dlg', T('Hesap kılavuzu', 'Calculation guide'));
    const nav = h('div', { class: 'calc-guide-nav', role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': T('Bölümler', 'Sections') });
    const pane = h('div', { class: 'calc-guide-pane', role: 'tabpanel', tabindex: '0', id: 'calc-guide-pane' });
    const U = () => M3D.QMUnits;
    const tpl = (id) => D().TEMPLATES.find((t) => t.id === id);
    const est = (t) => { try { return ctx.mol() ? ctx.estimate(t) : null; } catch { return null; } };
    const timeOf = (t) => { const e = est(t); return e ? `≈ ${U().duration(e.seconds)}` : '—'; };
    const p = (text) => h('p', { text });
    const table = (heads, rows) => h('table', { class: 'calc-table calc-guide-table' },
      h('thead', {}, h('tr', {}, ...heads.map((x) => h('th', { scope: 'col', text: x })))), h('tbody', {}, ...rows));
    const useBtn = (t) => h('button', { type: 'button', class: 'btn ghost small', 'data-tpl': t.id, title: t.desc, text: t.name, onclick: () => { m.close(); ctx.apply(t.id); } });

    const body = {
      start: () => [h('ol', { class: 'calc-guide-steps' }, ...steps().map((s) => h('li', { text: s }))),
        h('div', { class: 'calc-actions' }, h('button', { type: 'button', class: 'btn ghost', id: 'calc-guide-tour', text: T('Ekranı tanıt', 'Show me around'), onclick: () => { m.close(); ctx.tour(); } }))],
      goal: () => [p(T('Düğmeye basınca şablon kuruluma yerleşir; hesap siz Başlat\'a basmadan başlamaz.', 'A button puts the template into the setup; nothing runs until you press Start.')),
        ...goals().map(([name, text, ids, jobs]) => h('section', { class: 'calc-guide-goal' }, h('h4', { text: name }), p(text),
          h('div', { class: 'calc-guide-btns' }, ...ids.map(tpl).filter(Boolean).map(useBtn),
            ...(jobs || []).map((k) => h('button', { type: 'button', class: 'btn ghost small', 'data-job': k, text: D().JOB[k].label, onclick: () => { m.close(); ctx.pick(k); } })))))],
      method: () => [p(T('Aşağı indikçe doğruluk ve süre artar.', 'Accuracy and cost grow down the list.')),
        table([T('Yöntem', 'Method'), T('Ne için', 'Use'), T('Boyut', 'Size')], D().METHODS.map((x) => h('tr', {}, h('th', { scope: 'row', text: x.label }), h('td', { text: x.desc }),
          h('td', { class: 'num', text: sizeText(x) }))))],
      basis: () => [p(T('Temel set, orbitallerin yazıldığı işlev kümesidir. Büyüdükçe sonuç yöntemin sınırına yaklaşır; süre hızla artar.', 'A basis set is the set of functions used to write the orbitals. Larger sets approach the limit of the method; cost rises quickly.')),
        table([T('Setler', 'Sets'), T('Ne için', 'Use')], basisRows().map(([a, b]) => h('tr', {}, h('th', { scope: 'row', text: a }), h('td', { text: b }))))],
      time: () => {
        const mol = ctx.mol();
        const list = D().TEMPLATES.filter((t) => t.setup.jobType !== 'pbc').map((t) => ({ t, e: est(t), ok: !mol || ctx.valid(t) }));
        return [p(mol ? T(`Açık molekül (${mol.atoms.length} atom) için bu bilgisayarda beklenen süreler. Biten hesaplarınızla kendiliğinden ayarlanır.`, `Expected times on this computer for the open molecule (${mol.atoms.length} atoms). They adjust to your finished jobs.`)
          : T('Süreleri görmek için bir molekül açın.', 'Open a molecule to see run times.')),
        table([T('Şablon', 'Template'), T('Düzey', 'Level'), T('Süre', 'Time')], list.map(({ t, ok }) => h('tr', {}, h('th', { scope: 'row' }, useBtn(t)), h('td', { text: t.desc }),
          h('td', { class: 'num', text: ok ? timeOf(t) : T('uygun değil', 'not suitable') }))))];
      },
      limits: () => [h('ul', { class: 'calc-guide-list' }, ...limits().map((s) => h('li', { text: s })))],
      errors: () => Object.values(D().ERRORS).filter((x) => x.fix.length).map((x) => h('section', { class: 'calc-guide-goal' }, h('h4', { text: x.title }), h('ul', { class: 'calc-guide-list' }, ...x.fix.map((s) => h('li', { text: s }))))),
      refs: () => {
        const item = (e) => h('li', {}, `${e.text} `, e.doi ? h('span', { class: 'mono', text: `doi:${e.doi}` }) : null);
        const cur = ctx.refs();
        const list = h('ul', { class: 'calc-guide-list' });
        const q = h('input', { type: 'search', placeholder: T('Yazar, dergi ya da yıl', 'Author, journal or year'), 'aria-label': T('Kaynaklarda ara', 'Search references') });
        const all = allRefs();
        const fill = () => { const s = q.value.trim().toLocaleLowerCase('en'); list.replaceChildren(...all.filter((e) => !s || e.text.toLocaleLowerCase('en').includes(s)).map(item)); };
        q.addEventListener('input', fill);
        fill();
        return [...(cur.length ? [h('h4', { text: T('Şu anki kurulumun kaynakları', 'References for the current setup') }), ...cur.map((g) => h('section', {}, h('h5', { text: g.topic }), h('ul', { class: 'calc-guide-list' }, ...g.refs.map(item))))] : []),
          h('h4', { text: T('Bütün kaynaklar', 'All references') }), q, list];
      },
    };
    const show = (key, focus) => {
      for (const b of nav.children) { const on = b.dataset.key === key; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); }
      const title = sections().find((s) => s[0] === key)[1];
      pane.replaceChildren(h('h3', { text: title }), ...body[key]());
      pane.dataset.key = key;
      pane.scrollTop = 0;
    };
    nav.append(...sections().map(([k, label]) => h('button', { type: 'button', role: 'tab', 'data-key': k, 'aria-controls': 'calc-guide-pane', text: label, onclick: () => show(k) })));
    nav.addEventListener('keydown', (ev) => {
      const list = [...nav.children];
      const i = list.findIndex((b) => b.getAttribute('aria-selected') === 'true');
      const j = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[ev.key];
      if (j == null) return;
      ev.preventDefault();
      show(list[(j + list.length) % list.length].dataset.key, true);
    });
    m.body.append(h('div', { class: 'calc-guide' }, nav, pane));
    show(sections().some((s) => s[0] === section) ? section : 'start');
    m.open();
    return m;
  }

  /** Yöntemin pratik boyut sınırı. */
  function sizeText(m) {
    if (m.maxAtoms) return T(`≤ ${m.maxAtoms.toLocaleString('tr-TR')} atom`, `≤ ${m.maxAtoms.toLocaleString('en-US')} atoms`);
    if (m.key === 'ccsd' || m.key === 'ccsd(t)') return T('10–20 atom', '10–20 atoms');
    if (m.family === 'corr') return T('20–60 atom', '20–60 atoms');
    return T('100–200 atom', '100–200 atoms');
  }

  /* ---------- Tanıtım turu ---------- */
  const tourSteps = () => [
    { at: '.calc-mol', title: T('Molekül', 'Molecule'), text: T('Hesap, açık olan yapıyla yapılır. Yük ve çokluk aşağıdadır.', 'Calculations use the open structure. Charge and multiplicity are below.') },
    { at: '.calc-tpl-row', title: T('Şablonlar', 'Templates'), text: T('Hazır kurulumlar: iyileştirme, frekans, spektrum, NMR… Seçince bütün alanlar dolar.', 'Ready-made setups: optimization, frequencies, spectra, NMR… Choosing one fills every field.') },
    { at: '.calc-actions', title: T('Süre ve Başlat', 'Time and Start'), text: T('Tahmini süreyi burada görürsünüz. Başlat\'a basınca iş arka planda sürer.', 'The estimated time appears here. After Start the job runs in the background.') },
    { at: '#calc-jobs', title: T('İşler', 'Jobs'), text: T('Süren ve biten hesaplar burada listelenir. Birine tıklayınca sonuçları açılır.', 'Running and finished calculations are listed here. Click one to open its results.') },
    { at: '#calc-guide-open', title: T('Kılavuz', 'Guide'), text: T('Hangi hesabı seçeceğinizi bilmiyorsanız kılavuza bakın.', 'Open the guide when you are not sure which calculation to choose.') },
  ];

  /**
   * Turu başlatır. ctx: { h, pane (Hesap ekranının kökü), done() }. Ekranı kilitlemez; Esc ve "Turu geç" kapatır.
   * Döner: { close() }
   */
  function tour(ctx) {
    const { h, pane } = ctx;
    const old = pane.querySelector('.calc-tour');
    if (old && old._close) old._close();
    const list = tourSteps().map((s) => ({ ...s, el: pane.querySelector(s.at) })).filter((s) => s.el);
    let i = 0;
    const title = h('h4', { id: 'calc-tour-title' });
    const text = h('p');
    const count = h('span', { class: 'muted' });
    const back = h('button', { type: 'button', class: 'btn ghost small', text: T('Geri', 'Back'), onclick: () => go(i - 1) });
    const next = h('button', { type: 'button', class: 'btn primary small', onclick: () => (i === list.length - 1 ? close() : go(i + 1)) });
    const skip = h('button', { type: 'button', class: 'btn ghost small', text: T('Turu geç', 'Skip'), onclick: () => close() });
    const card = h('div', { class: 'calc-tour', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'calc-tour-title' }, h('div', { 'aria-live': 'polite' }, title, text), h('div', { class: 'calc-tour-foot' }, count, skip, back, next));
    const place = () => {
      const s = list[i];
      if (!s || !s.el.isConnected) return;
      const box = pane.getBoundingClientRect();
      const r = s.el.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const gap = 10;
      // Yer sırası: sağ, üst, alt; hedefin üstünü örtmez
      let x = r.right + gap;
      let y = r.top;
      if (x + c.width > box.right - gap) { x = r.left; y = r.top - c.height - gap; if (y < box.top + gap) y = r.bottom + gap; }
      card.style.left = `${Math.round(Math.max(gap, Math.min(x - box.left, box.width - c.width - gap)))}px`;
      card.style.top = `${Math.round(Math.max(gap, Math.min(y - box.top, box.height - c.height - gap)))}px`;
    };
    const go = (k) => {
      if (list[i]) list[i].el.classList.remove('calc-tour-target');
      i = Math.max(0, Math.min(list.length - 1, k));
      const s = list[i];
      s.el.classList.add('calc-tour-target');
      s.el.scrollIntoView({ block: 'nearest' });
      title.textContent = s.title;
      text.textContent = s.text;
      count.textContent = `${i + 1} / ${list.length}`;
      back.disabled = i === 0;
      next.textContent = i === list.length - 1 ? T('Bitti', 'Done') : T('İleri', 'Next');
      place();
    };
    const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } };
    const ro = root.ResizeObserver ? new root.ResizeObserver(place) : null;
    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      if (list[i]) list[i].el.classList.remove('calc-tour-target');
      card.remove();
      pane.ownerDocument.removeEventListener('keydown', onKey, true);
      if (ro) ro.disconnect();
      if (ctx.done) ctx.done();
    }
    card._close = close;
    if (!list.length) { close(); return { close }; }
    pane.append(card);
    pane.ownerDocument.addEventListener('keydown', onKey, true);
    if (ro) ro.observe(pane);
    go(0);
    return { close };
  }

  /* ---------- Yardımcı (Mol) ---------- */
  const plain = (x) => String(x || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ğ/g, 'g').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/ü/g, 'u');
  const FREQ_WORD = /(frek|freq|termo|titres)/;
  // Serbest metinden iş türü; sıra önemlidir (özel işler genel sözcüklerden önce gelir)
  const JOB_WORDS = [
    [/^(sp$|teknokta|enerji$|singlepoint)/, { jobType: 'sp' }],
    [/^(anharmon|vpt2|ustton)/, { jobType: 'vpt2' }],
    [/^(vibron|franckcondon|huangrhys)/, { jobType: 'vibronic' }],
    [/^(optikdonme|optikcevirme|ozgulcevirme|ord$|opticalrot)/, { jobType: 'polar', polarRot: true }],
    [/^(soc$|spinyorunge|tekliuclu|fosfor|spinorbit)/, { jobType: 'td', tdSoc: true, tdSpin: 'both', tdTarget: 'vertical' }],
    [/^(floresan|emisyon|yayin|isima|fluoresc|emission|uyarilmisdurumiyilestir|uyarilmisdurumgeometri)/, { jobType: 'td', tdTarget: 'opt' }],
    [/^(uv|gorunurbolge|sogurma|absorp|ecd|cd$|dairesel|uyaril|td$|tddft|excited)/, { jobType: 'td', tdTarget: 'vertical' }],
    [/^(nmr|kimyasalkayma|manyetikperde)/, { jobType: 'nmr' }],
    [/^(epr|esr|gtensor|asiriince)/, { jobType: 'epr' }],
    [/^(konformer|conform|konformasyon)/, { jobType: 'conformers' }],
    [/^(neb|ikiuctan|gerilmisbant)/, { jobType: 'neb' }],
    [/^(irc|tepkimeyolu|reaksiyonyolu|tepkimekoordinat)/, { jobType: 'irc' }],
    [/^(ts$|gecisdurum|gecishali|transition)/, { jobType: 'ts' }],
    [/^(tarama|scan|pestarama|enerjiyuzeyi)/, { jobType: 'scan' }],
    [/^(md$|dinamik|molekulerdinamik|benzetim|simulasyon)/, { jobType: 'md' }],
    [/^(kristal|bant|periyodik|dos$|durumyogunlugu|orgusabit|pbc)/, { jobType: 'pbc' }],
    [/^(cas|nevpt|aktifuzay|cokbasvuru)/, { jobType: 'casscf' }],
    [/^(eom|iyonlasma|iyonizasyon|elektronilgi|ipea|fotoelektron)/, { jobType: 'ipea' }],
    [/^(bilesik|cbs|composite|olusumenta|olusumisi)/, { jobType: 'composite' }],
    [/^(etkilesim|bsse|counterpoise|baglanmaen)/, { jobType: 'bsse' }],
    [/^(kiriksimetri|brokensym|jeslesme)/, { jobType: 'bs' }],
    [/^(kutup|polar|alfa|alpha|hiperkutup)/, { jobType: 'polar' }],
    [/^(kararl|stab|scfkararl)/, { jobType: 'stable' }],
    [/^(opt|iyilestir|optimiz|geometri)/, (k) => ({ jobType: FREQ_WORD.test(k) ? 'optfreq' : 'opt' })],
    [FREQ_WORD, { jobType: 'freq' }],
    [/^(ir$|irspek|raman|kizilotesi)/, { jobType: 'optfreq' }],
  ];
  /** "iyileştirme + frekans", "UV-Vis", "geçiş durumu" → kurulum alanları; tanınmazsa null. */
  function jobFromText(text) {
    const k = plain(text).replace(/[^a-z0-9]/g, '');
    if (!k) return null;
    const lab = D().JOB_TYPES.find((j) => j.key === k || plain(j.label).replace(/[^a-z0-9]/g, '') === k);
    if (lab) return { jobType: lab.key };
    const hit = JOB_WORDS.find(([re]) => re.test(k));
    return hit ? { ...(typeof hit[1] === 'function' ? hit[1](k) : hit[1]) } : null;
  }
  // Amaç metninde aranacak ek sözcükler (goals() sırasıyla)
  const GOAL_WORDS = ['geometri yapi iyilestirme', 'serbest gibbs entalpi entropi ir raman titresim frekans kizilotesi zpe termokimya', 'cozelti cozucu su icinde pka', 'tepkime reaksiyon enerji dogru hassas olusum',
    'engel aktivasyon gecis mekanizma yol kinetik hiz', 'renk rengi uv gorunur sogurma floresan fosforesans isima uyarilmis bosluk triplet', 'kiral mutlak ecd vcd optik donme cevirme enantiyomer', 'nmr kayma eslesme spektrum c13 h1',
    'radikal epr esr spin eslesmemis', 'esnek konformer konformasyon boltzmann', 'etkilesim baglanma hidrojen bag dimer istiflenme', 'buyuk protein yuzlerce kuvvet alani cep enzim', 'kristal kati bant yari iletken nanotup katman periyodik metal orgu', 'tarama taramak ogrenmeli ogrenme makine model yapay sinir cok sayida hizli binlerce'];
  /** Amaca en yakın öneriler: [{amac, oneri, sablonlar, is_turleri}]; eşleşme yoksa hepsi. */
  function advise(text) {
    const words = plain(text).split(/[^a-z0-9]+/).filter((w) => w.length > 1);
    const list = goals();
    const bags = list.map(([name], i) => `${plain(name)} ${GOAL_WORDS[i] || ''}`.split(/[^a-z0-9]+/).filter((b) => b.length > 1));
    // Dört harflik ortak başlangıç eşleşmedir (ekler yüzünden); çok amaçta geçen sözcüğün ağırlığı azdır
    const same = (w, b) => b === w || (Math.min(w.length, b.length) >= 4 && (b.startsWith(w) || w.startsWith(b)));
    const hits = words.map((w) => bags.map((bag) => bag.some((b) => same(w, b))));
    const rows = list.map(([name, tip, ids, jobs], i) => {
      const score = hits.reduce((s, row) => s + (row[i] ? 1 / row.filter(Boolean).length ** 2 : 0), 0);
      return { score, amac: name, oneri: tip, sablonlar: ids || [], isler: jobs || [] };
    });
    const best = Math.max(...rows.map((r) => r.score));
    return (best > 0 ? rows.filter((r) => r.score >= 0.5 * best).sort((a, b) => b.score - a.score).slice(0, 3) : rows).map(({ score, ...r }) => r);
  }

  M3D.CalcGuide = { open, tour, goals, basisRows, limits, steps, tourSteps, sections, allRefs, sizeText, jobFromText, advise };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcGuide;
})(typeof window !== 'undefined' ? window : globalThis);
