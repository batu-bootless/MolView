'use strict';
/*
 * İnternetli kip için sahte bulut model kataloğu (OpenAI uyumlu /v1/models + /v1/chat/completions, SSE akışı).
 * Birim ve E2E testleri kullanır. Davranış son kullanıcı iletisine göre seçilir:
 *   "yapı"       → acik_yapi araç çağrısı (girdi iki parçada akar), araç sonucundan sonra özet metin
 *   "düşün"      → <think>…</think> + yanıt (etiketler parçalara bölünmüş)
 *   "metin-araç" → araç çağrısı metin olarak (<tool_call>{…}</tool_call>)
 *   "yavaş"      → uzun, yavaş akan yanıt (durdurma testi)
 *   diğer        → "Merhaba, ben Mol." parçalar hâlinde
 * Anahtar "gecersiz" → 401. opts.missing içindeki modeller → 404. opts.noKwargs içindeki modeller
 * chat_template_kwargs alanını 400 ile reddeder. opts.delays { model: ms } ilk parçadan önce bekletir.
 */
const http = require('node:http');

function start(opts = {}) {
  const state = {
    requests: [],
    models: opts.models || ['z-ai/glm-5.3-flash', 'minimaxai/minimax-m3.1-flash', 'nvidia/nemotron-3.5-lightning-30b-a3b', 'moonshotai/kimi-k3.1-pro', 'nvidia/nemotron-3-ultra-550b-a55b', 'mistralai/mistral-large-4-1t-a52b'],
    missing: new Set(opts.missing || []),
    noKwargs: new Set(opts.noKwargs || []),
    delays: opts.delays || {},
  };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', async () => {
      const url = req.url.replace(/\?.*$/, '');
      if (req.method === 'GET' && url.endsWith('/models')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ object: 'list', data: state.models.map((id) => ({ id, object: 'model' })) }));
        return;
      }
      if (req.method !== 'POST' || !url.endsWith('/chat/completions')) { res.writeHead(404); res.end(); return; }
      const auth = String(req.headers.authorization || '');
      let body = {};
      try { body = JSON.parse(raw); } catch { /* yoksay */ }
      state.requests.push({ auth, body });
      if (![].concat(opts.key || 'nvapi-deneme').some((k) => auth === `Bearer ${k}`)) {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ status: 401, title: 'Unauthorized', detail: 'Authentication failed' }));
        return;
      }
      if (state.missing.has(body.model)) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ status: 404, detail: `Function for model '${body.model}' not found` }));
        return;
      }
      if (body.chat_template_kwargs && state.noKwargs.has(body.model)) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ status: 400, detail: 'Unrecognized field: chat_template_kwargs' }));
        return;
      }
      if (!body.stream) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: 'M' }, finish_reason: 'length' }] }));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      const send = (delta, finish = null, extra = {}) => res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta, finish_reason: finish }], ...extra })}\n\n`);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const msgs = body.messages || [];
      const last = msgs[msgs.length - 1] || {};
      // Bağlam satırı ("[Bağlam: Açık yapı: …]") davranış seçimine karışmasın
      const userText = String([...msgs].reverse().find((m) => m.role === 'user')?.content || '').replace(/^\[Bağlam:[^\n]*\]\n/, '');
      if (state.delays[body.model]) await wait(state.delays[body.model]);
      send({ role: 'assistant', content: '' });
      if (last.role === 'tool') {
        let summary = '';
        try { const j = JSON.parse(last.content); summary = j && (j.ad || j.name || j.hata || JSON.stringify(j)).toString().slice(0, 40); } catch { summary = String(last.content).slice(0, 40); }
        for (const p of ['Açık yapı: ', summary, '.']) { send({ content: p }); await wait(5); }
        send({}, 'stop');
      } else if (/metin-araç/.test(userText)) {
        for (const p of ['Bakıyorum. <tool', '_call>{"name":"acik_yapi",', '"arguments":{}}</tool_call>']) { send({ content: p }); await wait(5); }
        send({}, 'stop');
      } else if (/yapı/.test(userText)) {
        send({ tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'acik_yapi', arguments: '' } }] });
        await wait(5);
        send({ tool_calls: [{ index: 0, function: { arguments: '{' } }] });
        send({ tool_calls: [{ index: 0, function: { arguments: '}' } }] });
        send({}, 'tool_calls');
      } else if (/düşün/.test(userText)) {
        for (const p of ['<thi', 'nk>gizli akıl', ' yürütme</th', 'ink>Yanıt: ', '42']) { send({ content: p }); await wait(5); }
        send({}, 'stop');
      } else if (/yavaş/.test(userText)) {
        for (let i = 0; i < 200 && !res.destroyed; i++) { send({ content: `parça ${i} ` }); await wait(50); }
        send({}, 'stop');
      } else {
        for (const p of ['Merhaba', ', ben ', 'Mol.']) { send({ content: p }); await wait(5); }
        send({}, 'stop');
      }
      res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [], usage: { prompt_tokens: 10, completion_tokens: 6, total_tokens: 16 } })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${server.address().port}/v1`;
      resolve({ url, state, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }) });
    });
  });
}

module.exports = { start };
