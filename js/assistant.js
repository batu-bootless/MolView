/*
 * Mol — sağ alttaki düğmeyle, sağdaki kutunun (yapı bilgisi kartları) yerinde açılan sohbet penceresi (Ctrl+J). Model bu bilgisayarda çalışır (electron/ai);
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
    hafif: { name: 'Hafif', desc: 'Çoğu bilgisayarda çalışır; hızlı, kısa yanıtlar.', need: '8 GB bellek' },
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
  };
  const SUGGEST = [
    'Açık yapının tehlike ifadelerini ve işaretlerini özetle',
    'Bu molekülün fizikokimyasal özelliklerini ve ilaç benzerliğini değerlendir',
    'Çalışma alanında bu maddeyle ilgili raporları bul',
    'Rapor için kısa bir güvenlik değerlendirmesi taslağı yaz',
  ];

  const IC = {
    send: '<svg class="as-ic-send" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    stop: '<svg class="as-ic-stop" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/></svg>',
    deep: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 15V6a2 2 0 0 1 2-2h8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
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
          <button type="button" class="icon-btn" id="as-new" title="Yeni sohbet" aria-label="Yeni sohbet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
          <button type="button" class="icon-btn" id="as-settings" title="Mol ayarları" aria-label="Mol ayarları"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="10" cy="17" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/></svg></button>
          <button type="button" class="icon-btn" id="as-close" title="Kapat (Ctrl+J)" aria-label="Mol penceresini kapat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
        </div>
      </div>
      <div class="as-view" id="as-setup" hidden></div>
      <div class="as-view" id="as-settings-view" hidden></div>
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

  const hasModel = () => !!(info && info.tiers.some((t) => t.installed));

  function show(v) {
    view = v;
    $('#as-setup', panel).hidden = v !== 'setup';
    $('#as-settings-view', panel).hidden = v !== 'settings';
    $('#as-chat', panel).hidden = v !== 'chat';
    $('#as-settings', panel).setAttribute('aria-pressed', String(v === 'settings'));
    if (v === 'setup') renderSetup();
    if (v === 'settings') renderSettings();
    if (v === 'chat') { renderEmpty(); setTimeout(() => $('#as-input', panel).focus(), 0); }
  }

  function setStatus(state, message = '') {
    const el = $('#as-status', panel);
    if (!el) return;
    const label = { off: 'Kapalı', loading: 'Model yükleniyor…', ready: 'Hazır', error: 'Hata', busy: 'Yanıtlıyor…' }[state] || state;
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
      default: break;
    }
  }

  /* ---------- Ayarlar ---------- */
  function renderSettings() {
    const el = $('#as-settings-view', panel);
    const s = info ? info.settings : { aiTier: '', aiGpu: true, aiMode: 'hizli' };
    const opt = (id, label) => {
      const t = info && info.tiers.find((x) => x.id === id);
      const dis = id && !(t && t.installed);
      return `<option value="${id}"${s.aiTier === id ? ' selected' : ''}${dis ? ' disabled' : ''}>${label}${dis ? ' (kurulu değil)' : ''}</option>`;
    };
    el.innerHTML = `
      <h3>Mol ayarları</h3>
      <label class="as-field">Seviye
        <select id="as-tier">${opt('', 'Otomatik (bilgisayara göre)')}${opt('hafif', 'Hafif')}${opt('dengeli', 'Dengeli')}${opt('guclu', 'Güçlü')}</select></label>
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
    if (box.children.length) return;
    box.innerHTML = `<div class="as-empty">
      <div class="as-hello-mark">${botSvg()}</div>
      <p class="as-hello">Merhaba!</p>
      <p class="as-hello-sub">Size nasıl yardımcı olabilirim?</p>
      <div class="as-suggest">${SUGGEST.map((s) => `<button type="button" class="as-sug" data-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    </div>`;
  }

  function newChat() {
    if (busy) stop();
    turns.clear();
    $('#as-msgs', panel).innerHTML = '';
    if (ai) ai.reset();
    if (view !== 'chat' && hasModel()) show('chat'); else renderEmpty();
  }

  function scrollDown(force = false) {
    const box = $('#as-msgs', panel);
    if (force || box.scrollHeight - box.scrollTop - box.clientHeight < 120) box.scrollTop = box.scrollHeight;
  }

  async function send(textArg) {
    const ta = $('#as-input', panel);
    const text = String(textArg ?? ta.value).trim();
    if (!text || busy) return;
    if (!hasModel()) { show('setup'); return; }
    ta.value = '';
    ta.style.height = 'auto';
    syncSend();
    const box = $('#as-msgs', panel);
    const empty = $('.as-empty', box);
    if (empty) empty.remove();
    const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    box.insertAdjacentHTML('beforeend', `<div class="as-msg user" data-noi18n>${esc(text).replace(/\n/g, '<br>')}</div>
      <div class="as-msg bot" id="as-${id}">
        <div class="as-avatar" aria-hidden="true">${botSvg()}</div>
        <div class="as-body">
          <details class="as-think" hidden><summary>Düşünce süreci</summary><div class="as-think-text" data-noi18n></div></details>
          <div class="as-tools"></div>
          <div class="as-text" data-noi18n><span class="as-typing" aria-label="Yanıt bekleniyor"><i></i><i></i><i></i></span></div>
          <div class="as-sources" hidden></div>
          <div class="as-drafts"></div>
        </div>
      </div>`);
    const el = $(`#as-${id}`, box);
    const turn = { id, el, text: '', thought: '', tools: new Map(), sources: [], raf: 0, done: false };
    turns.set(id, turn);
    busy = turn;
    setBusyUI(true);
    scrollDown(true);
    const tools = M3D.assistTools;
    const context = tools && tools.contextLine ? tools.contextLine() : '';
    try {
      await ai.chat({ id, text, context, mode: $('#as-deep', panel).checked ? 'derin' : 'hizli' });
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

  function finish(turn, { error, stopReason } = {}) {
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
    if (txt) {
      $('.as-body', turn.el).insertAdjacentHTML('beforeend', `<div class="as-msg-actions"><button type="button" class="as-act" data-copy="1" title="Kopyala" aria-label="Kopyala">${IC.copy}</button><button type="button" class="as-act" data-toreport="1" title="Rapora ekle" aria-label="Rapora ekle">${IC.report}</button></div>`);
    }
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
    const msg = e.target.closest('.as-msg.bot');
    if (!msg) return;
    const turn = turns.get(msg.id.replace(/^as-/, ''));
    if (!turn) return;
    if (e.target.closest('[data-copy]')) copyText(turn.text.trim());
    else if (e.target.closest('[data-toreport]')) insertToReport(md(turn.text.trim(), { forReport: true }));
  }

  function onEvent(m) {
    if (!m || !panel) return;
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
      case 'done': finish(turn, { stopReason: m.stopReason }); break;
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
    return info;
  }
  async function warm() {
    if (!hasModel()) return;
    setStatus('loading');
    const r = await ai.warm().catch((e) => ({ error: e.message }));
    if (r && r.error) { setStatus('error', r.error); toast(`Mol başlatılamadı: ${r.error}`, 'error'); }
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
  const toggle = () => (panel && !panel.hidden ? close() : openPanel());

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

  M3D.Assistant = { open: openPanel, close, toggle, isOpen: () => open, md, send: (t) => send(t) };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
