/*
 * Mol — üst çubuktaki düğmeyle, sağdaki kutunun (yapı bilgisi kartları) yerinde açılan sohbet penceresi (Ctrl+J). Model bu bilgisayarda çalışır (electron/ai);
 * kurulum kartı (donanım, seviye önerisi, indir / içe aktar), sohbet (akış, araç çipleri, kaynaklar,
 * rapor taslağı onayı), ayarlar. Araçların kendisi app.js'teki M3D.assistTools'tadır.
 */
(function () {
  'use strict';
  const M3D = (window.M3D = window.M3D || {});
  const desktop = window.desktop || null;
  const ai = desktop && desktop.ai ? desktop.ai : null;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const EN = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const L = (tr, en) => (EN() ? en : tr);
  const toast = (m, k) => (M3D.ui && M3D.ui.toast ? M3D.ui.toast(m, k) : null);
  const GB = 1024 ** 3;
  const fmtGB = (b) => `${(b / GB).toLocaleString(EN() ? 'en-US' : 'tr-TR', { maximumFractionDigits: 1 })} GB`;
  const fmtMB = (b) => (b >= GB ? fmtGB(b) : `${Math.round(b / 1048576)} MB`);

  const TIER_INFO = {
    cokhizli: { name: 'Çok hızlı', desc: 'En hızlı: ekran kartı olmadan da yanıtlar birkaç saniyede başlar ve biter.', need: '6 GB bellek' },
    hafif: { name: 'Hafif', desc: 'Daha isabetli yanıtlar; ekran kartıyla hızlıdır, yalnız işlemcide daha yavaştır.', need: '8 GB bellek' },
    dengeli: { name: 'Dengeli', desc: 'Daha isabetli yanıtlar ve araç kullanımı.', need: '16 GB bellek' },
    guclu: { name: 'Güçlü', desc: 'En iyi yanıt kalitesi; güçlü bilgisayarlar için.', need: '32 GB bellek ya da ekran kartı' },
  };
  const TOOL_LABEL = {
    acik_yapi: 'Açık yapı okunuyor',
    molekul_ara: 'Kütüphanede aranıyor',
    molekul_ac: 'Molekül açılıyor',
    ozellik_hesapla: 'Özellikler hesaplanıyor',
    admet_tahmin: 'ADMET tahmini yapılıyor',
    guvenlik_bilgisi: 'Güvenlik verisi okunuyor',
    karisim_siniflandir: 'Karışım sınıflandırılıyor',
    cozelti_hazirla: 'Çözelti hesabı yapılıyor',
    seyreltme: 'Seyreltme hesabı yapılıyor',
    rapor_oku: 'Rapor okunuyor',
    rapor_yaz: 'Rapor taslağı hazırlanıyor',
    calisma_alani_ara: 'Çalışma alanında aranıyor',
    benzer_ara: 'Benzer moleküller aranıyor',
    alt_yapi_ara: 'Alt yapı aranıyor',
    kutle_spektrumu: 'Kütle spektrumu hesaplanıyor',
    depolama_uyumlulugu: 'Depolama uyumluluğu denetleniyor',
    gorunum_ayarla: 'Görünüm ayarlanıyor',
    ekran_degistir: 'Ekran değiştiriliyor',
    sahneye_ekle: 'Sahneye ekleniyor',
    cakistir: 'Çakıştırılıyor',
    gbf_olustur: 'GBF taslağı hazırlanıyor',
    etiket_olustur: 'Etiket hazırlanıyor',
    disa_aktar: 'Dışa aktarılıyor',
    proje_kaydet: 'Proje kaydediliyor',
    proje_ac: 'Proje açılıyor',
    proje_bilgisi_guncelle: 'Proje bilgileri güncelleniyor',
    molekul_karsilastir: 'Moleküller karşılaştırılıyor',
    derisim_cevir: 'Derişim çevriliyor',
    kuantum_hesap: 'Kuantum hesap yapılıyor',
    hesap_kur: 'Hesap kuruluyor',
    hesap_rehberi: 'Uygun hesap aranıyor',
    hesap_baslat: 'Hesap başlatılıyor',
    hesap_durumu: 'Hesap kuyruğu okunuyor',
    hesap_sonucu: 'Hesap sonucu okunuyor',
    spektrum_goster: 'Spektrum gösteriliyor',
    orbital_goster: 'Orbital gösteriliyor',
    tepkime_enerjisi: 'Tepkime enerjisi hesaplanıyor',
    hesap_disa_aktar: 'Hesap dışa aktarılıyor',
    kristal_yapi: 'Kristal yapısı getiriliyor',
    protein_analiz: 'Protein inceleniyor',
    tabloya_ekle: 'Tabloya ekleniyor',
    karisim_gbf: 'Karışım GBF taslağı hazırlanıyor',
    not_ekle: 'Not ekleniyor',
    rapor_olustur: 'Rapor oluşturuluyor',
    rapor_alanlari: 'Rapor alanları okunuyor',
    rapor_alanlarini_doldur: 'Rapor alanları dolduruluyor',
    toplu_guvenlik: 'Toplu güvenlik özeti çıkarılıyor',
    ozellige_gore_ara: 'Özelliğe göre aranıyor',
    calisma_alani_ozeti: 'Çalışma alanı özetleniyor',
    protokol_oku: 'Protokol okunuyor',
    protokol_ac: 'Protokol açılıyor',
    protokol_olustur: 'Protokol yazılıyor',
    protokol_duzenle: 'Protokol düzenleniyor',
    protokol_dikkat_ekle: 'Güvenlik uyarıları ekleniyor',
    protokol_kaydi: 'Uygulama kaydı okunuyor',
    neler_yapabilirim: 'Yetkiler okunuyor',
    admet_calisma: 'ADMET uç noktaları hesaplanıyor',
    admet_toplu: 'Toplu ADMET taraması yapılıyor',
    yerlestirme_kur: 'Yerleştirme kuruluyor',
    yerlestirme_baslat: 'Yerleştirme araması yapılıyor',
    yerlestirme_sonuc: 'Pozlar ve temaslar okunuyor',
    serbest_enerji_ornekle: 'Molekül örnekleniyor ve yüzey hesaplanıyor',
    serbest_enerji_sonuc: 'Serbest enerji yüzeyi okunuyor',
    diyagram_olustur: 'Etkileşim diyagramı kuruluyor',
    diyagram_oku: 'Diyagram temasları okunuyor',
  };
  const SUGGEST = [
    'Açık yapının tehlike ifadelerini ve işaretlerini özetle',
    'Bu molekülün fizikokimyasal özelliklerini ve ilaç benzerliğini değerlendir',
    'Çalışma alanında bu maddeyle ilgili raporları bul',
    'Rapor için kısa bir güvenlik değerlendirmesi taslağı yaz',
    'Bu moleküle benzeyen maddeleri bul',
  ];

  const IC = {
    send: '<svg class="as-ic-send" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    stop: '<svg class="as-ic-stop" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>',
    deep: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 15V6a2 2 0 0 1 2-2h8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    history: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v3.5h3.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 8v4.2l2.8 1.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    regen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v3.5h-3.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    report: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M14 3v5h5M12 11v6M9 14h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  const botSvg = () => ($('#agent-fab svg') || {}).outerHTML || '';

  let panel = null;
  let info = null;
  let view = 'chat'; // setup | chat | settings
  let busy = null; // etkin tur
  const turns = new Map(); // id → tur
  let progress = {}; // model id → {done,total,speed,phase}
  let wired = false;
  // Etkin sohbet (geçmişe kaydedilir): {id, created, messages:[{role:'user'|'bot', text, tools, ms, error, stop}]}
  const newConv = () => ({ id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, created: Date.now(), messages: [] });
  let conv = newConv();
  let histQuery = '';

  /* ---------- Güvenli, küçük markdown ---------- */
  function inline(s) {
    return s
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
      .replace(/\[(\d{1,2})\]/g, '<sup class="as-cite" data-n="$1">[$1]</sup>');
  }
  // forReport: rapor taslağı (sınıfsız, başlıklar h2/h3)
  function md(text, { forReport = false } = {}) {
    const lines = esc(String(text || '').replace(/\r/g, '')).split('\n');
    const out = [];
    let list = null;
    let para = [];
    let table = null;
    let code = null;
    const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
    const flushList = () => { if (list) { out.push(`<${list.t}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.t}>`); list = null; } };
    const flushTable = () => {
      if (!table) return;
      const rows = table.filter((r) => !/^\s*\|?\s*:?-{2,}/.test(r.join('|')));
      if (rows.length) {
        const [h, ...b] = rows;
        out.push(`<table><thead><tr>${h.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${b.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      }
      table = null;
    };
    const flushAll = () => { flushPara(); flushList(); flushTable(); };
    for (const raw of lines) {
      const line = raw.replace(/\s+$/, '');
      if (code !== null) {
        if (/^```/.test(line)) { out.push(`<pre><code>${code.join('\n')}</code></pre>`); code = null; } else code.push(line);
        continue;
      }
      if (/^```/.test(line)) { flushAll(); code = []; continue; }
      if (/^\s*\|.*\|\s*$/.test(line)) {
        flushPara(); flushList();
        (table = table || []).push(line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
        continue;
      }
      flushTable();
      const h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        flushPara(); flushList();
        const lvl = forReport ? Math.min(3, h[1].length + 1) : Math.min(4, h[1].length + 2);
        out.push(`<h${lvl}>${inline(h[2])}</h${lvl}>`);
        continue;
      }
      const li = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
      if (li) {
        flushPara();
        const t = li[1] ? 'ol' : 'ul';
        if (list && list.t !== t) flushList();
        (list = list || { t, items: [] }).items.push(li[2]);
        continue;
      }
      if (!line.trim()) { flushPara(); flushList(); continue; }
      if (list && /^\s{2,}/.test(raw)) { list.items[list.items.length - 1] += ` ${line.trim()}`; continue; }
      flushList();
      para.push(line.trim());
    }
    if (code !== null) out.push(`<pre><code>${code.join('\n')}</code></pre>`);
    flushAll();
    return out.join('');
  }

  /* ---------- Panel iskeleti ---------- */
  function build() {
    panel = $('#assistant');
    if (!panel) return false;
    const bot = botSvg();
    panel.innerHTML = `
      <div class="as-head">
        <div class="as-title">${bot}<h2>Mol</h2><span class="as-status" id="as-status" data-state="off">Kapalı</span></div>
        <div class="as-head-actions">
          <button type="button" class="icon-btn" id="as-history-btn" title="Sohbet geçmişi" aria-label="Sohbet geçmişi">${IC.history}</button>
          <button type="button" class="icon-btn" id="as-toreport-all" title="Sohbeti rapora aktar" aria-label="Sohbeti rapora aktar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h7l4 4V20.5H7z M14 3.5V8h4M10 12.5h5M10 16h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg></button>
          <button type="button" class="icon-btn" id="as-new" title="Yeni sohbet" aria-label="Yeni sohbet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
          <button type="button" class="icon-btn" id="as-settings" title="Mol ayarları" aria-label="Mol ayarları"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="10" cy="17" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/></svg></button>
          <button type="button" class="icon-btn" id="as-close" title="Kapat (Ctrl+J)" aria-label="Mol penceresini kapat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
        </div>
      </div>
      <div class="as-view" id="as-setup" hidden></div>
      <div class="as-view" id="as-settings-view" hidden></div>
      <div class="as-view as-history" id="as-history" hidden></div>
      <div class="as-view as-chat" id="as-chat" hidden>
        <div class="as-msgs" id="as-msgs" aria-live="polite"></div>
        <form class="as-compose" id="as-form">
          <div class="as-box">
            <textarea id="as-input" rows="1" placeholder="Mol'e sorun" aria-label="Mol'e ileti" title="Enter gönderir, Shift+Enter yeni satır"></textarea>
            <div class="as-box-bar">
              <label class="as-deep" title="Daha uzun düşünür; karmaşık sorularda daha isabetli ama daha yavaş"><input type="checkbox" id="as-deep">${IC.deep}<span>Derin düşünme</span></label>
              <button type="submit" class="as-send" id="as-send" data-state="idle" data-empty="true" title="Gönder" aria-label="Gönder">${IC.send}${IC.stop}</button>
            </div>
          </div>
        </form>
        <p class="as-foot">Mol bu bilgisayarda çalışır ve hata yapabilir; kritik bilgileri kaynağından doğrulayın.</p>
      </div>`;
    $('#as-close', panel).addEventListener('click', close);
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    $('#as-new', panel).addEventListener('click', newChat);
    $('#as-toreport-all', panel).addEventListener('click', chatToReport);
    $('#as-history-btn', panel).addEventListener('click', () => show(view === 'history' ? (hasModel() ? 'chat' : 'setup') : 'history'));
    $('#as-history', panel).addEventListener('click', onHistoryClick);
    $('#as-history', panel).addEventListener('input', (e) => { if (e.target.id === 'as-hist-q') { histQuery = e.target.value; renderHistoryList(); } });
    $('#as-settings', panel).addEventListener('click', () => show(view === 'settings' ? (hasModel() ? 'chat' : 'setup') : 'settings'));
    $('#as-form', panel).addEventListener('submit', (e) => { e.preventDefault(); if (busy) stop(); else send(); });
    const ta = $('#as-input', panel);
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!busy) send(); }
      if (!e.ctrlKey && !e.metaKey) e.stopPropagation(); // uygulama kısayolları (sayı tuşları vb.) yazarken tetiklenmesin
    });
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(160, ta.scrollHeight)}px`; syncSend(); });
    $('#as-msgs', panel).addEventListener('click', onMsgClick);
    return true;
  }

  function syncSend() {
    const b = $('#as-send', panel);
    if (b) b.dataset.empty = String(!$('#as-input', panel).value.trim());
  }

  const cleanErr = (err) => String((err && err.message) || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

  const onlineOn = () => !!(info && info.online && info.online.on);
  // Sohbet edilebilir mi: internetli kip (anahtar kayıtlı) ya da kurulu bir yerel model
  const hasModel = () => onlineOn() || !!(info && info.tiers.some((t) => t.installed));
  const FOOT_LOCAL = 'Mol bu bilgisayarda çalışır ve hata yapabilir; kritik bilgileri kaynağından doğrulayın.';
  const FOOT_ONLINE = 'Mol internetli kipte: sorular hizmetin sunucularında yanıtlanır. Hata yapabilir; kritik bilgileri kaynağından doğrulayın.';
  function syncFoot() {
    const f = $('.as-foot', panel);
    if (f) f.textContent = onlineOn() ? FOOT_ONLINE : FOOT_LOCAL;
  }

  function show(v) {
    view = v;
    $('#as-setup', panel).hidden = v !== 'setup';
    $('#as-settings-view', panel).hidden = v !== 'settings';
    $('#as-chat', panel).hidden = v !== 'chat';
    $('#as-history', panel).hidden = v !== 'history';
    $('#as-settings', panel).setAttribute('aria-pressed', String(v === 'settings'));
    $('#as-history-btn', panel).setAttribute('aria-pressed', String(v === 'history'));
    if (v === 'history') renderHistory();
    if (v === 'setup') renderSetup();
    if (v === 'settings') renderSettings();
    if (v === 'chat') { renderEmpty(); setTimeout(() => $('#as-input', panel).focus(), 0); }
  }

  function setStatus(state, message = '') {
    const el = $('#as-status', panel);
    if (!el) return;
    if (state !== 'busy' && onlineOn()) { state = 'online'; message = ''; }
    const label = { off: 'Kapalı', loading: 'Model yükleniyor…', warming: 'Hazırlanıyor…', ready: 'Hazır', online: 'Hazır · internetli', error: 'Hata', busy: 'Yanıtlıyor…' }[state] || state;
    el.dataset.state = state;
    el.textContent = label;
    el.title = message || label;
  }

  /* ---------- Kurulum ---------- */
  function hwLine() {
    const h = info.hw || {};
    const gpu = h.gpu ? `${h.gpuName || L('ekran kartı', 'graphics card')}${h.vram ? ` (${fmtGB(h.vram)})` : ''}` : L('yok', 'none');
    return L(`Bu bilgisayar: <b>${fmtGB(h.totalRam || 0)}</b> bellek · <b>${h.cpus || '?'}</b> çekirdek · Ekran kartı hızlandırma: <b>${esc(gpu)}</b>`,
      `This computer: <b>${fmtGB(h.totalRam || 0)}</b> memory · <b>${h.cpus || '?'}</b> cores · Graphics acceleration: <b>${esc(gpu)}</b>`);
  }
  function progressHTML(id) {
    const p = progress[id];
    if (!p) return '';
    if (p.phase === 'retry') {
      return `<div class="as-prog"><span style="width:${p.total ? Math.min(100, Math.floor((p.done / p.total) * 100)) : 0}%"></span></div>
      <div class="as-prog-text as-prog-retry">${p.max ? `Bağlantı koptu, kaldığı yerden yeniden deneniyor (${p.attempt}/${p.max})…` : 'Bağlantı yavaş ya da koptu, yeniden bağlanılıyor…'}</div>`;
    }
    if (!p.total) return '';
    const pct = Math.min(100, Math.floor((p.done / p.total) * 100));
    const phase = p.phase === 'verify' ? 'Doğrulanıyor' : p.phase === 'import' ? 'İçe aktarılıyor' : 'İndiriliyor';
    const sp = p.speed ? ` · ${fmtMB(p.speed)}/sn` : '';
    return `<div class="as-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
      <div class="as-prog-text">${phase}: %${pct} · ${fmtMB(p.done)} / ${fmtMB(p.total)}${sp}</div>`;
  }
  function tierCard(t) {
    const ti = TIER_INFO[t.id];
    const rec = info.recommended === t.id;
    const actions = t.installed
      ? `<span class="as-ok">Kurulu</span><button type="button" class="btn ghost small" data-act="delete" data-id="${t.id}">Kaldır</button>`
      : t.downloading
        ? `<button type="button" class="btn ghost small" data-act="cancel" data-id="${t.id}">Durdur</button>`
        : `<button type="button" class="btn ${rec ? 'primary' : 'ghost'} small" data-act="download" data-id="${t.id}">İndir (${fmtGB(t.size)})</button>`;
    return `<div class="as-tier${rec ? ' rec' : ''}${t.installed ? ' installed' : ''}" data-tier="${t.id}">
      <div class="as-tier-head"><b>${ti.name}</b>${rec ? '<span class="as-badge">Önerilen</span>' : ''}${!t.fits ? '<span class="as-badge warn" title="Bu bilgisayarda yavaş çalışabilir">Yavaş olabilir</span>' : ''}</div>
      <p>${ti.desc}</p>
      <p class="as-need">Gereksinim: ${ti.need} · Dosya: ${fmtGB(t.size)}</p>
      ${progressHTML(t.id)}
      <div class="as-tier-actions">${actions}</div>
    </div>`;
  }
  function renderSetup() {
    const el = $('#as-setup', panel);
    if (!info) { el.innerHTML = '<p class="as-note">Yükleniyor…</p>'; return; }
    const e = info.embed;
    el.innerHTML = `
      <div class="as-intro">
        <h3>Mol'ü kurun</h3>
        <p data-noi18n>${L('Mol tamamen bu bilgisayarda, <b>internetsiz</b> çalışır; sorularınız ve belgeleriniz dışarı gönderilmez. Yalnızca bir kez bir model dosyası gerekir.',
          'Mol runs entirely on this computer, <b>offline</b>; your questions and documents are never sent anywhere. A model file is needed only once.')}</p>
        <p class="as-hw" data-noi18n>${hwLine()}</p>
        <p class="as-online-hint">Model indirmeden hemen kullanmak için: <button type="button" class="linklike" data-act="online">İnternetli kipe geç</button>${info.online && info.online.builtin ? ' (hazır, ek ayar gerekmez).' : ' (ücretsiz anahtar gerekir).'}</p>
      </div>
      <div class="as-tiers">${info.tiers.map(tierCard).join('')}</div>
      <div class="as-tier as-embed">
        <div class="as-tier-head"><b>Belge araması</b><span class="as-badge soft">İsteğe bağlı</span></div>
        <p data-noi18n>${L('Çalışma alanındaki rapor ve notlarda <b>anlamca</b> arama (eş anlamlı ve farklı ifadeleri de bulur). Kurulmazsa anahtar sözcük araması kullanılır.',
          '<b>Semantic</b> search in workspace reports and notes (also finds synonyms and different wording). Without it, keyword search is used.')}</p>
        <p class="as-need">Dosya: ${fmtMB(e.size)}</p>
        ${progressHTML(e.id)}
        <div class="as-tier-actions">${e.installed ? `<span class="as-ok">Kurulu</span><button type="button" class="btn ghost small" data-act="delete" data-id="${e.id}">Kaldır</button>`
          : e.downloading ? `<button type="button" class="btn ghost small" data-act="cancel" data-id="${e.id}">Durdur</button>`
            : `<button type="button" class="btn ghost small" data-act="download" data-id="${e.id}">İndir (${fmtMB(e.size)})</button>`}</div>
      </div>
      <div class="as-dir">
        <p data-noi18n>${L('<b>Model klasörü</b> (modeller GB\'larca yer kaplar):', '<b>Model folder</b> (models take several GB):')}
          <span class="as-path" title="${esc(info.modelsDir || '')}">${esc(info.modelsDir || '')}</span>
          ${info.moving ? `<span class="as-note">${L('Eski modeller bu klasöre taşınıyor…', 'Moving existing models to this folder…')}</span>` : ''}</p>
        <button type="button" class="btn ghost small" data-act="choose-dir">Değiştir…</button>
        <button type="button" class="btn ghost small" data-act="reset-dir" title="Uygulamanın kurulu olduğu sürücüdeki varsayılan klasör">Varsayılan</button>
      </div>
      <div class="as-import">
        <p data-noi18n>${L('<b>İnternet erişimi olmayan bilgisayarlar için:</b> model dosyasını (.gguf) bilgi işlem biriminizden alıp içe aktarın. Dosya doğrulanır; yalnızca desteklenen modeller kabul edilir.',
          '<b>For computers without internet access:</b> get the model file (.gguf) from your IT department and import it. The file is verified; only supported models are accepted.')}</p>
        ${progressHTML('import')}
        <button type="button" class="btn ghost" data-act="import">Dosyadan içe aktar…</button>
      </div>
      ${hasModel() ? '<div class="as-setup-go"><button type="button" class="btn primary" data-act="go">Sohbete başla</button></div>' : ''}`;
    el.onclick = onSetupClick;
  }

  async function onSetupClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const id = b.dataset.id;
    switch (b.dataset.act) {
      case 'download': {
        // İndirme arka planda yürür; sonuç onProgress'e {phase:'end'} olarak gelir
        b.disabled = true;
        progress[id] = { done: 0, total: 1, phase: 'download' };
        try {
          const r = await ai.download(id);
          if (r && r.already) delete progress[id];
        } catch (err) {
          delete progress[id];
          toast(`İndirme başarısız: ${cleanErr(err)}`, 'error');
        }
        await refresh();
        if (view === 'setup') renderSetup();
        break;
      }
      case 'cancel': await ai.cancel(id); break;
      case 'delete': {
        if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Emin misiniz? Kaldır'; b.classList.add('danger'); return; }
        await ai.remove(id);
        await refresh();
        renderSetup();
        break;
      }
      case 'import': {
        try {
          const r = await ai.importModel();
          if (r && r.id) toast('Model içe aktarıldı ve doğrulandı.');
        } catch (err) {
          toast(cleanErr(err), 'error');
        }
        delete progress.import;
        await refresh();
        renderSetup();
        break;
      }
      case 'choose-dir':
      case 'reset-dir': {
        try {
          const r = await ai.chooseModelsDir(b.dataset.act === 'reset-dir' ? { reset: true } : {});
          if (r && r.dir) toast(`Model klasörü: ${r.dir}`);
        } catch (err) {
          toast(cleanErr(err), 'error');
        }
        await refresh();
        renderSetup();
        break;
      }
      case 'go': show('chat'); warm(); break;
      case 'online':
        // Hazır anahtar varsa tek tıkla internetli kipe geçilir; yoksa anahtar için ayarlar açılır
        if (info && info.online && info.online.builtin) {
          await desktop.setSettings({ aiBackend: 'internet' });
          await refresh();
          syncFoot();
          show('chat');
          warm();
        } else show('settings');
        break;
      default: break;
    }
  }

  /* ---------- Ayarlar ---------- */
  function renderSettings() {
    const el = $('#as-settings-view', panel);
    const s = info ? info.settings : { aiTier: '', aiGpu: true, aiMode: 'hizli', aiBackend: 'yerel' };
    const on = info && info.online ? info.online : { hasKey: false, source: 'none', builtin: false, secure: true };
    const keyPh = on.source === 'user' ? 'Kendi anahtarınız kayıtlı (değiştirmek için yenisini yapıştırın)'
      : on.source === 'default' ? 'Hazır anahtar kullanılıyor (isterseniz kendi anahtarınızı yapıştırın)' : 'Anahtarı buraya yapıştırın';
    const keyMsg = on.source === 'user' ? 'Kendi anahtarınız kullanılıyor; bu bilgisayarda şifreli saklanır.'
      : on.source === 'default' ? 'MolView ile gelen hazır anahtar kullanılıyor; ek bir şey yapmanız gerekmez. İsterseniz kendi ücretsiz anahtarınızı girebilirsiniz.'
        : 'Anahtar yok. Ücretsiz hesapla alınan anahtarı yapıştırıp Kaydet\'e basın.';
    const net = s.aiBackend === 'internet';
    const opt = (id, label) => {
      const t = info && info.tiers.find((x) => x.id === id);
      const dis = id && !(t && t.installed);
      return `<option value="${id}"${s.aiTier === id ? ' selected' : ''}${dis ? ' disabled' : ''}>${label}${dis ? ' (kurulu değil)' : ''}</option>`;
    };
    el.innerHTML = `
      <h3>Mol ayarları</h3>
      <div class="as-backend" role="radiogroup" aria-label="Çalışma biçimi">
        <label class="as-radio"><input type="radio" name="as-backend" value="yerel"${net ? '' : ' checked'}><span><b>İnternetsiz (gizli)</b><small>Bu bilgisayarda çalışır; hiçbir şey dışarı gönderilmez. Hız bilgisayara bağlıdır.</small></span></label>
        <label class="as-radio"><input type="radio" name="as-backend" value="internet"${net ? ' checked' : ''}><span><b>İnternetli (hızlı)</b><small>Ücretsiz bulut modelleri; bilgisayar yavaş olsa da hızlı yanıtlar.</small></span></label>
      </div>
      <div class="as-online" id="as-online"${net ? '' : ' hidden'}>
        <label class="as-field">Erişim anahtarı
          <input type="password" id="as-key" autocomplete="off" spellcheck="false" placeholder="${keyPh}"></label>
        <div class="as-settings-actions">
          <button type="button" class="btn primary" id="as-key-save">Kaydet</button>
          ${on.source === 'user' ? `<button type="button" class="btn ghost" id="as-key-del">${on.builtin ? 'Hazır anahtara dön' : 'Anahtarı sil'}</button>` : ''}
          <button type="button" class="btn ghost" id="as-key-get" title="Ücretsiz anahtar alma sayfasını tarayıcıda açar">Ücretsiz anahtar al…</button>
        </div>
        <p class="as-note" id="as-key-note">${keyMsg}</p>
        <p class="as-note as-warn">İnternetli kipte sorularınız, açık yapı ve proje bilgisi ile araç sonuçları yanıt üretmek için hizmetin sunucularına gönderilir. Gizli işlerde İnternetsiz kipe geçin.</p>
      </div>
      <label class="as-field">Seviye
        <select id="as-tier">${opt('', 'Otomatik (bilgisayara göre)')}${opt('cokhizli', 'Çok hızlı')}${opt('hafif', 'Hafif')}${opt('dengeli', 'Dengeli')}${opt('guclu', 'Güçlü')}</select></label>
      <label class="as-check"><input type="checkbox" id="as-gpu"${s.aiGpu ? ' checked' : ''}> Ekran kartı varsa hızlandırma için kullan</label>
      <label class="as-check"><input type="checkbox" id="as-deep-default"${s.aiMode === 'derin' ? ' checked' : ''}> Derin düşünmeyi varsayılan yap</label>
      <p class="as-note">${info && info.active ? `Etkin model: <b>${TIER_INFO[info.active].name}</b>.` : 'Kurulu model yok.'} Modeller bu bilgisayarda saklanır.</p>
      <div class="as-settings-actions">
        <button type="button" class="btn ghost" id="as-manage">Modelleri yönet…</button>
        <button type="button" class="btn ghost" id="as-unload" title="Modeli bellekten çıkarır; sonraki soruda yeniden yüklenir">Belleği boşalt</button>
        <button type="button" class="btn ghost" id="as-reindex" title="Çalışma alanı belge dizinini yeniler">Belge dizinini yenile</button>
      </div>
      <p class="as-note" id="as-index-note"></p>
      <div class="as-settings-actions"><button type="button" class="btn primary" id="as-settings-done">Tamam</button></div>`;
    const save = async (patch) => {
      await desktop.setSettings(patch);
      await refresh();
    };
    el.querySelectorAll('input[name="as-backend"]').forEach((r) => r.addEventListener('change', async (e) => {
      await save({ aiBackend: e.target.value });
      renderSettings();
      syncFoot();
      setStatus((info && info.state) || 'off', info && info.message);
      if (e.target.value === 'internet' && !(info && info.online && info.online.hasKey)) $('#as-key', el).focus();
    }));
    const keyNote = (t, cls = '') => { const n = $('#as-key-note', el); if (n) { n.textContent = t; n.className = `as-note ${cls}`; } };
    if ($('#as-key-save', el)) $('#as-key-save', el).addEventListener('click', async () => {
      const inp = $('#as-key', el);
      const k = inp.value.trim();
      if (!k) { keyNote('Önce anahtarı yapıştırın.', 'as-warn'); inp.focus(); return; }
      const b = $('#as-key-save', el);
      b.disabled = true;
      keyNote('Anahtar denetleniyor…');
      let r;
      try { r = await ai.setKey(k); } catch (err) { r = { error: cleanErr(err) }; }
      b.disabled = false;
      if (r && r.error) { keyNote(r.error, 'as-warn'); return; }
      inp.value = '';
      await refresh();
      renderSettings();
      syncFoot();
      setStatus('online');
      keyNote(r.verified ? 'Anahtar doğrulandı ve kaydedildi. Mol internetli kipte hazır.' : `Anahtar kaydedildi ancak doğrulanamadı: ${r.warning || ''}`, r.verified ? 'as-ok' : 'as-warn');
    });
    if ($('#as-key-del', el)) $('#as-key-del', el).addEventListener('click', async () => {
      await ai.clearKey();
      await refresh();
      renderSettings();
      syncFoot();
      setStatus((info && info.state) || 'off');
      keyNote(info && info.online && info.online.builtin ? 'Kendi anahtarınız silindi; hazır anahtar kullanılıyor.' : 'Anahtar silindi.');
    });
    if ($('#as-key-get', el)) $('#as-key-get', el).addEventListener('click', () => ai.openKeyPage());
    $('#as-key', el).addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); $('#as-key-save', el).click(); } });
    $('#as-tier', el).addEventListener('change', (e) => save({ aiTier: e.target.value }));
    $('#as-gpu', el).addEventListener('change', (e) => save({ aiGpu: e.target.checked }));
    $('#as-deep-default', el).addEventListener('change', (e) => { save({ aiMode: e.target.checked ? 'derin' : 'hizli' }); $('#as-deep', panel).checked = e.target.checked; });
    $('#as-manage', el).addEventListener('click', () => show('setup'));
    $('#as-unload', el).addEventListener('click', async () => { await ai.unload(); toast('Mol\'ün belleği boşaltıldı.'); });
    $('#as-reindex', el).addEventListener('click', async () => {
      const note = $('#as-index-note', el);
      note.textContent = 'Dizinleniyor…';
      try {
        const st = await ai.index();
        note.textContent = `${st.projects} proje, ${st.chunks} metin parçası dizinlendi${st.vectors ? ` (${st.vectors} parça anlamsal aramaya hazır)` : ''}.`;
      } catch (err) { note.textContent = `Dizinlenemedi: ${err.message || err}`; }
    });
    $('#as-settings-done', el).addEventListener('click', () => show(hasModel() ? 'chat' : 'setup'));
  }

  /* ---------- Sohbet ---------- */
  function renderEmpty() {
    const box = $('#as-msgs', panel);
    // Boş sohbette öneriler her açılışta bağlama göre yenilenir
    if (box.children.length && !(box.children.length === 1 && box.firstElementChild.classList.contains('as-empty'))) return;
    let sugs = SUGGEST;
    try { const q = M3D.assistTools && M3D.assistTools.quickActions && M3D.assistTools.quickActions(); if (Array.isArray(q) && q.length) sugs = q; } catch { /* varsayılan öneriler */ }
    box.innerHTML = `<div class="as-empty">
      <div class="as-hello-mark">${botSvg()}</div>
      <p class="as-hello">Merhaba!</p>
      <p class="as-hello-sub">Size nasıl yardımcı olabilirim?</p>
      <div class="as-suggest">${sugs.map((s) => `<button type="button" class="as-sug" data-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    </div>`;
  }

  function newChat() {
    if (busy) stop();
    turns.clear();
    conv = newConv();
    $('#as-msgs', panel).innerHTML = '';
    if (ai) ai.reset();
    if (view !== 'chat' && hasModel()) show('chat'); else renderEmpty();
  }

  /* ---------- Sohbet geçmişi ---------- */
  const fmtWhen = (t) => {
    const d = new Date(t);
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (d.toDateString() === now.toDateString()) return L(`Bugün ${hm}`, `Today ${hm}`);
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return L(`Dün ${hm}`, `Yesterday ${hm}`);
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${hm}`;
  };
  function renderHistory() {
    const el = $('#as-history', panel);
    el.innerHTML = `
      <div class="as-hist-top">
        <h3>Sohbet geçmişi</h3>
        <button type="button" class="btn primary small" data-hist="new">Yeni sohbet</button>
      </div>
      <input type="search" class="as-hist-q" id="as-hist-q" placeholder="Sohbetlerde ara" aria-label="Sohbetlerde ara" value="${esc(histQuery)}">
      <div class="as-hist-list" id="as-hist-list"><p class="as-note">Yükleniyor…</p></div>
      <div class="as-hist-foot"><span class="as-note">Sohbetler yalnızca bu bilgisayarda saklanır.</span><button type="button" class="btn ghost small" data-hist="clear">Tümünü sil</button></div>`;
    renderHistoryList();
  }
  let histSeq = 0;
  async function renderHistoryList() {
    const box = $('#as-hist-list', panel);
    if (!box) return;
    const seq = ++histSeq;
    let list = [];
    try { list = await ai.historyList(histQuery); } catch { list = []; }
    if (seq !== histSeq) return;
    box.innerHTML = list.length ? list.map((c) => `
      <div class="as-hist-item${c.id === conv.id ? ' current' : ''}" data-id="${esc(c.id)}">
        <button type="button" class="as-hist-open" data-hist="open" title="Sohbeti aç">
          <span class="as-hist-title" data-noi18n>${esc(c.title)}</span>
          <span class="as-hist-meta">${fmtWhen(c.updated)} · ${c.count} ${L('soru', c.count === 1 ? 'question' : 'questions')}</span>
        </button>
        <button type="button" class="icon-btn small" data-hist="export" title="Dışa aktar (metin)" aria-label="Dışa aktar">${IC.save}</button>
        <button type="button" class="icon-btn small" data-hist="delete" title="Sil" aria-label="Sil">${IC.trash}</button>
      </div>`).join('')
      : `<p class="as-note">${histQuery ? 'Eşleşen sohbet yok.' : 'Henüz kayıtlı sohbet yok.'}</p>`;
  }
  async function onHistoryClick(e) {
    const b = e.target.closest('[data-hist]');
    if (!b) return;
    const item = b.closest('.as-hist-item');
    const id = item && item.dataset.id;
    switch (b.dataset.hist) {
      case 'new': newChat(); break;
      case 'open': await openConv(id); break;
      case 'export':
        try { const r = await ai.historyExport(id); if (r && r.path) toast(`Sohbet kaydedildi: ${r.path}`); } catch (err) { toast(cleanErr(err), 'error'); }
        break;
      case 'delete':
        if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.classList.add('danger'); b.title = 'Silmek için yeniden tıklayın'; return; }
        await ai.historyDelete(id);
        if (id === conv.id) newChat();
        renderHistoryList();
        break;
      case 'clear':
        if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Emin misiniz? Tümünü sil'; b.classList.add('danger'); return; }
        await ai.historyClear();
        newChat();
        show('history');
        break;
      default: break;
    }
  }
  async function openConv(id) {
    let c = null;
    try { c = await ai.historyGet(id); } catch { c = null; }
    if (!c) { toast('Sohbet açılamadı.', 'error'); renderHistoryList(); return; }
    if (busy) stop();
    turns.clear();
    conv = { id: c.id, created: c.created, messages: c.messages };
    const box = $('#as-msgs', panel);
    box.innerHTML = '';
    for (const m of c.messages) {
      if (m.role === 'user') { appendUser(m.text); continue; }
      const turn = appendBot();
      turn.text = m.text || '';
      turn.done = true;
      for (const name of m.tools || []) { const chip = addChip(turn, `h${Math.random()}`, name); chip.classList.replace('run', 'ok'); }
      const t = $('.as-text', turn.el);
      t.innerHTML = turn.text ? md(turn.text) : '';
      if (m.error) t.insertAdjacentHTML('beforeend', `<p class="as-error">${esc(m.error)}</p>`);
      else if (m.stop === 'abort') t.insertAdjacentHTML('beforeend', '<p class="as-note">Yanıt durduruldu.</p>');
      addActions(turn, m.ms);
    }
    markLast();
    show('chat');
    scrollDown(true);
  }
  // Son soru düzenlenebilir, son yanıt yeniden üretilebilir
  function markLast() {
    const box = $('#as-msgs', panel);
    box.querySelectorAll('.as-edit, .as-regen').forEach((n) => { n.hidden = true; });
    const users = box.querySelectorAll('.as-msg.user');
    const bots = box.querySelectorAll('.as-msg.bot');
    const lu = users[users.length - 1];
    const lb = bots[bots.length - 1];
    if (lu && $('.as-edit', lu)) $('.as-edit', lu).hidden = false;
    if (lb && $('.as-regen', lb)) $('.as-regen', lb).hidden = false;
  }
  // Son soru/yanıt çiftini sohbetten çıkarır; sorunun metnini döndürür
  function popLastPair() {
    const msgs = conv.messages;
    let i = msgs.length - 1;
    if (i >= 0 && msgs[i].role === 'bot') i--;
    if (i < 0 || msgs[i].role !== 'user') return null;
    const text = msgs[i].text;
    msgs.splice(i);
    const box = $('#as-msgs', panel);
    const users = box.querySelectorAll('.as-msg.user');
    const lu = users[users.length - 1];
    if (lu) { let n = lu.nextElementSibling; lu.remove(); while (n) { const nx = n.nextElementSibling; if (n.classList.contains('as-msg')) { turns.delete(n.id.replace(/^as-/, '')); n.remove(); } n = nx; } }
    return text;
  }
  function regenerate() {
    if (busy) return;
    const text = popLastPair();
    if (text) send(text);
  }
  function editLast() {
    if (busy) return;
    const text = popLastPair();
    if (text == null) return;
    saveConv();
    const ta = $('#as-input', panel);
    ta.value = text;
    ta.dispatchEvent(new Event('input'));
    ta.focus();
    if (!$('#as-msgs', panel).children.length) renderEmpty();
  }
  async function saveConv() {
    if (!conv.messages.length) { try { await ai.historyDelete(conv.id); } catch { /* yoksay */ } return; }
    conv.updated = Date.now();
    try { await ai.historySave(conv); } catch { /* geçmiş kaydedilemezse sohbet sürer */ }
  }
  // Modelin göreceği önceki turlar: yanıtı olan soru/yanıt çiftleri
  function pastPairs() {
    const out = [];
    const m = conv.messages;
    for (let i = 0; i + 1 < m.length; i++) {
      if (m[i].role === 'user' && m[i + 1].role === 'bot') {
        if (m[i + 1].text && !m[i + 1].error) out.push({ role: 'user', text: m[i].text }, { role: 'bot', text: m[i + 1].text });
        i++;
      }
    }
    return out;
  }
  function appendUser(text) {
    const box = $('#as-msgs', panel);
    box.insertAdjacentHTML('beforeend', `<div class="as-msg user"><div class="as-user-text" data-noi18n>${esc(text).replace(/\n/g, '<br>')}</div><button type="button" class="as-edit" data-edit="1" title="Düzenle ve yeniden sor" aria-label="Düzenle ve yeniden sor" hidden>${IC.edit}</button></div>`);
  }
  function appendBot() {
    const box = $('#as-msgs', panel);
    const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    box.insertAdjacentHTML('beforeend', `<div class="as-msg bot" id="as-${id}">
        <div class="as-avatar" aria-hidden="true">${botSvg()}</div>
        <div class="as-body">
          <details class="as-think" hidden><summary>Düşünce süreci</summary><div class="as-think-text" data-noi18n></div></details>
          <div class="as-tools"></div>
          <div class="as-text" data-noi18n><span class="as-typing" aria-label="Yanıt bekleniyor"><i></i><i></i><i></i></span></div>
          <div class="as-sources" hidden></div>
          <div class="as-drafts"></div>
        </div>
      </div>`);
    const turn = { id, el: $(`#as-${id}`, box), text: '', thought: '', tools: new Map(), toolNames: [], sources: [], raf: 0, done: false, t0: Date.now() };
    turns.set(id, turn);
    return turn;
  }
  function addActions(turn, ms, speed) {
    const where = speed && speed.backend === 'internet' ? 'internetli' : speed && speed.backend ? 'ekran kartı' : 'işlemci';
    const sp = speed && speed.tps ? ` · ${String(speed.tps).replace('.', ',')} belirteç/sn · ${where}` : '';
    const time = Number.isFinite(ms) ? `<span class="as-time" title="Yanıt süresi ve üretim hızı">${(ms / 1000).toFixed(1).replace('.', ',')} sn${sp}</span>` : '';
    $('.as-body', turn.el).insertAdjacentHTML('beforeend', `<div class="as-msg-actions">${turn.text.trim() ? `<button type="button" class="as-act" data-copy="1" title="Kopyala" aria-label="Kopyala">${IC.copy}</button><button type="button" class="as-act" data-toreport="1" title="Rapora ekle" aria-label="Rapora ekle">${IC.report}</button>` : ''}<button type="button" class="as-act as-regen" data-regen="1" title="Yeniden yanıtla" aria-label="Yeniden yanıtla" hidden>${IC.regen}</button>${time}</div>`);
  }

  function scrollDown(force = false) {
    const box = $('#as-msgs', panel);
    if (force || box.scrollHeight - box.scrollTop - box.clientHeight < 120) box.scrollTop = box.scrollHeight;
  }

  async function send(textArg) {
    const ta = $('#as-input', panel);
    const text = String(textArg ?? ta.value).trim();
    if (!text || busy) return;
    if (!hasModel()) { if (!ta.value.trim()) ta.value = text; show('setup'); return; } // kurulumdan sonra metin yazı kutusunda bekler
    if (view !== 'chat') show('chat');
    ta.value = '';
    ta.style.height = 'auto';
    syncSend();
    const box = $('#as-msgs', panel);
    const empty = $('.as-empty', box);
    if (empty) empty.remove();
    const past = pastPairs();
    conv.messages.push({ role: 'user', text });
    appendUser(text);
    if (M3D.Activity) M3D.Activity.log({ type: 'mol', action: 'ask', title: text.replace(/\s+/g, ' ').slice(0, 120) });
    const turn = appendBot();
    const { id } = turn;
    markLast();
    busy = turn;
    setBusyUI(true);
    scrollDown(true);
    const tools = M3D.assistTools;
    const context = tools && tools.contextLine ? tools.contextLine() : '';
    try {
      await ai.chat({ id, text, context, mode: $('#as-deep', panel).checked ? 'derin' : 'hizli', conv: conv.id, past });
    } catch (err) {
      finish(turn, { error: String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') });
    }
  }

  function stop() {
    if (!busy) return;
    ai.abort(busy.id);
  }

  function setBusyUI(on) {
    const b = $('#as-send', panel);
    const label = on ? 'Durdur' : 'Gönder';
    b.dataset.state = on ? 'busy' : 'idle';
    b.title = label;
    b.setAttribute('aria-label', label);
    setStatus(on ? 'busy' : (info && info.state) || 'ready');
  }

  function renderText(turn) {
    if (turn.raf) return;
    turn.raf = requestAnimationFrame(() => {
      turn.raf = 0;
      const t = $('.as-text', turn.el);
      const txt = turn.text.replace(/^\s+/, '');
      t.innerHTML = txt ? md(txt) : (turn.done ? '' : '<span class="as-typing"><i></i><i></i><i></i></span>');
      scrollDown();
    });
  }

  function finish(turn, { error, stopReason, tps, backend } = {}) {
    if (turn.done) return;
    turn.done = true;
    if (turn.raf) { cancelAnimationFrame(turn.raf); turn.raf = 0; }
    const t = $('.as-text', turn.el);
    const txt = turn.text.trim();
    t.innerHTML = txt ? md(txt) : '';
    if (stopReason === 'abort') t.insertAdjacentHTML('beforeend', '<p class="as-note">Yanıt durduruldu.</p>');
    else if (stopReason === 'maxTokens') t.insertAdjacentHTML('beforeend', '<p class="as-note">Yanıt uzunluk sınırına ulaştı.</p>');
    if (error) t.insertAdjacentHTML('beforeend', `<p class="as-error">${esc(error)}</p>`);
    if (!txt && !error && stopReason !== 'abort' && !turn.tools.size) t.innerHTML = '<p class="as-note">Yanıt üretilemedi.</p>';
    const ms = Date.now() - turn.t0;
    addActions(turn, ms, { tps, backend });
    conv.messages.push({ role: 'bot', text: txt, tools: turn.toolNames, ms, ...(error ? { error } : {}), ...(stopReason === 'abort' || stopReason === 'maxTokens' ? { stop: stopReason } : {}) });
    markLast();
    saveConv();
    for (const chip of turn.tools.values()) if (chip.classList.contains('run')) chip.classList.replace('run', 'ok');
    if (busy === turn) { busy = null; setBusyUI(false); }
    scrollDown();
  }

  function addChip(turn, callId, name) {
    const wrap = $('.as-tools', turn.el);
    const c = document.createElement('span');
    c.className = 'as-chip run';
    c.textContent = TOOL_LABEL[name] || name;
    wrap.appendChild(c);
    turn.tools.set(callId, c);
    if (turn.toolNames && !turn.toolNames.includes(name)) turn.toolNames.push(name);
    return c;
  }

  // Araç sonucu modele gitmeden önce kısaltılır (bağlam taşmasın)
  function compact(v, depth = 0) {
    if (v == null || typeof v !== 'object') return typeof v === 'string' && v.length > 4000 ? `${v.slice(0, 4000)}…` : v;
    if (depth > 4) return '…';
    if (Array.isArray(v)) return v.slice(0, 40).map((x) => compact(x, depth + 1));
    return Object.fromEntries(Object.entries(v).slice(0, 60).map(([k, x]) => [k, compact(x, depth + 1)]));
  }

  async function runTool(turn, m) {
    const chip = turn.tools.get(m.callId) || addChip(turn, m.callId, m.name);
    const tools = M3D.assistTools || {};
    let result;
    try {
      if (m.name === 'rapor_yaz') {
        addDraft(turn, String(m.params.baslik || ''), String(m.params.metin || ''));
        result = { durum: 'Taslak kullanıcıya gösterildi. Kullanıcı onaylarsa rapora eklenecek; şimdi kısaca taslağın hazır olduğunu söyle, metni tekrar yazma.' };
      } else if (typeof tools[m.name] === 'function') {
        result = await tools[m.name](m.params || {});
      } else {
        result = { hata: `Bilinmeyen araç: ${m.name}` };
      }
    } catch (err) {
      result = { hata: String((err && err.message) || err) };
    }
    chip.classList.remove('run');
    chip.classList.add(result && result.hata ? 'fail' : 'ok');
    if (result && result.hata) chip.title = result.hata;
    await ai.toolResult(m.callId, compact(result));
  }

  function addDraft(turn, title, text) {
    const box = $('.as-drafts', turn.el);
    const html = (title ? `<h2>${esc(title)}</h2>` : '') + md(text, { forReport: true });
    const card = document.createElement('div');
    card.className = 'as-draft';
    card.innerHTML = `<div class="as-draft-head">Rapor taslağı${title ? ` · <span data-noi18n>${esc(title)}</span>` : ''}</div>
      <div class="as-draft-body" data-noi18n>${html}</div>
      <div class="as-draft-actions"><button type="button" class="btn primary small" data-draft="insert">Rapora ekle</button><button type="button" class="btn ghost small" data-draft="copy">Kopyala</button><button type="button" class="btn ghost small" data-draft="discard">Vazgeç</button></div>`;
    card._html = html;
    card._text = (title ? `${title}\n\n` : '') + text;
    box.appendChild(card);
    scrollDown();
  }

  function renderSources(turn, list) {
    turn.sources = list;
    const el = $('.as-sources', turn.el);
    if (!list.length) return;
    el.hidden = false;
    el.innerHTML = `<div class="as-src-head">Kaynaklar</div><ol>${list.map((s) => `<li value="${s.n}"><button type="button" class="as-src" data-open="${esc(s.id)}" title="Projeyi aç">
      <b data-noi18n>${esc(s.docNo ? `${s.docNo} · ` : '')}${esc(s.name)}</b><span data-noi18n>${esc(s.section)}</span></button></li>`).join('')}</ol>`;
  }

  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); toast('Panoya kopyalandı.'); } catch { toast('Kopyalanamadı.', 'error'); }
  }

  async function insertToReport(html) {
    const tools = M3D.assistTools;
    if (!tools || !tools.insertDraft) return;
    const ok = await tools.insertDraft(html);
    toast(ok ? 'Taslak rapora eklendi.' : 'Rapora eklenemedi.', ok ? undefined : 'error');
  }

  async function onMsgClick(e) {
    const sug = e.target.closest('[data-sug]');
    if (sug) { send(sug.dataset.sug); return; }
    const src = e.target.closest('[data-open]');
    if (src) { const t = M3D.assistTools; if (t && t.openProject) t.openProject(src.dataset.open); return; }
    const cite = e.target.closest('.as-cite');
    if (cite) {
      const msg = cite.closest('.as-msg');
      const li = msg && $(`.as-sources li[value="${cite.dataset.n}"] .as-src`, msg);
      if (li) { li.focus(); li.classList.add('flash'); setTimeout(() => li.classList.remove('flash'), 900); }
      return;
    }
    const d = e.target.closest('[data-draft]');
    if (d) {
      const card = d.closest('.as-draft');
      if (d.dataset.draft === 'insert') { await insertToReport(card._html); card.classList.add('used'); d.textContent = 'Eklendi'; d.disabled = true; }
      else if (d.dataset.draft === 'copy') copyText(card._text);
      else card.remove();
      return;
    }
    if (e.target.closest('[data-edit]')) { editLast(); return; }
    if (e.target.closest('[data-regen]')) { regenerate(); return; }
    const msg = e.target.closest('.as-msg.bot');
    if (!msg) return;
    const turn = turns.get(msg.id.replace(/^as-/, ''));
    if (!turn) return;
    if (e.target.closest('[data-copy]')) copyText(turn.text.trim());
    else if (e.target.closest('[data-toreport]')) insertToReport(md(turn.text.trim(), { forReport: true }));
  }

  function onEvent(m) {
    if (!m) return;
    if (rwJobs.has(m.id)) { onRwEvent(rwJobs.get(m.id), m); return; }
    if (!panel) return;
    if (m.type === 'models-dir') {
      refresh().then(() => { if (view === 'setup') renderSetup(); });
      return;
    }
    if (m.type === 'status') {
      if (info) { info.state = m.state; info.message = m.message; }
      if (!busy) setStatus(m.state, m.message);
      if (m.state === 'error' && m.message && open) toast(`Mol: ${m.message}`, 'error');
      return;
    }
    const job = rwJobs.get(m.id);
    if (job) { onRwEvent(job, m); return; }
    const turn = turns.get(m.id);
    if (!turn || turn.done) return;
    switch (m.type) {
      case 'chunk': turn.text += m.text; renderText(turn); break;
      case 'thought': {
        turn.thought += m.text;
        const d = $('.as-think', turn.el);
        d.hidden = false;
        $('.as-think-text', d).textContent = turn.thought;
        break;
      }
      case 'tool': addChip(turn, m.callId, m.name); scrollDown(); break;
      case 'tool-done': {
        const c = turn.tools.get(m.callId);
        if (c) { c.classList.remove('run'); c.classList.add(m.ok ? 'ok' : 'fail'); }
        break;
      }
      case 'tool-call': runTool(turn, m); break;
      case 'sources': renderSources(turn, m.results || []); break;
      case 'done': finish(turn, { stopReason: m.stopReason, tps: m.tps, backend: m.backend }); break;
      case 'error': finish(turn, { error: m.message }); break;
      default: break;
    }
  }

  async function onDownloadEnd(p) {
    delete progress[p.id];
    if (p.ok) toast('Model indirildi ve doğrulandı.');
    else if (p.error) toast(`İndirme başarısız: ${p.error}`, 'error');
    await refresh();
    if (view === 'setup' && panel) renderSetup();
  }

  function onProgress(p) {
    if (!p) return;
    if (p.phase === 'end') { onDownloadEnd(p); return; }
    if (p.phase === 'done') delete progress[p.id];
    else if (p.phase === 'retry') progress[p.id] = { ...(progress[p.id] || {}), ...p };
    else progress[p.id] = p;
    if (view !== 'setup' || !panel) return;
    const card = p.id === 'import' ? $('.as-import', panel) : $(`[data-tier="${p.id}"]`, panel) || (p.id === (info && info.embed.id) ? $('.as-embed', panel) : null);
    if (!card) { renderSetup(); return; }
    let box = $('.as-prog-wrap', card);
    if (!box) {
      box = document.createElement('div');
      box.className = 'as-prog-wrap';
      const old = card.querySelectorAll('.as-prog, .as-prog-text');
      old.forEach((n) => n.remove());
      const actions = $('.as-tier-actions', card) || $('button', card);
      card.insertBefore(box, actions);
    }
    box.innerHTML = progressHTML(p.id);
  }

  /* ---------- Aç / kapat ---------- */
  let open = false;
  async function refresh() {
    try { info = await ai.info(); } catch { info = null; }
    if (panel) syncFoot();
    return info;
  }
  async function warm() {
    if (!hasModel()) return;
    if (onlineOn()) { setStatus('online'); return; } // internetli kipte yerel model yüklenmez
    // Açılışta arka planda ısınmış olabilir: durum zaten hazırsa "yükleniyor" gösterilmez
    if (!info || info.state === 'off' || info.state === 'error') setStatus('loading');
    const r = await ai.warm().catch((e) => ({ error: e.message }));
    if (r && r.error) { setStatus('error', r.error); toast(`Mol başlatılamadı: ${r.error}`, 'error'); return; }
    await refresh();
    if (info && info.state && info.state !== 'off') setStatus(info.state, info.message);
  }

  // Pencere açılınca: kurulum ya da sohbet görünümü, model ısınır
  async function activate() {
    if (!ai) return;
    if (!panel && !build()) return;
    if (open) return;
    open = true;
    if (!wired) {
      wired = true;
      ai.onEvent(onEvent);
    }
    await refresh();
    if (info && info.settings) $('#as-deep', panel).checked = info.settings.aiMode === 'derin';
    setStatus((info && info.state) || 'off', info && info.message);
    if (!hasModel()) {
      show('setup');
      // Donanımı ilk açılışta yokla (ekran kartı) → öneri güncellenir
      if (info && !info.hw.probed) ai.probe().then(refresh).then(() => { if (view === 'setup') renderSetup(); }).catch(() => {});
    } else {
      if (view !== 'settings') show('chat');
      warm();
    }
  }

  // Pencere kapanınca: model bir süre sonra bellekten çıkar (ai:idle)
  function deactivate() {
    if (!open) return;
    open = false;
    if (ai) ai.idle();
  }

  // Sağ alttaki "Mol" düğmesi → pencere sağdaki kutunun yerinde, aynı boyut ve tarzda açılır (kartlar gizlenir)
  const fab = () => $('#agent-fab');
  const host = () => (panel ? panel.closest('.panel-right') : null);
  function openPanel() {
    if (!ai) return;
    if (!panel && !build()) return;
    const h = host();
    if (h) { h.classList.add('as-open'); h.scrollTop = 0; }
    panel.hidden = false;
    const f = fab();
    if (f) { f.hidden = true; f.setAttribute('aria-expanded', 'true'); }
    activate();
  }
  function close() {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    const h = host();
    if (h) h.classList.remove('as-open');
    const f = fab();
    if (f) { f.hidden = false; f.setAttribute('aria-expanded', 'false'); f.focus({ preventScroll: true }); }
    deactivate();
  }
  // Sağ sütun gizliyken (ör. diyagram açık) açık sohbet görünmez: kısayol onu kapatmaz, geri getirir
  const toggle = () => {
    if (!panel || panel.hidden) return openPanel();
    if (!document.body.classList.contains('info-collapsed')) return close();
    return document.body.classList.remove('info-collapsed');
  };

  function init() {
    const f = fab();
    if (!f) return;
    if (!ai) { f.hidden = true; return; }
    f.hidden = false;
    f.addEventListener('click', openPanel);
    // İndirme ilerlemesi pencere kapalıyken de izlenir (kurulumda seçilen modeller açılışta arka planda sürer)
    ai.onProgress(onProgress);
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'j' || e.key === 'J')) { e.preventDefault(); toggle(); }
    });
  }

  /* ---------- Raporda Mol: seçili metni yeniden yazma (sohbet geçmişine girmez) ---------- */
  const rwJobs = new Map();
  const RW_TASKS = {
    fix: 'Yazım, noktalama ve dil bilgisi hatalarını düzelt. Anlamı, sayıları ve teknik terimleri değiştirme.',
    short: 'Anlamı ve sayıları koruyarak yaklaşık yarı uzunluğa kısalt.',
    expand: 'Resmî ve teknik bir üslupla biraz genişlet. Metinde olmayan sayı, sonuç ya da kaynak uydurma.',
    formal: 'Resmî, kurumsal bir rapor diline çevir. Anlamı ve sayıları değiştirme.',
    summary: 'En fazla üç cümlelik kısa bir özet yaz.',
    en: 'İngilizceye çevir. Kimya ve mevzuat terimlerini doğru karşılıklarıyla kullan.',
    tr: 'Türkçeye çevir. Kimya ve mevzuat terimlerinde SEA/KKDİK Türkçe terminolojisini kullan.',
  };
  function onRwEvent(job, m) {
    if (m.type === 'chunk') { job.text += m.text; if (job.onText) job.onText(clean(job.text)); }
    else if (m.type === 'tool-call') ai.toolResult(m.callId, { hata: 'Bu görevde araç kullanılmaz; yalnızca metni yaz.' });
    else if (m.type === 'done') { rwJobs.delete(m.id); if (m.stopReason === 'abort') job.reject(new Error('Durduruldu.')); else job.resolve(clean(m.text || job.text)); }
    else if (m.type === 'error') { rwJobs.delete(m.id); job.reject(new Error(m.message || 'Mol yanıt veremedi.')); }
  }
  // Model bazen metni tırnak/üç tırnak içinde ya da "İşte düzeltilmiş metin:" girişiyle verir
  function clean(t) {
    let x = String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    x = x.replace(/^(işte|aşağıda|düzeltilmiş|kısaltılmış|genişletilmiş|çeviri|özet|here is|here's)[^\n]{0,60}:\s*\n+/i, '');
    x = x.replace(/^\s*("{3}|```[a-z]*)\s*/i, '').replace(/\s*("{3}|```)\s*$/, '');
    if (/^["“].*["”]$/s.test(x)) x = x.slice(1, -1);
    return x.trim();
  }
  async function ensureReady() {
    if (!ai) throw new Error('Mol bu sürümde kullanılamıyor.');
    if (!wired) { wired = true; ai.onEvent(onEvent); }
    const i = await ai.info().catch(() => null);
    if (i) info = i;
    const ok = i && ((i.online && i.online.on) || (i.tiers || []).some((t) => t.installed));
    if (!ok) throw new Error('Mol henüz kurulu değil. Sağ alttaki Mol düğmesinden bir model kurun ya da internetli kipi açın.');
  }
  async function rewrite({ task, text, onText } = {}) {
    const what = RW_TASKS[task];
    if (!what) throw new Error('Bilinmeyen görev.');
    const src = String(text || '').trim();
    if (!src) throw new Error('Metin boş.');
    await ensureReady();
    const id = `rw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const prompt = `Görev: ${what}\nYalnızca sonuç metnini yaz; açıklama, başlık, tırnak ya da giriş cümlesi ekleme. Araç kullanma. Paragraf yapısını koru.\n\nMetin:\n${src}`;
    return new Promise((resolve, reject) => {
      rwJobs.set(id, { text: '', onText, resolve, reject });
      ai.chat({ id, text: prompt, context: '', mode: 'hizli', conv: id, past: [], maxTokens: Math.min(4000, Math.max(600, Math.ceil(src.length / 2) + 400)) })
        .catch((e) => { rwJobs.delete(id); reject(new Error(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))); });
    });
  }
  const abortRewrite = () => { for (const id of rwJobs.keys()) ai.abort(id); };
  // Mol penceresini açıp iletiyi gönder (rapor şeridindeki "Alanları doldur" gibi)
  async function ask(text) {
    if (!ai) return false;
    openPanel();
    for (let i = 0; i < 100 && (!info || !open); i++) await new Promise((r) => setTimeout(r, 50));
    if (!hasModel()) { show('setup'); return false; }
    if (busy) { toast('Mol şu an başka bir yanıt yazıyor; bitince yeniden deneyin.', 'error'); return false; }
    await send(text);
    return true;
  }
  // Mol penceresini açıp metni sohbet kutusuna yaz; gönderme (kullanıcı tamamlar, Enter'a basar)
  async function draft(text) {
    if (!ai) return false;
    openPanel();
    for (let i = 0; i < 100 && (!info || !open); i++) await new Promise((r) => setTimeout(r, 50));
    if (!hasModel()) { show('setup'); return false; }
    if (view !== 'chat') show('chat');
    const ta = $('#as-input', panel);
    if (!ta) return false;
    ta.value = String(text || '');
    ta.dispatchEvent(new Event('input'));
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    return true;
  }
  // Sohbeti rapora aktar: sorular ve yanıtlar sırayla, yanıtlar biçimiyle
  async function chatToReport() {
    const msgs = (conv && conv.messages) || [];
    if (!msgs.some((x) => x.role === 'bot' && x.text)) { toast('Aktarılacak bir yanıt yok.', 'error'); return; }
    const date = new Date().toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' });
    let html = `<h2>Mol ile çalışma notu</h2><p class="rp-muted">${esc(date)}</p>`;
    for (const x of msgs) {
      if (!x.text) continue;
      html += x.role === 'user' ? `<p><b>Soru:</b> ${esc(x.text)}</p>` : md(x.text, { forReport: true });
    }
    await insertToReport(html);
  }

  M3D.Mol = { rewrite, abortRewrite, ask, draft, tasks: Object.keys(RW_TASKS) };
  M3D.Assistant = { open: openPanel, close, toggle, isOpen: () => open, md, send: (t) => send(t) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
