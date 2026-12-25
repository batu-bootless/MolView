/*
 * Molekül sekmeleri: her sekme ayrı bir belgedir (yapı, sahne, görünüm, ölçüm, not, rapor, hesap kaydı, proje bağı,
 * geri alma geçmişi). Canlı sahne tek olduğu için etkin sekmenin belgesi uygulamadadır; sekme değişince belgeye alınır,
 * öteki sekmenin belgesi sahneye kurulur. Belgeler diske saklanır (electron/docstore.js), açılışta geri gelir.
 *
 *   const docs = M3D.Docs.create({ host, api, storage, limit, bar? })  — bar verilirse sekme satırı çizilmez (birim testleri)
 *   api: capture() → belge; apply(belge|null) → boolean; describe(belge?) → tanım; askClose(ad); save(id); busy(on);
 *        toast(ileti, tür); changed(); finish(belge, id) → saklanacak/geri verilecek belge
 *   tanım: { title, tip, icon, key, wsId, path, blank, worth, dirty, unsaved }
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N ? M3D.I18N.t(s) : s);
  const uid = () => `s${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`;
  const CLOSED_MAX = 10;
  const BIG = 1.5e6; // bu boydan büyük belgeler daha seyrek yazılır

  /* ---------- saf yardımcılar (birim testli) ---------- */
  /** Belgenin diske yazılan metni: yalnız bellekte anlamlı alanlar (mem) çıkarılır. */
  const pack = (doc) => JSON.stringify({ ...doc, mem: undefined });
  /** Sınır aşılınca kapatılacak sekme: en eski, etkin olmayan, içinde kullanıcı emeği bulunmayan. Yoksa null. */
  function evict(recs, active, limit) {
    if (recs.length <= limit) return null;
    const free = recs.filter((r) => r.id !== active && !r.worth && !r.unsaved && !r.wsId && !r.path);
    if (!free.length) return null;
    return free.reduce((a, b) => (b.time < a.time ? b : a)).id;
  }
  /** Aynı molekülün açık olduğu sekme: düzenlenmemiş, bir projeye bağlı olmayan. */
  function sameMolecule(recs, key, ident) {
    const r = recs.find((x) => !x.wsId && !x.path && ((key && x.key === key) || (ident && x.ident === ident)));
    return r ? r.id : null;
  }
  /** Yinelenen başlıklara sıra numarası: Kafein, Kafein (2) … */
  function titles(recs) {
    const n = new Map();
    return recs.map((r) => {
      const k = (n.get(r.title) || 0) + 1;
      n.set(r.title, k);
      return k > 1 ? `${r.title} (${k})` : r.title;
    });
  }

  function create(o) {
    const A = o.api;
    const store = o.storage || null;
    const limit = o.limit || 40;
    let recs = [];
    let active = null;
    const closed = [];
    const pend = new Set(); // diske yazılmayı bekleyen sekmeler
    let timer = 0;
    let indexDirty = false;
    let chain = Promise.resolve();
    const run = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
    const rec = (id) => recs.find((r) => r.id === id) || null;

    const bar = o.bar || M3D.Tabs.create({
      host: o.host,
      label: 'Açık moleküller',
      addTitle: 'Yeni sekme (Ctrl+T)',
      onActivate: (id) => activate(id),
      onClose: (id) => close(id),
      onAdd: () => blank(),
      onMove: (ids) => { recs.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); indexDirty = true; draw(); schedule(); },
      menu: (id) => {
        const i = recs.findIndex((r) => r.id === id);
        return [
          { label: 'Yeni sekme', key: 'Ctrl+T', run: () => blank() },
          { label: 'Sekmeyi çoğalt', disabled: recs[i].blank, run: () => duplicate(id) },
          'sep',
          { label: 'Kapat', key: 'Ctrl+W', run: () => close(id) },
          { label: 'Diğer sekmeleri kapat', disabled: recs.length < 2, run: () => closeMany(recs.filter((r) => r.id !== id).map((r) => r.id)) },
          { label: 'Sağdaki sekmeleri kapat', disabled: i >= recs.length - 1, run: () => closeMany(recs.slice(i + 1).map((r) => r.id)) },
          'sep',
          { label: 'Kapatılan sekmeyi geri aç', key: 'Ctrl+Shift+T', disabled: !closed.length, run: () => reopen() },
        ];
      },
    });

    function make(over = {}) {
      return { id: uid(), title: T('Yeni sekme'), tip: '', icon: 'blank', key: null, ident: null, wsId: null, path: null, blank: true, worth: false, dirty: false, unsaved: false, doc: null, stored: false, time: Date.now(), ...over };
    }
    function setInfo(r, d) {
      const keys = ['title', 'tip', 'icon', 'key', 'ident', 'wsId', 'path', 'blank', 'worth', 'dirty', 'unsaved'];
      for (const k of keys) if (d[k] !== undefined && r[k] !== d[k]) { r[k] = d[k]; indexDirty = true; }
    }
    function draw() {
      const names = titles(recs);
      bar.set(recs.map((r, i) => ({ id: r.id, title: names[i], tip: r.tip || r.title, dirty: r.unsaved, icon: r.icon, busy: r.busy })), active);
    }
    /** Etkin sekmenin adı ve durumu canlı durumdan yenilenir. */
    function refresh() {
      const r = rec(active);
      if (!r) return;
      setInfo(r, A.describe());
      draw();
      if (indexDirty) schedule();
      A.changed && A.changed(recs);
    }
    /** Etkin sekmede bir şey değişti: diske yazılmak üzere işaretlenir. */
    function touch(id = active) {
      const r = rec(id);
      if (!r) return;
      pend.add(id);
      schedule(r.size > BIG ? 12000 : 1500);
    }

    /* ---------- saklama ---------- */
    const docOf = (r) => { const d = r.id === active ? A.capture() : r.doc; return d && A.finish ? A.finish(d, r.id) : d; };
    const indexOf = () => ({ active, order: recs.map((r) => r.id), items: Object.fromEntries(recs.map((r) => [r.id, { title: r.title, tip: r.tip, icon: r.icon, key: r.key, ident: r.ident, wsId: r.wsId, path: r.path, blank: r.blank, worth: r.worth, dirty: r.dirty, unsaved: r.unsaved, time: r.time }])) });
    function schedule(ms = 1500) {
      if (!store) return;
      if (timer) return;
      timer = setTimeout(() => { timer = 0; flush().catch(() => {}); }, ms);
    }
    function pending() {
      const out = [];
      for (const id of pend) {
        const r = rec(id);
        if (!r) continue;
        const d = docOf(r);
        if (!d) continue;
        const text = pack(d);
        r.size = text.length;
        if (r.stored && r.last === text) continue;
        out.push([r, text]);
      }
      pend.clear();
      return out;
    }
    let failed = false;
    async function flush() {
      if (!store) return;
      for (const [r, text] of pending()) {
        try {
          await store.write(r.id, text);
          r.stored = true;
          r.last = text.length < 2e5 ? text : null; // yalnız küçük belgelerin son hâli karşılaştırma için tutulur
        } catch (e) {
          pend.add(r.id);
          if (!failed) { failed = true; A.toast(`Açık sekmeler diske yazılamadı: ${(e && e.message) || e}`, 'error'); }
        }
      }
      if (indexDirty) {
        indexDirty = false;
        try { await store.setIndex(indexOf()); } catch { indexDirty = true; }
      }
    }
    /** Pencere kapanırken: etkin sekme (kamera dahil) ve bekleyenler tek seferde, beklenerek yazılır. */
    function flushSync() {
      if (!store || !store.flushSync || !recs.length) return;
      if (active) pend.add(active);
      const list = pending().map(([r, text]) => [r.id, text]);
      store.flushSync(list, indexOf());
      indexDirty = false;
    }

    /* ---------- sekme değiştirme ---------- */
    function stash() {
      const r = rec(active);
      if (!r) return;
      setInfo(r, A.describe());
      r.doc = A.capture();
      pend.add(r.id);
      r.time = Date.now();
    }
    async function load(r) {
      if (r.doc) return r.doc;
      if (r.blank || !r.stored || !store) return null;
      try {
        const d = await store.read(r.id);
        if (d) return d;
      } catch { /* aşağıda bildirilir */ }
      A.toast(T('Sekmenin kaydı okunamadı; dosyası silinmeden kenara ayrıldı.'), 'error');
      r.stored = false;
      return null;
    }
    function enter(r, doc) {
      active = r.id;
      r.time = Date.now();
      r.doc = null;
      indexDirty = true;
      const ok = A.apply(doc || null, r.id);
      refresh();
      schedule();
      return ok;
    }
    function activate(id) {
      return run(async () => {
        if (id === active) return true;
        const r = rec(id);
        if (!r) return false;
        const slow = !r.doc && r.stored;
        if (slow) A.busy(true);
        let doc;
        try { doc = await load(r); } finally { if (slow) A.busy(false); }
        if (!rec(id)) return false;
        stash();
        return enter(r, doc) !== false;
      });
    }
    /** Yeni içerik için sekme hazırlar: etkin sekme boşsa o, değilse yenisi. undo(): yükleme olmazsa önceki sekmeye döner. */
    function fresh() {
      const cur = rec(active);
      if (cur && A.describe().blank) return { id: active, undo() {} };
      const prev = active;
      if (cur) stash();
      const r = make();
      recs.push(r);
      enter(r, null);
      const old = evict(recs, active, limit);
      if (old) drop(old);
      return {
        id: r.id,
        undo() {
          recs = recs.filter((x) => x !== r);
          const p = rec(prev);
          if (p) enter(p, p.doc); else blankNow();
        },
      };
    }
    function blankNow() {
      const r = make();
      recs.push(r);
      enter(r, null);
      return r.id;
    }
    function blank() {
      return run(async () => {
        const cur = rec(active);
        if (cur && A.describe().blank) { A.focusNew && A.focusNew(); return active; }
        if (cur) stash();
        const id = blankNow();
        A.focusNew && A.focusNew();
        return id;
      });
    }
    function drop(id) {
      const r = rec(id);
      if (!r) return;
      const i = recs.indexOf(r);
      const { doc } = r;
      if (!r.blank && doc) { closed.push({ info: { ...r, doc: null, last: null }, doc: A.finish ? A.finish(doc, id) : doc, i }); if (closed.length > CLOSED_MAX) closed.shift(); }
      recs.splice(i, 1);
      pend.delete(id);
      indexDirty = true;
      A.closed && A.closed(id);
      if (store) store.remove(id).catch(() => {});
    }

    /* ---------- kapatma ---------- */
    async function close(id, { ask = true } = {}) {
      const r = rec(id);
      if (!r) return true;
      if (id === active) setInfo(r, A.describe());
      if (ask && r.unsaved) {
        const ans = await A.askClose(r.title);
        if (ans === 'cancel') return false;
        if (ans === 'save' && !(await A.save(id))) return false;
      }
      return run(async () => {
        if (!rec(id)) return true;
        if (id === active) { stash(); } else if (!r.doc) r.doc = await load(r);
        const next = M3D.Tabs.nextAfterClose(recs.map((x) => x.id), id, active);
        const n = next && next !== active ? rec(next) : null;
        const doc = n ? await load(n) : null;
        const wasActive = id === active;
        drop(id);
        if (wasActive) { if (n) enter(n, doc); else blankNow(); } else { draw(); schedule(); }
        return true;
      });
    }
    async function closeMany(ids) {
      for (const id of ids) if (!(await close(id))) return false;
      return true;
    }
    function reopen() {
      return run(async () => {
        const c = closed.pop();
        if (!c) return false;
        const cur = rec(active);
        const onlyBlank = recs.length === 1 && cur && A.describe().blank;
        const r = { ...make(), ...c.info, id: uid(), doc: c.doc, stored: false, last: null };
        if (cur) stash();
        recs.splice(Math.min(c.i, recs.length), 0, r);
        if (onlyBlank) drop(cur.id);
        pend.add(r.id);
        enter(r, c.doc);
        return true;
      });
    }
    function duplicate(id) {
      return run(async () => {
        const r = rec(id);
        if (!r) return false;
        const src = r.id === active ? A.capture() : await load(r);
        if (!src) return false;
        const doc = JSON.parse(pack(A.finish ? A.finish(src, id) : src));
        doc.project = { ...(doc.project || {}), path: null, id: null, docNo: null };
        const n = make({ doc });
        stash();
        recs.splice(recs.indexOf(r) + 1, 0, n);
        pend.add(n.id);
        return enter(n, doc);
      });
    }

    /* ---------- açılış ---------- */
    /** Saklanan sekmeler geri gelir; önce yalnız etkin olan yüklenir. Geri gelen sekme sayısını döner. */
    async function restore({ all = true } = {}) {
      if (!store) return 0;
      let idx;
      try { idx = await store.index(); } catch { return 0; }
      const list = (idx.order || []).filter((id) => { const it = idx.items[id] || {}; return !it.blank && (all || it.unsaved); });
      for (const id of idx.order || []) if (!list.includes(id)) store.remove(id).catch(() => {});
      if (!list.length) return 0;
      recs = list.map((id) => { const it = idx.items[id] || {}; return make({ ...it, id, title: String(it.title || T('Adsız yapı')).slice(0, 160), blank: false, stored: true, time: Number(it.time) || 0 }); });
      active = null;
      const first = rec(idx.active) || recs[0];
      A.busy(true);
      let doc;
      try { doc = await load(first); } finally { A.busy(false); }
      enter(first, doc);
      return recs.length;
    }

    const step = (d) => { if (recs.length < 2) return Promise.resolve(false); const i = recs.findIndex((r) => r.id === active); return activate(recs[(i + d + recs.length) % recs.length].id); };

    return {
      bar, activate, blank, fresh, close, reopen, duplicate, restore, refresh, touch, flush, flushSync, draw,
      next: () => step(1), prev: () => step(-1),
      start() { if (!recs.length) blankNow(); },
      find: (fn) => { const r = recs.find(fn); return r ? r.id : null; },
      same: (key, ident) => sameMolecule(recs, key, ident),
      get: (id) => rec(id),
      /** Etkin olmayan sekmenin belgesinde değişiklik (ör. arka planda biten hesap, rapor kaydı). */
      async edit(id, fn) {
        const r = rec(id);
        if (!r || id === active) return false;
        if (!r.doc) r.doc = await load(r);
        if (!r.doc) return false;
        fn(r.doc);
        setInfo(r, A.describe(r.doc));
        pend.add(id);
        draw();
        schedule();
        return true;
      },
      settle: () => chain,
      get active() { return active; },
      get list() { return recs.slice(); },
      get closed() { return closed.length; },
    };
  }

  M3D.Docs = { create, evict, sameMolecule, titles, pack };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Docs;
})(typeof window !== 'undefined' ? window : globalThis);
