'use strict';
/*
 * Mol sohbet geçmişi: her sohbet userData/mol-sohbetler/<id>.json dosyasında (yalnızca bu bilgisayarda).
 * Saf dosya işlemleri; ana süreç IPC ile kullanır (birim testli).
 */
const fs = require('node:fs');
const path = require('node:path');

const DIR = 'mol-sohbetler';
const ID_RE = /^[a-z0-9]{6,40}$/i;
const MAX_MESSAGES = 400;
const MAX_TEXT = 60000;

const dirOf = (userData) => path.join(userData, DIR);
const fileOf = (userData, id) => {
  if (!ID_RE.test(String(id || ''))) throw new Error('Geçersiz sohbet');
  return path.join(dirOf(userData), `${id}.json`);
};

function titleOf(messages) {
  const first = (messages || []).find((m) => m.role === 'user' && m.text);
  const t = first ? first.text.replace(/\s+/g, ' ').trim() : '';
  return t ? (t.length > 70 ? `${t.slice(0, 67)}…` : t) : 'Yeni sohbet';
}

function cleanMessage(m) {
  if (!m || (m.role !== 'user' && m.role !== 'bot')) return null;
  const out = { role: m.role, text: String(m.text || '').slice(0, MAX_TEXT) };
  if (m.role === 'bot') {
    if (Array.isArray(m.tools)) out.tools = m.tools.filter((x) => typeof x === 'string').slice(0, 20).map((x) => x.slice(0, 60));
    if (Number.isFinite(m.ms)) out.ms = Math.max(0, Math.round(m.ms));
    if (m.error) out.error = String(m.error).slice(0, 500);
    if (m.stop === 'abort' || m.stop === 'maxTokens') out.stop = m.stop;
  }
  return out;
}

function clean(conv) {
  if (!conv || !ID_RE.test(String(conv.id || ''))) throw new Error('Geçersiz sohbet');
  const messages = (Array.isArray(conv.messages) ? conv.messages : []).map(cleanMessage).filter(Boolean).slice(-MAX_MESSAGES);
  const now = Date.now();
  const created = Number.isFinite(conv.created) ? conv.created : now;
  return {
    id: conv.id,
    title: String(conv.title || '').trim().slice(0, 120) || titleOf(messages),
    created,
    updated: Number.isFinite(conv.updated) ? conv.updated : now,
    messages,
  };
}

function readOne(file) {
  try { return clean(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return null; }
}

/** Sohbet listesi (yeniden eskiye). query verilirse başlık ve iletilerde arar (büyük/küçük harf duyarsız). */
function list(userData, query = '') {
  let names = [];
  try { names = fs.readdirSync(dirOf(userData)).filter((f) => f.endsWith('.json')); } catch { return []; }
  const q = String(query || '').toLocaleLowerCase('tr').trim();
  const out = [];
  for (const f of names) {
    const c = readOne(path.join(dirOf(userData), f));
    if (!c) continue;
    if (q && !c.title.toLocaleLowerCase('tr').includes(q) && !c.messages.some((m) => m.text.toLocaleLowerCase('tr').includes(q))) continue;
    out.push({ id: c.id, title: c.title, created: c.created, updated: c.updated, count: c.messages.filter((m) => m.role === 'user').length });
  }
  return out.sort((a, b) => b.updated - a.updated);
}

const get = (userData, id) => readOne(fileOf(userData, id));

function save(userData, conv) {
  const c = clean(conv);
  if (!c.messages.length) return c;
  fs.mkdirSync(dirOf(userData), { recursive: true });
  const f = fileOf(userData, c.id);
  const tmp = `${f}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(c), 'utf8');
  fs.renameSync(tmp, f);
  return c;
}

function remove(userData, id) {
  fs.rmSync(fileOf(userData, id), { force: true });
  return true;
}

function clear(userData) {
  fs.rmSync(dirOf(userData), { recursive: true, force: true });
  return true;
}

/** Sohbeti düz metin (Markdown) olarak verir: dışa aktarma. */
function toMarkdown(conv) {
  const c = clean(conv);
  const d = new Date(c.created);
  const pad = (n) => String(n).padStart(2, '0');
  const lines = [`# ${c.title}`, '', `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())} · Mol sohbeti`, ''];
  for (const m of c.messages) {
    if (m.role === 'user') lines.push(`**Siz:** ${m.text}`, '');
    else lines.push(`**Mol:** ${m.text || (m.error ? `(hata: ${m.error})` : '')}`, '');
  }
  return lines.join('\n');
}

module.exports = { DIR, ID_RE, list, get, save, remove, clear, toMarkdown, titleOf };
