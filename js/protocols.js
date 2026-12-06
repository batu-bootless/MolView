/*
 * Laboratuvar protokolleri ekranı (sahnede "Protokol" görünümü).
 * Sol: protokol listesi (arama, kategori, ilerleme). Sağ: açık protokol — oku, düzenle, çalıştır.
 * Çalıştırma: sıradaki adım "Şimdi" ile öne çıkar, tamamlanan adımlar katlanır, saat duraklatılabilir;
 * zamanlayıcılar başka ekrandayken de sayar, süre dolunca sesli uyarı + bildirim verir.
 * Tezgâh modu: tek adım, büyük yazı, klavye kısayolları ve sesli okuma (eldivenle çalışma için).
 * Kayıt: userData/protokoller.json (desktop.protocols); tarayıcıda localStorage.
 */
(function () {
  'use strict';
  const M3D = (window.M3D = window.M3D || {});
  const C = M3D.ProtocolCore;
  if (!C) return;
  const desktop = window.desktop || null;

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const isEn = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr, en) => (isEn() ? en : tr);
  const lang = () => (isEn() ? 'en' : 'tr');
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const toast = (m, k) => (M3D.ui && M3D.ui.toast ? M3D.ui.toast(m, k) : undefined);
  const locale = () => (isEn() ? 'en-GB' : 'tr-TR');
  const fmtTime = (t) => new Date(t).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  const fmtDate = (t) => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtDT = (t) => `${new Date(t).toLocaleDateString(locale())} ${fmtTime(t)}`;
  const tools = () => M3D.assistTools || {};
  const LS_KEY = 'molview.protocols.v1';

  /* ---------- Durum ---------- */
  let list = [];
  let runs = {};
  let curId = null;
  let editing = false;
  let q = '';
  let cat = '';
  let loaded = null;
  let pane = null;
  let saveTimer = 0;
  let tickTimer = 0;
  let bench = false;
  let speakOn = false;
  const openDone = new Set();
  // Mol ile yazma kutusu ve Mol'e kısa girdi satırı (ölçekleme hedefi, soru)
  let composing = false;
  let molInput = null;
  // Mol'ün yaptığı değişiklikler geri alınabilir: protokol → {prev, prevRun, what}; eklenen/değişen adım ve bloklar vurgulanır
  const molUndo = new Map();
  const molNew = new Set();
  const MOL_IC = '<svg class="pr-mol-ic" viewBox="6 2 88 96" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M50 10 L84.6 30 L84.6 70 L50 90 L15.4 70 L15.4 30 Z"/><path d="M50 27.1 L69.8 38.6 L69.8 61.4 L50 72.9"/></svg>';

  const cur = () => list.find((p) => p.id === curId) || null;
  // Çalıştırma durumu bir kez doğrulanır; sonraki çağrılar aynı nesneyi döndürür
  const normed = new WeakSet();
  const runOf = (id) => {
    let r = runs[id];
    if (!r || !normed.has(r)) { r = C.normalizeRun(r); normed.add(r); runs[id] = r; }
    return r;
  };

  /* ---------- Kayıt ---------- */
  async function load() {
    let data = null;
    try {
      if (desktop && desktop.protocols) data = await desktop.protocols.load();
      else data = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    } catch { data = null; }
    const stored = data && Array.isArray(data.protocols) ? data.protocols.map(C.normalize).filter(Boolean) : null;
    runs = (data && data.runs && typeof data.runs === 'object') ? data.runs : {};
    // İlk açılış: hazır protokoller düzenlenebilir kopyalar olarak eklenir (o anki dilde)
    list = stored || C.TEMPLATES.map((t) => C.materialise(t, lang()));
    if (!stored) persist(true);
    for (const id of Object.keys(runs)) if (!list.some((p) => p.id === id)) delete runs[id];
  }
  const ready = () => (loaded || (loaded = load()));
  function persist(now = false) {
    clearTimeout(saveTimer);
    const doSave = () => {
      const data = { protocols: list, runs };
      if (desktop && desktop.protocols) desktop.protocols.save(data).catch(() => toast(T('Protokoller kaydedilemedi.', 'Protocols could not be saved.'), 'error'));
      else { try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch { /* yer yok */ } }
    };
    if (now) doSave(); else saveTimer = setTimeout(doSave, 350);
  }
  function touch(p) { p.updatedAt = Date.now(); persist(); }
  window.addEventListener('beforeunload', () => { if (saveTimer) persist(true); });

  /* ---------- Ses: zil ve sesli okuma ---------- */
  let audio = null;
  const ringing = new Set();
  let ringLoop = 0;
  function ac() {
    try { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch { audio = null; }
    return audio;
  }
  function beep() {
    const a = ac();
    if (!a) return;
    const t0 = a.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = 'sine';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.28);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + i * 0.28 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.28 + 0.22);
      o.connect(g).connect(a.destination);
      o.start(t0 + i * 0.28);
      o.stop(t0 + i * 0.28 + 0.24);
    }
  }
  function syncRing() {
    if (ringing.size && !ringLoop) { beep(); let n = 0; ringLoop = setInterval(() => { if (++n > 40 || !ringing.size) { clearInterval(ringLoop); ringLoop = 0; return; } beep(); }, 1500); }
    if (!ringing.size && ringLoop) { clearInterval(ringLoop); ringLoop = 0; }
  }
  function notify(title, body) {
    try { if ('Notification' in window && Notification.permission !== 'denied') new Notification(title, { body, silent: true }); } catch { /* bildirim yok */ }
  }
  function voice() {
    const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    const want = isEn() ? 'en' : 'tr';
    return vs.find((v) => v.lang && v.lang.toLowerCase().startsWith(want)) || null;
  }
  let voiceWarned = false;
  function speak(text) {
    if (!window.speechSynthesis || !text) return;
    const v = voice();
    if (!v && !isEn()) {
      if (!voiceWarned) { voiceWarned = true; toast('Bu bilgisayarda Türkçe ses bulunamadı. Windows Ayarları › Saat ve dil › Konuşma bölümünden Türkçe ses ekleyebilirsiniz.', 'error'); }
      return;
    }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (v) u.voice = v;
    u.lang = isEn() ? 'en-GB' : 'tr-TR';
    u.rate = 1;
    speechSynthesis.speak(u);
  }

  /* ---------- Zamanlayıcı ve kronometre ---------- */
  const findBlock = (p, bid) => { for (const s of p.steps) { const b = s.blocks.find((x) => x.id === bid); if (b) return { step: s, block: b }; } return null; };
  function timerAct(p, bid, act) {
    const f = findBlock(p, bid);
    if (!f) return;
    const run = runOf(p.id);
    const now = Date.now();
    const st = run.timers[bid] || { endsAt: null, left: null, ringing: false };
    if (act === 'start') {
      ac();
      const left = st.left != null && st.left > 0 ? st.left : (f.block.seconds || 0) * 1000;
      st.endsAt = now + left; st.left = null; st.ringing = false;
    }
    else if (act === 'pause') { st.left = C.timerLeft(f.block, st, now); st.endsAt = null; }
    else if (act === 'reset') { delete run.timers[bid]; ringing.delete(`${p.id}:${bid}`); syncRing(); persist(); paintTimers(); return; }
    else if (act === 'silence') { st.ringing = false; st.left = 0; ringing.delete(`${p.id}:${bid}`); syncRing(); }
    run.timers[bid] = st;
    // Zamanlayıcı başlatılınca çalıştırma da başlar
    if (act === 'start' && run.startedAt == null) { run.startedAt = now; run.activeSince = now; }
    persist();
    ensureTick();
    paintTimers();
    if (curId === p.id && act === 'start') renderRunBar();
  }
  function watchAct(p, bid, act) {
    const run = runOf(p.id);
    const now = Date.now();
    const st = run.watches[bid] || { since: null, acc: 0 };
    if (act === 'start') { st.since = now; }
    else if (act === 'stop') { st.acc = C.watchMs(st, now); st.since = null; }
    else if (act === 'reset') { delete run.watches[bid]; persist(); paintTimers(); return; }
    run.watches[bid] = st;
    persist();
    ensureTick();
    paintTimers();
  }
  // Etkin zamanlayıcılar (bütün protokoller): kalan süreye göre
  function activeTimers(now = Date.now()) {
    const out = [];
    for (const p of list) {
      const run = runs[p.id];
      if (!run || !run.timers) continue;
      for (const [bid, st] of Object.entries(run.timers)) {
        if (!st || (st.endsAt == null && !st.ringing)) continue;
        const f = findBlock(p, bid);
        if (!f) continue;
        out.push({ p, bid, step: f.step, block: f.block, left: st.ringing ? 0 : Math.max(0, st.endsAt - now), ringing: !!st.ringing });
      }
    }
    return out.sort((a, b) => Number(b.ringing) - Number(a.ringing) || a.left - b.left);
  }
  function anyLive() {
    for (const p of list) {
      const r = runs[p.id];
      if (!r) continue;
      if (r.activeSince != null) return true;
      if (r.timers && Object.values(r.timers).some((t) => t && (t.endsAt != null || t.ringing))) return true;
      if (r.watches && Object.values(r.watches).some((w) => w && w.since != null)) return true;
    }
    return false;
  }
  function ensureTick() { if (!tickTimer) tickTimer = setInterval(tick, 500); }
  function tick() {
    const now = Date.now();
    let changed = false;
    for (const p of list) {
      const run = runs[p.id];
      if (!run || !run.timers) continue;
      for (const [bid, st] of Object.entries(run.timers)) {
        if (st && st.endsAt != null && st.endsAt <= now) {
          st.endsAt = null; st.left = 0; st.ringing = true; changed = true;
          const f = findBlock(p, bid);
          const label = f ? (f.block.label || f.step.title) : '';
          ringing.add(`${p.id}:${bid}`);
          toast(`${T('Süre doldu', 'Time is up')}: ${label} — ${p.title}`);
          notify(T('Süre doldu', 'Time is up'), `${label} — ${p.title}`);
          if (bench && curId === p.id) speak(`${T('Süre doldu', 'Time is up')}. ${label}`);
        }
      }
    }
    syncRing();
    if (changed) persist();
    paintTimers();
    renderPill();
    if (!anyLive()) { clearInterval(tickTimer); tickTimer = 0; }
  }
  // Ekrandaki saat yüzlerini güncelle (yeniden çizmeden)
  function paintTimers() {
    const p = cur();
    const now = Date.now();
    if (p) {
      const run = runOf(p.id);
      for (const el of $$('[data-timer]', document)) {
        const f = findBlock(p, el.dataset.timer);
        if (!f) continue;
        const st = run.timers[el.dataset.timer];
        const left = C.timerLeft(f.block, st, now);
        const face = $('.pr-face', el);
        if (face) face.textContent = C.clock(Math.ceil(left / 1000));
        const state = st && st.ringing ? 'ringing' : st && st.endsAt != null ? 'running' : st && st.left === 0 ? 'done' : st && st.left != null && st.left < (f.block.seconds || 0) * 1000 ? 'paused' : 'idle';
        if (el.dataset.state !== state) { el.dataset.state = state; el.querySelector('.pr-tbtns').innerHTML = timerButtons(state); }
        const bar = $('.pr-tbar i', el);
        if (bar) bar.style.width = `${Math.min(100, 100 - (left / Math.max(1, (f.block.seconds || 1) * 1000)) * 100)}%`;
      }
      for (const el of $$('[data-watch]', document)) {
        const st = run.watches[el.dataset.watch];
        const face = $('.pr-face', el);
        if (face) face.textContent = C.clock(C.watchMs(st, now) / 1000);
        const state = st && st.since != null ? 'running' : st && st.acc ? 'paused' : 'idle';
        if (el.dataset.state !== state) { el.dataset.state = state; el.querySelector('.pr-tbtns').innerHTML = watchButtons(state); }
      }
      const clk = $$('[data-runclock]', document);
      if (clk.length) { const t = C.clock(C.runElapsed(run, now) / 1000); clk.forEach((c) => { c.textContent = t; }); }
    }
  }
  const timerButtons = (state) => (state === 'ringing'
    ? `<button type="button" class="btn small pr-silence" data-act="t-silence">${T('Sustur', 'Silence')}</button><button type="button" class="btn ghost small" data-act="t-reset">${T('Sıfırla', 'Reset')}</button>`
    : state === 'done'
      ? `<span class="pr-tdone">✓ ${T('Süre doldu', 'Done')}</span><button type="button" class="btn ghost small" data-act="t-reset">${T('Sıfırla', 'Reset')}</button>`
    : state === 'running'
      ? `<button type="button" class="btn ghost small" data-act="t-pause">${T('Duraklat', 'Pause')}</button><button type="button" class="btn ghost small" data-act="t-reset">${T('Sıfırla', 'Reset')}</button>`
      : `<button type="button" class="btn small" data-act="t-start">${state === 'paused' ? T('Devam', 'Resume') : T('Başlat', 'Start')}</button>${state === 'paused' ? `<button type="button" class="btn ghost small" data-act="t-reset">${T('Sıfırla', 'Reset')}</button>` : ''}`);
  const watchButtons = (state) => (state === 'running'
    ? `<button type="button" class="btn ghost small" data-act="w-stop">${T('Durdur', 'Stop')}</button>`
    : `<button type="button" class="btn small" data-act="w-start">${state === 'paused' ? T('Devam', 'Resume') : T('Başlat', 'Start')}</button>${state === 'paused' ? `<button type="button" class="btn ghost small" data-act="w-reset">${T('Sıfırla', 'Reset')}</button>` : ''}`);

  // Başka ekrandayken çalışan zamanlayıcıyı gösteren küçük hap
  function renderPill() {
    let pill = $('#pr-pill');
    const live = activeTimers();
    const inView = document.getElementById('stage') && document.getElementById('stage').dataset.view === 'protocol';
    if (!live.length || inView) { if (pill) pill.hidden = true; return; }
    if (!pill) {
      pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'pr-pill';
      pill.className = 'pr-pill';
      pill.setAttribute('data-noi18n', '');
      pill.addEventListener('click', () => { const id = pill.dataset.id; openView(); if (id) openProtocol(id); });
      document.body.appendChild(pill);
    }
    const t = live[0];
    pill.hidden = false;
    pill.dataset.id = t.p.id;
    pill.classList.toggle('is-ringing', t.ringing);
    pill.textContent = t.ringing ? `🔔 ${T('Süre doldu', 'Time is up')}: ${t.block.label || t.step.title}` : `⏱ ${C.clock(Math.ceil(t.left / 1000))} · ${t.block.label || t.step.title}${live.length > 1 ? ` (+${live.length - 1})` : ''}`;
    pill.title = `${t.p.title} — ${T('protokole git', 'go to protocol')}`;
  }

  /* ---------- Çalıştırma ---------- */
  function runAct(p, act) {
    const run = runOf(p.id);
    const now = Date.now();
    if (act === 'start') { if (run.startedAt == null) run.startedAt = now; if (run.activeSince == null && !run.finishedAt) run.activeSince = now; }
    else if (act === 'pause') { if (run.activeSince != null) { run.elapsed += now - run.activeSince; run.activeSince = null; } }
    else if (act === 'reset') { for (const bid of Object.keys(run.timers)) ringing.delete(`${p.id}:${bid}`); syncRing(); runs[p.id] = C.emptyRun(); openDone.clear(); }
    persist();
    ensureTick();
    renderMain();
    renderList();
  }
  function completeStep(p, stepId) {
    const before = C.progress(p, runOf(p.id));
    runs[p.id] = C.toggleStep(p, runOf(p.id), stepId);
    const after = C.progress(p, runs[p.id]);
    persist();
    ensureTick();
    renderMain();
    renderList();
    if (!before.finished && after.finished) toast(T('Protokol tamamlandı.', 'Protocol complete.'));
    if (bench) { renderBench(); benchRead(); }
    else {
      const next = C.currentStep(p, runs[p.id]);
      const el = next && $(`.pr-step[data-step="${next.id}"]`, pane);
      if (el && after.done > before.done) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  function addNote(p, stepId, text) {
    const t = String(text || '').trim();
    if (!t) return;
    const run = runOf(p.id);
    (run.notes[stepId] = run.notes[stepId] || []).push({ t: Date.now(), text: t.slice(0, 2000) });
    if (run.startedAt == null) { run.startedAt = Date.now(); run.activeSince = run.startedAt; }
    persist();
    ensureTick();
  }
  async function runToReport(p) {
    if (!M3D.Report || !M3D.Report.upsert) { toast(T('Rapor modülü yüklenemedi.', 'The report module failed to load.'), 'error'); return null; }
    const run = runOf(p.id);
    if (run.startedAt == null && !run.done.length) { toast(T('Bu protokol henüz çalıştırılmadı.', 'This protocol has not been run yet.'), 'error'); return null; }
    const operator = (M3D.project && M3D.project.userName && M3D.project.userName()) || '';
    const html = C.runLogHtml(p, run, { lang: lang(), operator, fmt: fmtDT });
    const r = M3D.Report.upsert({ name: `${T('Protokol kaydı', 'Protocol record')} — ${p.title} — ${fmtDT(run.startedAt || Date.now())}`, html, template: 'protokol' });
    if (!r) return null;
    toast(T(`“${r.name}” Raporlar'a eklendi; projeyi kaydetmeyi unutmayın.`, `“${r.name}” was added to Reports; remember to save the project.`));
    return r;
  }

  /* ---------- Dışa aktarma ---------- */
  async function exportPdf(p) {
    let company = '';
    try { const ctx = M3D.project && M3D.project.reportContext ? await M3D.project.reportContext() : null; company = (ctx && ctx.company && ctx.company.name) || ''; } catch { /* yok */ }
    const author = (M3D.project && M3D.project.userName && M3D.project.userName()) || '';
    const html = C.buildHtml(p, { lang: lang(), company, author, date: fmtDate(Date.now()) });
    const name = `${p.title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'protokol'}.pdf`;
    if (desktop && desktop.exportPDF) {
      const saved = await desktop.exportPDF(html, name);
      if (saved) toast(`${T('PDF kaydedildi', 'PDF saved')}: ${saved}`);
      return saved;
    }
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); w.focus(); w.print(); }
    return null;
  }
  async function saveFile(p) {
    const name = `${p.title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'protokol'}.molprotokol`;
    if (!desktop || !desktop.saveFile) return null;
    const saved = await desktop.saveFile({ defaultName: name, text: C.exportJson([p]), title: T('Protokolü kaydet', 'Save protocol'), filters: [{ name: T('Protokol dosyası', 'Protocol file'), extensions: ['molprotokol'] }] });
    if (saved) toast(`${T('Protokol dosyası kaydedildi', 'Protocol file saved')}: ${saved}`);
    return saved;
  }
  async function importFile() {
    if (!desktop || !desktop.protocols) return;
    try {
      const f = await desktop.protocols.import();
      if (!f) return;
      const got = C.parseImport(f.text);
      for (const p of got) {
        if (list.some((x) => x.id === p.id)) p.id = C.uid();
        p.updatedAt = Date.now();
        list.unshift(p);
      }
      persist(true);
      curId = got[0].id;
      editing = false;
      render();
      toast(T(`${got.length} protokol içe aktarıldı.`, `${got.length} protocol(s) imported.`));
    } catch (e) { toast(String(e.message || e), 'error'); }
  }
  function restoreTemplates() {
    const have = new Set(list.map((p) => p.template || p.id));
    const add = C.TEMPLATES.filter((t) => !have.has(t.id)).map((t) => { const p = C.materialise(t, lang()); if (list.some((x) => x.id === p.id)) p.id = C.uid(); return p; });
    if (!add.length) { toast(T('Bütün hazır protokoller zaten listede.', 'All ready-made protocols are already in the list.')); return; }
    list.push(...add);
    persist(true);
    render();
    toast(T(`${add.length} hazır protokol geri eklendi.`, `${add.length} ready-made protocol(s) restored.`));
  }

  /* ---------- Oluştur / sil / kopyala ---------- */
  function createProtocol(data = {}) {
    const p = C.normalize({ ...C.newProtocol(data.title || T('Yeni protokol', 'New protocol')), ...data, id: C.uid(), createdAt: Date.now(), updatedAt: Date.now() });
    if (!data.steps) p.steps = [C.makeStep(T('İlk adım', 'First step'))];
    list.unshift(p);
    persist(true);
    return p;
  }
  function duplicate(p) {
    const c = C.normalize(JSON.parse(JSON.stringify(p)));
    c.id = C.uid();
    c.title = `${p.title} (${T('kopya', 'copy')})`.slice(0, 200);
    c.template = '';
    c.steps.forEach((s) => { s.id = C.uid(); s.blocks.forEach((b) => { b.id = C.uid(); }); });
    c.createdAt = c.updatedAt = Date.now();
    list.unshift(c);
    persist(true);
    return c;
  }
  function removeProtocol(id) {
    const r = runs[id];
    if (r && r.timers) for (const bid of Object.keys(r.timers)) ringing.delete(`${id}:${bid}`);
    syncRing();
    list = list.filter((p) => p.id !== id);
    delete runs[id];
    if (curId === id) curId = null;
    persist(true);
  }

  /* ---------- Çizim: kabuk ---------- */
  function shell() {
    pane = $('#protocol-pane');
    if (!pane || pane.dataset.ready) return !!pane;
    pane.dataset.ready = '1';
    pane.setAttribute('aria-label', T('Protokoller', 'Protocols'));
    pane.innerHTML = `
      <div class="pr-head"><span class="rp-vs-space" aria-hidden="true"></span><div class="pr-head-t"><h2>${T('Protokoller', 'Protocols')}</h2><p>${T('Laboratuvar işlemleri adım adım: düzenleyin, zamanlayıcılarla çalıştırın, kaydını rapora aktarın.', 'Laboratory procedures step by step: edit them, run them with timers, send the run record to a report.')}</p></div></div>
      <div class="pr-body">
        <aside class="pr-side" aria-label="${T('Protokol listesi', 'Protocol list')}">
          <div class="pr-side-tools">
            <input type="search" id="pr-q" class="pr-q" placeholder="${T('Protokol ara…', 'Search protocols…')}" aria-label="${T('Protokol ara', 'Search protocols')}">
            <button type="button" class="btn primary small" id="pr-new" title="${T('Boş protokol oluştur', 'Create a blank protocol')}">${T('Yeni', 'New')}</button>
          </div>
          <button type="button" class="pr-molwrite" id="pr-molwrite" title="${T('Tarif yazın ya da hazır bir prosedür metni yapıştırın; Mol adımlara, sürelere ve uyarılara ayırsın', 'Describe the task or paste a procedure; Mol splits it into steps, timers and cautions')}">${MOL_IC}<span>${T('Mol ile protokol yaz', 'Write a protocol with Mol')}</span></button>
          <div class="pr-cats" id="pr-cats" role="group" aria-label="${T('Kategori', 'Category')}"></div>
          <div class="pr-items" id="pr-items" role="list"></div>
          <div class="pr-side-foot">
            <button type="button" class="btn ghost small" id="pr-import" title="${T('.molprotokol dosyasından içe aktar', 'Import from a .molprotokol file')}">${T('İçe aktar…', 'Import…')}</button>
            <button type="button" class="btn ghost small" id="pr-restore" title="${T('Silinen hazır protokolleri listeye geri ekle', 'Add deleted ready-made protocols back to the list')}">${T('Hazır protokoller', 'Ready-made')}</button>
          </div>
        </aside>
        <div class="pr-main" id="pr-main"></div>
      </div>`;
    // Tezgâh modu katmanı gövdeye eklenir: sahnenin katmanlarının (görünüm düğmeleri, üst çubuk) üstünde durur
    const benchEl = document.createElement('div');
    benchEl.className = 'pr-bench';
    benchEl.id = 'pr-bench';
    benchEl.hidden = true;
    benchEl.tabIndex = -1;
    benchEl.setAttribute('role', 'dialog');
    benchEl.setAttribute('aria-modal', 'true');
    benchEl.setAttribute('aria-label', T('Tezgâh modu', 'Bench mode'));
    benchEl.setAttribute('data-noi18n', '');
    document.body.appendChild(benchEl);
    $('#pr-q', pane).addEventListener('input', (e) => { q = e.target.value; renderList(); });
    $('#pr-cats', pane).addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (b) { cat = b.dataset.cat; renderList(); } });
    $('#pr-items', pane).addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) openProtocol(b.dataset.open); });
    $('#pr-new', pane).addEventListener('click', () => { composing = false; const p = createProtocol(); curId = p.id; editing = true; render(); const t = $('[data-f="title"]', pane); if (t) { t.focus(); t.select(); } });
    $('#pr-molwrite', pane).addEventListener('click', () => { composing = true; editing = false; molInput = null; renderMain(); const t = $('#pr-compose-text', pane); if (t) t.focus(); });
    $('#pr-import', pane).addEventListener('click', importFile);
    $('#pr-restore', pane).addEventListener('click', restoreTemplates);
    const main = $('#pr-main', pane);
    main.addEventListener('click', onMainClick);
    main.addEventListener('input', onMainInput);
    main.addEventListener('change', onMainChange);
    main.addEventListener('keydown', onMainKey);
    benchEl.addEventListener('click', onBenchClick);
    document.addEventListener('keydown', onBenchKey);
    // Boşluk tuşu düğmeyi bırakınca da tıklatır: tezgâhta adım iki kez ilerlemesin
    document.addEventListener('keyup', (e) => { if (bench && e.key === ' ' && e.target && e.target.tagName === 'BUTTON') e.preventDefault(); });
    document.addEventListener('mousedown', (e) => { if (!e.target.closest('.pr-menu-wrap')) $$('.pr-menu', pane).forEach((m) => { m.hidden = true; }); });
    return true;
  }

  /* ---------- Liste ---------- */
  const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '');
  function renderList() {
    if (!pane) return;
    const cats = [...new Set(list.map((p) => p.category))];
    $('#pr-cats', pane).innerHTML = [['', T('Tümü', 'All')], ...Object.keys(C.CATEGORIES).filter((k) => cats.includes(k)).map((k) => [k, C.CATEGORIES[k][lang()]])]
      .map(([k, l]) => `<button type="button" class="pr-cat" data-cat="${k}" aria-pressed="${cat === k}">${esc(l)}</button>`).join('');
    const nq = norm(q.trim());
    const rows = list.filter((p) => (!cat || p.category === cat) && (!nq || norm(`${p.title} ${p.description} ${p.materials.join(' ')}`).includes(nq)))
      .sort((a, b) => Number(!!C.progress(b, runOf(b.id)).running) - Number(!!C.progress(a, runOf(a.id)).running) || b.updatedAt - a.updatedAt);
    $('#pr-items', pane).innerHTML = rows.length ? rows.map((p) => {
      const pr = C.progress(p, runOf(p.id));
      const sub = pr.finished ? `<span class="pr-ok">${T('Tamamlandı', 'Complete')}</span>` : pr.started ? `${pr.done} / ${pr.total} ${T('adım', 'steps')}${pr.running ? ` · <b>${T('çalışıyor', 'running')}</b>` : ''}` : `${pr.total} ${T('adım', 'steps')}`;
      return `<button type="button" class="pr-item${p.id === curId ? ' is-on' : ''}" role="listitem" data-open="${esc(p.id)}" aria-current="${p.id === curId}">
        <span class="pr-item-t">${esc(p.title)}</span>
        <span class="pr-item-s">${esc((C.CATEGORIES[p.category] || C.CATEGORIES.other)[lang()])} · ${sub}</span>
        ${pr.started && !pr.finished && pr.total ? `<span class="pr-prog"><i style="width:${(pr.done / pr.total) * 100}%"></i></span>` : ''}
      </button>`;
    }).join('') : `<p class="pr-empty-list">${T('Eşleşen protokol yok.', 'No matching protocols.')}</p>`;
  }

  /* ---------- Açık protokol ---------- */
  function openProtocol(id, { run = false, edit = false } = {}) {
    if (!list.some((p) => p.id === id)) return false;
    if (curId !== id) { openDone.clear(); stopSpeech(); molInput = null; }
    curId = id;
    composing = false;
    editing = !!edit;
    render();
    if (run) runAct(cur(), 'start');
    $('#pr-main', pane).scrollTop = 0;
    return true;
  }
  function render() { if (!shell()) return; renderList(); renderMain(); renderPill(); }

  function renderRunBar() {
    const p = cur();
    const bar = p && $('#pr-runbar', pane);
    if (!bar) return;
    const run = runOf(p.id);
    const pr = C.progress(p, run);
    const btn = pr.finished
      ? `<span class="pr-done-badge">✓ ${T('Tamamlandı', 'Complete')}</span>`
      : run.activeSince != null
        ? `<button type="button" class="btn ghost small" data-act="run-pause">❚❚ ${T('Duraklat', 'Pause')}</button>`
        : `<button type="button" class="btn primary small" data-act="run-start">▶ ${run.startedAt != null ? T('Devam et', 'Resume') : T('Çalıştır', 'Run')}</button>`;
    bar.innerHTML = `${btn}
      <span class="pr-clock" title="${T('Çalışma süresi (duraklamalar hariç)', 'Run time (pauses excluded)')}" data-runclock>${C.clock(C.runElapsed(run, Date.now()) / 1000)}</span>
      <span class="pr-count">${pr.done} / ${pr.total}</span>
      <span class="pr-prog pr-prog-lg"><i style="width:${pr.total ? (pr.done / pr.total) * 100 : 0}%"></i></span>
      ${pr.started ? `<button type="button" class="btn ghost small" data-act="run-reset" title="${T('İşaretleri, saati ve gözlemleri temizle', 'Clear ticks, clock and observations')}">${T('Sıfırla', 'Reset')}</button>` : ''}`;
  }

  function blockView(p, s, b, run) {
    const label = esc(b.label || C.BLOCK_LABELS[b.kind][lang()]);
    if (b.kind === 'timer') {
      return `<div class="pr-blk pr-timer" data-timer="${b.id}" data-state=""><span class="pr-blk-ic">⏱</span><span class="pr-blk-l">${label}<small>${C.durationText(b.seconds || 0, lang())}</small></span><span class="pr-face">${C.clock(b.seconds || 0)}</span><span class="pr-tbtns"></span><span class="pr-tbar"><i></i></span></div>`;
    }
    if (b.kind === 'stopwatch') return `<div class="pr-blk pr-timer pr-watch" data-watch="${b.id}" data-state=""><span class="pr-blk-ic">⏱</span><span class="pr-blk-l">${label}</span><span class="pr-face">0:00</span><span class="pr-tbtns"></span></div>`;
    if (b.kind === 'todo') { const on = !!run.todos[b.id]; return `<label class="pr-blk pr-todo"><input type="checkbox" data-todo="${b.id}"${on ? ' checked' : ''}> <span>${label}</span></label>`; }
    if (b.kind === 'caution') return `<div class="pr-blk pr-caution"><b>⚠ ${label}</b><span>${esc(b.body)}</span></div>`;
    if (b.kind === 'note') return `<div class="pr-blk pr-note"><b>${label}</b><span>${esc(b.body)}</span></div>`;
    if (b.kind === 'table') {
      return `<div class="pr-blk pr-tablewrap">${b.label ? `<b>${label}</b>` : ''}<table class="pr-table" data-table="${b.id}"><tbody>${(b.rows || []).map((r, i) => `<tr>${r.map((c, j) => `<${i ? 'td' : 'th'}><input type="text" value="${esc(c)}" data-cell="${i},${j}" aria-label="${T('Hücre', 'Cell')} ${i + 1},${j + 1}"></${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    if (b.kind === 'chemical') {
      return `<div class="pr-blk pr-chem"><span class="pr-blk-ic">⬡</span><span class="pr-blk-l">${esc(b.label || b.query)}</span><button type="button" class="btn ghost small" data-act="chem-open" data-q="${esc(b.query || b.label)}">${T('3B aç', 'Open 3D')}</button><button type="button" class="btn ghost small" data-act="chem-safety" data-q="${esc(b.query || b.label)}">${T('Güvenlik', 'Safety')}</button></div>`;
    }
    if (b.kind === 'link') return `<div class="pr-blk pr-link"><button type="button" class="btn ghost small" data-act="link" data-target="${b.target}">↗ ${esc(b.label || C.LINKS[b.target][lang()])}</button></div>`;
    return '';
  }
  function blockEdit(b) {
    const del = `<button type="button" class="pr-x" data-act="blk-del" title="${T('Bloğu sil', 'Delete block')}" aria-label="${T('Bloğu sil', 'Delete block')}">✕</button>`;
    const kind = `<span class="pr-kind">${esc(C.BLOCK_LABELS[b.kind][lang()])}</span>`;
    const lbl = (ph) => `<input type="text" class="pr-in" data-bf="label" value="${esc(b.label)}" placeholder="${esc(ph)}">`;
    let body = '';
    if (b.kind === 'timer') {
      const m = Math.floor((b.seconds || 0) / 60);
      const sec = (b.seconds || 0) % 60;
      body = `${lbl(T('Ne için? (ör. Karıştırma)', 'What for? (e.g. Stirring)'))}<label class="pr-num"><input type="number" min="0" max="10080" data-bf="min" value="${m}"> ${T('dk', 'min')}</label><label class="pr-num"><input type="number" min="0" max="59" data-bf="sec" value="${sec}"> ${T('sn', 's')}</label>`;
    } else if (b.kind === 'stopwatch' || b.kind === 'todo') body = lbl(b.kind === 'todo' ? T('Yapılacak iş', 'Task') : T('Ne ölçülüyor?', 'What is timed?'));
    else if (b.kind === 'note' || b.kind === 'caution') body = `${lbl(b.kind === 'caution' ? T('Dikkat', 'Caution') : T('Not başlığı', 'Note title'))}<textarea class="pr-in" data-bf="body" rows="2" placeholder="${T('Metin', 'Text')}">${esc(b.body)}</textarea>`;
    else if (b.kind === 'chemical') body = `<input type="text" class="pr-in" data-bf="query" value="${esc(b.query)}" placeholder="${T('Madde adı, CAS ya da SMILES', 'Substance name, CAS or SMILES')}">`;
    else if (b.kind === 'link') body = `<select class="pr-in" data-bf="target">${Object.entries(C.LINKS).map(([k, v]) => `<option value="${k}"${b.target === k ? ' selected' : ''}>${esc(v[lang()])}</option>`).join('')}</select>${lbl(T('Düğme metni (boşsa hedefin adı)', 'Button text (blank: target name)'))}`;
    else if (b.kind === 'table') {
      body = `${lbl(T('Tablo başlığı (isteğe bağlı)', 'Table title (optional)'))}<table class="pr-table" data-table="${b.id}"><tbody>${(b.rows || []).map((r, i) => `<tr>${r.map((c, j) => `<${i ? 'td' : 'th'}><input type="text" value="${esc(c)}" data-cell="${i},${j}"></${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</tbody></table>
        <span class="pr-tblops"><button type="button" class="btn ghost small" data-act="tbl-row+">+ ${T('Satır', 'Row')}</button><button type="button" class="btn ghost small" data-act="tbl-col+">+ ${T('Sütun', 'Column')}</button><button type="button" class="btn ghost small" data-act="tbl-row-">− ${T('Satır', 'Row')}</button><button type="button" class="btn ghost small" data-act="tbl-col-">− ${T('Sütun', 'Column')}</button></span>`;
    }
    return `<div class="pr-blk pr-blk-edit" data-blk="${b.id}">${kind}<div class="pr-blk-f">${body}</div>${del}</div>`;
  }

  function stepView(p, s, n, idx, run, current) {
    const done = run.done.includes(s.id);
    const open = !done || openDone.has(s.id);
    const notes = run.notes[s.id] || [];
    const cls = ['pr-step', done ? 'is-done' : '', current ? 'is-current' : '', open ? 'is-open' : '', molNew.has(s.id) ? 'is-molnew' : ''].filter(Boolean).join(' ');
    if (editing) {
      return `<article class="pr-step is-edit" data-step="${s.id}" style="--c:${C.stepColor(idx)}">
        <div class="pr-step-head"><span class="pr-num">${n}</span>
          <input type="text" class="pr-in pr-step-title-in" data-sf="title" value="${esc(s.title)}" placeholder="${T('Adım başlığı', 'Step title')}" aria-label="${T('Adım başlığı', 'Step title')}">
          <span class="pr-step-tools">
            ${p.groups.length ? `<select class="pr-in pr-grp-sel" data-sf="groupId" title="${T('Bölüm', 'Section')}"><option value="">${T('Bölümsüz', 'No section')}</option>${p.groups.map((g) => `<option value="${g.id}"${s.groupId === g.id ? ' selected' : ''}>${esc(g.name || T('Adsız bölüm', 'Untitled section'))}</option>`).join('')}</select>` : ''}
            <button type="button" class="pr-ib" data-act="step-up" title="${T('Yukarı taşı', 'Move up')}" aria-label="${T('Yukarı taşı', 'Move up')}">↑</button>
            <button type="button" class="pr-ib" data-act="step-down" title="${T('Aşağı taşı', 'Move down')}" aria-label="${T('Aşağı taşı', 'Move down')}">↓</button>
            <button type="button" class="pr-ib" data-act="step-dup" title="${T('Adımı çoğalt', 'Duplicate step')}" aria-label="${T('Adımı çoğalt', 'Duplicate step')}">⧉</button>
            <button type="button" class="pr-ib pr-ib-del" data-act="step-del" title="${T('Adımı sil', 'Delete step')}" aria-label="${T('Adımı sil', 'Delete step')}">✕</button>
          </span></div>
        <textarea class="pr-in pr-step-desc-in" data-sf="description" rows="2" placeholder="${T('Açıklama: ne, nasıl, hangi koşulda', 'Description: what, how, under which conditions')}">${esc(s.description)}</textarea>
        <div class="pr-blocks">${s.blocks.map((b) => blockEdit(b)).join('')}</div>
        <select class="pr-in pr-addblk" data-act-sel="add-block" aria-label="${T('Blok ekle', 'Add block')}"><option value="">+ ${T('Blok ekle…', 'Add block…')}</option>${C.BLOCK_KINDS.map((k) => `<option value="${k}">${esc(C.BLOCK_LABELS[k][lang()])}</option>`).join('')}</select>
      </article>`;
    }
    const desc = s.description && s.description !== s.title ? `<p class="pr-step-desc">${esc(s.description)}</p>` : '';
    return `<article class="${cls}" data-step="${s.id}" style="--c:${C.stepColor(idx)}">
      <div class="pr-step-head">
        <button type="button" class="pr-check" data-act="toggle" aria-pressed="${done}" title="${done ? T('İşareti kaldır', 'Untick') : T('Tamamlandı olarak işaretle', 'Mark as done')}">${done ? '✓' : n}</button>
        <h3 class="pr-step-title" data-act="fold">${esc(s.title || T('Adsız adım', 'Untitled step'))}</h3>
        ${current ? `<span class="pr-now">${T('Şimdi', 'Now')}</span>` : ''}
        ${done && run.doneAt[s.id] ? `<span class="pr-doneat">✓ ${fmtTime(run.doneAt[s.id])}</span>` : ''}
      </div>
      <div class="pr-step-body">
        ${desc}
        ${s.blocks.length ? `<div class="pr-blocks">${s.blocks.map((b) => molMark(blockView(p, s, b, run), b.id)).join('')}</div>` : ''}
        ${notes.length ? `<ul class="pr-notes">${notes.map((x) => `<li><time>${fmtTime(x.t)}</time> ${esc(x.text)}</li>`).join('')}</ul>` : ''}
        ${current ? `<div class="pr-step-run"><input type="text" class="pr-in pr-note-in" data-note="${s.id}" placeholder="${T('Gözlem ekle (Enter)…', 'Add an observation (Enter)…')}" aria-label="${T('Gözlem ekle', 'Add observation')}"><button type="button" class="btn primary" data-act="complete">${T('Adımı tamamla', 'Complete step')} ✓</button><button type="button" class="btn ghost pr-askstep" data-act="mol-step" title="${T('Bu adımda nelere dikkat edilmeli, sık yapılan hatalar ve kontrol noktaları', 'What to watch for in this step, common mistakes and checkpoints')}">${MOL_IC}${T('Bu adımı Mol\'e sor', 'Ask Mol about this step')}</button></div>` : ''}
      </div>
    </article>`;
  }

  function renderMain() {
    if (!pane) return;
    const main = $('#pr-main', pane);
    if (composing) { main.innerHTML = composerHtml(); return; }
    const p = cur();
    if (!p) {
      main.innerHTML = `<div class="pr-empty"><div class="pr-empty-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 3h6M10 3v6.5L5 18.5A1.7 1.7 0 0 0 6.5 21h11a1.7 1.7 0 0 0 1.5-2.5L14 9.5V3"/><path d="M7.5 15h9"/></svg></div>
        <h3>${T('Bir protokol seçin', 'Choose a protocol')}</h3><p>${T('Soldaki listeden hazır bir protokol açın ya da “Yeni” ile kendi protokolünüzü yazın. Mol\'e “titrasyon protokolü yaz” da diyebilirsiniz.', 'Open a ready-made protocol from the list or write your own with “New”. You can also ask Mol to “write a titration protocol”.')}</p></div>`;
      return;
    }
    const run = runOf(p.id);
    const order = C.runOrder(p);
    const num = new Map(order.map((s, i) => [s.id, i + 1]));
    const curStep = !editing && (run.startedAt != null || run.done.length) ? C.currentStep(p, run) : null;
    const pr = C.progress(p, run);
    const total = C.timedSeconds(p);
    const stepsHtml = (gid) => C.stepsOf(p, gid).map((s) => stepView(p, s, num.get(s.id), num.get(s.id) - 1, run, curStep && curStep.id === s.id)).join('');
    const groupsHtml = p.groups.map((g) => (editing
      ? `<section class="pr-group" data-group="${g.id}"><div class="pr-group-head"><input type="text" class="pr-in pr-group-name" data-gf="name" value="${esc(g.name)}" placeholder="${T('Bölüm adı (ör. Hazırlık)', 'Section name (e.g. Preparation)')}"><button type="button" class="pr-ib pr-ib-del" data-act="group-del" title="${T('Bölümü kaldır (adımlar kalır)', 'Remove section (steps stay)')}" aria-label="${T('Bölümü kaldır', 'Remove section')}">✕</button></div><input type="text" class="pr-in" data-gf="description" value="${esc(g.description)}" placeholder="${T('Bölüm açıklaması (isteğe bağlı)', 'Section description (optional)')}">${stepsHtml(g.id) || `<p class="pr-hint">${T('Bu bölüme adım atamak için adımdaki “Bölüm” seçimini kullanın.', 'Use the “Section” selector on a step to put it here.')}</p>`}</section>`
      : (C.stepsOf(p, g.id).length ? `<section class="pr-group" data-group="${g.id}"><h2 class="pr-group-t">${esc(g.name)}</h2>${g.description ? `<p class="pr-group-d">${esc(g.description)}</p>` : ''}${stepsHtml(g.id)}</section>` : ''))).join('');
    const catSel = `<select class="pr-in pr-cat-sel" data-pf="category" aria-label="${T('Kategori', 'Category')}">${Object.entries(C.CATEGORIES).map(([k, v]) => `<option value="${k}"${p.category === k ? ' selected' : ''}>${esc(v[lang()])}</option>`).join('')}</select>`;
    main.innerHTML = `
      <div class="pr-bar">
        <div class="pr-runbar" id="pr-runbar"></div>
        <div class="pr-actions">
          ${editing ? '' : `<button type="button" class="btn ghost small" data-act="bench" title="${T('Tek adım, büyük yazı, klavye ve sesli okuma ile çalıştır', 'Run one step at a time, large text, keyboard and read-aloud')}">${T('Tezgâh modu', 'Bench mode')}</button>`}
          <button type="button" class="btn ${editing ? 'primary' : 'ghost'} small" data-act="edit">${editing ? T('Düzenlemeyi bitir', 'Done editing') : T('Düzenle', 'Edit')}</button>
          ${editing ? '' : `<span class="pr-menu-wrap"><button type="button" class="btn ghost small pr-molbtn" data-act="menu" data-menu="mol" aria-haspopup="true">${MOL_IC}Mol ▾</button>
            <span class="pr-menu pr-menu-mol" data-menu-of="mol" hidden>
              <button type="button" data-act="mol" data-task="safety"><b>${T('Güvenlik denetimi', 'Safety check')}</b><small>${T('Maddelerin tehlikelerini ve uyumsuzlukları denetler, eksik uyarıları adımlara ekler', 'Checks hazards and incompatibilities, adds missing cautions to steps')}</small></button>
              <button type="button" data-act="mol" data-task="scale"><b>${T('Miktarları ölçekle…', 'Scale quantities…')}</b><small>${T('Hedef hacme ya da miktara göre bütün miktarları yeniden hesaplar', 'Recalculates every quantity for a target volume or amount')}</small></button>
              <button type="button" data-act="mol" data-task="improve"><b>${T('Eksikleri tamamla', 'Fill the gaps')}</b><small>${T('Eksik adımları, belirsiz miktar ve koşulları düzeltir', 'Adds missing steps, fixes vague amounts and conditions')}</small></button>
              <button type="button" data-act="mol" data-task="${isEn() ? 'translate-tr' : 'translate-en'}"><b>${isEn() ? 'Turkish copy' : 'İngilizce kopya'}</b><small>${T('Protokolün çevirisini yeni protokol olarak kaydeder', 'Saves a translation as a new protocol')}</small></button>
              <button type="button" data-act="mol" data-task="review-run"${run.startedAt != null || run.done.length ? '' : ' disabled'}><b>${T('Uygulama kaydını değerlendir', 'Evaluate the run record')}</b><small>${T('Adım sürelerini, sapmaları ve gözlemleri yorumlar, rapor taslağı yazar', 'Reviews step times, deviations and observations, drafts a report')}</small></button>
              <button type="button" data-act="mol" data-task="ask"><b>${T('Bu protokol hakkında sor…', 'Ask about this protocol…')}</b><small>${T('Mol protokolü okuyup yanıtlar', 'Mol reads the protocol and answers')}</small></button>
            </span></span>`}
          <span class="pr-menu-wrap"><button type="button" class="btn ghost small" data-act="menu" data-menu="export" aria-haspopup="true">${T('Dışa aktar', 'Export')} ▾</button>
            <span class="pr-menu" data-menu-of="export" hidden>
              <button type="button" data-act="pdf">${T('PDF olarak kaydet', 'Save as PDF')}</button>
              <button type="button" data-act="toreport">${T('Uygulama kaydını rapora aktar', 'Send run record to a report')}</button>
              <button type="button" data-act="copy">${T('Metni kopyala', 'Copy as text')}</button>
              <button type="button" data-act="file">${T('Paylaşım dosyası (.molprotokol)', 'Share file (.molprotokol)')}</button>
            </span></span>
          <span class="pr-menu-wrap"><button type="button" class="btn ghost small pr-more" data-act="menu" data-menu="more" aria-haspopup="true" title="${T('Diğer', 'More')}" aria-label="${T('Diğer', 'More')}">⋯</button>
            <span class="pr-menu" data-menu-of="more" hidden>
              <button type="button" data-act="dup">${T('Kopyasını oluştur', 'Duplicate')}</button>
              <button type="button" data-act="del" class="pr-danger">${T('Protokolü sil', 'Delete protocol')}</button>
            </span></span>
        </div>
      </div>
      ${molInput ? molInputHtml() : ''}
      <div class="pr-doc">
        ${molUndo.has(p.id) ? `<div class="pr-molband" role="status">${MOL_IC}<span><b>${T('Mol bu protokolü değiştirdi', 'Mol changed this protocol')}</b>${molUndo.get(p.id).what ? ` — ${esc(molUndo.get(p.id).what)}` : ''}. ${T('Değişen yerler mor kenarla gösteriliyor.', 'Changes are marked with a purple edge.')}</span><button type="button" class="btn ghost small" data-act="mol-undo">${T('Geri al', 'Undo')}</button><button type="button" class="btn small" data-act="mol-keep">${T('Tamam', 'Keep')}</button></div>` : ''}
        <header class="pr-doc-head">
          ${editing
            ? `<div class="pr-edit-row">${catSel}</div><input type="text" class="pr-in pr-title-in" data-pf="title" data-f="title" value="${esc(p.title)}" placeholder="${T('Protokol adı', 'Protocol name')}" aria-label="${T('Protokol adı', 'Protocol name')}"><textarea class="pr-in" data-pf="description" rows="2" placeholder="${T('Amaç ve kapsam', 'Purpose and scope')}">${esc(p.description)}</textarea>`
            : `<span class="pr-chip">${esc((C.CATEGORIES[p.category] || C.CATEGORIES.other)[lang()])}</span><h1>${esc(p.title)}</h1>${p.description ? `<p class="pr-desc">${esc(p.description)}</p>` : ''}`}
          <p class="pr-meta">${order.length} ${T('adım', 'steps')}${total ? ` · ${T('süreli adımlar', 'timed steps')} ${C.durationText(total, lang())}` : ''} · ${T('güncellendi', 'updated')} ${fmtDate(p.updatedAt)}</p>
        </header>
        ${editing
          ? `<section class="pr-mats"><h2>${T('Malzemeler', 'Materials')}</h2><textarea class="pr-in" data-pf="materials" rows="3" placeholder="${T('Her satıra bir malzeme (ör. 0,1 M NaOH, 250 mL balonjoje)', 'One material per line (e.g. 0.1 M NaOH, 250 mL volumetric flask)')}">${esc(p.materials.join('\n'))}</textarea></section>`
          : (p.materials.length ? `<section class="pr-mats"><h2>${T('Malzemeler', 'Materials')}</h2><ul>${p.materials.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></section>` : '')}
        ${pr.finished && !editing ? `<div class="pr-finish"><b>✓ ${T('Protokol tamamlandı', 'Protocol complete')}</b> · ${C.clock(C.runElapsed(run, Date.now()) / 1000)} <button type="button" class="btn primary small" data-act="toreport">${T('Kaydı rapora aktar', 'Send record to report')}</button><button type="button" class="btn ghost small" data-act="run-reset">${T('Yeniden çalıştır', 'Run again')}</button></div>` : ''}
        <div class="pr-steps">${stepsHtml(null)}${groupsHtml}</div>
        ${editing ? `<div class="pr-add"><button type="button" class="btn small" data-act="step-add">+ ${T('Adım ekle', 'Add step')}</button><button type="button" class="btn ghost small" data-act="group-add">+ ${T('Bölüm ekle', 'Add section')}</button></div>` : ''}
        ${!order.length && !editing ? `<p class="pr-hint">${T('Bu protokolde adım yok. “Düzenle” ile adım ekleyin.', 'This protocol has no steps. Add some with “Edit”.')}</p>` : ''}
      </div>`;
    renderRunBar();
    paintTimers();
    if (anyLive()) ensureTick();
  }

  /* ---------- Mol ile protokol ---------- */
  const molMark = (html, id) => (molNew.has(id) ? html.replace('class="pr-blk', 'class="pr-blk is-molnew') : html);
  const COMPOSE_EXAMPLES = () => (isEn()
    ? ['0.1 M NaOH solution, 500 mL, standardised with KHP', 'Recrystallisation of crude aspirin from ethanol-water', 'Sample preparation for HPLC from a tablet']
    : ['0,1 M NaOH çözeltisi, 500 mL, KHP ile ayarlama', 'Ham aspirinin etanol-su ile yeniden kristallendirilmesi', 'Tabletten HPLC için numune hazırlama']);
  function composerHtml() {
    return `<div class="pr-compose">
      <div class="pr-compose-head">${MOL_IC}<div><h2>${T('Mol ile protokol yaz', 'Write a protocol with Mol')}</h2>
      <p>${T('Ne yapacağınızı kısaca yazın ya da elinizdeki prosedür metnini (makale, SOP, eski protokol) yapıştırın. Mol miktarları hesaplar, adımlara ayırır; bekleme sürelerini zamanlayıcıya, tehlikeleri dikkat notuna çevirir.', 'Describe what you will do or paste an existing procedure (paper, SOP, old protocol). Mol calculates amounts and splits it into steps; waiting times become timers and hazards become cautions.')}</p></div></div>
      <textarea id="pr-compose-text" class="pr-in" rows="8" placeholder="${T('Ör. 250 mL 0,5 M NaCl çözeltisi hazırla — ya da prosedür metnini buraya yapıştırın', 'E.g. prepare 250 mL of 0.5 M NaCl — or paste the procedure here')}"></textarea>
      <div class="pr-compose-ex">${COMPOSE_EXAMPLES().map((x) => `<button type="button" class="pr-cat" data-compose-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <div class="pr-compose-acts"><button type="button" class="btn primary" data-act="compose-go">${MOL_IC}${T('Protokolü oluştur', 'Create protocol')} <kbd>Ctrl+Enter</kbd></button><button type="button" class="btn ghost" data-act="compose-cancel">${T('Vazgeç', 'Cancel')}</button></div>
    </div>`;
  }
  function molInputHtml() {
    const scale = molInput.task === 'scale';
    return `<div class="pr-molask">${MOL_IC}<label for="pr-molask-in">${scale ? T('Hedef', 'Target') : T('Soru', 'Question')}</label>
      <input type="text" id="pr-molask-in" class="pr-in" placeholder="${scale ? T('Ör. 500 mL, 2 katı ya da 10 g ürün', 'E.g. 500 mL, double, or 10 g of product') : T('Ör. Bu protokolde atıklar nasıl bertaraf edilmeli?', 'E.g. How should the waste be disposed of?')}">
      <button type="button" class="btn primary small" data-act="mol-send">${T('Gönder', 'Send')}</button><button type="button" class="btn ghost small" data-act="mol-cancel">${T('Vazgeç', 'Cancel')}</button></div>`;
  }
  // Mol'e gönderilen yönergeler: önce protokolü araçla okur, değişikliği araçla yapar (geri alınabilir)
  function molPrompt(task, p, extra) {
    const t = p ? `"${p.title}"` : '';
    const en = isEn();
    switch (task) {
      case 'safety': return en
        ? `Run a safety check on the ${t} protocol: read it with protokol_oku; get the hazards of the chemicals in the materials and steps with toplu_guvenlik; check substances used together with depolama_uyumlulugu. Add missing cautions (PPE, fume hood, heat/gas release, incompatibilities, waste) to the relevant steps with protokol_dikkat_ekle. Do not repeat cautions that are already there. Finally list what you added in a few lines.`
        : `${t} protokolünü güvenlik açısından denetle: protokol_oku ile oku; malzemelerdeki ve adımlardaki kimyasalların tehlikelerini toplu_guvenlik ile al; birlikte kullanılan maddeleri depolama_uyumlulugu ile denetle. Eksik uyarıları (kişisel koruyucu donanım, çeker ocak, ısı/gaz çıkışı, uyumsuzluk, atık) protokol_dikkat_ekle ile ilgili adımlara ekle; zaten var olan uyarıyı yineleme. Sonunda eklediklerini birkaç satırla listele.`;
      case 'scale': return en
        ? `Scale the ${t} protocol to this target: ${extra}. Read it with protokol_oku; recalculate every quantity in the materials and steps proportionally (use cozelti_hazirla or seyreltme where useful); keep the times unless the scale changes them. Save it with protokol_duzenle and show the changed quantities as a short table (old → new).`
        : `${t} protokolünü şu hedefe göre ölçekle: ${extra}. protokol_oku ile oku; malzemelerdeki ve adımlardaki bütün miktarları orantılı olarak yeniden hesapla (gerekirse cozelti_hazirla ya da seyreltme kullan); ölçek süreleri değiştirmiyorsa süreleri koru. protokol_duzenle ile kaydet ve değişen miktarları kısa bir tablo (eski → yeni) olarak göster.`;
      case 'improve': return en
        ? `Review the ${t} protocol: read it with protokol_oku; find missing steps (calibration, blank, cleaning, waste, labelling), vague amounts or conditions and wrong order. Write the improved version with protokol_duzenle, keeping the steps that are already correct. Then say briefly what you changed.`
        : `${t} protokolünü gözden geçir: protokol_oku ile oku; eksik adımları (kalibrasyon, kör deneme, temizlik, atık, etiketleme), belirsiz miktar ya da koşulları ve yanlış sırayı bul. İyileştirilmiş hâlini protokol_duzenle ile yaz; doğru olan adımları koru. Sonra neyi değiştirdiğini kısaca söyle.`;
      case 'translate-en': return `${t} protokolünü protokol_oku ile oku; başlığı, açıklamayı, malzemeleri, adımları ve uyarıları İngilizceye çevir (kimya terimlerini doğru karşılıklarıyla) ve protokol_olustur ile yeni bir protokol olarak kaydet; başlığın sonuna " (EN)" ekle. Süreleri koru.`;
      case 'translate-tr': return `Read the ${t} protocol with protokol_oku; translate the title, description, materials, steps and cautions into Turkish (use the SEA/KKDİK Turkish terminology) and save it as a new protocol with protokol_olustur; add " (TR)" to the title. Keep the times.`;
      case 'review-run': return en
        ? `Read the run record of the ${t} protocol with protokol_kaydi. Evaluate step times against the planned times, deviations, incomplete steps and the observations; list problems and suggestions briefly. Then prepare a short evaluation draft for the report with rapor_yaz.`
        : `${t} protokolünün uygulama kaydını protokol_kaydi ile oku. Adım sürelerini planlanan sürelerle, sapmaları, tamamlanmayan adımları ve gözlemleri değerlendir; sorunları ve önerileri kısaca listele. Ardından rapor_yaz ile rapor için kısa bir değerlendirme taslağı hazırla.`;
      case 'ask': return en
        ? `About the ${t} protocol (read it with protokol_oku first): ${extra}`
        : `${t} protokolü hakkında (önce protokol_oku ile oku): ${extra}`;
      case 'step': {
        const order = C.runOrder(p);
        const n = order.indexOf(extra) + 1;
        const body = extra.description && extra.description !== extra.title ? `${extra.title}: ${extra.description}` : extra.title;
        return en
          ? `I am performing step ${n} of ${order.length} of the ${t} protocol: "${body}". What should I watch out for in this step, what are the common mistakes and how do I check it went right? Keep it short.`
          : `${t} protokolünün ${order.length} adımdan ${n}. adımını uyguluyorum: "${body}". Bu adımda nelere dikkat etmeliyim, sık yapılan hatalar neler ve doğru gittiğini nasıl kontrol ederim? Kısa yaz.`;
      }
      default: return '';
    }
  }
  async function askMol(text) {
    if (!text) return;
    $$('.pr-menu', pane).forEach((m) => { m.hidden = true; });
    if (!M3D.Mol || !M3D.Mol.ask) { toast(T('Mol bu sürümde kullanılamıyor.', 'Mol is not available in this version.'), 'error'); return; }
    await M3D.Mol.ask(text);
  }
  function submitMolInput(p) {
    const i = $('#pr-molask-in', pane);
    const v = i ? i.value.trim() : '';
    if (!p || !molInput) return;
    if (!v) { if (i) i.focus(); return; }
    const task = molInput.task;
    molInput = null;
    renderMain();
    askMol(molPrompt(task, p, v.slice(0, 600)));
  }
  function submitCompose() {
    const el = $('#pr-compose-text', pane);
    const v = el ? el.value.trim() : '';
    if (!v) { if (el) el.focus(); return; }
    const long = v.length > 240 || v.split('\n').filter((x) => x.trim()).length > 3;
    const en = isEn();
    const prompt = long
      ? (en
        ? `Turn the following procedure into a laboratory protocol with protokol_olustur: one action per step with a short title; put waiting/heating/stirring times in sure_dk and hazards in dikkat; list materials with amounts. Do not invent steps that are not in the text; if amounts are missing, leave them as written.\n\nProcedure:\n${v.slice(0, 6000)}`
        : `Aşağıdaki prosedür metnini protokol_olustur ile laboratuvar protokolüne dönüştür: her adımda tek iş ve kısa başlık; bekleme/ısıtma/karıştırma sürelerini sure_dk'ya, tehlikeleri dikkat'e yaz; malzemeleri miktarlarıyla listele. Metinde olmayan adım uydurma; miktar yazmıyorsa olduğu gibi bırak.\n\nProsedür:\n${v.slice(0, 6000)}`)
      : (en
        ? `Write a laboratory protocol for: ${v}. If amounts are needed, calculate them first with cozelti_hazirla or seyreltme; get the hazards of the chemicals with toplu_guvenlik. Then save it with protokol_olustur: short steps, sure_dk for timed steps, dikkat for hazardous steps, materials with amounts.`
        : `Şu iş için laboratuvar protokolü yaz: ${v}. Miktar gerekiyorsa önce cozelti_hazirla ya da seyreltme ile hesapla; kimyasalların tehlikelerini toplu_guvenlik ile al. Sonra protokol_olustur ile kaydet: kısa adımlar, süreli adımlarda sure_dk, tehlikeli adımlarda dikkat, malzemeler miktarlarıyla.`);
    composing = false;
    renderMain();
    askMol(prompt);
  }
  // Mol'ün değişikliği: önceki hâl saklanır (geri al), değişen adım/bloklar vurgulanır
  function molEdit(id, fn, what) {
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const prev = JSON.parse(JSON.stringify(list[i]));
    const prevRun = JSON.parse(JSON.stringify(runOf(id)));
    const work = JSON.parse(JSON.stringify(list[i]));
    const res = fn(work) || {};
    if (typeof what === 'function') what = what();
    if (!(res.changed || []).length && !res.force && JSON.stringify(C.normalize(work).steps) === JSON.stringify(list[i].steps) && work.title === list[i].title && work.description === list[i].description && work.category === list[i].category && JSON.stringify(work.materials) === JSON.stringify(list[i].materials)) return list[i];
    const next = C.normalize(work);
    next.id = id;
    next.createdAt = prev.createdAt;
    next.updatedAt = Date.now();
    list[i] = next;
    const ids = new Set(next.steps.map((st) => st.id));
    const run = runOf(id);
    run.done = run.done.filter((x) => ids.has(x));
    for (const k of Object.keys(run.doneAt)) if (!ids.has(k)) delete run.doneAt[k];
    if (!molUndo.has(id)) molUndo.set(id, { prev, prevRun, what });
    else molUndo.get(id).what = what;
    (res.changed || []).forEach((x) => molNew.add(x));
    persist(true);
    if (pane && pane.dataset.ready) { renderList(); if (curId === id && !editing) renderMain(); }
    return next;
  }
  function molRevert(id) {
    const u = molUndo.get(id);
    const i = list.findIndex((x) => x.id === id);
    if (!u || i < 0) return;
    list[i] = u.prev;
    runs[id] = u.prevRun;
    molUndo.delete(id);
    molNew.clear();
    persist(true);
    render();
    toast(T('Mol\'ün değişikliği geri alındı.', 'Mol\'s change was undone.'));
  }
  function molAccept(id) { molUndo.delete(id); molNew.clear(); renderMain(); }

  /* ---------- Olaylar ---------- */
  const stepOf = (el) => { const p = cur(); const id = el.closest('[data-step]') && el.closest('[data-step]').dataset.step; return p && id ? p.steps.find((s) => s.id === id) : null; };
  const blockOf = (el, s) => { const id = el.closest('[data-blk]') && el.closest('[data-blk]').dataset.blk; return s && id ? s.blocks.find((b) => b.id === id) : null; };
  function moveStep(p, s, dir) {
    // Aynı bölüm içinde, ekrandaki sıraya göre komşuyla yer değiştir
    const same = C.stepsOf(p, s.groupId);
    const i = same.indexOf(s);
    const j = i + dir;
    if (j < 0 || j >= same.length) return;
    const a = p.steps.indexOf(s);
    const b = p.steps.indexOf(same[j]);
    [p.steps[a], p.steps[b]] = [p.steps[b], p.steps[a]];
  }
  async function linkAct(target) {
    const t = tools();
    if (target === 'calc') { const b = document.getElementById('open-calc'); if (b) b.click(); return; }
    if (target === 'mixture') { const b = document.getElementById('safety-mixture'); if (b) b.click(); return; }
    if (target === 'safety') { if (t.ekran_degistir) await t.ekran_degistir({ ekran: '3b' }); const c = document.getElementById('safety-card'); if (c && !c.hidden) { c.open = true; c.scrollIntoView({ block: 'start', behavior: 'smooth' }); } else toast(T('Güvenlik kartı için önce bir madde açın.', 'Open a substance first to see its safety card.')); return; }
    const scr = { table: 'tablo', report: 'rapor', draw: 'cizim' }[target];
    if (scr && t.ekran_degistir) await t.ekran_degistir({ ekran: scr });
  }
  async function chemAct(query, safety) {
    const t = tools();
    if (!t.molekul_ac || !query) return;
    const r = await t.molekul_ac({ sorgu: query });
    if (r && r.hata) { toast(r.hata, 'error'); return; }
    if (t.ekran_degistir) await t.ekran_degistir({ ekran: '3b' });
    if (safety) setTimeout(() => { const c = document.getElementById('safety-card'); if (c && !c.hidden) { c.open = true; c.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 600);
  }
  let delArmed = 0;
  async function onMainClick(e) {
    const ex = e.target.closest('[data-compose-ex]');
    if (ex) { const t = $('#pr-compose-text', pane); if (t) { t.value = ex.dataset.composeEx; t.focus(); } return; }
    const cb = e.target.closest('[data-act="compose-go"], [data-act="compose-cancel"]');
    if (cb) { if (cb.dataset.act === 'compose-go') submitCompose(); else { composing = false; renderMain(); } return; }
    const p = cur();
    if (!p) return;
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const s = stepOf(b);
    const tid = b.closest('[data-timer]') && b.closest('[data-timer]').dataset.timer;
    const wid = b.closest('[data-watch]') && b.closest('[data-watch]').dataset.watch;
    if (act !== 'menu' && b.closest('.pr-menu')) b.closest('.pr-menu').hidden = true;
    switch (act) {
      case 'menu': { const m = $(`[data-menu-of="${b.dataset.menu}"]`, pane); const was = m.hidden; $$('.pr-menu', pane).forEach((x) => { x.hidden = true; }); m.hidden = !was; break; }
      case 'run-start': runAct(p, 'start'); break;
      case 'run-pause': runAct(p, 'pause'); break;
      case 'run-reset': runAct(p, 'reset'); break;
      case 'toggle': if (s) completeStep(p, s.id); break;
      case 'complete': if (s) { const inp = $(`[data-note="${s.id}"]`, pane); if (inp && inp.value.trim()) addNote(p, s.id, inp.value); completeStep(p, s.id); } break;
      case 'fold': if (s && runOf(p.id).done.includes(s.id)) { if (openDone.has(s.id)) openDone.delete(s.id); else openDone.add(s.id); renderMain(); } break;
      case 't-start': case 't-pause': case 't-reset': case 't-silence': timerAct(p, tid, act.slice(2)); break;
      case 'w-start': case 'w-stop': case 'w-reset': watchAct(p, wid, act.slice(2)); break;
      case 'chem-open': chemAct(b.dataset.q, false); break;
      case 'chem-safety': chemAct(b.dataset.q, true); break;
      case 'link': linkAct(b.dataset.target); break;
      case 'bench': openBench(); break;
      case 'edit': editing = !editing; render(); break;
      case 'pdf': exportPdf(p).catch((er) => toast(String(er.message || er), 'error')); break;
      case 'toreport': { const r = await runToReport(p); if (r && M3D.Report.open && tools().ekran_degistir) { await tools().ekran_degistir({ ekran: 'rapor' }); M3D.Report.open(r.id); } break; }
      case 'copy': try { await navigator.clipboard.writeText(C.asText(p, lang())); toast(T('Protokol metni panoya kopyalandı.', 'Protocol text copied.')); } catch { toast(T('Kopyalanamadı.', 'Could not copy.'), 'error'); } break;
      case 'file': saveFile(p).catch((er) => toast(String(er.message || er), 'error')); break;
      case 'dup': { const c = duplicate(p); curId = c.id; editing = true; render(); break; }
      case 'mol': {
        const task = b.dataset.task;
        if (task === 'scale' || task === 'ask') { molInput = { task }; renderMain(); const i = $('#pr-molask-in', pane); if (i) i.focus(); break; }
        askMol(molPrompt(task, p));
        break;
      }
      case 'mol-send': submitMolInput(p); break;
      case 'mol-cancel': molInput = null; renderMain(); break;
      case 'mol-step': if (s) askMol(molPrompt('step', p, s)); break;
      case 'mol-undo': molRevert(p.id); break;
      case 'mol-keep': molAccept(p.id); break;
      case 'del':
        if (Date.now() - delArmed > 4000) { delArmed = Date.now(); b.textContent = T('Silmek için yeniden tıklayın', 'Click again to delete'); b.closest('.pr-menu').hidden = false; return; }
        delArmed = 0; removeProtocol(p.id); render(); toast(T('Protokol silindi.', 'Protocol deleted.')); break;
      case 'step-add': { const st = C.makeStep(''); p.steps.push(st); touch(p); renderMain(); const el = $(`[data-step="${st.id}"] [data-sf="title"]`, pane); if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); } break; }
      case 'group-add': { const g = { id: C.uid(), name: '', description: '' }; p.groups.push(g); touch(p); renderMain(); const el = $(`[data-group="${g.id}"] [data-gf="name"]`, pane); if (el) el.focus(); break; }
      case 'group-del': { const gid = b.closest('[data-group]').dataset.group; p.steps.forEach((x) => { if (x.groupId === gid) x.groupId = null; }); p.groups = p.groups.filter((g) => g.id !== gid); touch(p); renderMain(); break; }
      case 'step-up': case 'step-down': if (s) { moveStep(p, s, act === 'step-up' ? -1 : 1); touch(p); renderMain(); } break;
      case 'step-dup': if (s) { const c = JSON.parse(JSON.stringify(s)); c.id = C.uid(); c.blocks.forEach((x) => { x.id = C.uid(); }); p.steps.splice(p.steps.indexOf(s) + 1, 0, c); touch(p); renderMain(); } break;
      case 'step-del': if (s) { p.steps = p.steps.filter((x) => x !== s); const r = runOf(p.id); r.done = r.done.filter((x) => x !== s.id); touch(p); renderMain(); renderList(); } break;
      case 'blk-del': { const bl = blockOf(b, s); if (bl) { s.blocks = s.blocks.filter((x) => x !== bl); touch(p); renderMain(); } break; }
      case 'tbl-row+': case 'tbl-col+': case 'tbl-row-': case 'tbl-col-': {
        const bl = blockOf(b, s);
        if (!bl) break;
        const w = (bl.rows[0] || []).length;
        if (act === 'tbl-row+' && bl.rows.length < 60) bl.rows.push(Array(w).fill(''));
        if (act === 'tbl-col+' && w < 12) bl.rows.forEach((r) => r.push(''));
        if (act === 'tbl-row-' && bl.rows.length > 1) bl.rows.pop();
        if (act === 'tbl-col-' && w > 1) bl.rows.forEach((r) => r.pop());
        touch(p); renderMain(); break;
      }
      default: break;
    }
  }
  function onMainInput(e) {
    const p = cur();
    if (!p) return;
    const el = e.target;
    const s = stepOf(el);
    if (el.dataset.pf) {
      const f = el.dataset.pf;
      if (f === 'materials') p.materials = el.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 100);
      else if (f === 'title') { p.title = el.value.slice(0, 200); renderList(); }
      else if (f === 'description') p.description = el.value.slice(0, 4000);
      touch(p);
    } else if (el.dataset.sf && s && el.tagName !== 'SELECT') { s[el.dataset.sf] = el.value.slice(0, el.dataset.sf === 'title' ? 200 : 4000); touch(p); }
    else if (el.dataset.gf) { const g = p.groups.find((x) => x.id === el.closest('[data-group]').dataset.group); if (g) { g[el.dataset.gf] = el.value.slice(0, el.dataset.gf === 'name' ? 200 : 2000); touch(p); } }
    else if (el.dataset.bf && s) {
      const bl = blockOf(el, s);
      if (!bl) return;
      const f = el.dataset.bf;
      if (f === 'min' || f === 'sec') {
        const box = el.closest('[data-blk]');
        const m = Math.max(0, Math.min(10080, Math.round(Number($('[data-bf="min"]', box).value) || 0)));
        const sec = Math.max(0, Math.min(59, Math.round(Number($('[data-bf="sec"]', box).value) || 0)));
        bl.seconds = Math.max(1, m * 60 + sec);
        delete runOf(p.id).timers[bl.id];
      } else if (f !== 'target') bl[f] = el.value.slice(0, f === 'body' ? 4000 : 200);
      if (f === 'query') bl.label = bl.query;
      touch(p);
    } else if (el.dataset.cell) {
      const tb = el.closest('[data-table]');
      const bl = s && s.blocks.find((x) => x.id === tb.dataset.table);
      if (!bl) return;
      const [i, j] = el.dataset.cell.split(',').map(Number);
      if (bl.rows[i]) { bl.rows[i][j] = el.value.slice(0, 400); touch(p); }
    }
  }
  function onMainChange(e) {
    const p = cur();
    if (!p) return;
    const el = e.target;
    const s = stepOf(el);
    if (el.dataset.todo) { const run = runOf(p.id); if (el.checked) run.todos[el.dataset.todo] = true; else delete run.todos[el.dataset.todo]; persist(); return; }
    if (el.dataset.pf === 'category') { p.category = el.value; touch(p); renderList(); return; }
    if (el.dataset.sf === 'groupId' && s) { s.groupId = el.value || null; touch(p); renderMain(); return; }
    if (el.dataset.bf === 'target' && s) { const bl = blockOf(el, s); if (bl) { bl.target = el.value; touch(p); } return; }
    if (el.dataset.actSel === 'add-block' && s && el.value) {
      const bl = C.makeBlock(el.value, '');
      if (bl.kind === 'caution') bl.label = T('Dikkat', 'Caution');
      s.blocks.push(bl);
      touch(p);
      renderMain();
      const n = $(`[data-blk="${bl.id}"] input, [data-blk="${bl.id}"] textarea, [data-blk="${bl.id}"] select`, pane);
      if (n) n.focus();
    }
  }
  function onMainKey(e) {
    if (e.target && e.target.id === 'pr-molask-in') {
      if (e.key === 'Enter') { e.preventDefault(); submitMolInput(cur()); }
      else if (e.key === 'Escape') { molInput = null; renderMain(); }
      return;
    }
    if (e.target && e.target.id === 'pr-compose-text' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submitCompose(); return; }
    const p = cur();
    if (!p || e.key !== 'Enter' || !e.target.dataset.note) return;
    e.preventDefault();
    const id = e.target.dataset.note;
    if (e.target.value.trim()) { addNote(p, id, e.target.value); renderMain(); const n = $(`[data-note="${id}"]`, pane); if (n) n.focus(); }
  }

  /* ---------- Tezgâh modu ---------- */
  function stopSpeech() { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch { /* yok */ } }
  function benchRead() {
    const p = cur();
    if (!p || !speakOn) return;
    const run = runOf(p.id);
    const s = C.currentStep(p, run);
    if (!s) { speak(T('Protokol tamamlandı.', 'Protocol complete.')); return; }
    const order = C.runOrder(p);
    const n = order.indexOf(s) + 1;
    const timers = s.blocks.filter((b) => b.kind === 'timer');
    const cautions = s.blocks.filter((b) => b.kind === 'caution').map((b) => b.body).join(' ');
    const head = T(`Adım ${n}, ${order.length} adımdan.`, `Step ${n} of ${order.length}.`);
    const body = s.description && s.description !== s.title ? s.description : s.title;
    const tm = timers.length ? T(` Bu adımda ${C.durationText(timers[0].seconds, 'tr')} süre var; başlatmak için T tuşuna basın.`, ` This step has a ${C.durationText(timers[0].seconds, 'en')} timer; press T to start it.`) : '';
    speak(`${head} ${body}${cautions ? ` ${T('Dikkat', 'Caution')}: ${cautions}` : ''}${tm}`);
  }
  function openBench() {
    const p = cur();
    if (!p) return;
    if (!C.runOrder(p).length) { toast(T('Bu protokolde adım yok.', 'This protocol has no steps.'), 'error'); return; }
    runAct(p, 'start');
    bench = true;
    const el = $('#pr-bench');
    el.hidden = false;
    document.body.classList.add('pr-bench-on');
    renderBench();
    benchRead();
    el.focus();
  }
  function closeBench() {
    bench = false;
    stopSpeech();
    const el = $('#pr-bench');
    if (el) { el.hidden = true; el.innerHTML = ''; }
    document.body.classList.remove('pr-bench-on');
    renderMain();
  }
  function renderBench() {
    const p = cur();
    const el = $('#pr-bench');
    if (!p || !el || !bench) return;
    const run = runOf(p.id);
    const order = C.runOrder(p);
    const s = C.currentStep(p, run);
    const pr = C.progress(p, run);
    const top = `<div class="pr-b-top"><span class="pr-b-title">${esc(p.title)}</span><span class="pr-b-pos">${s ? T(`Adım ${order.indexOf(s) + 1} / ${order.length}`, `Step ${order.indexOf(s) + 1} of ${order.length}`) : T('Tamamlandı', 'Complete')}</span><span class="pr-clock" data-runclock>${C.clock(C.runElapsed(run, Date.now()) / 1000)}</span>
      <button type="button" class="btn ghost small" data-b="pause">${run.activeSince != null ? `❚❚ ${T('Duraklat', 'Pause')}` : `▶ ${T('Devam', 'Resume')}`}</button>
      <label class="pr-b-speak"><input type="checkbox" data-b="speak"${speakOn ? ' checked' : ''}> ${T('Sesli oku', 'Read aloud')}</label>
      <button type="button" class="btn ghost small" data-b="exit" title="Esc">${T('Çık', 'Exit')} ✕</button></div>
      <div class="pr-prog pr-b-prog"><i style="width:${pr.total ? (pr.done / pr.total) * 100 : 0}%"></i></div>`;
    if (!s) {
      el.innerHTML = `${top}<div class="pr-b-body pr-b-fin"><div class="pr-b-num">✓</div><h2>${T('Protokol tamamlandı', 'Protocol complete')}</h2><p>${T('Çalışma süresi', 'Run time')}: ${C.clock(C.runElapsed(run, Date.now()) / 1000)}</p>
        <div class="pr-b-acts"><button type="button" class="btn primary" data-b="report">${T('Kaydı rapora aktar', 'Send record to report')}</button><button type="button" class="btn ghost" data-b="back">‹ ${T('Son adıma dön', 'Back to last step')}</button><button type="button" class="btn ghost" data-b="exit">${T('Çık', 'Exit')}</button></div></div>`;
      return;
    }
    const i = order.indexOf(s);
    const notes = run.notes[s.id] || [];
    el.innerHTML = `${top}
      <div class="pr-b-body" style="--c:${C.stepColor(i)}">
        <div class="pr-b-num">${i + 1}</div>
        <h2>${esc(s.title)}</h2>
        ${s.description && s.description !== s.title ? `<p class="pr-b-desc">${esc(s.description)}</p>` : ''}
        <div class="pr-blocks pr-b-blocks">${s.blocks.map((b) => blockView(p, s, b, run)).join('')}</div>
        ${notes.length ? `<ul class="pr-notes">${notes.map((x) => `<li><time>${fmtTime(x.t)}</time> ${esc(x.text)}</li>`).join('')}</ul>` : ''}
        <input type="text" class="pr-in pr-b-note" data-bnote="${s.id}" placeholder="${T('Gözlem yazıp Enter’a basın (N)', 'Type an observation and press Enter (N)')}" aria-label="${T('Gözlem', 'Observation')}">
      </div>
      <div class="pr-b-bar">
        <button type="button" class="btn ghost" data-b="back"${pr.done ? '' : ' disabled'}>‹ ${T('Önceki', 'Previous')} <kbd>←</kbd></button>
        <button type="button" class="btn ghost" data-b="read">${T('Tekrar oku', 'Read again')} <kbd>R</kbd></button>
        ${s.blocks.some((b) => b.kind === 'timer') ? `<button type="button" class="btn ghost" data-b="timer">${T('Zamanlayıcıyı başlat', 'Start timer')} <kbd>T</kbd></button>` : ''}
        <button type="button" class="btn primary pr-b-next" data-b="next">${T('Adımı tamamla', 'Complete step')} <kbd>Enter</kbd></button>
      </div>`;
    paintTimers();
  }
  function benchBack() {
    const p = cur();
    const run = runOf(p.id);
    const order = C.runOrder(p);
    const last = [...order].reverse().find((s) => run.done.includes(s.id));
    if (last) { runs[p.id] = C.toggleStep(p, run, last.id); persist(); renderBench(); benchRead(); renderList(); }
  }
  function benchTimer() {
    const p = cur();
    const s = C.currentStep(p, runOf(p.id));
    const b = s && s.blocks.find((x) => x.kind === 'timer');
    if (b) timerAct(p, b.id, 'start');
  }
  function onBenchClick(e) {
    const p = cur();
    if (!p) return;
    const t = e.target.closest('[data-b]');
    if (t) {
      const a = t.dataset.b;
      if (a === 'exit') closeBench();
      else if (a === 'next') { const s = C.currentStep(p, runOf(p.id)); if (s) { const inp = $('#pr-bench [data-bnote]'); if (inp && inp.value.trim()) addNote(p, s.id, inp.value); completeStep(p, s.id); } }
      else if (a === 'back') benchBack();
      else if (a === 'read') { speakOn = true; benchRead(); renderBench(); }
      else if (a === 'timer') benchTimer();
      else if (a === 'pause') { runAct(p, runOf(p.id).activeSince != null ? 'pause' : 'start'); renderBench(); }
      else if (a === 'report') runToReport(p);
      else if (a === 'speak') { speakOn = t.checked; if (speakOn) benchRead(); else stopSpeech(); }
      return;
    }
    // Zamanlayıcı / kronometre düğmeleri tezgâhta da çalışır
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const tid = b.closest('[data-timer]') && b.closest('[data-timer]').dataset.timer;
    const wid = b.closest('[data-watch]') && b.closest('[data-watch]').dataset.watch;
    if (tid && b.dataset.act.startsWith('t-')) timerAct(p, tid, b.dataset.act.slice(2));
    if (wid && b.dataset.act.startsWith('w-')) watchAct(p, wid, b.dataset.act.slice(2));
    if (b.dataset.act === 'chem-open' || b.dataset.act === 'chem-safety') { closeBench(); chemAct(b.dataset.q, b.dataset.act === 'chem-safety'); }
    if (b.dataset.act === 'link') { closeBench(); linkAct(b.dataset.target); }
  }
  function onBenchKey(e) {
    if (!bench) return;
    const p = cur();
    if (!p) return;
    const inNote = e.target && e.target.dataset && e.target.dataset.bnote;
    if (e.key === 'Escape') { e.preventDefault(); closeBench(); return; }
    if (inNote) {
      if (e.key === 'Enter') { e.preventDefault(); if (e.target.value.trim()) { addNote(p, e.target.dataset.bnote, e.target.value); renderBench(); } else completeStep(p, e.target.dataset.bnote); }
      return;
    }
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
    const k = e.key.toLowerCase();
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const s = C.currentStep(p, runOf(p.id)); if (s) completeStep(p, s.id); }
    else if (e.key === 'ArrowLeft' || e.key === 'Backspace') { e.preventDefault(); benchBack(); }
    else if (k === 'r') { speakOn = true; benchRead(); }
    else if (k === 't') benchTimer();
    else if (k === 'n') { e.preventDefault(); const n = $('#pr-bench [data-bnote]'); if (n) n.focus(); }
    else if (k === 'm') { const r = ringing.size; if (r) for (const key of [...ringing]) { const [pid, bid] = key.split(':'); const pp = list.find((x) => x.id === pid); if (pp) timerAct(pp, bid, 'silence'); } }
  }

  /* ---------- Dış arayüz ---------- */
  function openView() { if (tools().ekran_degistir) tools().ekran_degistir({ ekran: 'protokol' }); }
  // Ekrana her dönüşte liste tazelenir; açık protokol (yazılmakta olan metin, açık menü) yeniden çizilmez
  async function activate() {
    await ready();
    if (!pane || !pane.dataset.ready) render();
    else { renderList(); renderPill(); paintTimers(); }
  }
  const summary = (p) => { const pr = C.progress(p, runOf(p.id)); return { id: p.id, title: p.title, category: p.category, steps: pr.total, done: pr.done, running: pr.running, finished: pr.finished, updatedAt: p.updatedAt }; };

  M3D.Protocols = {
    activate,
    ready,
    list: async () => { await ready(); return list.map(summary); },
    get: async (id) => { await ready(); const p = list.find((x) => x.id === id); return p ? JSON.parse(JSON.stringify(p)) : null; },
    run: async (id) => { await ready(); return C.normalizeRun(runs[id]); },
    // Mol'ün yazdığı ya da içe aktarılan protokol (core biçiminde); kimliği döner
    create: async (data) => { await ready(); const p = createProtocol(data); if (pane) renderList(); return p.id; },
    open: async (id, o = {}) => { await ready(); openView(); return openProtocol(id, o); },
    find: async (query) => {
      await ready();
      const nq = norm(query);
      if (!nq) return null;
      return list.find((p) => norm(p.title) === nq) || list.find((p) => norm(p.title).includes(nq)) || list.find((p) => norm(`${p.description} ${p.materials.join(' ')}`).includes(nq)) || null;
    },
    complete: async (id, stepId) => { await ready(); const p = list.find((x) => x.id === id); if (p) completeStep(p, stepId); },
    toReport: async (id) => { await ready(); const p = list.find((x) => x.id === id); return p ? runToReport(p) : null; },
    activeTimers: () => activeTimers().map((t) => ({ protocol: t.p.title, label: t.block.label || t.step.title, left: Math.ceil(t.left / 1000), ringing: t.ringing })),
    current: () => (cur() ? cur().title : null),
    currentId: () => (cur() ? cur().id : null),
    // Bağlam satırı için: açık protokol ve sıradaki adım
    currentInfo: () => {
      const p = cur();
      if (!p) return null;
      const run = runOf(p.id);
      const order = C.runOrder(p);
      const s = run.startedAt != null || run.done.length ? C.currentStep(p, run) : null;
      return { title: p.title, total: order.length, done: C.progress(p, run).done, running: run.activeSince != null, step: s ? s.title : null, n: s ? order.indexOf(s) + 1 : null };
    },
    // Mol araçlarının değişiklikleri (geri alınabilir); fn kopyayı değiştirir, {changed:[kimlikler]} döner
    molEdit: async (id, fn, what) => { await ready(); const p = molEdit(id, fn, what); return p ? JSON.parse(JSON.stringify(p)) : null; },
    molUndo: (id) => molRevert(id),
    hasMolChange: (id) => molUndo.has(id),
    closeBench,
    isBench: () => bench,
  };

  // Uygulama açılırken veriyi yükle: çalışan zamanlayıcılar başka ekrandayken de sayar
  const boot = () => ready().then(() => { if (anyLive()) ensureTick(); renderPill(); }).catch(() => {});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
