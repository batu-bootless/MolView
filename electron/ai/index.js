/*
 * Yerel yapay zekâ asistanı — ana süreç yöneticisi: model dosyaları (indir / içe aktar / sil),
 * motor süreci (utilityProcess) yaşam döngüsü, sohbet akışı ve araç çağrısı yönlendirme,
 * çalışma alanı belge dizini. Arayüzle IPC: ai:* kanalları, olaylar 'ai:event' ve 'ai:progress'.
 */
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const { fork } = require('node:child_process');
const catalog = require('./catalog');
const { downloadParallel, importFile } = require('./download');
const pending = require('./pending');
const history = require('./history');
const { modelsDirFor, modelsDirCandidates, freeBytes, writableDir } = require('../update-paths');
const { DocIndex } = require('./docindex');
const { SYSTEM, TOOLS, MAIN_TOOLS, toolsFor, userMessage } = require('./prompt');
const online = require('./online');
const keystore = require('./keystore');

// İnternetli kipte yönerge: "internetsiz çalışırsın" ifadesi çıkar, kurallar aynı
const SYSTEM_ONLINE = SYSTEM.replace(/; bu bilgisayarda internetsiz çalışırsın/, '');
const ONLINE_TOOLS = online.toTools(TOOLS);

// Motor ayrı, düz bir Node sürecinde çalışır: Electron süreçlerinin bellek ayırıcısı tek seferde ~2 GB'tan
// büyük blok veremez, llama.cpp ise 4B ve üstü modellerde ağırlıkları tek büyük blokta yeniden düzenler.
// Paketli: resources/node/node(.exe) · geliştirme: vendor/node/<plat>/ · MOLVIEW_AI_NODE ile değiştirilebilir
// ('' → kapalı). Bulunamazsa Electron yardımcı süreci kullanılır (küçük modeller çalışır).
function nodeRuntime() {
  if (process.env.MOLVIEW_AI_NODE !== undefined) return process.env.MOLVIEW_AI_NODE || null;
  const exe = process.platform === 'win32' ? 'node.exe' : 'node';
  const plat = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? `mac-${process.arch}` : process.platform;
  const cands = [process.resourcesPath && path.join(process.resourcesPath, 'node', exe), path.join(__dirname, '..', '..', 'vendor', 'node', plat, exe)];
  return cands.find((f) => { try { return !!f && fs.statSync(f).isFile(); } catch { return false; } }) || null;
}
// Düz Node asar arşivini okuyamaz: motor betiği ve node_modules açılmış kopyadan (app.asar.unpacked) çalışır
const unpacked = (p) => p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');

const IDLE_MS = 30 * 60 * 1000; // panel kapandıktan (ya da açılışta ısınıp kullanılmadıktan) sonra bellek bırakılır

function register({ ipcMain, app, utilityProcess, net, dialog, shell, safeStorage, getWin, getSettings, setSettings, getWorkspace, wsDataDir, log }) {
  // Modeller GB'larca yer kaplar: seçilen klasör, yoksa uygulama başka bir sürücüye kuruluysa o sürücü
  // (update-paths.js). Eski yerlerdeki (C:) tam modeller kullanılmaya devam eder ve arka planda taşınır.
  let modelsDirCache = null;
  const legacyDir = () => path.join(app.getPath('userData'), 'models');
  const customDir = () => String((getSettings && getSettings().aiModelsDir) || '');
  const modelsDir = () => {
    if (process.env.MOLVIEW_AI_MODELS_DIR) return process.env.MOLVIEW_AI_MODELS_DIR;
    if (!modelsDirCache) {
      const userData = app.getPath('userData');
      modelsDirCache = app.isPackaged ? modelsDirFor({ userData, custom: customDir() })
        : (customDir() && writableDir(customDir()) ? path.resolve(customDir()) : legacyDir());
      log.info(`[asistan] model klasörü: ${modelsDirCache}`);
    }
    return modelsDirCache;
  };
  const oldDirs = new Set(); // bu oturumda bırakılan klasörler (taşıma bitene dek oradan okunur)
  // Modelin aranacağı diğer yerler: eski ve varsayılan model klasörleri (yazılabilir olmasa da),
  // bu oturumda bırakılan klasörler ve İndirilenler (elle indirilmiş model dosyası).
  const altDirs = () => {
    const main = path.resolve(modelsDir());
    const list = [legacyDir(), ...oldDirs];
    if (customDir()) list.push(customDir());
    if (app.isPackaged) {
      const userData = app.getPath('userData');
      list.push(modelsDirFor({ userData }), ...modelsDirCandidates({ userData }));
    }
    try { list.push(app.getPath('downloads')); } catch { /* yok */ }
    return [...new Set(list.map((d) => path.resolve(d)))].filter((d) => d.toLowerCase() !== main.toLowerCase());
  };
  // Klasördeki .gguf dosyaları (kısa süre önbellekli: bilgi isteği her model için arar)
  const ggufCache = new Map();
  const ggufIn = (dir) => {
    const c = ggufCache.get(dir);
    if (c && Date.now() - c.t < 3000) return c.list;
    let list = [];
    try {
      list = fs.readdirSync(dir).filter((f) => /\.gguf$/i.test(f)).map((f) => {
        const full = path.join(dir, f);
        try { return { name: f, full, size: fs.statSync(full).size }; } catch { return null; }
      }).filter(Boolean);
    } catch { /* klasör yok */ }
    ggufCache.set(dir, { t: Date.now(), list });
    return list;
  };
  const fake = !!process.env.MOLVIEW_AI_FAKE;

  // Test: katalog adres/boyut/özet geçersiz kılma (yerel sunucudan sahte model indirme)
  const entries = () => {
    let over = {};
    if (process.env.MOLVIEW_AI_CATALOG) {
      try { over = JSON.parse(fs.readFileSync(process.env.MOLVIEW_AI_CATALOG, 'utf8')); } catch { over = {}; }
    }
    const pick = (e) => ({ ...e, ...(over[e.id] || {}) });
    return {
      tiers: catalog.TIER_ORDER.map((k) => pick(catalog.TIERS[k])),
      embed: pick(catalog.EMBED),
      all: catalog.ALL.map(pick),
    };
  };
  const entryById = (id) => entries().all.find((e) => e.id === id) || null;
  const destOf = (e) => path.join(modelsDir(), e.file); // indirme / içe aktarma hedefi
  const complete = (f, e) => { try { return fs.statSync(f).size === e.size; } catch { return false; } };
  // Kullanılacak dosya: model klasöründe, yoksa başka bir yerde tam hali (yeniden indirmeden).
  // Ad değişmiş olsa da (ör. "… (1).gguf") boyutu birebir tutan model dosyası kabul edilir.
  const findElsewhere = (e) => {
    const main = path.resolve(modelsDir());
    const dirs = [main, ...altDirs()];
    for (const d of dirs) {
      if (d === main) continue;
      const f = path.join(d, e.file);
      if (complete(f, e)) return f;
    }
    // Ada göre değil boyuta göre: yalnızca boyut katalogda tekse ve dosya başka bir modelin adını taşımıyorsa
    const all = entries().all;
    if (all.filter((x) => x.size === e.size).length !== 1) return null;
    const known = new Set(all.map((x) => x.file.toLowerCase()));
    for (const d of dirs) {
      const hit = ggufIn(d).find((x) => x.size === e.size && !known.has(x.name.toLowerCase()));
      if (hit) return hit.full;
    }
    return null;
  };
  const fileOf = (e) => {
    const main = destOf(e);
    if (complete(main, e) || process.env.MOLVIEW_AI_MODELS_DIR) return main;
    return findElsewhere(e) || main;
  };
  const installed = (e) => complete(fileOf(e), e);

  const send = (ch, payload) => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send(ch, payload); };
  const emit = (ev) => send('ai:event', ev);

  /* ---------- Donanım ---------- */
  let hw = { totalRam: os.totalmem(), cpus: os.cpus().length, gpu: false, vram: 0, gpuName: '', probed: false };

  /* ---------- Motor süreci ---------- */
  let proc = null;
  let procReady = null; // Promise → durum
  let loadedKey = '';
  let state = 'off'; // off | loading | ready | error
  let stateMsg = '';
  let idleTimer = null;
  const waiters = new Map(); // embed/probe yanıtları
  let reqSeq = 0;
  const activeChats = new Set();

  const setState = (s, msg = '') => { state = s; stateMsg = msg; emit({ type: 'status', state: s, message: msg, gpu: hw.gpu }); };

  function spawn() {
    if (proc) return proc;
    const script = path.join(__dirname, fake ? 'fake-engine.js' : 'engine.js');
    const nodeBin = nodeRuntime();
    let p;
    if (nodeBin) {
      const env = { ...process.env };
      delete env.ELECTRON_RUN_AS_NODE;
      delete env.NODE_OPTIONS;
      const cp = fork(unpacked(script), [], { execPath: nodeBin, execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true, env, serialization: 'json' });
      cp.postMessage = (m) => { if (cp.connected) cp.send(m); };
      cp.on('error', (e) => { log.warn(`[asistan] başlatılamadı: ${e.message}`); onExit(1); });
      p = cp;
    } else {
      p = utilityProcess.fork(script, [], { serviceName: 'MolView Asistan', stdio: 'pipe' });
    }
    proc = p;
    if (p.stdout) p.stdout.on('data', (d) => log.info(`[asistan] ${String(d).trim()}`));
    if (p.stderr) p.stderr.on('data', (d) => log.warn(`[asistan] ${String(d).trim()}`));
    p.on('message', onMessage);
    p.on('exit', (code) => onExit(code));
    function onExit(code) {
      if (proc !== p) return;
      proc = null; procReady = null; loadedKey = '';
      for (const id of activeChats) emit({ type: 'error', id, message: 'Yapay zekâ motoru beklenmedik biçimde durdu (bellek yetersiz olabilir). Daha hafif bir seviye deneyin.' });
      activeChats.clear();
      for (const [, w] of waiters) w.reject(new Error('Yapay zekâ motoru durdu'));
      waiters.clear();
      if (state !== 'off') setState(code === 0 ? 'off' : 'error', code === 0 ? '' : 'Yapay zekâ motoru durdu.');
    }
    return p;
  }

  // Motorun çökme bayrağı (engine.js): kasıtlı kapatmada (boşta bellek bırakma, seviye değişimi, çıkış)
  // kaldırılır; yalnızca gerçek bir çökmeden sonra kalır ve sonraki başlatma işlemciyle güvenli kipte olur.
  const crashFlag = () => path.join(app.getPath('userData'), 'mol-onbellek', 'baslatma.bayrak');
  const clearCrashFlag = () => { try { fs.rmSync(crashFlag(), { force: true }); } catch { /* yoksay */ } };
  function stopProc(p) {
    try { p.kill(); } catch { /* yoksay */ }
    clearCrashFlag();
  }

  function kill() {
    if (proc) { const p = proc; proc = null; procReady = null; loadedKey = ''; stopProc(p); }
    setState('off');
  }

  function onMessage(m) {
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'status':
        if (m.gpu !== undefined) hw.gpu = m.gpu || hw.gpu;
        if (m.state === 'ready' || m.state === 'error') {
          const w = waiters.get('init');
          if (w) { waiters.delete('init'); if (m.state === 'ready') w.resolve(m); else w.reject(new Error(m.message || 'Model yüklenemedi')); }
        }
        // Model yüklendi; yönerge ve araç tanımları işlenene dek "hazırlanıyor"
        setState(m.state === 'ready' ? 'warming' : m.state, m.message || '');
        break;
      case 'preloaded':
        if (state === 'warming') setState('ready');
        log.info(`[asistan] yönerge önceden işlendi: ${m.tokens} belirteç, ${m.ms} ms`);
        break;
      case 'tool-call': onToolCall(m); break;
      case 'chunk': case 'thought': emit(m); break;
      case 'done': case 'error':
        activeChats.delete(m.id);
        if (m.type === 'done' && m.tps) log.info(`[asistan] yanıt hızı: ${m.tps} belirteç/sn (${m.backend || 'işlemci'})`);
        emit(m);
        break;
      case 'safe-mode':
        log.warn('[asistan] önceki başlatma çökmüştü: işlemciyle güvenli kipte başlatılıyor, işlenmiş durum silindi');
        break;
      case 'gpu-fallback':
        log.warn(`[asistan] ekran kartında (${m.gpu}) yüklenemedi, işlemciye geçildi: ${m.message}`);
        break;
      case 'backend':
        log.info(`[asistan] hız ölçümü: ekran kartı (${m.gpu}) ${m.gpuTps} belirteç/sn, işlemci ${m.cpuTps} belirteç/sn → ${m.chosen || 'işlemci'}`);
        break;
      case 'embed-result': case 'probe-result': {
        const key = m.type === 'probe-result' ? 'probe' : m.id;
        const w = waiters.get(key);
        if (w) { waiters.delete(key); w.resolve(m); }
        break;
      }
      default: break;
    }
  }

  function request(key, msg, timeout = 120000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { waiters.delete(key); reject(new Error('Zaman aşımı')); }, timeout);
      waiters.set(key, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
      spawn().postMessage(msg);
    });
  }

  const chosenTier = () => {
    const s = getSettings();
    const e = entries();
    if (s.aiTier && e.tiers.some((t) => t.id === s.aiTier && installed(t))) return e.tiers.find((t) => t.id === s.aiTier);
    // Seçim yoksa: kurulu olanlardan önerilene en yakın (önce önerilen, sonra daha hafifler, sonra ağırlar)
    const rec = catalog.recommend(hw);
    const order = [rec, ...catalog.TIER_ORDER.slice(0, catalog.TIER_ORDER.indexOf(rec)).reverse(), ...catalog.TIER_ORDER.slice(catalog.TIER_ORDER.indexOf(rec) + 1)];
    for (const id of order) { const t = e.tiers.find((x) => x.id === id); if (t && installed(t)) return t; }
    return null;
  };

  async function ensureLoaded() {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    const tier = chosenTier();
    if (!tier) throw new Error('Kurulu model yok. Önce bir model indirin ya da içe aktarın.');
    const s = getSettings();
    const key = `${tier.id}|${s.aiGpu}`;
    if (procReady && loadedKey === key) return procReady;
    if (proc && loadedKey && loadedKey !== key) { const p = proc; proc = null; procReady = null; stopProc(p); }
    loadedKey = key;
    const emb = entries().embed;
    const initMsg = {
      type: 'init',
      modelPath: fileOf(tier),
      embedPath: installed(emb) ? fileOf(emb) : '',
      gpu: s.aiGpu ? 'auto' : false,
      contextSize: tier.ctx,
      system: SYSTEM,
      tools: toolsFor(tier.ctx),
      cacheDir: path.join(app.getPath('userData'), 'mol-onbellek'),
    };
    // Motor yüklenirken çöktüyse bir kez daha başlatılır: çökme bayrağı sayesinde işlemciyle güvenli kipte açılır
    const chain = request('init', initMsg, 10 * 60 * 1000)
      .catch((e) => {
        if (!/motoru durdu/.test(String(e && e.message))) throw e;
        log.warn('[asistan] motor yüklenirken durdu; işlemciyle güvenli kipte yeniden deneniyor');
        loadedKey = key;
        procReady = chain;
        return request('init', initMsg, 10 * 60 * 1000);
      })
      .catch((e) => { if (procReady === chain) { procReady = null; loadedKey = ''; } throw e; });
    procReady = chain;
    return chain;
  }

  /* ---------- Belge dizini ---------- */
  let index = null;
  let indexDir = '';
  let embedRun = null;
  const embedFn = async (texts) => {
    if (!installed(entries().embed) && !fake) return null;
    if (!proc && !fake) return null; // motor kapalıyken yalnız anahtar sözcük araması
    const id = `e${++reqSeq}`;
    const r = await request(id, { type: 'embed', id, texts, embedPath: fileOf(entries().embed) }, 5 * 60 * 1000);
    return r.error ? null : r.vectors;
  };
  async function getIndex() {
    const ws = getWorkspace();
    if (!index || indexDir !== ws.dir) {
      index = new DocIndex({ cacheFile: path.join(ws.dir, wsDataDir, 'asistan-dizin.json'), embed: embedFn });
      indexDir = ws.dir;
    }
    const recs = await ws.list();
    await index.update(recs, async (id) => JSON.parse(await ws.read(id)));
    return index;
  }
  function embedInBackground() {
    if (embedRun || !index) return;
    embedRun = index.embedPending({ budgetMs: 60000 }).then(() => index.save()).catch(() => {}).finally(() => { embedRun = null; });
  }

  /* ---------- Araç çağrıları ---------- */
  // Ana süreçte çalışan araç (belge araması); sonuç nesnesi döner
  async function runMainTool(m) {
    let result;
    try {
      const idx = await getIndex();
      const { results, semantic } = await idx.search(String((m.params && m.params.sorgu) || ''), { limit: 6 });
      idx.save().catch(() => {});
      embedInBackground();
      emit({ type: 'sources', id: m.id, callId: m.callId, results: results.map((r, i) => ({ n: i + 1, id: r.id, name: r.name, docNo: r.docNo, folder: r.folder, section: r.section, report: r.report, text: r.text.slice(0, 300) })) });
      result = results.length
        ? { kaynaklar: results.map((r, i) => ({ no: i + 1, proje: r.name, belge_no: r.docNo || undefined, bolum: r.section, metin: r.text })), anlamsal: semantic }
        : { sonuc: 'Çalışma alanında eşleşen belge bulunamadı.' };
    } catch (e) {
      result = { hata: String((e && e.message) || e) };
    }
    emit({ type: 'tool-done', id: m.id, callId: m.callId, name: m.name, ok: !result.hata });
    return result;
  }

  async function onToolCall(m) {
    emit({ type: 'tool', id: m.id, callId: m.callId, name: m.name, params: m.params });
    if (MAIN_TOOLS.has(m.name)) {
      const result = await runMainTool(m);
      if (proc) proc.postMessage({ type: 'tool-result', callId: m.callId, result });
      return;
    }
    // Arayüzde çalışan araçlar
    emit({ type: 'tool-call', id: m.id, callId: m.callId, name: m.name, params: m.params });
  }

  /* ---------- İnternetli kip ---------- */
  // Yalnızca testte: sanal ekranlı Linux'ta işletim sistemi anahtarlığı yoksa geri döndürülebilir karıştırma
  const testStorage = {
    isEncryptionAvailable: () => true,
    encryptString: (t) => Buffer.from(Buffer.from(t).toString('base64')).reverse(),
    decryptString: (b) => Buffer.from(Buffer.from(b).reverse().toString(), 'base64').toString(),
  };
  const storage = !process.env.MOLVIEW_TEST ? safeStorage : {
    isEncryptionAvailable: () => true,
    encryptString: (t) => (safeStorage.isEncryptionAvailable() ? safeStorage : testStorage).encryptString(t),
    decryptString: (b) => (safeStorage.isEncryptionAvailable() ? safeStorage : testStorage).decryptString(b),
  };
  const keys = keystore.create({ safeStorage: storage, file: path.join(app.getPath('userData'), 'mol-anahtar.bin') });
  // Uygulamayla gelen hazır anahtar: derlemede gizli değişkenden eklenir (tools/write_default_key.js),
  // depoda yoktur. Kullanıcının kendi anahtarı varsa o kullanılır.
  const BUILTIN_KEY = (() => {
    if (process.env.MOLVIEW_TEST) return process.env.MOLVIEW_AI_DEFAULT_KEY || '';
    try {
      const j = require('./default-key.json');
      const m = Buffer.from(j.m, 'base64');
      const d = Buffer.from(j.d, 'base64');
      return Buffer.from(d.map((b, i) => b ^ m[i % m.length])).toString('utf8').trim();
    } catch { return ''; }
  })();
  const onlineKey = () => (process.env.MOLVIEW_TEST && process.env.MOLVIEW_AI_ONLINE_KEY) || keys.get() || BUILTIN_KEY;
  const keySource = () => (keys.has() ? 'user' : onlineKey() ? 'default' : 'none');
  const keyInfo = () => ({ hasKey: !!onlineKey(), source: keySource(), builtin: !!BUILTIN_KEY, secure: keys.available() });
  // Sınama için sahte hizmet adresi (yalnızca geliştirme / test)
  const onlineURL = () => ((process.env.MOLVIEW_TEST || !app.isPackaged) && process.env.MOLVIEW_AI_ONLINE_URL) || online.BASE_URL;
  // Electron'un ağ katmanı: sistem vekil sunucu ayarlarına uyar (kurumsal ağlar)
  const netFetch = (url, opts) => (net && net.fetch ? net.fetch(url, opts) : fetch(url, opts));
  const onlineOn = () => getSettings().aiBackend === 'internet' && !!onlineKey();
  const onlineChats = new Map(); // id → AbortController
  const toolWaiters = new Map(); // callId → resolve (arayüzde çalışan araçların sonucu)

  async function chatOnline({ id, text, mode }, past) {
    const ac = new AbortController();
    onlineChats.set(id, ac);
    const waitUI = (name, input, callId) => new Promise((resolve) => {
      const onAbort = () => { toolWaiters.delete(callId); resolve({ hata: 'Durduruldu' }); };
      ac.signal.addEventListener('abort', onAbort, { once: true });
      toolWaiters.set(callId, (r) => { ac.signal.removeEventListener('abort', onAbort); resolve(r); });
      emit({ type: 'tool-call', id, callId, name, params: input });
    });
    try {
      const r = await online.runChat({
        fetch: netFetch,
        baseURL: onlineURL(),
        apiKey: onlineKey(),
        system: SYSTEM_ONLINE,
        tools: ONLINE_TOOLS,
        past,
        text,
        mode,
        signal: ac.signal,
        log: (t) => log.info(`[asistan] internetli kip: ${t}`),
        onText: (t) => emit({ type: 'chunk', id, text: t }),
        onThought: (t) => emit({ type: 'thought', id, text: t }),
        onTool: (name, input, callId) => emit({ type: 'tool', id, callId, name, params: input }),
        runTool: (name, input, callId) => (MAIN_TOOLS.has(name) ? runMainTool({ id, callId, name, params: input }) : waitUI(name, input, callId)),
      });
      log.info(`[asistan] internetli yanıt: ${r.model || '?'}${r.tps ? `, ${r.tps} belirteç/sn` : ''}`);
      emit({ type: 'done', id, text: r.text, stopReason: r.stopReason, tps: r.tps, backend: 'internet' });
    } catch (e) {
      if (ac.signal.aborted) emit({ type: 'done', id, text: '', stopReason: 'abort' });
      else {
        const msg = online.friendlyError(e);
        log.warn(`[asistan] internetli kip: ${(e && (e.status || e.code)) || ''} ${msg}`);
        emit({ type: 'error', id, message: msg });
      }
    } finally {
      onlineChats.delete(id);
    }
  }

  // Adayların ilk yanıt süresi ölçülür (en çok 15 dakikada bir, arka planda): en hızlı model öne alınır
  let lastProbe = 0;
  function probeOnline(force = false) {
    if (!onlineOn() || (process.env.MOLVIEW_TEST && !process.env.MOLVIEW_AI_PROBE)) return;
    // Hazır anahtarı herkes paylaşır: ölçüm daha seyrek
    if (!force && Date.now() - lastProbe < (keySource() === 'default' ? 60 : 15) * 60 * 1000) return;
    lastProbe = Date.now();
    const modes = getSettings().aiMode === 'derin' ? ['hizli', 'derin'] : ['hizli'];
    (async () => {
      for (const mode of modes) {
        try {
          const order = await online.probe({ fetch: netFetch, baseURL: onlineURL(), apiKey: onlineKey(), mode });
          log.info(`[asistan] internetli kip hız sırası (${mode}): ${order.join(', ')}`);
        } catch (e) { log.warn(`[asistan] internetli kip hız ölçümü: ${online.friendlyError(e)}`); }
      }
    })();
  }

  ipcMain.handle('ai:key-status', () => keyInfo());
  ipcMain.handle('ai:key-set', async (_e, key) => {
    const k = String(key || '').trim();
    // Kaydetmeden önce ücretsiz bir istekle denetle; internet yoksa yine de kaydedilir
    let verified = false;
    let warning = '';
    if (!k) return { error: 'Anahtar boş.' };
    try {
      if (!(await online.verifyKey({ fetch: netFetch, baseURL: onlineURL(), apiKey: k }))) return { error: 'Erişim anahtarı geçersiz.' };
      verified = true;
    } catch (e) {
      warning = online.friendlyError(e);
    }
    try { keys.set(k); } catch (e) { return { error: e.message }; }
    log.info(`[asistan] internetli kip anahtarı kaydedildi${verified ? ' (doğrulandı)' : ''}`);
    probeOnline(true);
    return { ok: true, verified, warning };
  });
  ipcMain.handle('ai:key-clear', () => { keys.clear(); log.info(`[asistan] internetli kip anahtarı silindi${BUILTIN_KEY ? '; hazır anahtar kullanılıyor' : ''}`); return true; });
  // Anahtar alma sayfası (adres arayüzde gösterilmez)
  ipcMain.handle('ai:key-page', () => { if (shell) shell.openExternal('https://build.nvidia.com/settings/api-keys'); return true; });

  /* ---------- IPC ---------- */
  const downloads = new Map(); // id → { ac: AbortController, promise } (arka plandaki indirme)

  ipcMain.handle('ai:info', () => {
    const e = entries();
    const s = getSettings();
    const t = chosenTier();
    return {
      tiers: e.tiers.map((x) => ({ id: x.id, params: x.params, size: x.size, installed: installed(x), fits: catalog.fits(x.id, hw), downloading: downloads.has(x.id) })),
      embed: { id: e.embed.id, size: e.embed.size, installed: installed(e.embed), downloading: downloads.has(e.embed.id) },
      recommended: catalog.recommend(hw),
      hw,
      state, message: stateMsg,
      active: t ? t.id : null,
      settings: { aiTier: s.aiTier, aiGpu: s.aiGpu, aiMode: s.aiMode, aiBackend: s.aiBackend || 'yerel' },
      online: { on: onlineOn(), ...keyInfo() },
      modelsDir: modelsDir(),
      moving,
      fake,
    };
  });

  ipcMain.handle('ai:probe', async () => {
    if (hw.probed) return hw;
    try {
      const r = await request('probe', { type: 'probe' }, 60000);
      hw = { ...hw, totalRam: r.totalRam || hw.totalRam, cpus: r.cpus || hw.cpus, gpu: r.gpu || false, vram: r.vram || 0, gpuName: r.gpuName || '', probed: true };
    } catch (e) {
      hw.probed = true;
      log.warn(`Asistan donanım yoklaması: ${e.message}`);
    }
    if (state === 'off' && proc && !loadedKey) { const p = proc; proc = null; stopProc(p); }
    return hw;
  });

  // Asıl adresin yönlendirdiği indirme adresi (tek HEAD isteği; net.fetch son adresi vermez)
  const resolveUrl = (u) => new Promise((resolve) => {
    let settled = false;
    let req = null;
    const finish = (v) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { if (req) req.abort(); } catch { /* yoksay */ }
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), 15000);
    try {
      req = net.request({ url: u, method: 'HEAD', redirect: 'manual' });
      req.on('redirect', (_status, _method, to) => finish(to || null));
      req.on('response', (res) => { res.on('data', () => {}); res.on('error', () => {}); finish(null); });
      req.on('error', () => finish(null));
      req.end();
    } catch { finish(null); }
  });

  // Yer denetimi: kalan indirme + 200 MB pay. Yetmiyorsa sürücü ve miktarlar açıkça yazılır.
  const gbTxt = (n) => (n / 1024 ** 3).toFixed(1).replace('.', ',');
  function checkSpace(e) {
    const dir = modelsDir();
    fs.mkdirSync(dir, { recursive: true });
    let have = 0;
    try { have = fs.statSync(`${destOf(e)}.part`).size; } catch { /* yok */ }
    const need = Math.max(0, e.size - have) + 200 * 1024 * 1024;
    const free = freeBytes(dir);
    if (free != null && free < need) {
      const drive = path.parse(path.resolve(dir)).root.replace(/[\\/]$/, '') || dir;
      throw new Error(`${drive} sürücüsünde yeterli alan yok: model için ${gbTxt(need)} GB gerekiyor, ${gbTxt(free)} GB boş. Yer açın ya da Mol ayarlarından model klasörünü başka bir sürücüye alın.`);
    }
  }

  // İndirme arka planda yürür (dakikalar–saatler sürebilir): çağrı hemen döner, ilerleme ve sonuç
  // 'ai:progress' olaylarıyla gelir ({phase:'end', ok|cancelled|error}). Uzun süre açık kalan bir IPC
  // çağrısı, bağlantı takılıp nesneler çöp toplanınca "reply was never sent" hatasıyla bitiyordu.
  // onProgress/onEnd: kurulumdaki indirme penceresi ve bekleyen indirmeler için ek dinleyiciler.
  function startDownload(id, { onProgress, onEnd } = {}) {
    const e = entryById(id);
    if (!e) throw new Error('Bilinmeyen model');
    if (downloads.has(id)) return { busy: true };
    if (installed(e)) return { ok: true, already: true };
    checkSpace(e);
    const ac = new AbortController();
    const job = { ac, promise: null };
    downloads.set(id, job);
    const end = (r) => { send('ai:progress', { id, phase: 'end', ...r }); if (onEnd) onEnd(r); };
    job.promise = (async () => {
      try {
        await downloadParallel(e.url, destOf(e), {
          size: e.size, sha256: e.sha256, signal: ac.signal,
          fetch: (u, o) => net.fetch(u, o),
          resolveUrl,
          onProgress: (p) => { send('ai:progress', { id, ...p }); if (onProgress) onProgress(p); },
        });
        end({ ok: true });
      } catch (err) {
        if (err.name === 'AbortError') end({ cancelled: true });
        else {
          log.warn(`[asistan] indirme başarısız (${id}): ${err.message}`);
          end({ error: String(err.message || err), fatal: !!err.fatal });
        }
      } finally {
        downloads.delete(id);
      }
    })();
    return { started: true };
  }

  ipcMain.handle('ai:download', (_e, id) => startDownload(id));

  // Eski klasörlerdeki (ör. C:\…\models) tam modelleri model klasörüne taşır: kopyala → doğrula →
  // adlandır → eskisini sil. Taşınana dek eski dosya kullanılır; yarım indirmeler silinir.
  let migrating = null;
  let moving = false;
  function migrateModels() {
    if (migrating) return migrating;
    migrating = (async () => {
      const dest = modelsDir();
      const alts = altDirs();
      let moved = false;
      for (const e of entries().all) {
        const target = destOf(e);
        const srcs = new Set(alts.map((d) => path.join(d, e.file)).filter((f) => complete(f, e)));
        if (!complete(target, e)) { const f = findElsewhere(e); if (f) srcs.add(f); }
        for (const src of srcs) {
          if (downloads.has(e.id) || path.resolve(src) === path.resolve(target)) continue;
          if (!moved) { moved = true; moving = true; emit({ type: 'models-dir', moving: true }); }
          try {
            if (!complete(target, e)) {
              await fsp.mkdir(dest, { recursive: true });
              const free = freeBytes(dest);
              if (free != null && free < e.size + 200 * 1024 * 1024) { log.warn(`[asistan] ${dest} içinde taşıma için yer yok`); continue; }
              let renamed = false;
              try { await fsp.rename(src, target); renamed = complete(target, e); } catch { /* başka sürücü: kopyala */ }
              if (!renamed) {
                const tmp = `${target}.tasiniyor`;
                await fsp.copyFile(src, tmp);
                if (!complete(tmp, e)) { await fsp.rm(tmp, { force: true }); continue; }
                await fsp.rename(tmp, target);
              }
              log.info(`[asistan] model taşındı: ${src} → ${target}`);
            }
            if (path.resolve(src) !== path.resolve(target)) await fsp.rm(src, { force: true });
          } catch (err) {
            log.warn(`[asistan] model taşınamadı (${src}): ${err.message}`);
          }
        }
      }
      // Eski yerlerdeki yarım indirmeler (yalnızca bizim model dosyalarımız; İndirilenler'deki başka dosyalara dokunulmaz)
      const ours = new Set(entries().all.flatMap((e) => [`${e.file}.part`, `${e.file}.part.json`, `${e.file}.tasiniyor`]));
      for (const d of alts) {
        try {
          for (const f of fs.readdirSync(d)) if (ours.has(f)) fs.rmSync(path.join(d, f), { force: true });
        } catch { /* klasör yok */ }
      }
    })().catch((err) => log.warn(`[asistan] model taşıma: ${err.message}`)).finally(() => {
      migrating = null;
      if (moving) { moving = false; emit({ type: 'models-dir', moving: false }); }
    });
    return migrating;
  }

  // Model klasörünü seç (ya da varsayılana dön); eski klasördeki modeller arka planda taşınır
  ipcMain.handle('ai:models-dir', async (_e, opts = {}) => {
    if (downloads.size) throw new Error('İndirme sürerken model klasörü değiştirilemez; önce indirmeyi durdurun.');
    let dir = '';
    if (!opts.reset) {
      const r = await dialog.showOpenDialog(getWin(), { title: 'Model klasörünü seçin', defaultPath: modelsDir(), properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths[0]) return null;
      dir = r.filePaths[0];
      if (!writableDir(dir)) throw new Error('Bu klasöre yazılamıyor; başka bir klasör seçin.');
      // Kurulum klasörü her güncellemede silinip yeniden yazılır: modeller oraya konamaz
      const safety = require('../data-safety');
      if (safety.isInside(dir, safety.currentInstallDir(app))) throw new Error('Bu klasör MolView’in kurulu olduğu klasörün içinde ve her güncellemede silinir; başka bir klasör seçin.');
    }
    const before = path.resolve(modelsDir());
    await setSettings({ aiModelsDir: dir });
    modelsDirCache = null;
    if (before.toLowerCase() !== path.resolve(modelsDir()).toLowerCase()) {
      oldDirs.add(before);
      kill(); // motor eski dosyayı açık tutmasın (Windows'ta açık dosya silinemez)
      migrateModels();
    }
    return { dir: modelsDir() };
  });

  // Kurulumda indirilecekler: eksikse Belge araması; hiç sohbet modeli yoksa Çok hızlı model.
  // Herhangi bir model (Hafif, Dengeli…) zaten varsa yeniden model indirilmez.
  const isTier = (id) => catalog.TIER_ORDER.includes(id);
  const anyTierInstalled = () => entries().tiers.some(installed);
  function setupNeeded() {
    return pending.SETUP_IDS.filter((id) => {
      const e = entryById(id);
      if (!e || installed(e)) return false;
      return !(isTier(id) && anyTierInstalled());
    });
  }

  // Kurulumda seçilip inmemiş modeller: açılışta arka planda kaldığı yerden sürer
  function resumePending() {
    migrateModels();
    const userData = app.getPath('userData');
    for (const id of pending.read(userData)) {
      const e = entryById(id);
      if (!e || installed(e) || (isTier(id) && anyTierInstalled())) { pending.remove(userData, id); continue; }
      try {
        const r = startDownload(id, {
          onEnd: (x) => { if (x.ok || x.fatal) pending.remove(userData, id); },
        });
        if (r.started) log.info(`[asistan] bekleyen indirme sürüyor: ${id}`);
      } catch (err) {
        log.warn(`[asistan] bekleyen indirme başlatılamadı (${id}): ${err.message}`);
      }
    }
  }

  ipcMain.handle('ai:cancel', (_e, id) => { const j = downloads.get(id); if (j) j.ac.abort(); return true; });

  ipcMain.handle('ai:import', async () => {
    const w = getWin();
    const r = await dialog.showOpenDialog(w, {
      title: 'Model dosyasını içe aktar',
      properties: ['openFile'],
      filters: [{ name: 'Model dosyası', extensions: ['gguf'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const res = await importFile(r.filePaths[0], modelsDir(), {
      match: (hex) => entries().all.find((x) => x.sha256 === hex) || null,
      onProgress: (p) => send('ai:progress', { id: 'import', ...p }),
    });
    return { id: res.entry.id };
  });

  ipcMain.handle('ai:delete', async (_e, id) => {
    const e = entryById(id);
    if (!e) throw new Error('Bilinmeyen model');
    const t = chosenTier();
    if (t && t.id === id) kill();
    await fsp.rm(fileOf(e), { force: true });
    await fsp.rm(destOf(e), { force: true });
    await fsp.rm(`${destOf(e)}.part`, { force: true });
    await fsp.rm(`${destOf(e)}.part.json`, { force: true });
    return true;
  });

  let panelOpen = false;
  const scheduleIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!activeChats.size && !panelOpen) kill(); }, Number(process.env.MOLVIEW_AI_IDLE_MS) || IDLE_MS);
  };
  ipcMain.handle('ai:warm', async () => {
    panelOpen = true;
    if (onlineOn()) { probeOnline(); return { ok: true, online: true }; }
    try { await ensureLoaded(); return { ok: true }; } catch (e) { return { error: e.message }; }
  });

  ipcMain.handle('ai:idle', () => {
    panelOpen = false;
    scheduleIdle();
    return true;
  });

  // Açılışta arka planda ısınma: Mol penceresi açıldığında model hazırdır. Bellek yetmiyorsa yapılmaz;
  // kullanılmazsa IDLE_MS sonra bellekten çıkar.
  function warmInBackground() {
    if (fake && !process.env.MOLVIEW_AI_WARM) return;
    if (process.env.MOLVIEW_TEST && !process.env.MOLVIEW_AI_WARM) return;
    if (onlineOn()) { probeOnline(); return; } // internetli kipte yerel model belleğe alınmaz; modellerin hızı ölçülür
    const t = chosenTier();
    if (!t || procReady) return;
    const GB = 1024 ** 3;
    if (os.totalmem() < 7.5 * GB || os.freemem() < t.size + 1.5 * GB) {
      log.info('[asistan] açılışta ısınma atlandı: boş bellek az');
      return;
    }
    log.info(`[asistan] açılışta arka planda ısınıyor: ${t.id}`);
    // Model taşınıyorsa önce bitsin (açık dosya Windows'ta silinemez)
    Promise.resolve(migrating).then(() => ensureLoaded()).then(() => { if (!panelOpen) scheduleIdle(); }).catch((e) => log.warn(`[asistan] ısınma: ${e.message}`));
  }

  ipcMain.handle('ai:unload', () => { kill(); return true; });

  // conv + past: sohbet kimliği ve önceki turlar ({role,text}); motor kendi geçmişi farklıysa (eski sohbet
  // açıldı, yanıt yeniden üretildi, motor boşta kapanıp yeniden açıldı) bunlarla eşitler
  ipcMain.handle('ai:chat', async (_e, { id, text, context, mode, conv, past, maxTokens }) => {
    const pastList = Array.isArray(past) ? past.slice(-60).map((x) => ({ role: x && x.role === 'bot' ? 'bot' : 'user', text: String((x && x.text) || '').slice(0, 8000) })) : null;
    if (onlineOn()) {
      const s = getSettings();
      chatOnline({ id, text: userMessage(String(text || '').slice(0, 20000), context), mode: mode || s.aiMode || 'hizli' }, pastList || []);
      return { ok: true, online: true };
    }
    await ensureLoaded();
    activeChats.add(id);
    const s = getSettings();
    const m = mode || s.aiMode || 'hizli';
    proc.postMessage({
      type: 'chat', id,
      text: userMessage(String(text || '').slice(0, 20000), context),
      system: SYSTEM,
      tools: toolsFor((chosenTier() || {}).ctx),
      mode: m,
      maxTokens: Number(maxTokens) > 0 ? Math.min(4000, Math.max(256, Math.round(Number(maxTokens)))) : (m === 'derin' ? 3000 : 1200),
      conv: typeof conv === 'string' ? conv : '',
      past: pastList,
    });
    return { ok: true };
  });

  /* ---------- Sohbet geçmişi (userData/mol-sohbetler) ---------- */
  const ud = () => app.getPath('userData');
  ipcMain.handle('ai:history-list', (_e, query) => history.list(ud(), query));
  ipcMain.handle('ai:history-get', (_e, id) => history.get(ud(), id));
  ipcMain.handle('ai:history-save', (_e, conv) => history.save(ud(), conv));
  ipcMain.handle('ai:history-delete', (_e, id) => history.remove(ud(), id));
  ipcMain.handle('ai:history-clear', () => history.clear(ud()));
  ipcMain.handle('ai:history-export', async (_e, id) => {
    const c = history.get(ud(), id);
    if (!c) throw new Error('Sohbet bulunamadı');
    const safe = c.title.replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 60) || 'Mol sohbeti';
    const r = await dialog.showSaveDialog(getWin(), {
      title: 'Sohbeti dışa aktar',
      defaultPath: path.join(app.getPath('documents'), `${safe}.md`),
      filters: [{ name: 'Metin (Markdown)', extensions: ['md'] }, { name: 'Düz metin', extensions: ['txt'] }],
    });
    if (r.canceled || !r.filePath) return null;
    await fsp.writeFile(r.filePath, history.toMarkdown(c), 'utf8');
    return { path: r.filePath };
  });

  ipcMain.handle('ai:abort', (_e, id) => {
    const ac = onlineChats.get(id);
    if (ac) ac.abort();
    else if (proc) proc.postMessage({ type: 'abort', id });
    return true;
  });
  ipcMain.handle('ai:reset', () => { if (proc) proc.postMessage({ type: 'reset' }); return true; });
  ipcMain.handle('ai:tool-result', (_e, { callId, result }) => {
    const w = toolWaiters.get(callId);
    if (w) { toolWaiters.delete(callId); w(result === undefined ? null : result); return true; }
    if (proc) proc.postMessage({ type: 'tool-result', callId, result: result === undefined ? null : result });
    return true;
  });

  ipcMain.handle('ai:index', async () => {
    const idx = await getIndex();
    await idx.save();
    embedInBackground();
    return idx.stats();
  });

  ipcMain.handle('ai:search', async (_e, { query, limit }) => {
    const idx = await getIndex();
    const r = await idx.search(String(query || ''), { limit: Math.min(20, Number(limit) || 8) });
    idx.save().catch(() => {});
    return r;
  });

  app.on('before-quit', () => { for (const ac of onlineChats.values()) ac.abort(); for (const j of downloads.values()) j.ac.abort(); if (proc) { stopProc(proc); proc = null; } });

  return {
    startDownload, resumePending, setupNeeded, warmInBackground, migrateModels, checkSpace, entryById, installed, modelsDir,
    cancel: (id) => { const j = downloads.get(id); if (j) j.ac.abort(); },
    // Güncelleme kurulmadan önce: motor süreci kapanana dek (en çok 4 sn) bekler, indirmeler durur
    shutdown: () => new Promise((resolve) => {
      for (const ac of onlineChats.values()) ac.abort();
      for (const j of downloads.values()) j.ac.abort();
      const p = proc;
      if (!p) { resolve(); return; }
      const t = setTimeout(resolve, 4000);
      try { p.once('exit', () => { clearTimeout(t); resolve(); }); } catch { /* yoksay */ }
      kill();
    }),
    waitAll: () => Promise.all([...downloads.values()].map((j) => j.promise)),
  };
}

module.exports = { register };
