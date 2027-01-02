/*
 * ADMET çalışma ekranı (M3D.AdmetStudio): solda molekül özeti, sağda kategori kategori uç nokta
 * sonuçları. Hesap js/admet-core.js'te, uç nokta tanımları js/admet-endpoints.js'tedir; burada
 * yalnız ekran vardır.
 *
 *   AdmetStudio.create({ els:{ pane }, toast, getCurrent, saveOutput, exportPDF, log, close,
 *                        version, company, addToReport })
 *     → { activate, deactivate, run, state, result }
 *
 * Kurallar: hiçbir sayı uydurulmaz; yöntemi olmayan uç nokta "Hesaplanmadı" satırı olarak
 * nedeniyle görünür. Renk yalnız eşiği ve kaynağı belli olan satırlarda kullanılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const LOC = () => (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
  const tr = (s) => (s && M3D.I18N && M3D.I18N.t ? M3D.I18N.t(s) : s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v, d = 2) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
    const x = Math.abs(v) < 0.5 / 10 ** d ? 0 : v;   // eksi sıfır yazılmaz
    return x.toLocaleString(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d });
  };

  const NOTE = 'Bu sayfadaki değerler yapıdan hesaplanan kestirimlerdir: deneysel ölçüm, klinik karar ya da ilaç güvenliği sonucu değildir. Her satırda yöntem ve kaynağı yazar; yöntemi olmayan uç noktalar "Hesaplanmadı" olarak gösterilir.';

  const SVGS = {
    run: '<path d="M7.500 5v14l11-7z" fill="currentColor"/>',
    csv: '<path d="M5 4h11l3.500 3.500V20H5z"/><path d="M8.500 12h7M8.500 15.500h7"/>',
    pdf: '<path d="M5 4h11l3.500 3.500V20H5z"/><path d="M8.500 11.500v5M8.500 11.500h2a1.300 1.300 0 0 1 0 2.600h-2M13.500 16.500v-5h1.500a2.500 2.500 0 0 1 0 5z"/>',
    report: '<path d="M4 5h16v11h-8.500L7.500 20v-4H4z"/><path d="M7.500 9h9M7.500 12.300h6"/>',
    copy: '<rect x="8.500" y="3.500" width="12" height="14" rx="1.500"/><path d="M15.500 20.500h-12v-14"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500"/><circle cx="12" cy="7.800" r=".8" fill="currentColor"/>',
  };
  const icn = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SVGS[k]}</svg>`;

  function create(env) {
    const h = M3D.h;
    const EP = M3D.AdmetEndpoints;
    const Core = M3D.AdmetCore;
    const { pane } = env.els;
    const X = {};
    let built = false;
    let seq = 0;
    let solo = true;   // ekran açıkken yalnız bu sayfa görünür; istenince bütün paneller açılır
    const S = {
      ph: 7.4,
      facts: null,
      result: null,
      busy: false,
      error: '',
      name: '',
      filter: 'all',
      query: '',
      open: new Set(['phys', 'med', 'abs']),
      detail: null,           // açık satırın kimliği
      at: null,
      tab: 'one',             // 'one' tek molekül · 'batch' toplu tarama
      view: 'table',          // 'table' sonuç tabloları · 'radar' kural radarları
      rule: 'lipinski',       // kural radarında seçili süzgeç
      batch: { text: '', rows: [], busy: false, done: 0, total: 0, stop: false, sort: 'name', desc: false, heat: true, only: false, error: '' },
    };

    /* ---------------- İskelet ---------------- */
    function build() {
      built = true;
      pane.textContent = '';
      const btn = (key, label, title, on, cls = '') => h('button', { type: 'button', class: `admet-btn ${cls}`.trim(), title: tr(title || label), onclick: on },
        h('span', { class: 'ic', html: icn(key) }), h('span', { text: tr(label) }));

      X.status = h('span', { class: 'admet-state', text: tr('Molekül bekleniyor') });
      X.meta = h('span', { class: 'admet-meta muted' });
      X.head = h('header', { class: 'admet-head' },
        h('div', { class: 'admet-title' },
          h('h2', { text: tr('ADMET çalışma ekranı') }),
          X.status, X.meta),
        h('div', { class: 'admet-acts' },
          btn('run', 'Yeniden hesapla', 'Açık molekül için bütün uç noktaları yeniden hesapla', () => run(), 'primary'),
          btn('csv', 'CSV', 'Sonuçları CSV olarak kaydet (uç nokta kimliği, birim, yöntem, kaynak)', () => save('csv')),
          btn('csv', 'JSON', 'Sonuçları kanıtıyla JSON olarak kaydet', () => save('json')),
          btn('pdf', 'PDF', 'Sonuç raporunu PDF olarak kaydet', () => save('pdf')),
          btn('report', 'Rapora ekle', 'Sonuçları proje raporuna bölüm olarak ekle', () => addReport()),
          btn('info', 'Ekran', 'Panel ve pH seçenekleri', (e) => paneMenu(e.currentTarget)),
          btn('x', 'Kapat', 'Ekranı kapat', () => env.close && env.close())));

      X.tabs = h('div', { class: 'admet-tabs', role: 'tablist' },
        ...[['one', 'Tek molekül'], ['batch', 'Toplu tarama']].map(([id, label]) => h('button', {
          type: 'button', class: `admet-tab${S.tab === id ? ' on' : ''}`, role: 'tab', 'aria-selected': String(S.tab === id),
          text: tr(label), onclick: () => { S.tab = id; paint(); },
        })));
      X.side = h('aside', { class: 'admet-side' });
      X.main = h('section', { class: 'admet-main' });
      X.grid = h('div', { class: 'admet-grid' }, X.side, X.main);
      X.batch = h('section', { class: 'admet-batch' });
      pane.append(X.head, h('p', { class: 'admet-note', text: tr(NOTE) }), X.tabs, X.grid, X.batch);
    }

    /* ---------------- Hesap ---------------- */
    function inputOf() {
      const c = env.getCurrent && env.getCurrent();
      if (!c) return null;
      if (c.info && c.info.isMacro) return { big: true };
      const smiles = (c.entry && (c.entry.smiles || (c.entry.meta && c.entry.meta.smiles))) || '';
      const mb = c.molblock || (c.entry && c.entry.format === 'mol' ? c.entry.data : '');
      const input = smiles || mb || (c.entry && c.entry.data) || '';
      return { input, name: (c.entry && (c.entry.name || (c.entry.meta && c.entry.meta.title))) || '' };
    }

    async function run() {
      const src = inputOf();
      if (!src) { setStatus(tr('Molekül bekleniyor'), ''); S.result = null; paint(); return; }
      if (src.big) { setStatus(tr('Bu ekran küçük moleküller içindir'), tr('Açık yapı çok büyük (biyomolekül).')); S.result = null; paint(); return; }
      if (!src.input) { setStatus(tr('Yapı okunamadı'), ''); S.result = null; paint(); return; }
      const my = ++seq;
      S.busy = true;
      S.error = '';
      S.name = src.name;
      setStatus(tr('Hesaplanıyor…'), '');
      paint();
      try {
        const facts = await M3D.ChemEngine.admetFacts(src.input, S.ph);
        if (my !== seq) return;
        if (!facts) throw new Error(tr('Yapı okunamadı.'));
        S.facts = facts;
        S.result = Core.run(facts, { ph: S.ph });
        S.at = new Date();
        S.busy = false;
        if (env.log) {
          env.log({ kind: 'admet', text: `ADMET çözümlemesi: ${S.name || facts.formula || ''}`.trim(), detail: `${S.result.counts.computed} uç nokta hesaplandı` });
        }
      } catch (e) {
        if (my !== seq) return;
        S.busy = false;
        S.result = null;
        S.error = (e && e.message) || String(e);
      }
      paint();
    }

    function setStatus(text, meta) {
      if (!X.status) return;
      X.status.textContent = text;
      X.meta.textContent = meta || '';
    }

    /* ---------------- Sol sütun: molekül özeti ---------------- */
    function sideHTML() {
      const f = S.facts;
      const r = S.result;
      X.side.textContent = '';
      if (!f) {
        X.side.append(h('p', { class: 'muted', text: tr('Bir molekül açın; özet ve sonuçlar burada görünür.') }));
        return;
      }
      // 2B yapı
      let svg = '';
      try {
        if (f.molblock2D && M3D.Formula2D) {
          const mol = M3D.Formula2D.parseMolblock(f.molblock2D);
          if (mol && mol.atoms.length) svg = (M3D.Formula2D.render(mol, { mode: 'skeletal', colored: true }) || {}).svg || '';
        }
      } catch { svg = ''; }
      X.side.append(h('div', { class: 'admet-side-h', text: tr('Özet') }));
      if (r && r.warnings && r.warnings.length) {
        X.side.append(h('ul', { class: 'admet-warn' }, ...r.warnings.map((w) => h('li', { text: tr(w) }))));
      }
      X.side.append(h('div', { class: 'admet-card' },
        h('div', { class: 'admet-card-h', text: tr('Yapı') }),
        svg ? h('div', { class: 'admet-2d', html: svg })
          : h('p', { class: 'note', text: tr('Yapı çizilemedi; tanımlayıcılar yine de hesaplandı.') }),
        h('dl', { class: 'admet-ids' },
          ...idRow(tr('Ad'), S.name || '—'),
          ...idRow(tr('Formül'), f.formula || '—'),
          ...idRow(tr('Kanonik SMILES'), f.smiles || '—', 'mono wrap'),
          ...idRow(tr('InChIKey'), f.inchikey || tr('üretilemedi'), 'mono'),
          ...idRow(tr('Kütle'), `${fmt(f.d && f.d.amw, 2)} g/mol`),
          ...idRow(tr('Formal yük'), String(f.charge == null ? '—' : f.charge)),
          ...idRow(tr('Stereomerkez'), `${f.d ? f.d.NumAtomStereoCenters : '—'}${f.d && f.d.NumUnspecifiedAtomStereoCenters ? ` (${f.d.NumUnspecifiedAtomStereoCenters} ${tr('belirsiz')})` : ''}`)),
        h('div', { class: 'admet-side-acts' },
          h('button', { type: 'button', class: 'btn ghost small', text: tr('SMILES kopyala'), onclick: () => copy(f.smiles) }),
          h('button', { type: 'button', class: 'btn ghost small', text: tr('Yapıyı kaydet'), onclick: () => save('mol') }))));

      // Radar
      if (r && M3D.Radar) {
        const v = {
          logP: f.d.CrippenClogP, mw: f.d.amw, tpsa: f.d.tpsa, logS: f.logS,
          fsp3: f.d.FractionCSP3, rotatable: f.d.NumRotatableBonds,
        };
        const axes = M3D.Radar.axes(v);
        X.side.append(h('div', { class: 'admet-card' },
          h('div', { class: 'admet-card-h', text: tr('Özellik radarı') }),
          h('div', { class: 'admet-radar', html: M3D.Radar.svg(axes, { size: 250, t: tr, fmt: (x, d) => fmt(x, d) }) }),
          h('div', { class: 'admet-legend' },
            h('span', { class: 'lg band' }, h('i', {}), h('span', { text: tr('Sık görülen aralık') })),
            h('span', { class: 'lg mol' }, h('i', {}), h('span', { text: tr('Bu molekül') }))),
          h('p', { class: 'note', text: tr('Yeşil bant, ağızdan alınan ilaçlarda sık görülen aralıktır (Daina, Michielin, Zoete 2017). Eksik değer sıfır sayılmaz, eksen boş bırakılır.') }),
          h('ul', { class: 'admet-axes' }, ...axes.map((a) => h('li', {},
            h('span', { class: 'k', text: tr(a.label) }),
            h('span', { class: `v ${a.state === 'in' ? 'in' : a.state ? 'out' : ''}`, text: a.value == null ? '—' : `${fmt(a.value, a.d)}${a.unit ? ` ${a.unit}` : ''}` }),
            h('span', { class: 'r muted', text: `${fmt(a.lo, a.d)} – ${fmt(a.hi, a.d)}` }))))));
      }
    }
    const idRow = (k, v, cls) => [h('dt', { text: k }), h('dd', { class: cls || '', text: v, 'data-noi18n': cls && cls.includes('mono') ? '' : null })];

    /* ---------------- Sağ sütun: uç noktalar ---------------- */
    function mainHTML() {
      X.main.textContent = '';
      if (S.busy) { X.main.append(h('p', { class: 'muted', text: tr('Hesaplanıyor…') })); return; }
      if (S.error) { X.main.append(h('p', { class: 'error-text', text: S.error })); return; }
      const r = S.result;
      if (!r) {
        X.main.append(h('div', { class: 'admet-empty' },
          h('p', { text: tr('Bir molekül açtığınızda fizikokimyasal özellikler, ilaç benzerliği süzgeçleri, emilim, dağılım, metabolizma, atılım ve toksisite uç noktaları burada listelenir.') }),
          h('p', { class: 'note', text: tr('Yöntemi olmayan uç noktalar da listelenir: neden hesaplanmadığı satırda yazar.') })));
        return;
      }
      // Üst kart: SMILES (büyük) + dışa aktarma
      X.main.append(h('div', { class: 'admet-top' },
        h('code', { class: 'admet-top-s mono', text: r.smiles, 'data-noi18n': '' }),
        h('div', { class: 'admet-top-a' },
          h('button', { type: 'button', class: 'admet-dl', text: tr('CSV indir'), onclick: () => save('csv') }),
          h('button', { type: 'button', class: 'btn ghost small', text: tr('Kopyala'), onclick: () => copy(r.smiles) }))));

      // Alt sekmeler: sonuç tabloları · kural radarları
      const sub = (id, label) => h('button', {
        type: 'button', class: `admet-sub-t${S.view === id ? ' on' : ''}`, role: 'tab', 'aria-selected': String(S.view === id),
        text: tr(label), onclick: () => { S.view = id; paint(); },
      });
      X.main.append(h('div', { class: 'admet-sub', role: 'tablist' }, sub('table', 'Sonuç tabloları'), sub('radar', 'Kural radarları')));

      if (S.view === 'radar') { X.main.append(ruleView()); return; }

      const chip = (id, label) => h('button', {
        type: 'button', class: `admet-chip${S.filter === id ? ' on' : ''}`, text: tr(label),
        onclick: () => { S.filter = id; paint(); },
      });
      X.main.append(h('div', { class: 'admet-filters' },
        chip('all', 'Hepsi'),
        chip('ok', 'Hesaplananlar'),
        chip('concern', 'Kaygı verenler'),
        chip('none', 'Hesaplanmayanlar'),
        h('input', {
          type: 'search', class: 'admet-search', placeholder: tr('Uç nokta ara'), value: S.query,
          oninput: (e) => { S.query = e.target.value; paintSections(); },
        }),
        h('span', { class: 'admet-counts muted', text: `${r.counts.computed} / ${r.counts.total} ${tr('uç nokta hesaplandı')}` })));

      X.secs = h('div', { class: 'admet-secs' });
      X.main.append(X.secs);
      paintSections();
    }

    function visible(rows) {
      const q = S.query.trim().toLocaleLowerCase(LOC());
      return rows.filter((r) => {
        if (S.filter === 'ok' && r.status !== 'ok') return false;
        if (S.filter === 'none' && r.status !== 'none') return false;
        if (S.filter === 'concern' && !(r.flag === 'bad' || r.flag === 'warn')) return false;
        if (q && !`${tr(r.name)} ${r.id}`.toLocaleLowerCase(LOC()).includes(q)) return false;
        return true;
      });
    }

    function paintSections() {
      if (!X.secs || !S.result) return;
      X.secs.textContent = '';
      const byCat = Core.byCat(S.result);
      for (const cat of EP.CATS) {
        const rows = byCat.get(cat.id) || [];
        const show = visible(rows);
        const done = rows.filter((x) => x.status === 'ok').length;
        const bad = rows.filter((x) => x.flag === 'bad').length;
        const open = S.open.has(cat.id);
        const det = h('details', { class: `admet-sec c-${cat.id}`, open: open || null },
          h('summary', {},
            h('span', { class: 'admet-sec-n', text: tr(cat.name) }),
            h('span', { class: 'admet-sec-c', text: `${done} / ${rows.length}` }),
            bad ? h('span', { class: 'admet-badge bad', text: `${bad} ${tr('kaygı')}` }) : null,
            rows.length - done ? h('span', { class: 'admet-badge none', text: `${rows.length - done} ${tr('hesaplanmadı')}` }) : null,
            h('span', { class: 'admet-chev', html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>' })),
          h('div', { class: 'admet-sec-b' },
            h('p', { class: 'note', text: tr(cat.info) }),
            show.length ? table(show) : h('p', { class: 'muted', text: tr('Süzgece uyan uç nokta yok.') }),
            ...extra(cat.id)));
        det.addEventListener('toggle', () => { if (det.open) S.open.add(cat.id); else S.open.delete(cat.id); });
        X.secs.append(det);
      }
    }

    /** Satır ızgarası: geniş ekranda iki-üç sütun, ayrıntı satırı bütün genişliği kaplar. */
    function table(rows) {
      const g = h('div', { class: 'admet-rows', role: 'list' });
      for (const r of rows) g.append(...rowEls(r));
      return g;
    }

    function valueText(r) {
      if (r.status === 'none') return '—';
      if (r.text) return tr(r.text);
      if (r.value == null) return '—';
      return fmt(r.value, r.dec);
    }

    function rowEls(r) {
      const m = r.method && EP.METHODS[r.method];
      const open = S.detail === r.id;
      const toggle = () => { S.detail = open ? null : r.id; paintSections(); };
      const main = h('div', {
        class: `admet-row${r.status === 'none' ? ' off' : ''}${open ? ' open' : ''}`,
        role: 'listitem', tabindex: '0', 'aria-expanded': String(open), 'data-id': r.id,
        onclick: toggle,
        onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } },
      },
      h('span', { class: 'n' }, h('span', { class: 'nm', text: tr(r.name) }), r.sub ? h('span', { class: 'sub muted', text: tr(r.sub) }) : null),
      h('span', { class: 'v' },
        h('span', { class: `val${r.status === 'none' ? ' none' : ''}`, text: r.status === 'none' ? tr('Hesaplanmadı') : valueText(r) }),
        r.unit && r.status !== 'none' ? h('span', { class: 'u muted', text: r.unit }) : null),
      h('span', { class: `dot ${r.flag || (r.status === 'none' ? 'off' : 'plain')}`, title: r.flag ? tr(flagTitle(r)) : tr(r.status === 'none' ? 'Hesaplanmadı' : 'Eşiği yayımlanmamış uç nokta') }),
      h('button', {
        type: 'button', class: 'admet-q', text: '?',
        'aria-label': `${tr(r.name)} — ${tr('yöntem ve kaynak')}`,
        title: m ? `${tr(m.name)} — ${m.source}` : tr(r.why || 'Bu uç nokta için yöntem yok.'),
        onclick: (e) => { e.stopPropagation(); toggle(); },
      }));
      if (!open) return [main];
      return [main, h('div', { class: 'admet-detail' }, detail(r, m))];
    }

    const flagTitle = (r) => (r.flag === 'good' ? 'Eşiğin iyi yanında' : r.flag === 'warn' ? 'Sınırda' : 'Eşiğin kaygı veren yanında');

    function detail(r, m) {
      const box = h('div', { class: 'admet-dbox' });
      box.append(h('p', { class: 'admet-d-info', text: tr(r.info || '') }));
      if (r.status === 'none') {
        box.append(h('p', { class: 'admet-why', text: tr(r.why || 'Bu uç nokta için yöntem yok.') }));
      }
      if (r.detail && Array.isArray(r.detail.viol) && r.detail.viol.length) {
        box.append(h('div', { class: 'admet-d-row' }, h('span', { class: 'k', text: tr('İhlal edilen ölçütler') }),
          h('span', { class: 'v', text: r.detail.viol.map((x) => tr(x)).join(' · ') })));
      }
      if (r.detail && Array.isArray(r.detail.checks)) {
        box.append(h('ul', { class: 'admet-checks' }, ...r.detail.checks.map((c) => h('li', { class: c.ok ? 'ok' : 'no' }, h('span', { text: tr(c.t) })))));
      }
      if (r.detail && Array.isArray(r.detail.hits) && r.detail.hits.length) {
        box.append(h('ul', { class: 'admet-hits' }, ...r.detail.hits.map((g) => h('li', {},
          h('span', { class: 'hn', text: typeof g === 'string' ? g : g.n }),
          typeof g === 'object' && g.mech ? h('span', { class: 'hm muted', text: g.mech }) : null))));
      }
      if (r.detail && Array.isArray(r.detail.terms)) {
        box.append(h('div', { class: 'admet-terms' }, ...r.detail.terms.map((t) => h('div', { class: 'tm' },
          h('span', { class: 'k', text: tr(t.label) }),
          h('span', { class: 'b' }, h('i', { style: `width:${Math.round((t.t == null ? 0 : t.t) * 100)}%` })),
          h('span', { class: 'v', text: `${t.value == null ? '—' : fmt(t.value, 2)} → ${t.t == null ? '—' : fmt(t.t, 2)}` })))));
      }
      if (r.thr) box.append(kv('Eşik', `${tr(r.thr)}${r.thrSrc ? ` (${r.thrSrc})` : ''}`));
      if (r.ad) box.append(kv('Uygulanabilirlik alanı', `${adName(r.ad.status)} — ${tr(r.ad.why || '')}`));
      if (m) {
        box.append(h('div', { class: 'admet-method' },
          h('div', { class: 'mh', text: `${tr('Yöntem')}: ${tr(m.name)}` }),
          kv('Nasıl hesaplanır', m.basis),
          kv('Kaynak', m.source),
          kv('Sınırlar', m.limits),
          kv('Kapsam', m.scope),
          kv('Kapsam dışı', m.outScope)));
      }
      return box;
    }
    const kv = (k, v) => h('div', { class: 'admet-d-row' }, h('span', { class: 'k', text: tr(k) }), h('span', { class: 'v', text: tr(v || '') }));
    const adName = (s) => tr(s === 'in' ? 'Alan içinde' : s === 'out' ? 'Alan dışında' : s === 'edge' ? 'Sınırda' : 'Bilinmiyor');

    /* ---------------- Kural radarları ---------------- */
    /** Seçilen süzgecin eksenleri: yayımlanmış alt/üst sınır bandı ve molekülün çokgeni. */
    function ruleView() {
      const box = h('div', { class: 'admet-rules' });
      box.append(h('div', { class: 'admet-rule-tabs', role: 'tablist' }, ...Core.RULE_IDS.map((id) => h('button', {
        type: 'button', class: `admet-rule-t${S.rule === id ? ' on' : ''}`, role: 'tab', 'aria-selected': String(S.rule === id),
        text: tr(Core.RULE_AXES[id].name), onclick: () => { S.rule = id; paint(); },
      }))));
      const R = Core.ruleRadar(S.rule, S.facts);
      if (!R) return box;
      const miss = R.axes.filter((a) => a.value == null).length;
      box.append(h('div', { class: 'admet-card' },
        h('div', { class: 'admet-card-h' },
          h('span', { text: tr(R.name) }),
          h('span', { class: 'admet-src muted', text: R.src, 'data-noi18n': '' })),
        h('div', { class: 'admet-legend top' },
          h('span', { class: 'lg band' }, h('i', {}), h('span', { text: tr('Üst sınır') })),
          R.axes.some((a) => a.lo != null) ? h('span', { class: 'lg low' }, h('i', {}), h('span', { text: tr('Alt sınır') })) : null,
          h('span', { class: 'lg mol' }, h('i', {}), h('span', { text: tr('Bu molekül') }))),
        h('div', { class: 'admet-rule-svg', html: ruleSVG(R) }),
        h('div', { class: 'admet-axrows' }, ...R.axes.map(axRow)),
        h('p', {
          class: 'note',
          text: tr('Eksenler ölçütün yayımlanmış sınırlarına göre ölçeklenir; yeşil bant ölçütün izin verdiği aralıktır. Alt sınırı olmayan ölçütte bant eksenin başından başlar. Eksik değer sıfır sayılmaz, o eksen çizilmez.')
            + (miss ? ` ${tr('Bu radarda çizilmeyen eksen var.')}` : ''),
        })));
      return box;
    }

    /** Yayımlanmış sınırın okunur yazımı: "200 ≤ ölçüt ≤ 600", "ölçüt ≤ 140", "ölçüt ≥ 5". */
    const num1 = (x) => fmt(x, Number.isInteger(x) ? 0 : 1);
    function limText(a, what) {
      if (a.lo != null && a.hi != null) return `${num1(a.lo)} ≤ ${what} ≤ ${num1(a.hi)}`;
      if (a.hi != null) return `${what} ≤ ${num1(a.hi)}`;
      if (a.lo != null) return `${what} ≥ ${num1(a.lo)}`;
      return '';
    }

    const axRow = (a) => h('div', { class: `admet-ax${a.ok === false ? ' no' : a.ok ? ' ok' : ''}` },
      h('span', { class: 'n', text: tr(a.k) }),
      h('span', { class: 'v', text: a.value == null ? '—' : `${fmt(a.value, Number.isInteger(a.value) ? 0 : 2)}${a.unit ? ` ${a.unit}` : ''}` }),
      h('span', { class: 'r muted', text: limText(a, tr('ölçüt')) }),
      h('span', { class: 'ok', text: a.ok == null ? '—' : a.ok ? '✓' : '✗' }));

    /** Radar çizimi: dairesel ızgara, üst/alt sınır alanları, molekül çokgeni ve eksen etiketleri. */
    function ruleSVG(R) {
      const n = R.axes.length;
      const W = 620;
      const H = n > 6 ? 520 : 460;
      const cx = W / 2;
      const cy = H / 2 + 6;
      const R0 = n > 6 ? 168 : 150;
      const ang = (i) => (-90 + (i * 360) / n) * (Math.PI / 180);
      const cl = (t) => Math.max(0, Math.min(1, t));
      const pt = (i, t) => [cx + Math.cos(ang(i)) * R0 * cl(t), cy + Math.sin(ang(i)) * R0 * cl(t)];
      const poly = (ts) => ts.map((t, i) => { const [x, y] = pt(i, t); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join('') + 'Z';
      const p = [`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(tr(R.name))}" font-family="'IBM Plex Sans', 'Segoe UI', sans-serif">`];
      // Dairesel ızgara ve eksen çubukları
      for (const g of [0.2, 0.4, 0.6, 0.8, 1]) {
        p.push(`<circle cx="${cx}" cy="${cy}" r="${(R0 * g).toFixed(1)}" fill="none" stroke="${g === 1 ? '#c8d2de' : '#e6ebf2'}"/>`);
      }
      for (let i = 0; i < n; i++) { const [x, y] = pt(i, 1); p.push(`<path d="M${cx} ${cy}L${x.toFixed(1)} ${y.toFixed(1)}" stroke="#e6ebf2"/>`); }
      // Üst sınır alanı (ölçütün izin verdiği en büyük değerler)
      p.push(`<path d="${poly(R.axes.map((a) => a.tHi))}" fill="#15803d" fill-opacity="0.13" stroke="#15803d" stroke-opacity="0.5" stroke-width="1.3" stroke-linejoin="round"/>`);
      // Alt sınır alanı: ölçütün altında kalan bölge (yalnız alt sınırı olan kurallarda)
      if (R.axes.some((a) => a.tLo > 0.001)) {
        p.push(`<path d="${poly(R.axes.map((a) => a.tLo))}" fill="#ffffff" fill-opacity="0.92" stroke="#9aa6b6" stroke-dasharray="4 3" stroke-width="1.1" stroke-linejoin="round"/>`);
      }
      // Molekül: bütün eksenlerde değer varsa çokgen, yoksa yalnız noktalar
      const ts = R.axes.map((a) => a.t);
      if (ts.every((t) => t != null)) {
        p.push(`<path d="${poly(ts)}" fill="#2563eb" fill-opacity="0.14" stroke="#1d4ed8" stroke-width="2.4" stroke-linejoin="round"/>`);
      }
      R.axes.forEach((a, i) => {
        if (a.t == null) return;
        const [x, y] = pt(i, a.t);
        p.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.6" fill="${a.ok === false ? '#c53030' : '#1d4ed8'}" stroke="#fff" stroke-width="2"/>`);
      });
      // Eksen etiketleri: ad, değer ve yayımlanmış sınır
      R.axes.forEach((a, i) => {
        const dx = Math.cos(ang(i));
        const dy = Math.sin(ang(i));
        const tx = cx + dx * (R0 + 20);
        const ty = cy + dy * (R0 + 20);
        const anchor = dx > 0.25 ? 'start' : dx < -0.25 ? 'end' : 'middle';
        const y0 = ty + (dy > 0.5 ? 10 : dy < -0.5 ? -12 : -2);
        const lim = limText(a, '');
        const val = a.value == null ? '—' : fmt(a.value, Number.isInteger(a.value) ? 0 : 1);
        p.push(`<text x="${tx.toFixed(1)}" y="${y0.toFixed(1)}" font-size="12" font-weight="600" text-anchor="${anchor}" fill="#2b3442">${esc(tr(a.k))}</text>`);
        p.push(`<text x="${tx.toFixed(1)}" y="${(y0 + 14).toFixed(1)}" font-size="11.5" font-weight="700" text-anchor="${anchor}" fill="${a.ok === false ? '#c53030' : a.value == null ? '#8a94a0' : '#1d4ed8'}">${esc(val)}</text>`);
        if (lim.trim()) p.push(`<text x="${tx.toFixed(1)}" y="${(y0 + 26).toFixed(1)}" font-size="10" text-anchor="${anchor}" fill="#7b8696">${esc(lim.trim())}</text>`);
      });
      p.push('</svg>');
      return p.join('');
    }

    /* ---------------- Kategoriye özel ek görseller ---------------- */
    function extra(cat) {
      if (!S.result || !S.facts) return [];
      if (cat === 'abs') return [absMap()];
      if (cat === 'tox') return [toxBars()];
      return [];
    }

    /** Emilim haritası: logP (x) – TPSA (y); yalnız yayımlanmış eşik çizgileri çizilir. */
    function absMap() {
      const d = S.facts.d || {};
      const x = d.CrippenClogP;
      const y = d.tpsa;
      const W = 640;
      const H = 300;
      const pad = { l: 52, r: 14, t: 14, b: 36 };
      const xr = [-2, 8];
      const yr = [0, 200];
      const px = (v) => pad.l + ((Math.min(xr[1], Math.max(xr[0], v)) - xr[0]) / (xr[1] - xr[0])) * (W - pad.l - pad.r);
      const py = (v) => H - pad.b - ((Math.min(yr[1], Math.max(yr[0], v)) - yr[0]) / (yr[1] - yr[0])) * (H - pad.t - pad.b);
      const parts = [`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(tr('Emilim haritası'))}" font-family="'IBM Plex Sans', 'Segoe UI', sans-serif">`];
      parts.push(`<rect x="${pad.l}" y="${pad.t}" width="${W - pad.l - pad.r}" height="${H - pad.t - pad.b}" fill="#fff" stroke="#d9e1ea"/>`);
      // Eşik çizgileri (kaynaklı)
      const vline = (v, color, dash, label) => {
        parts.push(`<path d="M${px(v).toFixed(1)} ${pad.t} V${H - pad.b}" stroke="${color}" stroke-dasharray="${dash}" fill="none"/>`);
        parts.push(`<text x="${(px(v) + 3).toFixed(1)}" y="${pad.t + 11}" font-size="9" fill="${color}">${esc(label)}</text>`);
      };
      const hline = (v, color, dash, label) => {
        parts.push(`<path d="M${pad.l} ${py(v).toFixed(1)} H${W - pad.r}" stroke="${color}" stroke-dasharray="${dash}" fill="none"/>`);
        parts.push(`<text x="${pad.l + 4}" y="${(py(v) - 3).toFixed(1)}" font-size="9" fill="${color}">${esc(label)}</text>`);
      };
      hline(140, '#b45309', '4 3', `TPSA 140 (${tr('ağızdan')})`);
      hline(131.6, '#2563eb', '3 3', 'TPSA 131,6 (Egan)');
      hline(90, '#15803d', '2 4', `TPSA 90 (${tr('beyne geçiş göstergesi')})`);
      vline(5.88, '#2563eb', '3 3', 'logP 5,88');
      vline(5, '#b45309', '4 3', 'logP 5');
      // Eksenler
      for (let v = xr[0]; v <= xr[1]; v += 2) {
        parts.push(`<path d="M${px(v).toFixed(1)} ${H - pad.b} v4" stroke="#8a94a0"/><text x="${px(v).toFixed(1)}" y="${H - pad.b + 15}" font-size="10" text-anchor="middle" fill="#56606b">${fmt(v, 0)}</text>`);
      }
      for (let v = yr[0]; v <= yr[1]; v += 50) {
        parts.push(`<path d="M${pad.l - 4} ${py(v).toFixed(1)} h4" stroke="#8a94a0"/><text x="${pad.l - 7}" y="${(py(v) + 3.5).toFixed(1)}" font-size="10" text-anchor="end" fill="#56606b">${fmt(v, 0)}</text>`);
      }
      parts.push(`<text x="${(W / 2).toFixed(0)}" y="${H - 4}" font-size="11" text-anchor="middle" fill="#3b444d">${esc(tr('Yağ severlik (logP)'))}</text>`);
      parts.push(`<text x="12" y="${(H / 2).toFixed(0)}" font-size="11" text-anchor="middle" fill="#3b444d" transform="rotate(-90 12 ${(H / 2).toFixed(0)})">TPSA (Å²)</text>`);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        parts.push(`<circle cx="${px(x).toFixed(1)}" cy="${py(y).toFixed(1)}" r="6" fill="#1d4ed8" fill-opacity="0.85" stroke="#fff" stroke-width="2"/>`);
        parts.push(`<text x="${(px(x) + 10).toFixed(1)}" y="${(py(y) - 8).toFixed(1)}" font-size="10" fill="#1d4ed8">${esc(`logP ${fmt(x, 2)} · TPSA ${fmt(y, 1)}`)}</text>`);
      }
      parts.push('</svg>');
      return h('div', { class: 'admet-chart' },
        h('div', { class: 'admet-card-h', text: tr('Emilim haritası') },),
        h('div', { class: 'admet-svg', html: parts.join('') }),
        h('p', { class: 'note', text: tr('Çizgiler yayımlanmış eşiklerdir (Egan ve ark. 2000; Veber ve ark. 2002). Eşiklerin dışına çıkmak emilmeyeceği anlamına gelmez; taşıyıcılar ve dışa atım pompaları bu haritada yoktur. Yayımlanmış elips bölgeleri, özgün model katsayıları uygulanmadığı için çizilmemiştir.') }));
    }

    /** Toksisite profili: hesaplanan uç noktaların özeti (eşiksiz satıra renk verilmez). */
    function toxBars() {
      const rows = S.result.rows.filter((r) => r.cat === 'tox' && r.status === 'ok');
      if (!rows.length) return h('p', { class: 'note', text: tr('Bu bölümde hesaplanan uç nokta yok.') });
      return h('div', { class: 'admet-toxbars' },
        h('div', { class: 'admet-card-h', text: tr('Toksisite özeti') },),
        ...rows.map((r) => h('div', { class: `tb ${r.flag || ''}` },
          h('span', { class: 'k', text: tr(r.name) }),
          h('span', { class: 'v', text: valueText(r) + (r.unit ? ` ${r.unit}` : '') }))),
        h('p', { class: 'note', text: tr('Renk yalnız eşiği ve kaynağı belli olan satırlarda kullanılır. Uyarılar varlık/yokluk düzeyindedir; olasılık değildir.') }));
    }

    /* ---------------- Dışa aktarma ---------------- */
    const NAME = () => (S.name || (S.facts && S.facts.formula) || 'admet').replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 60);

    function csv() {
      const r = S.result;
      const head = ['uc_nokta_id', 'uc_nokta', 'kategori', 'sonuc', 'birim', 'durum', 'bayrak', 'uygulanabilirlik_alani', 'yontem', 'kaynak', 'esik', 'neden_hesaplanmadi'];
      const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
      const lines = [`# ${NOTE}`, `# ${new Date().toISOString()} · ${r.version} · pH ${S.ph}`, `# SMILES: ${r.smiles}`, head.join(',')];
      for (const x of r.rows) {
        const m = x.method && EP.METHODS[x.method];
        lines.push([x.id, tr(x.name), x.cat, x.status === 'none' ? '' : (x.text || (x.value == null ? '' : x.value)), x.unit || '',
          x.status === 'none' ? 'hesaplanmadi' : 'hesaplandi', x.flag || '', x.ad ? x.ad.status : '',
          m ? m.name : '', m ? m.source : '', x.thr || '', x.status === 'none' ? x.why : ''].map(q).join(','));
      }
      return lines.join('\n');
    }

    function json() {
      const r = S.result;
      return JSON.stringify({
        note: NOTE,
        version: r.version,
        at: r.at,
        ph: S.ph,
        compound: { name: S.name || '', smiles: r.smiles, inchikey: r.inchikey, formula: S.facts.formula, charge: S.facts.charge },
        descriptors: S.facts.d,
        results: r.rows.map((x) => ({
          id: x.id, name: x.name, category: x.cat, kind: x.kind, value: x.value, text: x.text || '', unit: x.unit || '',
          status: x.status, flag: x.flag, applicabilityDomain: x.ad, threshold: x.thr || null, thresholdSource: x.thrSrc || null,
          method: x.method ? { id: x.method, ...EP.METHODS[x.method] } : null, why: x.status === 'none' ? x.why : '', detail: x.detail || null,
        })),
        counts: r.counts,
      }, null, 2);
    }

    function reportHTML() {
      const r = S.result;
      const cats = Core.byCat(r);
      const sec = (cat) => {
        const rows = (cats.get(cat.id) || []).filter((x) => x.status === 'ok');
        if (!rows.length) return `<h3>${esc(tr(cat.name))}</h3><p>${esc(tr('Bu bölümde hesaplanan uç nokta yok.'))}</p>`;
        return `<h3>${esc(tr(cat.name))}</h3><table><thead><tr><th>${esc(tr('Uç nokta'))}</th><th>${esc(tr('Sonuç'))}</th><th>${esc(tr('Birim'))}</th><th>${esc(tr('Yöntem'))}</th></tr></thead><tbody>`
          + rows.map((x) => {
            const m = x.method && EP.METHODS[x.method];
            return `<tr><td>${esc(tr(x.name))}</td><td>${esc(valueText(x))}</td><td>${esc(x.unit || '')}</td><td>${esc(m ? tr(m.name) : '')}</td></tr>`;
          }).join('') + '</tbody></table>';
      };
      const missing = r.rows.filter((x) => x.status === 'none');
      return `<section class="admet-report"><h2>${esc(tr('ADMET çözümlemesi'))}</h2>`
        + `<p class="note">${esc(tr(NOTE))}</p>`
        + `<p>${esc(tr('Bileşik'))}: <b>${esc(S.name || S.facts.formula || '')}</b> · <code>${esc(r.smiles)}</code> · ${esc(tr('Tarih'))}: ${esc(new Date(r.at).toLocaleString(LOC()))} · pH ${esc(String(S.ph))}</p>`
        + EP.CATS.map(sec).join('')
        + `<h3>${esc(tr('Hesaplanmayan uç noktalar'))} (${missing.length})</h3><ul>`
        + missing.map((x) => `<li><b>${esc(tr(x.name))}</b> — ${esc(tr(x.why || ''))}</li>`).join('')
        + '</ul><h3>' + esc(tr('Yöntemler ve kaynaklar')) + '</h3><ul>'
        + [...new Set(r.rows.filter((x) => x.method).map((x) => x.method))].map((id) => {
          const m = EP.METHODS[id];
          return `<li><b>${esc(tr(m.name))}</b> — ${esc(m.source)} · ${esc(tr('Sınırlar'))}: ${esc(m.limits)}</li>`;
        }).join('')
        + '</ul></section>';
    }

    async function save(kind) {
      if (!S.result && kind !== 'mol') { env.toast(tr('Önce bir molekül açın.'), 'error'); return; }
      const name = NAME();
      try {
        if (kind === 'csv') await env.saveOutput({ name: `${name}-admet.csv`, text: csv(), filterName: 'CSV' });
        else if (kind === 'json') await env.saveOutput({ name: `${name}-admet.json`, text: json(), filterName: 'JSON' });
        else if (kind === 'mol') await env.saveOutput({ name: `${name}.mol`, text: S.facts.molblock2D || '', filterName: 'MOL' });
        else if (kind === 'pdf') {
          if (!env.exportPDF) { env.toast(tr('PDF bu ortamda kaydedilemez.'), 'error'); return; }
          await env.exportPDF(reportHTML(), `${name}-admet.pdf`);
        }
      } catch (e) {
        env.toast(`${tr('Kaydedilemedi')}: ${(e && e.message) || e}`, 'error');
      }
    }

    function addReport() {
      if (!S.result) { env.toast(tr('Önce bir molekül açın.'), 'error'); return; }
      if (!env.addToReport) { env.toast(tr('Rapor bu ortamda yok.'), 'error'); return; }
      env.addToReport(reportHTML());
      env.toast(tr('ADMET bölümü rapora eklendi.'));
    }

    async function copy(text) {
      try {
        await navigator.clipboard.writeText(String(text || ''));
        env.toast(tr('Kopyalandı.'));
      } catch {
        env.toast(tr('Kopyalanamadı.'), 'error');
      }
    }

    /* ---------------- Toplu tarama ---------------- */
    const COLS = ['mw', 'wlogp', 'tpsa', 'hbd', 'hba', 'rotatable', 'fsp3', 'qed', 'logS', 'logD',
      'lipinski', 'veber', 'egan', 'pains', 'alerts', 'genotox', 'mpo', 'giAbs', 'skinKp', 'aquatic'];

    /** Satır başına bir yapı: "SMILES[ ,;\t]ad". Boş satırlar ve # yorumları atlanır. */
    function parseList(text) {
      const out = [];
      for (const raw of String(text || '').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const m = line.match(/^(\S+)(?:[\s,;\t]+(.*))?$/);
        if (!m) continue;
        out.push({ input: m[1], name: (m[2] || '').trim() });
        if (out.length >= 500) break;     // bir taramada en çok 500 yapı
      }
      return out;
    }

    async function runBatch() {
      const B = S.batch;
      const list = parseList(B.text);
      if (!list.length) { env.toast(tr('Önce yapı listesi yapıştırın.'), 'error'); return; }
      B.busy = true; B.stop = false; B.done = 0; B.total = list.length; B.rows = []; B.error = '';
      batchHTML();
      for (const it of list) {
        if (B.stop) break;
        try {
          const f = await M3D.ChemEngine.admetFacts(it.input, S.ph);
          if (!f) throw new Error(tr('Yapı okunamadı'));
          const r = Core.run(f, { ph: S.ph });
          const cells = {};
          for (const id of COLS) {
            const row = r.rows.find((x) => x.id === id);
            cells[id] = row ? { v: row.value, t: row.text ? tr(row.text) : null, flag: row.flag, none: row.status === 'none', dec: row.dec } : null;
          }
          B.rows.push({ name: it.name || f.formula || it.input, smiles: f.smiles, formula: f.formula, cells, counts: r.counts, ok: true });
        } catch (e) {
          B.rows.push({ name: it.name || it.input, smiles: it.input, error: (e && e.message) || String(e), cells: {}, ok: false });
        }
        B.done++;
        if (B.done % 3 === 0 || B.done === B.total) { batchHTML(); await new Promise((r) => setTimeout(r, 0)); }
      }
      B.busy = false;
      batchHTML();
      if (env.log) env.log({ kind: 'admet', text: `Toplu ADMET taraması: ${B.rows.length} yapı`, detail: `${B.rows.filter((x) => x.ok).length} hesaplandı` });
    }

    /** Sayısal sütunun en küçük–en büyük aralığı (ısı haritası için). */
    function colRange(id) {
      const vs = S.batch.rows.map((r) => (r.cells[id] && typeof r.cells[id].v === 'number' ? r.cells[id].v : null)).filter((v) => v != null);
      if (vs.length < 2) return null;
      const lo = Math.min(...vs);
      const hi = Math.max(...vs);
      return hi > lo ? { lo, hi } : null;
    }

    function sortedRows() {
      const B = S.batch;
      const key = B.sort;
      const val = (r) => (key === 'name' ? r.name : (r.cells[key] && typeof r.cells[key].v === 'number' ? r.cells[key].v : null));
      const rows = B.only ? B.rows.filter((r) => Object.values(r.cells).some((c) => c && c.flag === 'bad')) : B.rows.slice();
      rows.sort((a, b) => {
        const x = val(a);
        const y = val(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        const c = typeof x === 'string' ? x.localeCompare(y, LOC()) : x - y;
        return B.desc ? -c : c;
      });
      return rows;
    }

    function batchCSV() {
      const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
      const head = ['ad', 'smiles', 'formul', ...COLS.map((id) => {
        const d = EP.byId(id);
        return `${id}${d && d.unit ? `_${d.unit}` : ''}`;
      })];
      const lines = [`# ${NOTE}`, `# ${new Date().toISOString()} · ${Core.VERSION} · pH ${S.ph}`, head.join(',')];
      for (const r of sortedRows()) {
        lines.push([r.name, r.smiles, r.formula || '', ...COLS.map((id) => {
          const c = r.cells[id];
          if (!c || c.none) return '';
          return c.t != null ? c.t : c.v;
        })].map(q).join(','));
      }
      return lines.join('\n');
    }

    function batchHTML() {
      if (!X.batch) return;
      const B = S.batch;
      X.batch.textContent = '';
      const src = inputOf();
      X.batch.append(h('div', { class: 'admet-bhead' },
        h('textarea', {
          class: 'admet-bin', rows: '4', spellcheck: 'false',
          placeholder: tr('Her satıra bir yapı: SMILES, boşluktan sonra isterseniz ad. En çok 500 satır.'),
          oninput: (e) => { B.text = e.target.value; },
        }, B.text),
        h('div', { class: 'admet-bacts' },
          h('button', { type: 'button', class: 'admet-btn primary', disabled: B.busy || null, text: tr(B.busy ? 'Taranıyor…' : 'Taramayı başlat'), onclick: () => runBatch() }),
          B.busy ? h('button', { type: 'button', class: 'admet-btn', text: tr('Durdur'), onclick: () => { B.stop = true; } }) : null,
          h('button', { type: 'button', class: 'admet-btn', text: tr('Açık molekülü ekle'), disabled: !src || !src.input || null, onclick: () => { B.text = `${B.text}${B.text && !B.text.endsWith('\n') ? '\n' : ''}${src.input} ${src.name || ''}`.trim(); batchHTML(); } }),
          h('button', { type: 'button', class: 'admet-btn', text: tr('Dosyadan al'), onclick: () => pickFile() }),
          h('button', { type: 'button', class: 'admet-btn', disabled: !B.rows.length || null, text: tr('CSV'), onclick: () => saveBatch() }),
          h('label', { class: 'admet-bopt' }, h('input', { type: 'checkbox', checked: B.heat || null, onchange: (e) => { B.heat = e.target.checked; batchHTML(); } }), h('span', { text: tr('Isı haritası') })),
          h('label', { class: 'admet-bopt' }, h('input', { type: 'checkbox', checked: B.only || null, onchange: (e) => { B.only = e.target.checked; batchHTML(); } }), h('span', { text: tr('Yalnız kaygı verenler') })),
          h('span', { class: 'muted', text: B.total ? `${B.done} / ${B.total}` : '' }))));

      if (!B.rows.length) {
        X.batch.append(h('p', { class: 'note', text: tr('Listeyi yapıştırıp taramayı başlatın: her yapı için aynı uç noktalar, aynı yöntemlerle hesaplanır. Hesaplanamayan hücreler boş kalır; sıfır yazılmaz.') }));
        return;
      }
      const ranges = B.heat ? Object.fromEntries(COLS.map((id) => [id, colRange(id)])) : {};
      const head = h('tr', {},
        h('th', { class: 'st', text: tr('Yapı'), onclick: () => { B.desc = B.sort === 'name' ? !B.desc : false; B.sort = 'name'; batchHTML(); } }),
        ...COLS.map((id) => {
          const d = EP.byId(id);
          return h('th', {
            class: `num st${B.sort === id ? ' on' : ''}`, title: `${tr(d.name)}${d.unit ? ` (${d.unit})` : ''}`,
            onclick: () => { B.desc = B.sort === id ? !B.desc : true; B.sort = id; batchHTML(); },
          }, h('span', { text: tr(d.name) }), d.unit ? h('span', { class: 'u', text: d.unit }) : null);
        }));
      const body = h('tbody', {});
      for (const r of sortedRows()) {
        const tds = [h('td', { class: 'nm' }, h('span', { class: 'n', text: r.name }), h('span', { class: 'sm muted', text: r.smiles, 'data-noi18n': '' }))];
        if (!r.ok) {
          tds.push(h('td', { class: 'err', colspan: String(COLS.length), text: `${tr('Hesaplanamadı')}: ${r.error}` }));
        } else {
          for (const id of COLS) {
            const c = r.cells[id];
            const rg = ranges[id];
            let bg = null;
            if (c && !c.none && typeof c.v === 'number' && rg) {
              const k = Math.round(((c.v - rg.lo) / (rg.hi - rg.lo)) * 55);
              bg = `background: color-mix(in srgb, var(--h-blue) ${k}%, var(--ink-2));`;
            }
            tds.push(h('td', { class: `num${c && c.flag ? ` f-${c.flag}` : ''}${c && c.none ? ' off' : ''}`, style: bg },
              c && c.flag ? h('span', { class: `dot ${c.flag}` }) : null,
              h('span', { text: !c || c.none ? '—' : (c.t != null ? c.t : fmt(c.v, c.dec)) })));
          }
        }
        body.append(h('tr', {}, ...tds));
      }
      X.batch.append(h('div', { class: 'admet-btable' }, h('table', { class: 'admet-table admet-grid-table' }, h('thead', {}, head), body)));
      X.batch.append(h('p', { class: 'note', text: tr('Renkli nokta yalnız eşiği yayımlanmış uç noktalarda çıkar. Isı haritası bir sütunun kendi en küçük ve en büyük değeri arasında boyar; başka bir ölçekle karşılaştırılamaz.') }));
    }

    function pickFile() {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.smi,.txt,.csv,.tsv';
      inp.addEventListener('change', async () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        try {
          const text = await f.text();
          S.batch.text = `${S.batch.text}${S.batch.text ? '\n' : ''}${text}`.trim();
          batchHTML();
        } catch (e) {
          env.toast(`${tr('Dosya okunamadı')}: ${(e && e.message) || e}`, 'error');
        }
      });
      inp.click();
    }

    async function saveBatch() {
      try {
        await env.saveOutput({ name: 'admet-tarama.csv', text: batchCSV(), filterName: 'CSV' });
      } catch (e) {
        env.toast(`${tr('Kaydedilemedi')}: ${(e && e.message) || e}`, 'error');
      }
    }

    /* ---------------- Çizim ---------------- */
    function paint() {
      if (!built) build();
      const r = S.result;
      if (S.busy) setStatus(tr('Hesaplanıyor…'), '');
      else if (S.error) setStatus(tr('Hesaplanamadı'), S.error);
      else if (r) setStatus(tr('Tamamlandı'), `${r.counts.computed} / ${r.counts.total} ${tr('uç nokta')} · ${r.counts.none} ${tr('hesaplanmadı')} · ${new Date(r.at).toLocaleTimeString(LOC())} · ${r.version}`);
      else setStatus(tr('Molekül bekleniyor'), '');
      if (X.tabs) {
        [...X.tabs.children].forEach((b, i) => {
          const on = (i === 0) === (S.tab === 'one');
          b.classList.toggle('on', on);
          b.setAttribute('aria-selected', String(on));
        });
      }
      X.grid.hidden = S.tab !== 'one';
      X.batch.hidden = S.tab !== 'batch';
      if (S.tab === 'one') { sideHTML(); mainHTML(); } else batchHTML();
    }

    function focus() {
      if (!M3D.Panels || !M3D.Panels.focus) return;
      if (solo) M3D.Panels.focus(true);
      else if (M3D.Panels.focusing && M3D.Panels.focusing()) M3D.Panels.focus(false);
    }
    /** Ekran menüsü: panelleri göster/gizle. */
    function paneMenu(b) {
      const r = b.getBoundingClientRect();
      M3D.ctxMenu(Math.max(8, r.left - 120), r.bottom + 2, [
        solo ? { label: tr('Bütün panelleri göster'), run: () => { solo = false; focus(); } }
          : { label: tr('Yalnız ADMET sayfası'), run: () => { solo = true; focus(); } },
        { sep: true },
        { label: tr('pH 7,4 (kan)'), checked: S.ph === 7.4, run: () => { S.ph = 7.4; run(); } },
        { label: tr('pH 6,5 (bağırsak)'), checked: S.ph === 6.5, run: () => { S.ph = 6.5; run(); } },
        { label: tr('pH 2,0 (mide)'), checked: S.ph === 2, run: () => { S.ph = 2; run(); } },
        { sep: true },
        { label: tr('Bütün bölümleri aç'), run: () => { for (const c of EP.CATS) S.open.add(c.id); paintSections(); } },
        { label: tr('Bütün bölümleri kapat'), run: () => { S.open.clear(); paintSections(); } },
      ]);
    }

    function activate() {
      if (!built) build();
      focus();
      const f = S.facts;
      const src = inputOf();
      const same = f && src && src.input && (f.smiles === src.input || S.lastInput === src.input);
      if (!same) { S.lastInput = src ? src.input : ''; run(); } else paint();
    }
    function deactivate() { seq++; S.busy = false; if (solo && M3D.Panels && M3D.Panels.focus) M3D.Panels.focus(false); }
    /** Açık molekül değiştiğinde ana ekrandan çağrılır. */
    function refresh() { if (pane && pane.offsetParent !== null) { const src = inputOf(); S.lastInput = src ? src.input : ''; run(); } else S.facts = null; }

    return { activate, deactivate, refresh, run, paint, runBatch, batchCSV, parseList, state: S, result: () => S.result, reportHTML: () => (S.result ? reportHTML() : ''), csv: () => (S.result ? csv() : ''), json: () => (S.result ? json() : '') };
  }

  M3D.AdmetStudio = { create, NOTE };
})(typeof window !== 'undefined' ? window : globalThis);
