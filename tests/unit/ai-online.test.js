'use strict';
// Mol internetli kip: araç biçimi, girdi denetimi, akış ayrıştırma, araç turu, model yedeği, hatalar, anahtar saklama
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const online = require('../../electron/ai/online');
const keystore = require('../../electron/ai/keystore');
const { TOOLS } = require('../../electron/ai/prompt');
const mock = require('../mock-online');

const TOOLS_ON = online.toTools(TOOLS);
const KEY = 'nvapi-deneme';

describe('internetli kip: yardımcılar', () => {
  it('araçlar OpenAI biçimine çevrilir, bütün alanlar zorunlu', () => {
    assert.equal(TOOLS_ON.length, TOOLS.length);
    const t = TOOLS_ON.find((x) => x.function.name === 'calisma_alani_ara');
    assert.equal(t.type, 'function');
    assert.deepEqual(t.function.parameters.required, ['sorgu']);
    assert.ok(TOOLS_ON.every((x) => x.function.parameters.type === 'object'));
  });

  it('girdi denetimi ve küçük sapmaların onarımı', () => {
    const k = TOOLS_ON.find((x) => x.function.name === 'karisim_siniflandir').function.parameters;
    assert.equal(online.validate(k, { bilesenler: [{ madde: 'etanol', yuzde: 40 }] }), null);
    assert.match(online.validate(k, {}), /bilesenler eksik/);
    assert.match(online.validate(k, { bilesenler: [{ madde: 'etanol', yuzde: 'kırk' }] }), /yuzde sayı olmalı/);
    const fixed = online.coerce(k, { bilesenler: [{ madde: 'etanol', yuzde: '12,5' }] });
    assert.equal(fixed.bilesenler[0].yuzde, 12.5);
    const s = TOOLS_ON.find((x) => x.function.name === 'calisma_alani_ara').function.parameters;
    assert.deepEqual(online.coerce(s, {}), { sorgu: '' }, 'eksik metin alanı boş metinle tamamlanır');
  });

  it('önceki turlar sıraya konur', () => {
    const p = online.normalizePast([{ role: 'bot', text: 'ilk' }, { role: 'user', text: 'a' }, { role: 'user', text: 'b' }, { role: 'bot', text: 'c' }, { role: 'user', text: 'yanıtsız' }]);
    assert.deepEqual(p, [{ role: 'user', content: 'a\n\nb' }, { role: 'assistant', content: 'c' }]);
  });

  it('etiket süzgeci: düşünme ve metin araç çağrısı parçalara bölünse de ayrılır', () => {
    let text = '';
    let thought = '';
    const f = online.tagFilter({ onText: (t) => { text += t; }, onThought: (t) => { thought += t; } });
    for (const p of ['Önce <th', 'ink>düşün', 'ce</think>sonra <', 'tool_call>{"name":"x"}</tool', '_call> son <b>']) f.push(p);
    const calls = f.end();
    assert.equal(thought, 'düşünce');
    assert.equal(text, 'Önce sonra  son <b>');
    assert.deepEqual(calls, ['{"name":"x"}']);
  });

  it('anahtar şifreli saklanır, düz metin olarak dosyaya yazılmaz', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mol-key-'));
    const file = path.join(dir, 'k.bin');
    const fake = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s).reverse(), decryptString: (b) => Buffer.from(b).reverse().toString() };
    const ks = keystore.create({ safeStorage: fake, file });
    assert.equal(ks.has(), false);
    ks.set('  nvapi-gizli  ');
    assert.equal(ks.get(), 'nvapi-gizli');
    assert.ok(!fs.readFileSync(file).toString().includes('nvapi-gizli'));
    assert.equal(keystore.create({ safeStorage: fake, file }).get(), 'nvapi-gizli', 'yeniden açılışta okunur');
    assert.throws(() => ks.set('iki kelime'), /tanınmadı/);
    ks.clear();
    assert.equal(ks.has(), false);
    assert.ok(!fs.existsSync(file));
    const none = keystore.create({ safeStorage: { isEncryptionAvailable: () => false }, file });
    assert.throws(() => none.set('nvapi-x'), /güvenli/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('internetli kip: sohbet akışı (sahte hizmet)', () => {
  let srv;
  before(async () => { srv = await mock.start({ key: KEY }); });
  after(async () => { await srv.close(); });
  beforeEach(() => { online._reset(); srv.state.requests.length = 0; srv.state.missing.clear(); });

  const chat = (text, extra = {}) => {
    const out = { text: '', thought: '', tools: [] };
    const p = online.runChat({
      fetch, baseURL: srv.url, apiKey: KEY, system: 'sistem', tools: TOOLS_ON, past: [], text, mode: 'hizli',
      onText: (t) => { out.text += t; }, onThought: (t) => { out.thought += t; },
      onTool: (name, input, id) => out.tools.push({ name, input, id }),
      runTool: async (name) => (name === 'acik_yapi' ? { ad: 'Kafein', formul: 'C8H10N4O2' } : { hata: 'yok' }),
      ...extra,
    });
    return p.then((r) => ({ ...r, out }));
  };

  it('yanıt parça parça akar; ilk aday model, sistem yönergesi ve araçlar gönderilir', async () => {
    const r = await chat('merhaba');
    assert.equal(r.out.text, 'Merhaba, ben Mol.');
    assert.equal(r.text, 'Merhaba, ben Mol.');
    assert.equal(r.stopReason, 'end');
    assert.equal(r.model, online.MODELS.hizli[0]);
    assert.ok(r.tps > 0);
    const b = srv.state.requests[0].body;
    assert.equal(b.stream, true);
    assert.equal(b.messages[0].role, 'system');
    assert.equal(b.tools.length, TOOLS.length);
    assert.equal(srv.state.requests[0].auth, `Bearer ${KEY}`);
  });

  it('araç turu: girdi akışla birleşir, araç yerelde çalışır, sonuç geri gönderilir', async () => {
    const r = await chat('bu yapı nedir');
    assert.deepEqual(r.out.tools.map((t) => t.name), ['acik_yapi']);
    assert.match(r.text, /Açık yapı: Kafein\./);
    const second = srv.state.requests[1].body.messages;
    const asst = second[second.length - 2];
    const tool = second[second.length - 1];
    assert.equal(asst.role, 'assistant');
    assert.equal(asst.tool_calls[0].function.name, 'acik_yapi');
    assert.equal(tool.role, 'tool');
    assert.equal(tool.tool_call_id, 'call_1');
    assert.match(tool.content, /Kafein/);
  });

  it('metin olarak yazılmış araç çağrısı da çalıştırılır ve metinde görünmez', async () => {
    const r = await chat('metin-araç dene');
    assert.deepEqual(r.out.tools.map((t) => t.name), ['acik_yapi']);
    assert.ok(!/tool_call/.test(r.text));
    assert.match(r.text, /Bakıyorum\./);
  });

  it('düşünme bölümü yanıta karışmaz', async () => {
    const r = await chat('düşün ve yanıtla');
    assert.equal(r.out.thought, 'gizli akıl yürütme');
    assert.equal(r.text, 'Yanıt: 42');
  });

  it('model bulunamazsa sıradakine geçilir ve çalışan model hatırlanır', async () => {
    srv.state.missing.add(online.MODELS.hizli[0]);
    const r = await chat('merhaba');
    assert.equal(r.model, online.MODELS.hizli[1]);
    srv.state.requests.length = 0;
    await chat('merhaba');
    assert.equal(srv.state.requests[0].body.model, online.MODELS.hizli[1], 'ikinci soruda doğrudan çalışan model');
  });

  it('katalogda olmayan aday hiç denenmez', async () => {
    const s2 = await mock.start({ key: KEY, models: [online.MODELS.hizli[2]] });
    try {
      const r = await online.runChat({ fetch, baseURL: s2.url, apiKey: KEY, system: 's', tools: TOOLS_ON, past: [], text: 'merhaba', mode: 'hizli', onText: () => {}, runTool: async () => ({}) });
      assert.equal(r.model, online.MODELS.hizli[2]);
      assert.equal(s2.state.requests.length, 1);
    } finally { await s2.close(); }
  });

  it('geçersiz anahtar: anlaşılır hata, model yedeğine geçilmez', async () => {
    await assert.rejects(online.runChat({ fetch, baseURL: srv.url, apiKey: 'gecersiz', system: 's', tools: TOOLS_ON, past: [], text: 'merhaba', mode: 'hizli', onText: () => {}, runTool: async () => ({}) }),
      (e) => e.code === 'auth' && /anahtarı geçersiz/.test(online.friendlyError(e)));
    assert.equal(srv.state.requests.length, 1);
  });

  it('durdurma: akış kesilir, abort ile biter', async () => {
    const ac = new AbortController();
    let text = '';
    const p = online.runChat({ fetch, baseURL: srv.url, apiKey: KEY, system: 's', tools: TOOLS_ON, past: [], text: 'yavaş yanıt', mode: 'hizli', signal: ac.signal, onText: (t) => { text += t; if (text.length > 20) ac.abort(); }, runTool: async () => ({}) });
    const r = await p;
    assert.equal(r.stopReason, 'abort');
    assert.ok(text.length < 200);
  });

  it('hızlı kipte düşünme kapatılır, derin kipte açık kalır', async () => {
    await chat('merhaba');
    assert.deepEqual(srv.state.requests[0].body.chat_template_kwargs, { enable_thinking: false, thinking: false });
    srv.state.requests.length = 0;
    await chat('merhaba', { mode: 'derin' });
    assert.deepEqual(srv.state.requests[0].body.chat_template_kwargs, { enable_thinking: true, thinking: true });
  });

  it('düşünme ayarını reddeden modele ayarsız yeniden gönderilir ve bu hatırlanır', async () => {
    srv.state.noKwargs.add(online.MODELS.hizli[0]);
    try {
      const r = await chat('merhaba');
      assert.equal(r.model, online.MODELS.hizli[0], 'model değiştirilmez');
      assert.equal(r.text, 'Merhaba, ben Mol.');
      assert.ok(srv.state.requests[0].body.chat_template_kwargs);
      assert.equal(srv.state.requests[1].body.chat_template_kwargs, undefined);
      srv.state.requests.length = 0;
      await chat('merhaba');
      assert.equal(srv.state.requests.length, 1);
      assert.equal(srv.state.requests[0].body.chat_template_kwargs, undefined);
    } finally { srv.state.noKwargs.clear(); }
  });

  it('hız ölçümü: en hızlı yanıt veren model öne alınır', async () => {
    const [a, b, c] = online.MODELS.hizli;
    srv.state.delays = { [a]: 400, [b]: 150 };
    try {
      const order = await online.probe({ fetch, baseURL: srv.url, apiKey: KEY, mode: 'hizli' });
      assert.equal(order[order.length - 1], a, 'en yavaş sonda');
      assert.notEqual(order[0], a);
      assert.ok(order.indexOf(c) < order.indexOf(b), 'gecikmesiz model gecikmeliden önce');
      srv.state.requests.length = 0;
      const r = await chat('merhaba');
      assert.equal(r.model, order[0]);
    } finally { srv.state.delays = {}; }
  });

  it('hız ölçümünde yanıt vermeyen model sona düşer', async () => {
    srv.state.missing.add(online.MODELS.hizli[0]);
    const order = await online.probe({ fetch, baseURL: srv.url, apiKey: KEY, mode: 'hizli' });
    assert.equal(order[order.length - 1], online.MODELS.hizli[0]);
  });

  it('bağlantı yoksa anlaşılır hata', async () => {
    await assert.rejects(online.runChat({ fetch, baseURL: 'http://127.0.0.1:9/v1', apiKey: KEY, system: 's', tools: TOOLS_ON, past: [], text: 'x', mode: 'hizli', onText: () => {}, runTool: async () => ({}) }),
      (e) => /bağlanılamadı/.test(online.friendlyError(e)));
  });

  it('anahtar doğrulama: geçerli / geçersiz', async () => {
    assert.equal(await online.verifyKey({ fetch, baseURL: srv.url, apiKey: KEY }), true);
    assert.equal(await online.verifyKey({ fetch, baseURL: srv.url, apiKey: 'gecersiz' }), false);
  });
});
