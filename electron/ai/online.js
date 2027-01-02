'use strict';
/*
 * Mol'ün internetli kipi: soru, ücretsiz bulut model kataloğuna (OpenAI uyumlu sohbet uç noktası) gönderilir,
 * yanıt akış hâlinde gelir. Araç çağrıları (molekül arama, güvenlik bilgisi, hesaplar…) yine bu bilgisayarda
 * çalışır; yalnızca sonuçları hizmete gider. Anahtar keystore.js'de şifreli saklanır, burada yalnızca bellekte.
 *
 * Katalogdaki modeller zamanla değişir: her kip için sıralı aday listesi vardır; model bulunamazsa, araç
 * desteklemiyorsa ya da hizmet hata verirse sıradakine geçilir, çalışan model oturum boyunca hatırlanır.
 */

const BASE_URL = 'https://integrate.api.nvidia.com/v1';
const MODELS = {
  // Hızlı: kısa sürede yanıt veren "flash/lightning" modeller, en sonda araç desteği bildirilmiş güçlü model
  hizli: ['z-ai/glm-5.3-flash', 'minimaxai/minimax-m3.1-flash', 'nvidia/nemotron-3.5-lightning-30b-a3b', 'moonshotai/kimi-k3.1-pro'],
  // Derin düşünme: daha büyük, akıl yürüten modeller
  derin: ['moonshotai/kimi-k3.1-pro', 'nvidia/nemotron-3-ultra-550b-a55b', 'mistralai/mistral-large-4-1t-a52b', 'z-ai/glm-5.3-flash'],
};
const MAX_TURNS = 28; // tek soruda en fazla araç turu (çok adımlı görevler: kurulum → başlatma → sonuç okuma)
const IDLE_MS = 120000; // bu süre hiç veri gelmezse istek kesilir

const working = new Map(); // kip → çalışan model (oturum boyunca)
let listed = null; // { at, ids:Set } katalog listesi önbelleği
// Hızlı kipte modelin yanıttan önceki "düşünme" bölümü kapatılır (çoğu model bu şablon ayarını tanır;
// tanımayan yok sayar). Derin kipte açıktır. Ayarı reddeden modele bir daha gönderilmez.
const THINK = { hizli: { enable_thinking: false, thinking: false }, derin: { enable_thinking: true, thinking: true } };
const noKwargs = new Set();
// Ölçülen ilk yanıt süresi (kip|model → { ms, at }): en hızlı yanıt veren model öne alınır
const speed = new Map();
const SPEED_TTL = 30 * 60 * 1000;
function noteSpeed(mode, model, ms) {
  const key = `${mode}|${model}`;
  const old = speed.get(key);
  const v = old && Number.isFinite(old.ms) && Number.isFinite(ms) && Date.now() - old.at < SPEED_TTL ? Math.round(old.ms * 0.5 + ms * 0.5) : ms;
  speed.set(key, { ms: v, at: Date.now() });
}
const speedOf = (mode, model) => { const s = speed.get(`${mode}|${model}`); return s && Date.now() - s.at < SPEED_TTL ? s.ms : null; };

class OnlineError extends Error {
  constructor(message, { status = 0, code = '', retryAfter = 0 } = {}) {
    super(message);
    this.status = status;
    this.code = code; // auth | rate | model | server | network | timeout | refusal
    this.retryAfter = retryAfter;
  }
}

// Yerel araç tanımları → OpenAI araç biçimi. Yerel dilbilgisinde olduğu gibi bütün alanlar zorunlu,
// boş bırakılabilenler için "" kabul edilir.
function toTools(tools) {
  return tools.map((t) => {
    const p = t.params && t.params.type === 'object' ? t.params : { type: 'object', properties: {} };
    const props = p.properties || {};
    return { type: 'function', function: { name: t.name, description: t.description, parameters: { type: 'object', properties: props, required: Object.keys(props) } } };
  });
}

// Modelin ürettiği girdi şemaya uymayabilir: çalıştırmadan önce denetle. Hata metni ya da null.
function validate(schema, value, at = 'girdi') {
  if (!schema || typeof schema !== 'object') return null;
  const t = schema.type;
  if (t === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return `${at} bir nesne olmalı`;
    for (const k of schema.required || []) if (!(k in value)) return `${at}.${k} eksik`;
    for (const [k, sub] of Object.entries(schema.properties || {})) {
      if (k in value) { const e = validate(sub, value[k], `${at}.${k}`); if (e) return e; }
    }
    return null;
  }
  if (t === 'array') {
    if (!Array.isArray(value)) return `${at} bir dizi olmalı`;
    for (let i = 0; i < value.length; i++) { const e = validate(schema.items, value[i], `${at}[${i}]`); if (e) return e; }
    return null;
  }
  if (t === 'string') return typeof value === 'string' ? null : `${at} metin olmalı`;
  if (t === 'number') return typeof value === 'number' && Number.isFinite(value) ? null : `${at} sayı olmalı`;
  if (t === 'integer') return Number.isInteger(value) ? null : `${at} tam sayı olmalı`;
  if (t === 'boolean') return typeof value === 'boolean' ? null : `${at} doğru/yanlış olmalı`;
  return null;
}

// Küçük sapmaları onar: sayı yerine "12,5" gibi metin, eksik isteğe bağlı alan için ""
function coerce(schema, value) {
  if (!schema || typeof schema !== 'object') return value;
  if (schema.type === 'object' && value && typeof value === 'object' && !Array.isArray(value)) {
    const out = { ...value };
    for (const [k, sub] of Object.entries(schema.properties || {})) {
      if (!(k in out)) { if (sub.type === 'string') out[k] = ''; continue; }
      out[k] = coerce(sub, out[k]);
    }
    return out;
  }
  if (schema.type === 'array' && Array.isArray(value)) return value.map((v) => coerce(schema.items, v));
  if ((schema.type === 'number' || schema.type === 'integer') && typeof value === 'string' && /^\s*-?\d+(?:[.,]\d+)?\s*$/.test(value)) return Number(value.replace(',', '.'));
  if (schema.type === 'string' && (typeof value === 'number' || typeof value === 'boolean')) return String(value);
  return value;
}

// Önceki turlar ({role:'user'|'bot', text}) → sırayla kullanıcı/yanıt iletileri, kullanıcıyla başlar
function normalizePast(past) {
  const out = [];
  for (const p of Array.isArray(past) ? past : []) {
    const text = String((p && p.text) || '').trim();
    if (!text) continue;
    const role = p.role === 'bot' ? 'assistant' : 'user';
    if (!out.length && role === 'assistant') continue;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += `\n\n${text}`;
    else out.push({ role, content: text });
  }
  if (out.length && out[out.length - 1].role === 'user') out.pop(); // yanıtsız kalan soru yeni soruyla karışmasın
  return out;
}

// Akan metindeki <think>…</think> (düşünme) ve <tool_call>…</tool_call> (metin olarak yazılmış araç çağrısı)
// bölümlerini ayıklar; yarım kalmış etiket başlangıcı bir sonraki parçaya dek bekletilir.
function tagFilter({ onText, onThought }) {
  const TAGS = [['<think>', '</think>', 'think'], ['<tool_call>', '</tool_call>', 'tool']];
  let buf = '';
  let mode = null; // null | 'think' | 'tool'
  let cur = '';
  const calls = [];
  const flushTo = (s) => { if (!s) return; if (mode === 'think') onThought(s); else if (mode === 'tool') cur += s; else onText(s); };
  function push(s) {
    buf += s;
    for (;;) {
      if (mode) {
        const close = TAGS.find((t) => t[2] === mode)[1];
        const i = buf.indexOf(close);
        if (i < 0) {
          const keep = partialTail(buf, close);
          flushTo(buf.slice(0, buf.length - keep));
          buf = buf.slice(buf.length - keep);
          return;
        }
        flushTo(buf.slice(0, i));
        if (mode === 'tool') { calls.push(cur); cur = ''; }
        buf = buf.slice(i + close.length);
        mode = null;
        continue;
      }
      let best = null;
      for (const t of TAGS) { const i = buf.indexOf(t[0]); if (i >= 0 && (!best || i < best.i)) best = { i, t }; }
      if (!best) {
        const keep = Math.max(...TAGS.map((t) => partialTail(buf, t[0])));
        flushTo(buf.slice(0, buf.length - keep));
        buf = buf.slice(buf.length - keep);
        return;
      }
      flushTo(buf.slice(0, best.i));
      buf = buf.slice(best.i + best.t[0].length);
      mode = best.t[2];
    }
  }
  function end() {
    if (mode === 'tool') { cur += buf; if (cur.trim()) calls.push(cur); } else flushTo(buf);
    buf = '';
    mode = null;
    return calls;
  }
  return { push, end };
}
// s'nin sonu tag'in başlangıcıyla örtüşüyorsa örtüşen uzunluk
function partialTail(s, tag) {
  for (let n = Math.min(tag.length - 1, s.length); n > 0; n--) if (tag.startsWith(s.slice(-n))) return n;
  return 0;
}

// SSE akışını satır satır okur; her "data:" yükü için onData(json)
async function readSSE(res, onData, signal) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let timer = null;
  let fail = null;
  const idle = new Promise((_, reject) => { fail = reject; });
  idle.catch(() => {});
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { reader.cancel().catch(() => {}); fail(new OnlineError('Hizmet zamanında yanıt vermedi. Yeniden deneyin.', { code: 'timeout' })); }, IDLE_MS);
  };
  arm();
  try {
    for (;;) {
      if (signal && signal.aborted) { reader.cancel().catch(() => {}); return; }
      const r = await Promise.race([reader.read(), idle]);
      if (r.done) break;
      arm();
      buf += dec.decode(r.value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).replace(/\r$/, '');
        buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        let j;
        try { j = JSON.parse(data); } catch { continue; }
        if (j && j.error) throw httpError(Number(j.error.code) || 500, JSON.stringify(j.error));
        onData(j);
      }
    }
  } finally {
    clearTimeout(timer);
  }
}

function httpError(status, body, retryAfter = 0) {
  const e = classify(status, body, retryAfter);
  e.body = String(body || '').slice(0, 600);
  return e;
}
function classify(status, body, retryAfter) {
  const b = String(body || '').slice(0, 600);
  if (status === 401) return new OnlineError('Erişim anahtarı geçersiz. Mol ayarlarından anahtarı denetleyin.', { status, code: 'auth' });
  if (status === 429) return new OnlineError('Ücretsiz kullanım sınırına ulaşıldı. Bir dakika kadar bekleyip yeniden deneyin.', { status, code: 'rate', retryAfter });
  if (status === 402) return new OnlineError('Hesabın ücretsiz kullanım hakkı bitti.', { status, code: 'auth' });
  if (status === 404 || status === 410 || status === 403 || ((status === 400 || status === 422) && /model|tool|function|not (?:found|support)|unsupported/i.test(b))) {
    return new OnlineError(`Model kullanılamıyor (${status}).`, { status, code: 'model' });
  }
  if (status >= 500) return new OnlineError('Hizmet şu an yoğun ya da erişilemiyor. Biraz sonra yeniden deneyin.', { status, code: 'server' });
  return new OnlineError(`Hizmet isteği kabul etmedi (${status}). Sohbeti yenileyip yeniden deneyin.`, { status, code: 'bad' });
}

// Hata → kullanıcıya Türkçe ileti (anahtar hiçbir zaman iletiye girmez)
function friendlyError(e) {
  if (!e) return 'Bilinmeyen hata';
  if (e instanceof OnlineError) return e.message;
  if (e.name === 'AbortError') return 'Durduruldu';
  return 'Hizmete bağlanılamadı. İnternet bağlantısını denetleyin ya da İnternetsiz kipe geçin.';
}

const sleep = (ms, signal) => new Promise((resolve) => {
  const t = setTimeout(resolve, ms);
  if (signal) signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
});

// Katalogda gerçekten bulunan adaylar (liste alınamazsa hepsi); liste anahtarsız ve ücretsizdir
async function candidates({ fetch, baseURL, mode }) {
  const all = MODELS[mode] || MODELS.hizli;
  if (!listed || Date.now() - listed.at > 3600e3) {
    try {
      const r = await fetch(`${baseURL}/models`, { headers: { accept: 'application/json' } });
      if (r.ok) { const j = await r.json(); listed = { at: Date.now(), ids: new Set((j.data || []).map((m) => m.id)) }; }
    } catch { /* liste yoksa adayların hepsi denenir */ }
  }
  let list = listed && listed.ids.size ? all.filter((m) => listed.ids.has(m)) : all.slice();
  if (!list.length) list = all.slice();
  const w = working.get(mode);
  if (list.some((m) => speedOf(mode, m) !== null)) {
    // Ölçülmüş olanlar hızına göre; ölçülmemişler (ve yanıt vermeyenler) sonra, listedeki sırayla
    const rank = (m, i) => { const v = speedOf(mode, m); return v === null || !Number.isFinite(v) ? 1e9 + i : v; };
    list = list.map((m, i) => [m, rank(m, i)]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  } else if (w && list.includes(w)) list = [w, ...list.filter((m) => m !== w)];
  return list;
}

const thinkArgs = (model, mode) => (noKwargs.has(model) ? {} : { chat_template_kwargs: THINK[mode] });
// Ayarı tanımayan hizmet 400/422 döner: bu modele ayarsız yeniden gönderilir
const rejectsKwargs = (e) => (e.status === 400 || e.status === 422) && /chat_template_kwargs|extra (?:fields|inputs)|unexpected|unrecognized|not permitted|additional propert/i.test(e.body || '');

/*
 * Adayların ilk yanıt süresini ölç (kısa, ücretsiz istekler; koşut). Düşünmeyi kapatmayan ya da kuyruğu
 * uzun olan model yavaş ölçülür ve geriye düşer. Dönüş: hızlıdan yavaşa model listesi.
 */
async function probe({ fetch, baseURL = BASE_URL, apiKey, mode = 'hizli', timeoutMs = 20000 }) {
  const k = mode === 'derin' ? 'derin' : 'hizli';
  const list = await candidates({ fetch, baseURL, mode: k });
  await Promise.all(list.map(async (model) => {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    const t0 = Date.now();
    let first = 0;
    const once = async () => {
      const res = await fetch(`${baseURL}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: 'Merhaba' }], max_tokens: 8, stream: true, temperature: 0, ...thinkArgs(model, k) }),
        signal: ac.signal,
      });
      if (!res.ok) { let t = ''; try { t = await res.text(); } catch { /* yoksay */ } throw httpError(res.status, t); }
      const hit = () => { if (!first) { first = Date.now(); ac.abort(); } };
      const f = tagFilter({ onText: (t) => { if (t.trim()) hit(); }, onThought: () => {} });
      await readSSE(res, (j) => {
        const d = j.choices && j.choices[0] && j.choices[0].delta;
        if (!d) return;
        if (typeof d.content === 'string' && d.content) f.push(d.content);
        if (d.tool_calls) hit();
      }, ac.signal);
    };
    try {
      try { await once(); } catch (e) {
        if (first || !(e instanceof OnlineError) || !rejectsKwargs(e) || noKwargs.has(model)) throw e;
        noKwargs.add(model);
        await once();
      }
    } catch { /* aşağıda değerlendirilir */ }
    clearTimeout(timer);
    noteSpeed(k, model, first ? first - t0 : Infinity);
  }));
  return candidates({ fetch, baseURL, mode: k });
}

// Tek istek (tek model): akan metni ve araç çağrılarını toplar
async function streamOnce({ fetch, baseURL, apiKey, body, signal, onText, onThought }) {
  const res = await fetch(`${baseURL}/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'text/event-stream' },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    let text = '';
    try { text = await res.text(); } catch { /* yoksay */ }
    throw httpError(res.status, text, Number(res.headers.get('retry-after')) || 0);
  }
  let content = '';
  const toolCalls = [];
  let finish = '';
  let usage = null;
  let firstAt = 0;
  let outAt = 0; // ilk yanıt metni ya da araç çağrısı (düşünme hariç)
  const filter = tagFilter({
    onText: (t) => { if (!outAt && t.trim()) outAt = Date.now(); content += t; onText(t); },
    onThought,
  });
  await readSSE(res, (j) => {
    if (j.usage) usage = j.usage;
    const ch = j.choices && j.choices[0];
    if (!ch) return;
    const d = ch.delta || {};
    if (!firstAt && (d.content || d.reasoning_content || d.reasoning || d.tool_calls)) firstAt = Date.now();
    if (!outAt && d.tool_calls) outAt = Date.now();
    const think = d.reasoning_content || d.reasoning;
    if (typeof think === 'string' && think) onThought(think);
    if (typeof d.content === 'string' && d.content) filter.push(d.content);
    if (Array.isArray(d.tool_calls)) {
      for (const tc of d.tool_calls) {
        const i = Number.isInteger(tc.index) ? tc.index : toolCalls.length ? toolCalls.length - (tc.id ? 0 : 1) : 0;
        const slot = toolCalls[i] || (toolCalls[i] = { id: '', name: '', args: '' });
        if (tc.id) slot.id = tc.id;
        if (tc.function && tc.function.name) slot.name += tc.function.name;
        if (tc.function && typeof tc.function.arguments === 'string') slot.args += tc.function.arguments;
        else if (tc.function && tc.function.arguments && typeof tc.function.arguments === 'object') slot.args = JSON.stringify(tc.function.arguments);
      }
    }
    if (ch.finish_reason) finish = ch.finish_reason;
  }, signal);
  // Metin olarak yazılmış araç çağrıları (<tool_call>{"name":…,"arguments":…}</tool_call>)
  for (const raw of filter.end()) {
    try {
      const j = JSON.parse(raw.trim());
      if (j && j.name) toolCalls.push({ id: '', name: String(j.name), args: typeof j.arguments === 'string' ? j.arguments : JSON.stringify(j.arguments || j.parameters || {}) });
    } catch { /* çözülemeyen çağrı yok sayılır */ }
  }
  const calls = toolCalls.filter(Boolean).map((c, n) => ({ ...c, id: c.id || `call_${Date.now().toString(36)}_${n}` }));
  return { content, calls, finish, usage, firstAt, outAt };
}

/*
 * Tek bir soru: araç turlarıyla birlikte yanıt bitene dek sürer.
 * runTool(name, input, callId) → sonuç nesnesi (ya da {hata}). onText / onThought akan parçalar.
 * Dönüş: { text, stopReason: 'end'|'maxTokens'|'abort', tps, model }
 */
async function runChat({ fetch, baseURL = BASE_URL, apiKey, system, tools, past, text, mode, signal, onText, onThought = () => {}, onTool, runTool, log = () => {} }) {
  const schemas = new Map(tools.map((t) => [t.function.name, t.function.parameters]));
  const messages = [{ role: 'system', content: system }, ...normalizePast(past), { role: 'user', content: String(text) }];
  const deep = mode === 'derin';
  const k = deep ? 'derin' : 'hizli';
  let list = await candidates({ fetch, baseURL, mode: k });
  let full = '';
  let outTokens = 0;
  let genMs = 0;
  let model = list[0];
  let lastErr = null;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    let r = null;
    let tries = 0;
    while (!r) {
      if (signal && signal.aborted) return { text: full, stopReason: 'abort', model };
      if (!list.length) throw lastErr || new OnlineError('Uygun model bulunamadı.', { code: 'model' });
      model = list[0];
      const before = full.length;
      const t0 = Date.now();
      try {
        r = await streamOnce({
          fetch, baseURL, apiKey, signal, onThought,
          onText: (t) => { full += t; onText(t); },
          body: { model, messages, tools, tool_choice: 'auto', stream: true, stream_options: { include_usage: true }, max_tokens: deep ? 8192 : 2048, temperature: deep ? 0.6 : 0.3, ...thinkArgs(model, k) },
        });
        genMs += Date.now() - (r.firstAt || t0);
        noteSpeed(k, model, (r.outAt || Date.now()) - t0);
        if (signal && signal.aborted) return { text: full, stopReason: 'abort', model };
        working.set(k, model);
      } catch (e) {
        if (signal && signal.aborted) return { text: full, stopReason: 'abort', model };
        lastErr = e instanceof OnlineError ? e : new OnlineError(friendlyError(e), { code: 'network' });
        if (lastErr.code === 'auth') throw lastErr;
        if (full.length !== before) throw lastErr; // metin akmaya başladıysa yinelenmesin
        log(`${model}: ${lastErr.status || lastErr.code} ${lastErr.message}`);
        if (rejectsKwargs(lastErr) && !noKwargs.has(model)) { noKwargs.add(model); continue; }
        if (lastErr.code === 'model') { list = list.slice(1); if (working.get(k) === model) working.delete(k); continue; }
        if ((lastErr.code === 'rate' || lastErr.code === 'server' || lastErr.code === 'network' || lastErr.code === 'timeout') && tries < 2) {
          tries++;
          await sleep(lastErr.code === 'rate' ? Math.min(10000, (lastErr.retryAfter || 2) * 1000) : 800 * tries, signal);
          continue;
        }
        if (lastErr.code === 'server' || lastErr.code === 'timeout') { tries = 0; list = list.slice(1); continue; }
        throw lastErr;
      }
    }
    outTokens += (r.usage && r.usage.completion_tokens) || Math.round(r.content.length / 4);
    const tps = genMs > 0 ? Math.round((outTokens / genMs) * 10000) / 10 : 0;
    if (!r.calls.length) {
      return { text: full, stopReason: r.finish === 'length' ? 'maxTokens' : 'end', tps, model };
    }
    if (r.finish === 'length') return { text: full, stopReason: 'maxTokens', tps, model }; // kesik araç çağrısı çalıştırılmaz

    messages.push({ role: 'assistant', content: r.content || '', tool_calls: r.calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.args || '{}' } })) });
    for (const c of r.calls) {
      if (signal && signal.aborted) return { text: full, stopReason: 'abort', model };
      let input = null;
      let bad = '';
      try { input = c.args ? JSON.parse(c.args) : {}; } catch { bad = 'girdi geçerli JSON değil'; }
      if (!bad) {
        if (!schemas.has(c.name)) bad = `bilinmeyen araç: ${c.name}`;
        else { input = coerce(schemas.get(c.name), input); bad = validate(schemas.get(c.name), input) || ''; }
      }
      if (bad) {
        messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify({ hata: `Geçersiz çağrı: ${bad}. Aracı eksiksiz girdiyle yeniden çağır.` }) });
        continue;
      }
      if (onTool) onTool(c.name, input, c.id);
      let result;
      try { result = await runTool(c.name, input, c.id); } catch (e) { result = { hata: String((e && e.message) || e) }; }
      if (signal && signal.aborted) return { text: full, stopReason: 'abort', model };
      messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(result === undefined ? null : result) });
    }
    if (full && !/\s$/.test(full)) { full += '\n\n'; onText('\n\n'); } // araçtan önceki ve sonraki metin bitişmesin
  }
  return { text: full, stopReason: 'end', model };
}

// Anahtarı tek belirteçlik bir istekle denetle. Dönüş: true (geçerli) | false (geçersiz); diğer hatalar fırlatılır
async function verifyKey({ fetch, baseURL = BASE_URL, apiKey }) {
  const list = await candidates({ fetch, baseURL, mode: 'hizli' });
  let last = null;
  for (const model of list.slice(0, 3)) {
    const res = await fetch(`${baseURL}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: 'merhaba' }], max_tokens: 1, stream: false }),
    });
    if (res.ok) return true;
    let text = '';
    try { text = await res.text(); } catch { /* yoksay */ }
    last = httpError(res.status, text);
    if (last.code === 'auth') return false;
    if (last.code !== 'model') break;
  }
  throw last || new OnlineError('Doğrulanamadı');
}

const _reset = () => { working.clear(); listed = null; noKwargs.clear(); speed.clear(); };

module.exports = { BASE_URL, MODELS, OnlineError, toTools, validate, coerce, normalizePast, tagFilter, friendlyError, runChat, verifyKey, probe, _reset };
