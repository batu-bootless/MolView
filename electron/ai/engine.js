/*
 * Yerel yapay zekâ motoru — ayrı bir yardımcı süreçte (Electron utilityProcess) çalışır; model belleği
 * yetmezse ya da çökerse uygulama etkilenmez. Ana süreçle ileti alışverişi (process.parentPort):
 *
 *  ← init {modelPath, embedPath, gpu:'auto'|false, contextSize, threads}
 *  ← chat {id, text, system, tools:[{name,description,params}], mode:'hizli'|'derin', maxTokens}
 *  ← tool-result {callId, result}      ← abort {id}      ← reset      ← embed {id, texts}      ← probe
 *  → status {state:'loading'|'ready'|'error', gpu, message}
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
const send = (m) => { try { port.postMessage(m); } catch { /* ana süreç kapandı */ } };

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
let embedQueue = Promise.resolve();

// Örnekleme: Qwen önerileri + döngüye girmeyi önleyen tekrar cezası
const SAMPLING = {
  temperature: 0.7,
  topP: 0.8,
  topK: 20,
  repeatPenalty: { lastTokens: 128, penalty: 1.1, frequencyPenalty: 0.2, presencePenalty: 0.6 },
};
const THOUGHT_BUDGET = { hizli: 384, derin: 2048 };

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
      try {
        llama = await getLlama({ ...base, gpu: cfg.gpu === false ? false : 'auto' });
      } catch (e) {
        if (cfg.gpu === false) throw e;
        llama = await getLlama({ ...base, gpu: false }); // ekran kartı sürücüsü sorunluysa işlemciye düş
      }
      return llama;
    })();
    llamaP.catch(() => { llamaP = null; });
  }
  return llamaP;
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

async function init(m) {
  cfg = m;
  send({ type: 'status', state: 'loading' });
  try {
    await getLlamaOnce();
    if (model) { await model.dispose(); model = null; context = null; sequence = null; session = null; }
    model = await llama.loadModel({ modelPath: m.modelPath, defaultContextFlashAttention: 'auto' });
    context = await model.createContext({ contextSize: { max: m.contextSize || 8192 }, sequences: 1 });
    systemText = m.system || '';
    newSession();
    send({ type: 'status', state: 'ready', gpu: llama.gpu || false, contextSize: context.contextSize });
  } catch (e) {
    send({ type: 'status', state: 'error', message: String((e && e.message) || e) });
  }
}

async function ensureSystem(text) {
  if (text == null || text === systemText) return;
  systemText = text;
  const hist = session.getChatHistory();
  if (hist.length && hist[0].type === 'system') hist[0] = { type: 'system', text };
  else hist.unshift({ type: 'system', text });
  session.setChatHistory(hist);
}

function makeFunctions(id, tools) {
  const { defineChatSessionFunction } = lib;
  const fns = {};
  for (const t of tools || []) {
    fns[t.name] = defineChatSessionFunction({
      description: t.description,
      params: t.params && Object.keys(t.params.properties || {}).length ? t.params : undefined,
      handler: (params) => new Promise((resolve) => {
        const callId = `c${++callSeq}`;
        pendingTools.set(callId, resolve);
        send({ type: 'tool-call', id, callId, name: t.name, params: params || {} });
      }),
    });
  }
  return fns;
}

async function chat(m) {
  if (!session) { send({ type: 'error', id: m.id, message: 'Model yüklenmedi' }); return; }
  const ac = new AbortController();
  running.set(m.id, ac);
  let text = '';
  try {
    await ensureSystem(m.system);
    const res = await session.promptWithMeta(m.text, {
      ...SAMPLING,
      functions: makeFunctions(m.id, m.tools),
      maxTokens: m.maxTokens || 1500,
      budgets: { thoughtTokens: THOUGHT_BUDGET[m.mode] || THOUGHT_BUDGET.hizli },
      signal: ac.signal,
      stopOnAbortSignal: true,
      onResponseChunk(c) {
        if (!c.text) return;
        if (c.type === 'segment' && c.segmentType === 'thought') send({ type: 'thought', id: m.id, text: c.text });
        else if (c.type !== 'segment') { text += c.text; send({ type: 'chunk', id: m.id, text: c.text }); }
      },
    });
    send({ type: 'done', id: m.id, text: res.responseText || text, stopReason: res.stopReason });
  } catch (e) {
    if (ac.signal.aborted) send({ type: 'done', id: m.id, text, stopReason: 'abort' });
    else send({ type: 'error', id: m.id, message: String((e && e.message) || e) });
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
    case 'init': queue = queue.then(() => init(m)); break;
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
    case 'reset': queue = queue.then(() => { if (session) session.resetChatHistory(); }); break;
    // Gömme ve donanım yoklaması sıraya girmez: sohbet bir aracı (belge araması) beklerken de çalışmalı
    case 'embed': embedQueue = embedQueue.then(() => embed(m)); break;
    case 'probe': probe(); break;
    default: break;
  }
});
