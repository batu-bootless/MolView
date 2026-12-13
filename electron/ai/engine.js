/*
 * Yerel yapay zekâ motoru — ayrı bir yardımcı süreçte (Electron utilityProcess) çalışır; model belleği
 * yetmezse ya da çökerse uygulama etkilenmez. Ana süreçle ileti alışverişi (process.parentPort):
 *
 *  ← init {modelPath, embedPath, gpu:'auto'|false, contextSize, threads, system, tools}
 *  ← chat {id, text, system, tools:[{name,description,params}], mode:'hizli'|'derin', maxTokens}
 *  ← tool-result {callId, result}      ← abort {id}      ← reset      ← embed {id, texts}      ← probe
 *  → status {state:'loading'|'ready'|'error', gpu, message}  → preloaded {ms, tokens}
 *  → chunk {id,text}  → thought {id,text}  → tool-call {id,callId,name,params}
 *  → done {id,text,stopReason}  → error {id,message}  → embed-result {id,vectors}  → probe-result {...}
 */
'use strict';

// Electron yardımcı süreci (process.parentPort) ya da ayrı Node süreci (child_process.fork → process.send)
const port = process.parentPort || {
  postMessage: (m) => { if (process.connected) process.send(m); },
  on: (ev, fn) => process.on(ev, (m) => fn({ data: m })),
};
if (!process.parentPort) process.on('disconnect', () => process.exit(0)); // ana süreç kapandı
// Windows arka plandaki pencere-siz süreçleri yavaş çekirdeklere itebilir: önceliği bir kademe yükselt
try { const os = require('node:os'); os.setPriority(0, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* izin yoksa normal */ }
const send = (m) => { try { port.postMessage(m); } catch { /* ana süreç kapandı */ } };
const fs = require('node:fs');
const path = require('node:path');

let lib = null; // node-llama-cpp (ESM; dinamik import)
let llama = null;
let model = null;
let context = null;
let sequence = null;
let session = null;
let systemText = '';
let embedModel = null;
let embedCtx = null;
let cfg = {};
const running = new Map(); // chat id → AbortController
const pendingTools = new Map(); // callId → resolve
let callSeq = 0;
let queue = Promise.resolve(); // sohbetler sırayla
let convId = ''; // motorun geçmişindeki sohbet
let convTurns = 0; // bu sohbette tamamlanan tur sayısı
let embedQueue = Promise.resolve();

// Örnekleme: Qwen önerileri + döngüye girmeyi önleyen tekrar cezası
const SAMPLING = {
  temperature: 0.7,
  topP: 0.8,
  topK: 20,
  repeatPenalty: { lastTokens: 128, penalty: 1.1, frequencyPenalty: 0.2, presencePenalty: 0.6 },
};
// Hızlı kipte düşünme yok (yanıt hemen başlar); derin kipte sınırlı düşünme
const THOUGHT_BUDGET = { hizli: 0, derin: 1024 };

async function loadLib() {
  if (!lib) lib = await import('node-llama-cpp');
  return lib;
}

let llamaP = null;
function getLlamaOnce() {
  if (!llamaP) {
    llamaP = (async () => {
      const { getLlama, LlamaLogLevel } = await loadLib();
      const base = { build: 'never', progressLogs: false, logLevel: LlamaLogLevel.error };
      if (cfg.threads) base.maxThreads = cfg.threads;
      // Otomatik kipte önceki açılışın kararı kullanılır (ekran kartı denemeleri her açılışta tekrarlanmaz)
      const known = cfg.gpu === false ? undefined : readGpuChoice();
      if (known !== undefined) {
        try { llama = await getLlama({ ...base, gpu: known }); return llama; } catch { /* yeniden karar ver */ }
      }
      try {
        llama = await getLlama({ ...base, gpu: cfg.gpu === false ? false : 'auto' });
      } catch (e) {
        if (cfg.gpu === false) throw e;
        llama = await getLlama({ ...base, gpu: false }); // ekran kartı sürücüsü sorunluysa işlemciye düş
      }
      // Tümleşik (paylaşımlı bellekli) ya da çok az bellekli ekran kartı işlemciden yavaştır: işlemciye geç
      if (llama.gpu === 'vulkan' && await weakGpu(llama)) {
        const old = llama;
        llama = await getLlama({ ...base, gpu: false });
        try { await old.dispose(); } catch { /* yoksay */ }
      }
      if (cfg.gpu !== false && !llama.gpu) writeGpuChoice(false); // ekran kartı yoksa karar kesin
      return llama;
    })();
    llamaP.catch(() => { llamaP = null; });
  }
  return llamaP;
}

const GPU_FILE = () => (cfg.cacheDir ? require('node:path').join(cfg.cacheDir, 'ekran-karti.json') : null);
function readGpuChoice() {
  try {
    const j = JSON.parse(require('node:fs').readFileSync(GPU_FILE(), 'utf8'));
    if (j.v !== libVersion()) return undefined;
    return j.gpu === false || ['vulkan', 'cuda', 'metal'].includes(j.gpu) ? j.gpu : undefined;
  } catch {
    return undefined;
  }
}
function writeGpuChoice(gpu) {
  try {
    const fs = require('node:fs');
    fs.mkdirSync(cfg.cacheDir, { recursive: true });
    fs.writeFileSync(GPU_FILE(), JSON.stringify({ v: libVersion(), gpu }));
  } catch { /* yoksay */ }
}

async function weakGpu(l) {
  try {
    const v = await l.getVramState();
    const total = Number(v.total) || 0;
    const unified = Number(v.unifiedSize) || 0;
    return total < 3 * 1024 ** 3 || unified >= total * 0.5;
  } catch {
    return true;
  }
}

function newSession() {
  const { LlamaChatSession, QwenChatWrapper } = lib;
  if (session) { try { session.dispose({ disposeSequence: false }); } catch { /* yoksay */ } }
  if (!sequence) sequence = context.getSequence();
  session = new LlamaChatSession({
    contextSequence: sequence,
    systemPrompt: systemText,
    chatWrapper: new QwenChatWrapper({ variation: '3.5', thoughts: 'auto', keepOnlyLastThought: true }),
  });
}

// Kısa hız ölçümü: 16 belirteç üretim hızı (belirteç/sn)
async function speedOf(l, modelPath) {
  const m = await l.loadModel({ modelPath });
  let ctx = null;
  try {
    ctx = await m.createContext({ contextSize: 512, sequences: 1 });
    const seq = ctx.getSequence();
    const toks = m.tokenize('Kimya, maddenin yapısını, özelliklerini ve dönüşümlerini inceleyen bilim dalıdır. Bir molekülün kütlesi');
    let n = 0;
    let t0 = 0;
    for await (const tok of seq.evaluate(toks, { temperature: 0 })) { // eslint-disable-line no-unused-vars
      if (n === 0) t0 = Date.now();
      if (++n > 16) break;
    }
    return 16 / Math.max(0.001, (Date.now() - t0) / 1000);
  } finally {
    try { if (ctx) await ctx.dispose(); } catch { /* yoksay */ }
    try { await m.dispose(); } catch { /* yoksay */ }
  }
}

// Otomatik kipte ekran kartı bulunduysa ve daha önce karar verilmediyse: ekran kartı ile işlemciyi ölç,
// hızlı olanı seç ve hatırla (tümleşik ya da zayıf kartlar çoğu zaman işlemciden yavaştır).
async function chooseBackend(modelPath) {
  if (cfg.gpu === false || !llama || !llama.gpu || readGpuChoice() !== undefined) return;
  const { getLlama, LlamaLogLevel } = await loadLib();
  const base = { build: 'never', progressLogs: false, logLevel: LlamaLogLevel.error };
  if (cfg.threads) base.maxThreads = cfg.threads;
  let gpuTps = 0;
  let cpuTps = 0;
  let cpu = null;
  try { gpuTps = await speedOf(llama, modelPath); } catch { gpuTps = 0; }
  try { cpu = await getLlama({ ...base, gpu: false }); cpuTps = await speedOf(cpu, modelPath); } catch { cpuTps = 0; }
  const useCpu = cpu && cpuTps > 0 && cpuTps >= gpuTps * 0.9;
  send({ type: 'backend', gpu: llama.gpu, gpuTps: Math.round(gpuTps * 10) / 10, cpuTps: Math.round(cpuTps * 10) / 10, chosen: useCpu ? false : llama.gpu });
  if (useCpu) {
    const old = llama;
    llama = cpu;
    try { await old.dispose(); } catch { /* yoksay */ }
  } else if (cpu) {
    try { await cpu.dispose(); } catch { /* yoksay */ }
  }
  writeGpuChoice(llama.gpu || false);
}

/*
 * Çökme koruması: yükleme ve ilk işleme (ekran kartı ölçümü, model yükleme, yönerge işleme) süresince
 * diskte bir bayrak durur. Süreç bu sırada çökerse (sürücü hatası, ekran kartı belleği) bayrak kalır;
 * sonraki başlatmada güvenli kipe geçilir: işlemci kullanılır, kayıtlı işlenmiş durum silinir ve karar
 * hatırlanır. Böylece bir çökme her açılışta yinelenmez.
 */
const CRASH_FLAG = () => (cfg.cacheDir ? path.join(cfg.cacheDir, 'baslatma.bayrak') : null);
function setCrashFlag(on) {
  const f = CRASH_FLAG();
  if (!f) return;
  try {
    if (on) { fs.mkdirSync(cfg.cacheDir, { recursive: true }); fs.writeFileSync(f, String(Date.now())); } else fs.rmSync(f, { force: true });
  } catch { /* yoksay */ }
}
function crashedBefore() {
  const f = CRASH_FLAG();
  try { return !!f && fs.existsSync(f); } catch { return false; }
}

async function cpuLlama() {
  const { getLlama, LlamaLogLevel } = await loadLib();
  const base = { build: 'never', progressLogs: false, logLevel: LlamaLogLevel.error, gpu: false };
  if (cfg.threads) base.maxThreads = cfg.threads;
  return getLlama(base);
}

async function loadOn(l, m) {
  const md = await l.loadModel({ modelPath: m.modelPath, defaultContextFlashAttention: 'auto' });
  try {
    const ctx = await md.createContext({ contextSize: { max: m.contextSize || 8192 }, sequences: 1 });
    return { md, ctx };
  } catch (e) {
    try { await md.dispose(); } catch { /* yoksay */ }
    throw e;
  }
}

async function init(m) {
  cfg = m;
  send({ type: 'status', state: 'loading' });
  if (crashedBefore()) {
    // Önceki başlatma çöktü: işlemciyle güvenli başlat
    send({ type: 'safe-mode' });
    writeGpuChoice(false);
    if (cfg.modelPath) pruneStates(null);
    if (llama && llama.gpu) { const old = llama; llama = null; llamaP = null; try { await old.dispose(); } catch { /* yoksay */ } }
    cfg = { ...cfg, gpu: false };
  }
  setCrashFlag(true);
  try {
    await getLlamaOnce();
    await chooseBackend(m.modelPath);
    if (model) { await model.dispose(); model = null; context = null; sequence = null; session = null; }
    let r;
    try {
      r = await loadOn(llama, m);
    } catch (e) {
      if (!llama.gpu) throw e;
      // Ekran kartında yüklenemedi (bellek, sürücü): işlemciyle yeniden dene ve kararı hatırla
      send({ type: 'gpu-fallback', gpu: llama.gpu, message: String((e && e.message) || e) });
      const old = llama;
      llama = await cpuLlama();
      llamaP = Promise.resolve(llama);
      try { await old.dispose(); } catch { /* yoksay */ }
      writeGpuChoice(false);
      r = await loadOn(llama, m);
    }
    model = r.md;
    context = r.ctx;
    systemText = m.system || '';
    newSession();
    send({ type: 'status', state: 'ready', gpu: llama.gpu || false, contextSize: context.contextSize });
  } catch (e) {
    setCrashFlag(false);
    send({ type: 'status', state: 'error', message: String((e && e.message) || e) });
  }
}

/*
 * Yönerge ve araç tanımlarını önceden işle: ilk soruda binlerce belirteç beklenmez.
 * İşlenmiş durum diske kaydedilir (cfg.cacheDir); sonraki açılışlarda saniyenin altında geri yüklenir.
 * Anahtar: kitaplık sürümü + model dosyası (yol, boyut, tarih) + yönerge + araçlar + bağlam + arka uç.
 */
const crypto = require('node:crypto');

function libVersion() {
  try { return require('node-llama-cpp/package.json').version; } catch { return '?'; }
}

function stateFile() {
  if (!cfg.cacheDir || !cfg.modelPath) return null;
  try {
    const st = fs.statSync(cfg.modelPath);
    const key = crypto.createHash('sha256').update(JSON.stringify([
      2, libVersion(), path.resolve(cfg.modelPath), st.size, Math.round(st.mtimeMs), systemText, cfg.tools || [],
      context ? context.contextSize : 0, (llama && llama.gpu) || false,
    ])).digest('hex').slice(0, 24);
    return path.join(cfg.cacheDir, `${path.basename(cfg.modelPath, '.gguf')}-${key}.durum`);
  } catch {
    return null;
  }
}

// Aynı modelin eski durum dosyaları (yönerge/araç değişti) silinir
function pruneStates(keep) {
  try {
    const prefix = `${path.basename(cfg.modelPath, '.gguf')}-`;
    for (const f of fs.readdirSync(cfg.cacheDir)) {
      if (f.startsWith(prefix) && path.join(cfg.cacheDir, f) !== keep) fs.rmSync(path.join(cfg.cacheDir, f), { force: true });
    }
  } catch { /* yoksay */ }
}

async function preload() {
  if (!session || !cfg.tools) return;
  const t = Date.now();
  const file = stateFile();
  const flag = cfg.cacheDir ? path.join(cfg.cacheDir, 'yukleniyor.bayrak') : null;
  let fromCache = false;
  // Önceki yükleme süreci çökerttiyse (bayrak kaldıysa) önbellek kullanılmaz
  if (flag && fs.existsSync(flag)) {
    try { fs.rmSync(flag, { force: true }); if (file) fs.rmSync(file, { force: true }); } catch { /* yoksay */ }
  } else if (file && fs.existsSync(file)) {
    try {
      fs.writeFileSync(flag, '');
      await sequence.loadStateFromFile(file, { acceptRisk: true });
      if (sequence.needsCheckpoints) await sequence.takeCheckpoint();
      fromCache = sequence.nextTokenIndex > 0;
    } catch {
      try { fs.rmSync(file, { force: true }); } catch { /* yoksay */ }
      try { await sequence.clearHistory(); } catch { /* yoksay */ }
    } finally {
      try { fs.rmSync(flag, { force: true }); } catch { /* yoksay */ }
    }
  }
  // Önbellekten gelen durum hazır: yeniden önceden işleme yapılmaz (son belirteci silip baştan işlerdi)
  if (!fromCache) {
    try {
      await session.preloadPrompt('', { functions: makeFunctions('preload', cfg.tools) });
    } catch { /* yoksay: ilk soruda işlenir */ }
  }
  if (file && !fromCache && sequence && sequence.nextTokenIndex > 0) {
    try {
      fs.mkdirSync(cfg.cacheDir, { recursive: true });
      const tmp = `${file}.yaziliyor`;
      await sequence.saveStateToFile(tmp);
      fs.renameSync(tmp, file);
      pruneStates(file);
    } catch { /* önbelleksiz sürer */ }
  }
  send({ type: 'preloaded', ms: Date.now() - t, tokens: sequence ? sequence.nextTokenIndex : 0, fromCache });
}

async function ensureSystem(text) {
  if (text == null || text === systemText) return;
  systemText = text;
  const hist = session.getChatHistory();
  if (hist.length && hist[0].type === 'system') hist[0] = { type: 'system', text };
  else hist.unshift({ type: 'system', text });
  session.setChatHistory(hist);
}

function makeFunctions(id, tools, onCall) {
  const { defineChatSessionFunction } = lib;
  const fns = {};
  for (const t of tools || []) {
    fns[t.name] = defineChatSessionFunction({
      description: t.description,
      params: t.params && Object.keys(t.params.properties || {}).length ? t.params : undefined,
      handler: (params) => new Promise((resolve) => {
        if (onCall) onCall();
        const callId = `c${++callSeq}`;
        pendingTools.set(callId, resolve);
        send({ type: 'tool-call', id, callId, name: t.name, params: params || {} });
      }),
    });
  }
  return fns;
}

// Arayüzdeki sohbetle eşitle: başka sohbet açıldıysa ya da tur sayısı tutmuyorsa (yeniden üretme,
// düzenleme, motor yeniden başladı) geçmiş arayüzden kurulur. Ortak baş kısım önbellekten kullanılır.
function syncHistory(m) {
  if (!Array.isArray(m.past)) return;
  const pairs = [];
  for (let i = 0; i + 1 < m.past.length; i++) {
    if (m.past[i].role === 'user' && m.past[i + 1].role === 'bot') { pairs.push([m.past[i].text, m.past[i + 1].text]); i++; }
  }
  if (m.conv === convId && pairs.length === convTurns) return;
  const h = [{ type: 'system', text: systemText }];
  for (const [u, b] of pairs) h.push({ type: 'user', text: String(u) }, { type: 'model', response: [String(b)] });
  session.setChatHistory(h);
  convId = m.conv || '';
  convTurns = pairs.length;
}

// Kitaplığın İngilizce hata iletileri → anlaşılır Türkçe ileti
function friendly(e) {
  const msg = String((e && e.message) || e);
  if (/context size|context is too small|too long|exceeds? the context|InsufficientMemory|out of memory|failed to allocate/i.test(msg)) {
    return 'Bellek bu soru için yetmedi. Sohbeti yenileyin ya da Mol ayarlarından daha hafif bir seviye seçin.';
  }
  return msg;
}

async function chat(m) {
  if (!session) { send({ type: 'error', id: m.id, message: 'Model yüklenmedi' }); return; }
  try { await ensureSystem(m.system); syncHistory(m); } catch { /* yoksay */ }
  const ac = new AbortController();
  running.set(m.id, ac);
  let text = '';
  let firstAt = 0; // hız ölçümü: son araç çağrısından sonraki ilk parça
  let spoken = '';
  const onTool = () => { firstAt = 0; spoken = ''; };
  try {
    await ensureSystem(m.system);
    const res = await session.promptWithMeta(m.text, {
      ...SAMPLING,
      functions: makeFunctions(m.id, m.tools, onTool),
      maxTokens: m.maxTokens || 1500,
      budgets: { thoughtTokens: THOUGHT_BUDGET[m.mode] || THOUGHT_BUDGET.hizli },
      signal: ac.signal,
      stopOnAbortSignal: true,
      onResponseChunk(c) {
        if (!c.text) return;
        if (c.type === 'segment' && c.segmentType === 'thought') send({ type: 'thought', id: m.id, text: c.text });
        else if (c.type !== 'segment') {
          if (!firstAt) firstAt = Date.now();
          text += c.text;
          spoken += c.text;
          send({ type: 'chunk', id: m.id, text: c.text });
        }
      },
    });
    convTurns++;
    let tps = 0;
    try {
      const n = model.tokenize(spoken).length;
      if (firstAt && n > 1) tps = Math.round(((n - 1) / Math.max(0.001, (Date.now() - firstAt) / 1000)) * 10) / 10;
    } catch { /* yoksay */ }
    send({ type: 'done', id: m.id, text: res.responseText || text, stopReason: res.stopReason, tps, backend: llama.gpu || false });
  } catch (e) {
    if (ac.signal.aborted) { convTurns++; send({ type: 'done', id: m.id, text, stopReason: 'abort' }); }
    else send({ type: 'error', id: m.id, message: friendly(e) });
  } finally {
    running.delete(m.id);
    for (const [k, r] of pendingTools) { r({ hata: 'iptal' }); pendingTools.delete(k); }
  }
}

async function embed(m) {
  try {
    await getLlamaOnce();
    if (!embedModel) {
      embedModel = await llama.loadModel({ modelPath: m.embedPath || cfg.embedPath });
      embedCtx = await embedModel.createEmbeddingContext({ contextSize: { max: 2048 } });
    }
    const vectors = [];
    for (const t of m.texts || []) {
      const e = await embedCtx.getEmbeddingFor(String(t).slice(0, 6000));
      vectors.push(Array.from(e.vector));
    }
    send({ type: 'embed-result', id: m.id, vectors });
  } catch (e) {
    send({ type: 'embed-result', id: m.id, error: String((e && e.message) || e) });
  }
}

async function probe() {
  const os = require('node:os');
  const out = { totalRam: os.totalmem(), freeRam: os.freemem(), cpus: os.cpus().length, gpu: false, vram: 0, gpuName: '' };
  try {
    const l = await getLlamaOnce();
    out.gpu = l.gpu || false;
    if (out.gpu) {
      const v = await l.getVramState();
      out.vram = v.unifiedSize ? 0 : (v.total || 0); // paylaşımlı bellek ayrıca sayılmaz
      try { out.gpuName = (await l.getGpuDeviceNames()).join(', '); } catch { /* yoksay */ }
    }
  } catch (e) {
    out.error = String((e && e.message) || e);
  }
  send({ type: 'probe-result', ...out });
}

port.on('message', (ev) => {
  const m = ev.data || {};
  switch (m.type) {
    case 'init': queue = queue.then(() => init(m)).then(preload).finally(() => setCrashFlag(false)); break;
    case 'chat': queue = queue.then(() => chat(m)); break;
    case 'tool-result': {
      const r = pendingTools.get(m.callId);
      if (r) { pendingTools.delete(m.callId); r(m.result); }
      break;
    }
    case 'abort': {
      const ac = running.get(m.id);
      if (ac) ac.abort();
      for (const [k, r] of pendingTools) { r({ hata: 'iptal' }); pendingTools.delete(k); }
      break;
    }
    case 'reset': queue = queue.then(() => { convId = ''; convTurns = 0; if (session) session.resetChatHistory(); }).then(preload); break;
    // Gömme ve donanım yoklaması sıraya girmez: sohbet bir aracı (belge araması) beklerken de çalışmalı
    case 'embed': embedQueue = embedQueue.then(() => embed(m)); break;
    case 'probe': probe(); break;
    default: break;
  }
});
