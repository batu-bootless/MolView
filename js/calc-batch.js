/*
 * Tablodan toplu hesap: süzülmüş satırların 3B yapısını üretir, seçilen şablonla sıraya alır, biten her hesabın
 * sonucunu tabloya sütun olarak yazar.
 *
 *   const B = M3D.CalcBatch.create({ table, qm, engine, resolve, current, estimate, ready, onChange, toast });
 *   await B.prepare(onProgress) → { ok, bad }     satırların yapıları (3B, yük, çokluk)
 *   B.plan(seçim) → { model, jobs, skipped, seconds }   B.start(seçim)   B.stop()   B.state()
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (name, file) => M3D[name] || (typeof require === 'function' ? require(file) : null);
  const D = () => req('CalcData', './calc-data.js');
  const S = () => req('CalcSetup', './calc-setup.js');
  const R = () => req('CalcResults', './calc-results.js');
  const XE = () => req('CalcExcited', './calc-excited.js');
  const CR = () => req('CalcCorr', './calc-corr.js');
  const LY = () => req('CalcLayers', './calc-layers.js');

  const MAX = 500;                                   // bir seferde sıraya alınan satır
  const JOBS = ['sp', 'opt', 'optfreq', 'freq', 'td', 'polar'];
  const PICKS = ['quick-opt', 'quick-freq', 'hof', 'std-opt', 'accurate-sp', 'std-optfreq', 'solv-optfreq', 'uvvis'];
  const DONE = new Set(['done', 'error', 'cancelled', 'interrupted']);

  // Sütunlar: anahtar, başlık, ondalık, hangi iş türlerinde
  const COLS = [
    ['hof', 'ΔHf (kcal/mol)', 2, (m) => S().family(m.method) === 'nddo'],
    ['E', 'E (Eₕ)', 6, () => true],
    ['G', 'G (Eₕ)', 6, (m) => S().hasFreq(m.jobType)],
    ['H', 'H (Eₕ)', 6, (m) => S().hasFreq(m.jobType)],
    ['zpe', 'ZPE (kcal/mol)', 2, (m) => S().hasFreq(m.jobType)],
    ['imag', 'Sanal frekans', 0, (m) => S().hasFreq(m.jobType)],
    ['homo', 'HOMO (eV)', 3, (m) => m.method !== 'gfnff'],
    ['lumo', 'LUMO (eV)', 3, (m) => m.method !== 'gfnff'],
    ['gap', 'HOMO–LUMO (eV)', 3, (m) => m.method !== 'gfnff'],
    ['mu', 'Dipol (D)', 3, () => true],
    ['alpha', '⟨α⟩ (au)', 2, (m) => m.jobType === 'polar'],
    ['lam', 'λ en şiddetli (nm)', 1, (m) => m.jobType === 'td'],
    ['f', 'f', 4, (m) => m.jobType === 'td'],
  ];
  const columns = (m) => COLS.filter((c) => c[3](m)).map(([key, label, digits]) => ({ key, label, digits }));

  /** Mol dosyasından atomlar, biçimsel yük ve yapının üç boyutlu olup olmadığı. */
  function readMol(text) {
    const L = String(text || '').split(/\r?\n/);
    const i0 = L.findIndex((l) => /V2000/.test(l));
    if (i0 < 0) return null;
    const n = parseInt(L[i0].slice(0, 3), 10);
    const atoms = [];
    let charge = 0;
    const OLD = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 };
    let old = 0;
    for (let i = 1; i <= n; i++) {
      const l = L[i0 + i] || '';
      const el = l.slice(31, 34).trim();
      const p = [l.slice(0, 10), l.slice(10, 20), l.slice(20, 30)].map(Number);
      if (!el || !p.every(Number.isFinite)) return null;
      atoms.push([el === 'D' || el === 'T' ? 'H' : el, ...p]);
      old += OLD[parseInt(l.slice(36, 39), 10)] || 0;
    }
    let seen = false;
    for (const l of L) {
      if (!l.startsWith('M  CHG')) continue;
      seen = true;
      const v = l.slice(9).trim().split(/\s+/).map(Number);
      for (let k = 1; k < v.length; k += 2) charge += v[k];
    }
    if (!seen) charge = old;
    const flat = atoms.every((a) => Math.abs(a[3]) < 0.05);
    return { atoms, charge, solid: !flat && atoms.some((a) => a[0] === 'H') };
  }

  /** Atomlar üst üste biniyorsa (birden çok parçalı yapı) en kısa uzaklık. */
  function closest(atoms) {
    let m = Infinity;
    for (let i = 0; i < atoms.length; i++) for (let j = 0; j < i; j++) m = Math.min(m, Math.hypot(atoms[i][1] - atoms[j][1], atoms[i][2] - atoms[j][2], atoms[i][3] - atoms[j][3]));
    return m;
  }

  /** Satıra uygulanacak kurulum: yapıya özgü ayarlar taşınmaz. */
  function modelFor(pick, current) {
    const s = S();
    let m;
    if (pick === 'current') m = JSON.parse(JSON.stringify(current || s.defaultModel()));
    else {
      const t = D().TEMPLATES.find((x) => x.id === pick);
      if (!t) return null;
      m = s.applyTemplate(s.defaultModel(), t);
    }
    if (LY()) { LY().resetStructure(m); m.layersOn = false; }
    if (CR()) CR().resetStructure(m);
    m.isotopes = '';
    return m;
  }

  /** Bitmiş hesabın tablo değerleri. */
  function values(rec) {
    const out = {};
    const by = new Map(R().extractSummary(rec).map((r) => [r.key, r.value]));
    const put = (k, v) => { if (Number.isFinite(v)) out[k] = v; };
    put('hof', by.get('hof')); put('E', by.get('total')); put('G', by.get('G')); put('H', by.get('H'));
    put('zpe', by.has('zpe') ? by.get('zpe') * 627.5094740631 : NaN);
    put('imag', by.get('imag')); put('homo', by.get('homo')); put('lumo', by.get('lumo')); put('gap', by.get('gap'));
    put('mu', by.get('dipole')); put('alpha', by.get('alpha'));
    const xd = XE() && XE().extract(rec);
    if (xd && xd.done && (xd.states || []).length) {
      const s = xd.states.reduce((a, b) => ((b.f || 0) > (a.f || 0) ? b : a));
      put('lam', s.nm); put('f', s.f);
    }
    return out;
  }

  function create({ table: source, qm, engine, resolve, current, estimate, ready, onChange, toast }) {
    let table = source;           // hazırlanan tablo sayfası (js/table.js bind); sayfa değişse de değerler oraya yazılır
    let geo = new Map();          // satır → { atoms, charge, mult } ya da { err }
    let run = null;               // { ids: Map(id → [satır…]), total, done, failed, stopped, label }
    const last = new Map();       // iş kimliği → son durum satırı (gönderme yanıtından önce gelebilir)
    let marked = null; // "sürüyor" işareti konan sayfa
    const changed = () => {
      if (busy() && !marked && table.setBusy) { marked = table; marked.setBusy(true); } else if (!busy() && marked) { marked.setBusy(false); marked = null; }
      if (onChange) onChange();
    };

    async function structure(r) {
      const key = `${r.input}|${r.smiles}`;
      const old = geo.get(r.id);
      if (old && old.key === key) return old;
      let g;
      try {
        let block = /V2000/.test(r.input) ? r.input : '';
        let m = block ? readMol(block) : null;
        if (!m || !m.solid) {
          let smi = r.smiles;
          if (!block && !smi) { const x = await resolve(r.input); smi = x && x.smiles; if (smi) r.smiles = smi; }
          if (!block && !smi) throw new Error('Ad çözümlenemedi');
          const E = engine();
          if (!E) throw new Error('Kimya motoru hazır değil');
          m = readMol((await E.to3D(block || smi, r.name)).molblock);
        }
        if (!m || !m.atoms.length) throw new Error('Yapı okunamadı');
        if (closest(m.atoms) < 0.5) throw new Error('Atomlar üst üste biniyor (birden çok parça?)');
        g = { atoms: m.atoms, charge: m.charge, mult: S().electrons(m.atoms.map((a) => a[0]), m.charge) % 2 ? 2 : 1 };
      } catch (e) {
        g = { err: String((e && e.message) || e) };
      }
      g.key = key;
      geo.set(r.id, g);
      return g;
    }

    /** Görünen satırların yapılarını hazırlar (aynı anda dört satır). */
    async function prepare(onProgress) {
      if (source.bind && !busy()) { const t = source.bind(); if (t.id !== table.id) geo = new Map(); table = t; }
      const rows = table.batchRows().slice(0, MAX);
      let k = 0;
      let done = 0;
      const lane = async () => { while (k < rows.length) { const r = rows[k++]; await structure(r); done += 1; if (onProgress) onProgress(done, rows.length); } };
      await Promise.all([lane(), lane(), lane(), lane()]);
      return { ok: rows.filter((r) => !geo.get(r.id).err).length, bad: rows.filter((r) => geo.get(r.id).err).length };
    }

    function plan(pick) {
      const base = modelFor(pick, current && current());
      const jobs = [];
      const skipped = [];
      if (!base || !JOBS.includes(base.jobType)) return { model: base, jobs, skipped, seconds: 0, error: 'Bu iş türü toplu çalıştırılamaz' };
      let seconds = 0;
      for (const r of table.batchRows().slice(0, MAX)) {
        const g = geo.get(r.id);
        if (!g) continue;
        if (g.err) { skipped.push({ row: r, msg: g.err }); continue; }
        const mol = { atoms: g.atoms, charge: g.charge, mult: g.mult, title: r.name || r.smiles || `Satır ${r.id}` };
        const model = { ...base, charge: g.charge, mult: g.mult };
        const v = S().validate(model, mol);
        if (v.errors.length) { skipped.push({ row: r, msg: v.errors[0].msg }); continue; }
        const e = estimate ? estimate(model, mol) : null;
        if (e && Number.isFinite(e.seconds)) seconds += e.seconds;
        jobs.push({ row: r, model, mol });
      }
      return { model: base, jobs, skipped, seconds };
    }

    const STATE = { queued: 'Sırada', preparing: 'Hazırlanıyor', running: 'Sürüyor', done: 'Bitti', error: 'Hata', cancelled: 'İptal edildi', interrupted: 'Yarıda kaldı' };
    /** İşin durumunu satırlarına yazar (aynı molekül tabloda birden çok satırda olabilir: tek hesap, hepsine yazılır). */
    async function apply(id, st) {
      const own = run;
      const rows = ((own && own.ids.get(id)) || []).filter((row) => !(row.calc && row.calc.id === id && DONE.has(row.calc.status)));
      if (!rows.length) return;
      const note = st.error ? st.error.msg || st.error.code || '' : '';
      for (const row of rows) table.setCalc(row.id, { id, status: st.status, text: STATE[st.status] || st.status, note });
      if (!DONE.has(st.status)) { changed(); return; }
      if (st.status === 'done') {
        const rec = await qm.get(id).catch(() => null);
        if (rec && !rec.error) { const v = values(rec); for (const row of rows) table.setCalc(row.id, { id, status: 'done', text: STATE.done, values: v }); }
      } else own.failed += rows.length;
      own.done += rows.length;
      finish(own);
    }
    function finish(own) {
      if (own.done >= own.total && !own.sending && !own.ended) {
        own.ended = true;
        if (toast) toast(own.stopped ? 'Toplu hesap durduruldu.' : `Toplu hesap bitti: ${own.total - own.failed} başarılı${own.failed ? `, ${own.failed} başarısız` : ''}.`, own.failed && !own.stopped ? 'error' : 'info');
      }
      changed();
    }
    if (qm && qm.onProgress) {
      qm.onProgress((m) => {
        if (!m || m.kind !== 'update' || !m.row) return;
        const st = { ...(last.get(m.row.id) || {}), ...m.row };
        last.set(m.row.id, st);
        if (run && run.ids.has(m.row.id) && st.status) apply(m.row.id, st);
      });
    }

    async function start(pick) {
      if (busy()) throw new Error('Toplu hesap sürüyor');
      if (ready && !(await ready())) throw new Error('Hesap motorları hazır değil; Ayarlar › Hesap motorları bölümüne bakın.');
      const p = plan(pick);
      if (p.error) throw new Error(p.error);
      if (!p.jobs.length) throw new Error(p.skipped.length ? p.skipped[0].msg : 'Hesaplanacak satır yok');
      const label = S().methodLabel(p.model);
      table.setCalcColumns(columns(p.model), label);
      for (const s of p.skipped) table.setCalc(s.row.id, { status: 'skipped', text: 'Atlandı', note: s.msg });
      for (const j of p.jobs) table.setCalc(j.row.id, { status: 'queued', text: STATE.queued });
      run = { ids: new Map(), total: p.jobs.length, done: 0, failed: 0, stopped: false, ended: false, label, sending: true };
      changed();
      for (const j of p.jobs) {
        if (run.stopped) { run.done += 1; table.setCalc(j.row.id, { status: 'cancelled', text: STATE.cancelled }); continue; }
        const spec = S().buildSpec(j.model, j.mol);
        const r = await qm.submit(spec).catch((e) => ({ error: (e && e.message) || String(e) }));
        const id = r && (r.id || r.duplicate);
        if (!id) { run.done += 1; run.failed += 1; table.setCalc(j.row.id, { status: 'error', text: STATE.error, note: (r && r.error) || '' }); continue; }
        run.ids.set(id, [...(run.ids.get(id) || []), j.row]);
        table.setCalc(j.row.id, { id, status: 'queued', text: STATE.queued });
        const st = last.get(id) || (r.duplicate ? { status: r.status } : null);
        if (st && st.status) await apply(id, st);
        if (run.stopped && r.id) await qm.cancel(id).catch(() => null);
      }
      run.sending = false;
      finish(run);
      return { total: run.total, skipped: p.skipped.length };
    }

    async function stop() {
      if (!run) return;
      run.stopped = true;
      const open = [...run.ids].filter(([, rows]) => rows.some((row) => row.calc && !DONE.has(row.calc.status))).map(([id]) => id);
      for (const id of open.reverse()) await qm.cancel(id).catch(() => null);
      changed();
    }
    const busy = () => !!(run && (run.sending || run.done < run.total));
    const say = (t) => (table.setStatus || source.setStatus || (() => {}))(t);
    const state = () => (run ? { busy: busy(), total: run.total, done: run.done, failed: run.failed, label: run.label, stopped: run.stopped } : null);
    return { prepare, plan, start, stop, state, say, owns: (id) => !!(run && run.ids.has(id)), clear: () => { geo = new Map(); if (!busy()) run = null; } };
  }

  M3D.CalcBatch = { create, readMol, closest, modelFor, columns, values, PICKS, JOBS, MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcBatch;
})(typeof window !== 'undefined' ? window : globalThis);
