/*
 * Ayarlar › Hesap motorları — kurulum, ilerleme, kaldırma ve kaynak ayarları.
 * Motor paketi isteğe bağlıdır; yalnızca masaüstünde görünür.
 */
(function () {
  'use strict';
  const M3D = (window.M3D = window.M3D || {});
  const desktop = window.desktop;
  const api = desktop && desktop.engines;

  const $ = (s) => document.querySelector(s);
  const mb = (n) => (n / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 0 });
  const gb = (n) => (n / 1073741824).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const size = (n) => (n >= 1073741824 ? `${gb(n)} GB` : `${mb(n)} MB`);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  const PHASES = {
    start: 'Hazırlanıyor…',
    download: 'İndiriliyor',
    retry: 'Bağlantı yeniden deneniyor…',
    verify: 'Doğrulanıyor',
    extract: 'Paket açılıyor…',
    unpack: 'Yollar düzenleniyor…',
    selftest: 'Sınanıyor…',
  };

  let st = null; // son durum
  let opts = { toast: () => {}, onChange: () => {} };
  let lastProgress = null;
  let speedAvg = 0;

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return '';
    if (sec < 60) return `${Math.ceil(sec)} sn`;
    const m = Math.round(sec / 60);
    if (m < 60) return `${m} dk`;
    return `${Math.floor(m / 60)} sa ${m % 60} dk`;
  }

  function stateText(s) {
    if (!s) return '';
    switch (s.state) {
      case 'ready':
        return s.external ? 'Hazır (geliştirici motoru)' : 'Hazır';
      case 'installing':
        return 'Kuruluyor…';
      case 'outdated':
        return 'Güncelleme gerekli';
      case 'unavailable':
        return 'Bu bilgisayar için yok';
      default:
        return 'Kurulu değil';
    }
  }

  function renderStatus() {
    const s = st;
    const box = $('#eng-status');
    if (!box || !s) return;
    const summary = $('#eng-summary-state');
    if (summary) summary.textContent = `(${stateText(s)})`;
    const lines = [];
    if (s.state === 'ready' && s.installed) {
      lines.push(`<b>Hazır.</b> Paket sürümü ${esc(s.installed.version)}${s.installed.size ? ` · diskte ${size(s.installed.size)}` : ''}.`);
      if (s.updateAvailable) lines.push(`Yeni paket sürümü var (${esc(s.packVersion)}); indirme ${size(s.download.size)}.`);
    } else if (s.state === 'ready' && s.external) {
      lines.push('<b>Hazır.</b> Geliştirici motoru kullanılıyor.');
    } else if (s.state === 'outdated') {
      lines.push(`<b>Bu uygulama sürümü daha yeni bir motor paketi gerektiriyor.</b> Kurulu: ${esc(s.installed.version)}, gereken: ${esc(s.packVersion)}.`);
    } else if (s.state === 'unavailable') {
      lines.push('Bu bilgisayar için hesap motoru paketi henüz yayımlanmadı. Hızlı yarı-ampirik hesap (Geometriyi iyileştir) kullanılabilir olduğu yerde çalışmaya devam eder.');
    } else if (s.state === 'none' && s.download) {
      lines.push(`Kurulu değil. İndirme ${size(s.download.size)}${s.download.unpacked ? `, diskte yaklaşık ${size(s.download.unpacked)}` : ''}.`);
    } else if (s.state === 'installing') {
      lines.push(s.job && s.job.auto ? 'Uygulamayla gelen motor paketi kuruluyor (ilk açılışta bir kez). Pencereyi kapatabilirsiniz; kurulum arka planda sürer.' : 'Kuruluyor. Pencereyi kapatabilirsiniz; kurulum arka planda sürer.');
    }
    if (s.error && s.state !== 'installing') lines.push(`<span class="eng-err">Son kurulum başarısız: ${esc(s.error.message)}</span>`);
    box.innerHTML = lines.join('<br>');

    const installing = s.state === 'installing';
    const inst = $('#eng-install');
    inst.hidden = installing || s.state === 'unavailable' || (s.state === 'ready' && !s.updateAvailable);
    inst.textContent = s.updateAvailable || s.state === 'outdated' ? 'Güncelle' : 'Kur';
    $('#eng-file').hidden = installing || s.state === 'unavailable' || (s.state === 'ready' && !s.updateAvailable);
    $('#eng-cancel').hidden = !installing;
    $('#eng-remove').hidden = installing || !s.installed;
    $('#eng-open').hidden = installing || !s.installed;
    if (installing || !s.installed) $('#eng-confirm').hidden = true;
    $('#eng-progress').hidden = !installing;
    if (installing && s.job) renderProgress({ phase: s.job.phase, ...(s.job.progress || {}) });

    const d = s.defaults;
    if (d) {
      $('#eng-threads').placeholder = String(d.threads);
      $('#eng-mem').placeholder = (d.memMB / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
      $('#eng-res-note').textContent = `0 bırakılırsa kendiliğinden seçilir: ${d.threads} iş parçacığı (bu bilgisayarda ${d.cores} çekirdek), ${(d.memMB / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} GB bellek.`;
    }
  }

  function renderProgress(p) {
    const bar = $('#eng-progress .eng-bar');
    const fill = $('#eng-bar-fill');
    const txt = $('#eng-progress-text');
    if (!bar || !p) return;
    $('#eng-progress').hidden = false;
    const label = PHASES[p.phase] || 'Kuruluyor…';
    const measurable = (p.phase === 'download' || p.phase === 'verify') && p.total > 0;
    bar.classList.toggle('indet', !measurable);
    if (measurable) {
      const pct = Math.max(0, Math.min(100, (100 * (p.done || 0)) / p.total));
      fill.style.width = `${pct.toFixed(1)}%`;
      bar.setAttribute('aria-valuenow', String(Math.round(pct)));
      let extra = `%${pct.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} · ${size(p.done || 0)} / ${size(p.total)}`;
      if (p.phase === 'download' && p.speed > 0) {
        speedAvg = speedAvg ? speedAvg * 0.8 + p.speed * 0.2 : p.speed;
        const left = fmtTime((p.total - (p.done || 0)) / speedAvg);
        extra += ` · ${(speedAvg / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB/sn${left ? ` · kalan ~${left}` : ''}`;
      }
      txt.textContent = `${label}: ${extra}`;
    } else {
      fill.style.width = '';
      bar.removeAttribute('aria-valuenow');
      txt.textContent = p.phase === 'retry' && p.message ? `${label} (${p.message})` : label;
    }
  }

  async function refresh() {
    if (!api) return null;
    try {
      st = await api.status();
    } catch {
      st = null;
    }
    renderStatus();
    return st;
  }

  async function install(source) {
    $('#eng-confirm').hidden = true;
    speedAvg = 0;
    const r = await api.install({ source });
    if (r && r.canceled) return;
    if (r && r.error) {
      opts.toast(r.error, 'error');
      return refresh();
    }
    if (r && r.busy) opts.toast('Kurulum zaten sürüyor.');
    await refresh();
  }

  function onProgress(p) {
    if (!p) return;
    if (p.phase === 'end') {
      st = p.status || st;
      renderStatus();
      if (p.ok) opts.toast('Hesap motorları kuruldu ve sınandı.');
      else if (p.cancelled) opts.toast('Kurulum durduruldu. Yeniden başlatınca indirme kaldığı yerden sürer.');
      else if (p.error) opts.toast(`Hesap motorları kurulamadı: ${p.error}`, 'error');
      opts.onChange(st);
      return;
    }
    lastProgress = p;
    if (st && st.state !== 'installing') {
      st = { ...st, state: 'installing', job: { phase: p.phase, progress: p } };
      renderStatus();
    }
    renderProgress(p);
  }

  /** Ayarlar formu açılırken: kaynak alanlarını doldur. */
  function fill(settings) {
    if (!api) return;
    const mem = $('#eng-mem');
    const en = M3D.I18N && M3D.I18N.lang === 'en';
    if (mem) mem.value = settings.qmMemMB > 0 ? (Math.round((settings.qmMemMB / 1024) * 10) / 10).toLocaleString(en ? 'en-US' : 'tr-TR', { maximumFractionDigits: 1, useGrouping: false }) : '0';
    const thr = $('#eng-threads');
    if (thr) thr.value = String(settings.qmThreads || 0);
    const ml = $('#eng-ml-path');
    if (ml) {
      ml.value = settings.qmMlModel || '';
      ml.dataset.name = settings.qmMlModelName || '';
      ml.dataset.backend = settings.qmMlBackend || 'auto';
    }
    refresh();
  }

  /** Ayarlar kaydedilirken: form alanlarını ayar biçimine çevir. */
  function collect(patch) {
    if (!api) {
      delete patch.qmThreads;
      delete patch.qmMemGB;
      delete patch.qmJobs;
      delete patch.qmTempDir;
      delete patch.qmExtPath;
      delete patch.qmExtArgs;
      return patch;
    }
    patch.qmExtArgs = String(patch.qmExtArgs || '').trim() || '{input}';
    const gbVal = Number(String(patch.qmMemGB || '0').trim().replace(',', '.'));
    patch.qmMemMB = Number.isFinite(gbVal) && gbVal > 0 ? Math.round(gbVal * 1024) : 0;
    delete patch.qmMemGB;
    patch.qmThreads = Math.max(0, Math.floor(Number(patch.qmThreads) || 0));
    patch.qmJobs = Math.max(1, Math.min(4, Math.floor(Number(patch.qmJobs) || 1)));
    const ml = $('#eng-ml-path');
    if (ml) {
      patch.qmMlModel = String(ml.value || '');
      patch.qmMlModelName = patch.qmMlModel ? String(ml.dataset.name || '') : '';
      patch.qmMlBackend = patch.qmMlModel ? String(ml.dataset.backend || 'auto') : 'auto';
    }
    return patch;
  }

  function init(o) {
    opts = { ...opts, ...(o || {}) };
    if (!api) return;
    const sec = $('#eng-settings');
    if (!sec) return;
    sec.hidden = false;
    $('#eng-install').addEventListener('click', () => install('net'));
    $('#eng-file').addEventListener('click', () => install('file'));
    $('#eng-cancel').addEventListener('click', async () => {
      await api.cancel();
    });
    $('#eng-open').addEventListener('click', () => api.openDir());
    $('#eng-remove').addEventListener('click', () => {
      $('#eng-confirm').hidden = false;
      $('#eng-remove-yes').focus();
    });
    $('#eng-remove-no').addEventListener('click', () => {
      $('#eng-confirm').hidden = true;
    });
    $('#eng-remove-yes').addEventListener('click', async () => {
      $('#eng-confirm').hidden = true;
      const r = await api.uninstall();
      if (r && r.error) opts.toast(r.error, 'error');
      else opts.toast('Hesap motorları kaldırıldı.');
      await refresh();
      opts.onChange(st);
    });
    $('#eng-temp-change').addEventListener('click', async () => {
      const d = await api.chooseTemp();
      if (d) $('#eng-temp').value = d;
    });
    $('#eng-temp-clear').addEventListener('click', () => {
      $('#eng-temp').value = '';
    });
    if ($('#eng-ml-choose') && api.chooseModel) {
      $('#eng-ml-choose').addEventListener('click', async () => {
        const r = await api.chooseModel();
        if (!r) return;
        if (r.error) { opts.toast(r.error, 'error'); return; }
        const ml = $('#eng-ml-path');
        ml.value = r.path;
        ml.dataset.name = r.name || '';
        ml.dataset.backend = r.backend || 'auto';
        opts.toast(r.license ? `Model seçildi: ${r.name}. Lisans: ${r.license}` : `Model seçildi: ${r.name}`);
      });
      $('#eng-ml-clear').addEventListener('click', () => {
        const ml = $('#eng-ml-path');
        ml.value = '';
        ml.dataset.name = '';
        ml.dataset.backend = 'auto';
      });
    }
    const qm = desktop && desktop.qm;
    if ($('#eng-ext-choose') && qm && qm.chooseProgram) {
      $('#eng-ext-choose').addEventListener('click', async () => {
        const r = await qm.chooseProgram();
        if (r && r.path) $('#eng-ext-path').value = r.path;
      });
      $('#eng-ext-clear').addEventListener('click', () => { $('#eng-ext-path').value = ''; });
    }
    api.onProgress(onProgress);
    refresh().then((s) => {
      if (s && s.state === 'installing') sec.open = true;
    });
  }

  M3D.EnginesUI = { init, refresh, fill, collect, status: () => st, lastProgress: () => lastProgress };
})();
