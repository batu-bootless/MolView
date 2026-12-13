/*
 * İşlem geçmişi — çalışma alanında yapılan işlemlerin kaydı.
 *
 * Electron'a bağımlı DEĞİLDİR (birim testleri geçici dizinde doğrudan sınar). Ana süreç
 * çalışma alanının veri klasörüyle örnekler; arayüz olayları IPC ile, çalışma alanı
 * işlemleri (kaydet, taşı, sil…) doğrudan ana süreçte yazılır.
 *
 * Disk düzeni: <çalışma klasörü>/.molview-data/activity/YYYY-MM.jsonl
 *   Her satır bir olay: { t, type, action, title, detail, ref, user }
 *   - t: ISO zaman · type: tür (project, report, protocol…) · action: kısa eylem kodu
 *   - title: öğenin adı · detail: kısa açıklama · ref: { project, report, protocol } kimlikleri
 *   - user: işlemi yapan (Ayarlar › Adınız; ortak klasörde kimin ne yaptığı görünür)
 * Dosyalar yalnızca eklenir (append); aylık bölündüğü için takvim ve liste hızlı okunur.
 */
'use strict';
const fsp = require('node:fs/promises');
const path = require('node:path');

const TYPES = ['project', 'folder', 'report', 'protocol', 'molecule', 'safety', 'export', 'analysis', 'mol', 'workspace', 'calc'];
const FILE_RE = /^(\d{4})-(\d{2})\.jsonl$/;
const MAX_LIST = 1000;
// Aynı öğe için aynı işlem bu süre içinde tekrarlanırsa yeniden yazılmaz (arka plan kayıtları geçmişi doldurmasın).
// Yalnızca tekrarlanan işlemler birleştirilir; oluşturma, silme, dışa aktarma her seferinde yazılır.
const COALESCE_MS = 10 * 60 * 1000;
const COALESCE_ACTIONS = new Set(['save', 'open', 'edit', 'view']);

const pad = (n) => String(n).padStart(2, '0');
// Yerel güne göre anahtar (takvim kullanıcının saat dilimindeki günleri gösterir)
function dayKey(d) {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

// Gelen olayı doğrula ve kırp. Geçersizse null.
function sanitizeEvent(ev, { now = new Date(), user = '' } = {}) {
  if (!ev || typeof ev !== 'object') return null;
  const type = TYPES.includes(ev.type) ? ev.type : null;
  const action = str(ev.action, 40).replace(/[^a-z0-9_-]/gi, '');
  if (!type || !action) return null;
  const ref = {};
  if (ev.ref && typeof ev.ref === 'object') {
    for (const k of ['project', 'report', 'protocol']) {
      if (typeof ev.ref[k] === 'string' && ID_RE.test(ev.ref[k])) ref[k] = ev.ref[k];
    }
    if (typeof ev.ref.calc === 'string' && /^c-\d{8}-\d{4}$/.test(ev.ref.calc)) ref.calc = ev.ref.calc;
  }
  const out = { t: now.toISOString(), type, action, title: str(ev.title, 160) };
  const detail = str(ev.detail, 300);
  if (detail) out.detail = detail;
  const q = str(ev.q, 200); // molekül olaylarında yeniden açmak için sorgu
  if (q) out.q = q;
  if (Object.keys(ref).length) out.ref = ref;
  const u = str(user, 80);
  if (u) out.user = u;
  return out;
}

class ActivityLog {
  constructor(dir) {
    this.dir = dir; // .molview-data/activity
    this.queue = Promise.resolve();
    this.last = new Map(); // birleştirme anahtarı → zaman (ms)
  }

  _coalesceKey(e) {
    const r = e.ref || {};
    const hasRef = !!(r.project || r.report || r.protocol);
    return [e.type, e.action, r.project || '', r.report || '', r.protocol || '', hasRef ? '' : e.title].join('|');
  }

  // Olayı ekle. Yazılan olay ya da (geçersiz/birleştirildi ise) null döner.
  append(ev, opts = {}) {
    const now = opts.now || new Date();
    const e = sanitizeEvent(ev, { now, user: opts.user });
    if (!e) return Promise.resolve(null);
    if (COALESCE_ACTIONS.has(e.action) && !opts.force) {
      const key = this._coalesceKey(e);
      const prev = this.last.get(key);
      if (prev && now.getTime() - prev < COALESCE_MS && now.getTime() >= prev) return Promise.resolve(null);
      this.last.delete(key);
      this.last.set(key, now.getTime());
      if (this.last.size > 500) this.last.delete(this.last.keys().next().value);
    }
    const file = path.join(this.dir, `${monthKey(now)}.jsonl`);
    const line = `${JSON.stringify(e)}\n`;
    const job = this.queue.then(async () => {
      await fsp.mkdir(this.dir, { recursive: true });
      await fsp.appendFile(file, line, 'utf8');
      return e;
    });
    this.queue = job.catch(() => null);
    return job;
  }

  async _files() {
    let names = [];
    try { names = await fsp.readdir(this.dir); } catch { return []; }
    return names.filter((n) => FILE_RE.test(n)).sort(); // eski → yeni
  }

  async _read(name) {
    let text = '';
    try { text = await fsp.readFile(path.join(this.dir, name), 'utf8'); } catch { return []; }
    const out = [];
    for (const line of text.split('\n')) {
      if (!line) continue;
      try {
        const e = JSON.parse(line);
        if (e && typeof e.t === 'string' && TYPES.includes(e.type)) out.push(e);
      } catch { /* bozuk satır atlanır */ }
    }
    // Eski → yeni (dosya sona eklenerek yazılır; elle düzenlenmiş ya da birleştirilmiş dosyada da sıra korunur)
    return out.sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  }

  // Yeni → eski olaylar. Süzgeçler: type (ya da tür listesi), day (YYYY-MM-DD), q (metin), before (ISO, sayfalama).
  async list({ limit = 200, type = '', day = '', q = '', before = '', project = '' } = {}) {
    await this.queue;
    const max = Math.max(1, Math.min(MAX_LIST, Number(limit) || 200));
    const types = Array.isArray(type) ? type.filter((t) => TYPES.includes(t)) : (TYPES.includes(type) ? [type] : []);
    const query = String(q || '').trim().toLocaleLowerCase('tr');
    const dayStr = /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
    let files = await this._files();
    if (dayStr) {
      // Yerel gün UTC'de bir önceki/sonraki aya taşabilir: komşu aylar da okunur
      const d = new Date(`${dayStr}T12:00:00`);
      const keep = new Set([-1, 0, 1].map((k) => `${monthKey(new Date(d.getFullYear(), d.getMonth() + k, 1))}.jsonl`));
      files = files.filter((n) => keep.has(n));
    }
    const out = [];
    for (let i = files.length - 1; i >= 0 && out.length < max; i--) {
      const evs = await this._read(files[i]);
      for (let j = evs.length - 1; j >= 0 && out.length < max; j--) {
        const e = evs[j];
        if (before && e.t >= before) continue;
        if (types.length && !types.includes(e.type)) continue;
        if (dayStr && dayKey(e.t) !== dayStr) continue;
        if (project && !(e.ref && e.ref.project === project)) continue;
        if (query && !`${e.title} ${e.detail || ''} ${e.user || ''}`.toLocaleLowerCase('tr').includes(query)) continue;
        out.push(e);
      }
    }
    return out;
  }

  // Yılın günlük işlem sayıları: { 'YYYY-MM-DD': n } ve tür başına toplamlar
  async counts(year) {
    await this.queue;
    const y = Number(year) || new Date().getFullYear();
    const days = {};
    const byType = {};
    let total = 0;
    const files = (await this._files()).filter((n) => {
      const m = FILE_RE.exec(n);
      const fy = Number(m[1]);
      // Yıl sınırındaki aylar (UTC/yerel farkı) da okunur
      return fy === y || (fy === y - 1 && m[2] === '12') || (fy === y + 1 && m[2] === '01');
    });
    for (const n of files) {
      for (const e of await this._read(n)) {
        const k = dayKey(e.t);
        if (!k.startsWith(`${y}-`)) continue;
        days[k] = (days[k] || 0) + 1;
        byType[e.type] = (byType[e.type] || 0) + 1;
        total++;
      }
    }
    return { year: y, days, byType, total };
  }

  // Kaydı olan yıllar (yeni → eski); boşsa bu yıl
  async years() {
    const ys = new Set((await this._files()).map((n) => Number(FILE_RE.exec(n)[1])));
    ys.add(new Date().getFullYear());
    return [...ys].sort((a, b) => b - a);
  }
}

// Çalışma alanı kaydı için olay: yeni proje mi, güncelleme mi
function projectSaveEvent(rec, isNew) {
  return { type: 'project', action: isNew ? 'create' : 'save', title: rec && rec.name, detail: rec && rec.docNo ? rec.docNo : '', ref: { project: rec && rec.id } };
}

module.exports = { ActivityLog, sanitizeEvent, dayKey, TYPES, COALESCE_MS, projectSaveEvent };
