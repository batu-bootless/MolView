/*
 * İşlem geçmişi — arayüz tarafı (M3D.Activity).
 *
 *  - log(ev): bir işlemi geçmişe yazar (masaüstünde çalışma klasöründeki kayda; tarayıcıda hiçbir şey yapmaz).
 *    Açık proje çalışma alanına bağlıysa olay o projeye bağlanır: projenin geçmişi, o proje açıkken yapılan
 *    rapor, protokol, molekül ve dışa aktarma işlemlerini de gösterir.
 *  - buildYear(year, counts): GitHub tarzı etkinlik takvimi (Pazartesi başlı haftalar, yılın tamamı).
 *  - describe(e): olayın kullanıcıya görünen cümlesi (dile göre).
 * Saf işlevler (buildYear, levelOf, streak) birim testlerinde Node'da da çalışır.
 */
(function (root) {
  'use strict';
  const M3D = root.M3D || (root.M3D = {});
  const desktop = root.desktop || null;
  const isEn = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr, en) => (isEn() ? en : tr);

  /* ---------- Takvim (GitHub katkı şeması) ---------- */
  // GitHub'ın beş yeşili: boş → en yoğun
  const LEVEL_COLORS = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];
  // 0 yok; 1–3, 4–6, 7–9, 10+ işlem
  function levelOf(n) {
    if (!(n > 0)) return 0;
    if (n <= 3) return 1;
    if (n <= 6) return 2;
    if (n <= 9) return 3;
    return 4;
  }
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); // yaz saati kaymaz
  const weekday = (d) => (d.getDay() + 6) % 7; // Pazartesi 0 … Pazar 6

  // Yılın takvimi: 1 Ocak'ın haftasından 31 Aralık'ın haftasına, her sütun bir hafta. Yıl dışındaki
  // ve gelecekteki günler ızgarada yer tutar ama gösterilmez.
  function buildYear(year, counts = {}, today = new Date()) {
    const first = new Date(year, 0, 1);
    const last = new Date(year, 11, 31);
    const start = addDays(first, -weekday(first));
    const end = addDays(last, 6 - weekday(last));
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const todayKey = dayKey(t0);
    const weeks = [];
    let total = 0;
    let max = 0;
    let todayWeek = -1;
    for (let d = start, i = 0; d <= end; d = addDays(start, ++i)) {
      const key = dayKey(d);
      const shown = d.getFullYear() === year && d.getTime() <= t0.getTime();
      const count = shown ? Math.max(0, Number(counts[key]) || 0) : 0;
      total += count;
      if (count > max) max = count;
      if (i % 7 === 0) weeks.push([]);
      weeks[weeks.length - 1].push({ key, date: d, count, shown, level: levelOf(count) });
      if (key === todayKey) todayWeek = weeks.length - 1;
    }
    // Ay adı, o ayın yıl içindeki ilk gününü taşıyan ilk haftanın üstüne
    const months = [];
    weeks.forEach((days, w) => {
      const f = days.find((x) => x.date.getFullYear() === year);
      if (f && (!months.length || months[months.length - 1].month !== f.date.getMonth())) months.push({ month: f.date.getMonth(), week: w });
    });
    if (todayWeek < 0) todayWeek = t0.getFullYear() < year ? 0 : weeks.length - 1;
    return { year, weeks, months, total, max, todayWeek };
  }

  // Bugünden geriye kesintisiz işlem yapılan gün sayısı (bugün henüz işlem yoksa dünden sayılır)
  function streak(counts = {}, today = new Date()) {
    let d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!(counts[dayKey(d)] > 0)) d = addDays(d, -1);
    let n = 0;
    while (counts[dayKey(d)] > 0 && n < 3660) { n++; d = addDays(d, -1); }
    return n;
  }
  // Bu haftanın (Pazartesi'den bugüne) toplamı
  function weekTotal(counts = {}, today = new Date()) {
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    let n = 0;
    for (let d = addDays(t0, -weekday(t0)); d <= t0; d = addDays(d, 1)) n += Number(counts[dayKey(d)]) || 0;
    return n;
  }

  /* ---------- Olay cümleleri ---------- */
  const STATUS = { taslak: ['Taslak', 'Draft'], incelemede: ['İncelemede', 'In review'], onaylandı: ['Onaylandı', 'Approved'], arşiv: ['Arşiv', 'Archived'] };
  const ACTIONS = {
    project: {
      create: ['Proje oluşturuldu', 'Project created'], save: ['Proje kaydedildi', 'Project saved'], open: ['Proje açıldı', 'Project opened'],
      rename: ['Proje yeniden adlandırıldı', 'Project renamed'], meta: ['Proje bilgileri güncellendi', 'Project details updated'],
      duplicate: ['Proje kopyalandı', 'Project duplicated'], delete: ['Proje silindi', 'Project deleted'], move: ['Proje taşındı', 'Project moved'],
      import: ['Proje içe aktarıldı', 'Project imported'],
    },
    folder: {
      create: ['Klasör oluşturuldu', 'Folder created'], rename: ['Klasör yeniden adlandırıldı', 'Folder renamed'], move: ['Klasör taşındı', 'Folder moved'],
      delete: ['Klasör silindi', 'Folder deleted'], template: ['Şablondan klasör yapısı oluşturuldu', 'Folder structure created from a template'],
    },
    report: {
      create: ['Rapor oluşturuldu', 'Report created'], open: ['Rapor açıldı', 'Report opened'], delete: ['Rapor silindi', 'Report deleted'],
      duplicate: ['Rapor kopyalandı', 'Report duplicated'], status: ['Rapor durumu değişti', 'Report status changed'],
      generate: ['Belge raporlara eklendi', 'Document added to reports'], restore: ['Rapor sürümü geri yüklendi', 'Report version restored'],
      mol: ['Mol raporu düzenledi', 'Mol edited the report'],
    },
    protocol: {
      create: ['Protokol oluşturuldu', 'Protocol created'], delete: ['Protokol silindi', 'Protocol deleted'], duplicate: ['Protokol kopyalandı', 'Protocol duplicated'],
      start: ['Protokol başlatıldı', 'Protocol started'], done: ['Protokol tamamlandı', 'Protocol completed'], reset: ['Protokol sıfırlandı', 'Protocol reset'],
      toreport: ['Protokol kaydı rapora eklendi', 'Protocol record added to a report'], import: ['Protokol içe aktarıldı', 'Protocol imported'],
      mol: ['Mol protokolü değiştirdi', 'Mol changed the protocol'], edit: ['Protokol düzenlendi', 'Protocol edited'],
    },
    molecule: { open: ['Molekül açıldı', 'Molecule opened'], file: ['Yapı dosyası açıldı', 'Structure file opened'], draw: ['Çizim 3B\'ye aktarıldı', 'Drawing shown in 3D'] },
    safety: { card: ['Güvenlik kartı açıldı', 'Safety card opened'], mixture: ['Karışım sınıflandırıldı', 'Mixture classified'] },
    analysis: {
      dock: ['Yerleştirme tamamlandı', 'Docking finished'], qm: ['Kuantum hesap tamamlandı', 'Quantum calculation finished'],
      table: ['Tabloya molekül aktarıldı', 'Molecules imported into the table'], align: ['Yapılar çakıştırıldı', 'Structures superposed'],
    },
    facts: {
      drug: ['Bileşik kaydından ilaç bilgileri getirildi', 'Drug information fetched from the compound record'],
      spectra: ['Bileşik kaydından ölçülmüş spektrumlar getirildi', 'Measured spectra fetched from the compound record'],
    },
    fel: { run: ['Serbest enerji yüzeyi hesaplandı', 'Free energy surface computed'] },
    mol: { ask: ['Mol\'e soruldu', 'Asked Mol'] },
    calc: {
      submit: ['Hesap gönderildi', 'Calculation submitted'], done: ['Hesap tamamlandı', 'Calculation finished'],
      error: ['Hesap başarısız', 'Calculation failed'], cancel: ['Hesap iptal edildi', 'Calculation cancelled'],
      import: ['Hesap çıktısı içe aktarıldı', 'Calculation output imported'], export: ['Hesap girdisi dışa aktarıldı', 'Calculation input exported'],
    },
  };
  function describe(e) {
    if (!e) return '';
    if (e.type === 'export') return T(`Dışa aktarıldı (${String(e.action || '').toUpperCase()})`, `Exported (${String(e.action || '').toUpperCase()})`);
    const a = ACTIONS[e.type] && ACTIONS[e.type][e.action];
    return a ? T(a[0], a[1]) : `${e.type} · ${e.action}`;
  }
  // Ayrıntı satırı: proje durumu kodları çevrilir, dışa aktarmada klasör yolu gösterilir
  function detailText(e) {
    if (!e || !e.detail) return '';
    if ((e.type === 'project' && e.action === 'meta') || (e.type === 'report' && e.action === 'status')) {
      const s = STATUS[e.detail];
      return s ? T(`Durum: ${s[0]}`, `Status: ${s[1]}`) : e.detail;
    }
    return e.detail;
  }

  /* ---------- Yazma / okuma ---------- */
  const api = desktop && desktop.activity ? desktop.activity : null;
  const PROJECT_BOUND = new Set(['report', 'protocol', 'molecule', 'safety', 'export', 'analysis', 'mol']);
  // Makro kaydı (js/macro.js): her olay, kayda yazılmadan önce izleyicilere de verilir
  const watchers = new Set();
  function log(ev) {
    if (ev) for (const w of [...watchers]) { try { w(ev); } catch { /* izleyici hatası kaydı engellemez */ } }
    if (!api || !ev) return Promise.resolve(false);
    const e = { ...ev, ref: { ...(ev.ref || {}) } };
    const st = M3D.project && M3D.project.state;
    if (!e.ref.project && st && st.id && PROJECT_BOUND.has(e.type)) e.ref.project = st.id;
    return api.log(e).catch(() => false);
  }

  M3D.Activity = {
    available: () => !!api,
    log,
    list: (opts) => (api ? api.list(opts) : Promise.resolve([])),
    counts: (year) => (api ? api.counts(year) : Promise.resolve({ year, days: {}, byType: {}, total: 0 })),
    years: () => (api ? api.years() : Promise.resolve([new Date().getFullYear()])),
    onChange: (cb) => (api && api.onChange ? api.onChange(cb) : () => {}),
    onLog: (cb) => { watchers.add(cb); return () => watchers.delete(cb); },
    describe,
    detailText,
    buildYear,
    levelOf,
    streak,
    weekTotal,
    dayKey,
    LEVEL_COLORS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Activity;
})(typeof window !== 'undefined' ? window : globalThis);
