/*
 * Belge deposu: açık molekül sekmeleri (userData/sekmeler), tablo sayfaları (userData/tablolar) ve
 * kayıtlı betikler (userData/betikler).
 * Her belge kendi dosyasındadır; sıra ve etkin belge dizin.json'dadır. Yazım önce geçici dosyaya, sonra yerine
 * koyma ile yapılır ve her dosyanın .yedek'i tutulur (electron/data-safety.js). Okunamayan dosya silinmez,
 * .bozuk adıyla kenara ayrılır.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const safety = require('./data-safety');

const ID = /^[a-z0-9][a-z0-9-]{3,39}$/;
const MAX_DOC = 120 * 1024 * 1024;
const INDEX = 'dizin.json';

function createDocStore(dir, { log = null, fsx = fs } = {}) {
  const file = (id) => {
    if (!ID.test(String(id)) || id === 'dizin') throw new Error('Geçersiz belge kimliği.');
    return path.join(dir, `${id}.json`);
  };
  const indexFile = path.join(dir, INDEX);
  const warn = (...a) => { if (log && log.warn) log.warn(...a); };

  /** Okunamayan dosyayı ve yedeğini kenara ayırır (silmez). */
  function setAside(f) {
    for (const p of [f, `${f}.yedek`]) {
      try { if (fsx.existsSync(p)) fsx.renameSync(p, `${p}.bozuk`); } catch (e) { warn('Bozuk belge kenara ayrılamadı:', e && e.message); }
    }
  }

  /**
   * Dizin: { active, order: [id], closed: [id], items: { id: {title, …} } }. closed: kapatılmış ama geri açılabilir
   * belgeler. Dizinde olmayan belge (yazımla dizin arasında kesinti ya da yitmiş dizin) sıranın sonuna eklenir.
   */
  function index() {
    const r = safety.readJsonSafeSync(indexFile, fsx);
    const d = r.data || {};
    const seen = new Set();
    const have = files();
    const pick = (list) => (Array.isArray(list) ? list : []).filter((id) => typeof id === 'string' && ID.test(id) && have.has(id) && !seen.has(id) && seen.add(id));
    const order = pick(d.order);
    const closed = pick(d.closed);
    for (const id of have) if (!seen.has(id)) order.push(id);
    const items = {};
    for (const id of [...order, ...closed]) items[id] = d.items && d.items[id] && typeof d.items[id] === 'object' ? d.items[id] : {};
    return { active: order.includes(d.active) ? d.active : order[0] || null, order, closed, items };
  }
  /** Diskte duran belgelerin kimlikleri (asıl ya da yedek dosyası olanlar). */
  function files() {
    let names = [];
    try { names = fsx.readdirSync(dir); } catch { return new Set(); }
    const out = new Set();
    for (const n of names) {
      const m = /^(.+)\.json(\.yedek)?$/.exec(n);
      if (m && ID.test(m[1]) && n !== INDEX && n !== `${INDEX}.yedek`) out.add(m[1]);
    }
    out.delete('dizin');
    return out;
  }

  return {
    dir,
    index,
    setIndex(d) {
      const ids = (list) => (Array.isArray(list) ? list : []).filter((id) => ID.test(String(id))).slice(0, 500);
      const order = ids(d && d.order);
      const closed = ids(d && d.closed);
      const items = {};
      for (const id of [...order, ...closed]) if (d.items && d.items[id] && typeof d.items[id] === 'object') items[id] = d.items[id];
      safety.writeJsonSafeSync(indexFile, { v: 1, active: order.includes(d.active) ? d.active : null, order, closed, items }, fsx);
      return true;
    },
    /** Belgeyi okur; asıl dosya bozuksa yedek kullanılır, ikisi de bozuksa kenara ayrılır ve null döner. */
    read(id) {
      const f = file(id);
      const r = safety.readJsonSafeSync(f, fsx);
      if (r.data) return r.data;
      if (fsx.existsSync(f) || fsx.existsSync(`${f}.yedek`)) { warn(`Belge okunamadı, kenara ayrıldı: ${f}`); setAside(f); }
      return null;
    },
    /** text: JSON metni (arayüz dönüştürür; burada yalnız nesne olduğu denetlenir). */
    write(id, text) {
      const f = file(id);
      const s = String(text);
      if (s.length > MAX_DOC) throw new Error('Belge saklamak için çok büyük.');
      if (s[0] !== '{' || s[s.length - 1] !== '}') throw new Error('Geçersiz belge.');
      safety.writeAtomicSync(f, s, fsx);
      try { safety.writeAtomicSync(`${f}.yedek`, s, fsx); } catch { /* yedek yazılamazsa asıl dosya yeter */ }
      return true;
    },
    remove(id) {
      const f = file(id);
      for (const p of [f, `${f}.yedek`]) { try { fsx.rmSync(p, { force: true }); } catch (e) { warn('Belge silinemedi:', e && e.message); } }
      return true;
    },
    has: (id) => files().has(id),
  };
}

/** Kanallar: docs:index | docs:set-index | docs:read | docs:write | docs:remove (kind: 'tabs' | 'tables'); docs:flush eşzamanlıdır. */
function register({ ipcMain, app, log, allowed }) {
  const DIRS = { tabs: 'sekmeler', tables: 'tablolar', scripts: 'betikler' };
  const stores = {};
  const of = (kind) => {
    if (!Object.hasOwn(DIRS, kind)) throw new Error('Bilinmeyen depo.');
    return stores[kind] || (stores[kind] = createDocStore(path.join(app.getPath('userData'), DIRS[kind]), { log }));
  };
  const on = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!allowed(e)) throw new Error('İzin yok.'); return fn(...a); });
  on('docs:index', (kind) => of(kind).index());
  on('docs:set-index', (kind, d) => of(kind).setIndex(d));
  on('docs:read', (kind, id) => of(kind).read(id));
  on('docs:write', (kind, id, text) => of(kind).write(id, text));
  on('docs:remove', (kind, id) => of(kind).remove(id));
  // Pencere kapanırken: bekleyen belgeler ve dizin tek seferde yazılır (arayüz yanıtı bekler)
  ipcMain.on('docs:flush', (e, kind, docs, idx) => {
    e.returnValue = false;
    if (!allowed(e)) return;
    try {
      const s = of(kind);
      for (const [id, text] of docs || []) {
        try { s.write(id, text); } catch (err) { if (log) log.warn('Belge yazılamadı:', err && err.message); }
      }
      if (idx) s.setIndex(idx);
      e.returnValue = true;
    } catch (err) { if (log) log.warn('Belgeler yazılamadı:', err && err.message); }
  });
  return { of };
}

module.exports = { createDocStore, register, ID };
