/*
 * Testler için sahte motor (MOLVIEW_AI_FAKE=1): engine.js ile aynı ileti protokolü, model gerektirmez.
 *  "/arac <ad> <json>"  → aracı çağırır, sonucu JSON olarak yanıtlar
 *  "/taslak <metin>"     → rapor_yaz aracını {baslik:'Taslak', metin} ile çağırır
 *  "/yavas"              → uzun, parça parça yanıt (durdurma testi)
 *  diğer                 → "Yanıt: <metin>" parça parça
 */
'use strict';

// Electron yardımcı süreci (process.parentPort) ya da ayrı Node süreci (child_process.fork → process.send)
const port = process.parentPort || {
  postMessage: (m) => { if (process.connected) process.send(m); },
  on: (ev, fn) => process.on(ev, (m) => fn({ data: m })),
};
if (!process.parentPort) process.on('disconnect', () => process.exit(0)); // ana süreç kapandı
const send = (m) => { try { port.postMessage(m); } catch { /* yoksay */ } };
const pending = new Map();
const aborted = new Set();
let seq = 0;
let turns = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function stream(id, text, ms = 15) {
  const parts = text.match(/.{1,6}/gs) || [];
  let out = '';
  for (const p of parts) {
    if (aborted.has(id)) return { out, stop: 'abort' };
    out += p;
    send({ type: 'chunk', id, text: p });
    await wait(ms);
  }
  return { out, stop: 'eogToken' };
}

function callTool(id, name, params) {
  return new Promise((resolve) => {
    const callId = `f${++seq}`;
    pending.set(callId, resolve);
    send({ type: 'tool-call', id, callId, name, params });
  });
}

let convId = '';
async function chat(m) {
  if (Array.isArray(m.past)) {
    const pairs = Math.floor(m.past.filter((x, i, a) => x.role === 'user' && a[i + 1] && a[i + 1].role === 'bot').length);
    if (m.conv !== convId || pairs !== turns) { convId = m.conv || ''; turns = pairs; }
  }
  turns++;
  const raw = String(m.text || '').trim();
  const t = raw.replace(/^\[Bağlam:[^\n]*\]\n/, '').trim(); // komutlar bağlam satırı olmadan eşlenir
  let reply = `Yanıt: ${raw}`;
  let ms = 10;
  const tool = t.match(/^\/arac\s+(\S+)\s*(.*)$/s);
  const draft = t.match(/^\/taslak\s+(.*)$/s);
  if (tool) {
    let params = {};
    try { params = tool[2] ? JSON.parse(tool[2]) : {}; } catch { /* yoksay */ }
    send({ type: 'thought', id: m.id, text: 'Araç kullanılacak.' });
    const res = await callTool(m.id, tool[1], params);
    reply = `Araç sonucu: ${JSON.stringify(res)}`;
  } else if (draft) {
    const res = await callTool(m.id, 'rapor_yaz', { baslik: 'Taslak', metin: draft[1] });
    reply = `Taslak hazır: ${JSON.stringify(res)}`;
  } else if (t === '/yavas') {
    reply = 'Uzun bir yanıt yazılıyor. '.repeat(60);
    ms = 40;
  } else if (t === '/tur') {
    reply = `Tur: ${turns}`;
  }
  const { out, stop } = await stream(m.id, reply, ms);
  aborted.delete(m.id);
  send({ type: 'done', id: m.id, text: out, stopReason: stop });
}

let queue = Promise.resolve();
port.on('message', (ev) => {
  const m = ev.data || {};
  switch (m.type) {
    case 'init':
      send({ type: 'status', state: 'loading' });
      setTimeout(() => send({ type: 'status', state: 'ready', gpu: false, contextSize: m.contextSize || 8192 }), 50);
      setTimeout(() => send({ type: 'preloaded', ms: 1, tokens: 1 }), 80);
      break;
    case 'chat': queue = queue.then(() => chat(m)); break;
    case 'tool-result': {
      const r = pending.get(m.callId);
      if (r) { pending.delete(m.callId); r(m.result); }
      break;
    }
    case 'abort':
      aborted.add(m.id);
      for (const [k, r] of pending) { r({ hata: 'iptal' }); pending.delete(k); }
      break;
    case 'reset': turns = 0; convId = ''; break;
    case 'embed': {
      // Basit, belirlenimci "gömme": harf sıklıkları (anlamsal aramayı sınamak için yeterli)
      const vectors = (m.texts || []).map((s) => {
        const v = new Array(32).fill(0);
        for (const ch of String(s).toLocaleLowerCase('tr')) v[ch.charCodeAt(0) % 32] += 1;
        const n = Math.hypot(...v) || 1;
        return v.map((x) => x / n);
      });
      send({ type: 'embed-result', id: m.id, vectors });
      break;
    }
    case 'probe':
      send({ type: 'probe-result', totalRam: 16 * 1024 ** 3, freeRam: 8 * 1024 ** 3, cpus: 4, gpu: false, vram: 0, gpuName: '' });
      break;
    default: break;
  }
});
