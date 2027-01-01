/*
 * Serbest enerji oturumu (saf; DOM yok). Dosyalar, değişken dizileri ve çözümlemeler burada tutulur. Hem iş parçacığında
 * (js/fel-worker.js) hem Node testlerinde aynı sınıf çalışır.
 *
 *   s = new FelSession({ onProgress(oran, metin), pause })
 *   await s.open({ id, name, top, trajs })        yapı + yörünge(ler); uyum denetimi bilgisi döner
 *   await s.attach({ id, kind, … })               sütunlu dosya, tepe dosyası, şemsiye pencereleri, ABF ızgarası
 *   await s.series({ ids, defs, range })          değişken dizileri (önbellekli, kare kare; bütün yörünge belleğe alınmaz)
 *   await s.analyze({ ids, defs, axes, cfg })     yüzey, havzalar, engeller, yakınsama, belirsizlik, geçişler, temsilciler
 *   await s.frames({ id, list }) · s.profile · s.hash · s.nearest
 *
 * Birden çok koşul birlikte çözümlenirken eksenler ortaktır; PCA/TICA yönleri bütün koşulların birleşik verisinden bulunur
 * (ayrı ayrı bulunan bileşenler karşılaştırılamaz).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (k, f) => M3D[k] || (typeof require === 'function' ? require(f) : null);
  const IO = req('FelIO', './fel-io.js'); const CV = req('FelCV', './fel-cv.js'); const C = req('FelCore', './fel-core.js'); const A = req('FelAnalysis', './fel-analysis.js');
  const fail = (m, c = 'E_INPUT') => { throw new IO.FelError(m, c); };
  const MAX_FEATURE_BYTES = 1.2e9;
  const CACHE_BYTES = 4e8;
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  /** Dosyadaki "SET min_ad / max_ad" satırlarından dönem: 'deg', 'rad' ya da '' (bilinmiyor ya da dönemsiz). */
  const periodOf = (set, name) => { const a = Number(set && set[`min_${name}`]); const b = Number(set && set[`max_${name}`]); if (Math.abs(a + 180) < 1e-6 && Math.abs(b - 180) < 1e-6) return 'deg'; return Math.abs(a + Math.PI) < 1e-3 && Math.abs(b - Math.PI) < 1e-3 ? 'rad' : ''; };

  /* ---------- SHA-256 (parça parça; büyük dosya belleğe alınmaz) ---------- */
  const K256 = (() => { const k = []; const p = (n) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; }; for (let n = 2; k.length < 64; n++) if (p(n)) k.push(((Math.cbrt(n) % 1) * 2 ** 32) | 0); return Int32Array.from(k); })();
  function sha256() {
    const H = Int32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19); const W = new Int32Array(64); const buf = new Uint8Array(64); let fill = 0; let total = 0;
    const block = (d, o) => {
      for (let i = 0; i < 16; i++, o += 4) W[i] = (d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3];
      for (let i = 16; i < 64; i++) { const x = W[i - 15]; const y = W[i - 2]; W[i] = (W[i - 16] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + W[i - 7] + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0; }
      let [a, b, c, d1, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) { const t = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K256[i] + W[i]) | 0; const u = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0; h = g; g = f; f = e; e = (d1 + t) | 0; d1 = c; c = b; b = a; a = (t + u) | 0; }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d1; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    };
    const api = {
      update(d) { total += d.length; let i = 0; if (fill) { while (fill < 64 && i < d.length) buf[fill++] = d[i++]; if (fill < 64) return api; block(buf, 0); fill = 0; } for (; i + 64 <= d.length; i += 64) block(d, i); while (i < d.length) buf[fill++] = d[i++]; return api; },
      hex() { const n = total; const pad = new Uint8Array(((fill < 56 ? 56 : 120) - fill) + 8); pad[0] = 0x80; const v = new DataView(pad.buffer); v.setUint32(pad.length - 8, Math.floor((n * 8) / 2 ** 32)); v.setUint32(pad.length - 4, (n * 8) >>> 0); api.update(pad); return Array.from(H, (x) => (x >>> 0).toString(16).padStart(8, '0')).join(''); },
    };
    return api;
  }

  /* ---------- hazır değişken önerileri ---------- */
  function suggest(top) {
    const out = []; const has = (q) => { try { return CV.resolve(top, q).length; } catch { return 0; } };
    const T = CV.torsions(top); const ca = has('protein ve ad CA'); const lig = has('ligand');
    const no = (l) => l.map((i) => `no ${i + 1}`); const tors = (t) => { const [a, b, c, d] = no(t.atoms); return { type: 'dihedral', label: t.label, sels: { a, b, c, d }, params: {} }; };
    if (ca >= 4) {
      out.push({ name: 'RMSD × dönme yarıçapı', defs: [{ type: 'rmsd', sels: { a: 'protein ve ad N+CA+C+O' }, params: { ref: top.hasXYZ ? 'top' : 'frame', frame: 1 } }, { type: 'rg', sels: { a: 'protein' }, params: {} }] });
      if (ca <= CV.MAX_FEATURES / 3) out.push({ name: 'PC1 × PC2', defs: [1, 2].map((k) => ({ type: 'pca', label: `PC${k}`, sels: { a: 'protein ve ad CA' }, params: { features: 'cart', component: k } })) });
      if (ca <= CV.MAX_FEATURES / 4) out.push({ name: 'tIC1 × tIC2', defs: [1, 2].map((k) => ({ type: 'tica', label: `tIC${k}`, sels: { a: 'protein' }, params: { features: 'tors', component: k, lag: 10 } })) });
    }
    if (lig && ca) out.push({ name: 'Ligand uzaklığı × temas sayısı', defs: [{ type: 'ligdist', sels: { a: 'ligand', b: 'protein ve ad CA' }, params: {} }, { type: 'contacts', sels: { a: 'protein ve ağır', b: 'ligand ve ağır' }, params: { cut: 4.5 } }] });
    if (ca < 4 && has('ağır') >= 4) out.push({ name: 'RMSD × dönme yarıçapı', defs: [{ type: 'rmsd', sels: { a: 'ağır' }, params: { ref: top.hasXYZ ? 'top' : 'frame', frame: 1 } }, { type: 'rg', sels: { a: 'hepsi' }, params: {} }] });
    const by = new Map(); for (const t of T) if (t.kind === 'φ' || t.kind === 'ψ') { if (!by.has(t.res)) by.set(t.res, {}); by.get(t.res)[t.kind] = t; }
    for (const r of by.values()) if (r.φ && r.ψ && out.length < 40) out.push({ name: `${r.φ.label} × ${r.ψ.label.split(' ')[0]}`, defs: [tors(r.φ), tors(r.ψ)] });
    const tau = T.filter((t) => t.kind === 'τ'); for (let i = 0; i < Math.min(tau.length, 6); i++) out.push({ name: tau[i].label, defs: [tors(tau[i])] });
    if (tau.length > 1) out.push({ name: `${tau[0].label} × ${tau[1].label}`, defs: [tors(tau[0]), tors(tau[1])] });
    return out;
  }

  class FelSession {
    constructor({ onProgress = null, pause = null } = {}) { this.D = new Map(); this.cache = new Map(); this.bytes = 0; this.onProgress = onProgress; this.pause = pause; this.ver = 0; this.ctl = { cancelled: false }; this.last = 0; }

    /** İlerleme bildirir ve iptal isteğinin işlenebilmesi için arada bir sırayı bırakır. */
    async tick(p, msg) {
      const now = Date.now();
      if (now - this.last > 40) { this.last = now; if (this.onProgress) this.onProgress(p, msg); if (this.pause) await this.pause(); }
      if (this.ctl.cancelled) fail('İşlem iptal edildi.', 'E_CANCEL');
    }
    get(id) { return this.D.get(id) || fail('Veri kümesi bulunamadı.', 'E_DATASET'); }
    put(key, v, bytes) { this.cache.set(key, { v, bytes }); this.bytes += bytes; for (const [k, e] of this.cache) { if (this.bytes <= CACHE_BYTES || k === key) break; this.cache.delete(k); this.bytes -= e.bytes; } return v; }
    hit(key) { const e = this.cache.get(key); if (!e) return null; this.cache.delete(key); this.cache.set(key, e); return e.v; }
    drop(id) { for (const [k, e] of this.cache) if (k.includes(`"${id}"`)) { this.cache.delete(k); this.bytes -= e.bytes; } }

    async open({ id, name, top = null, trajs = [], memory = null }) {
      const d = { id, name: name || id, top: null, parts: [], table: null, hills: null, windows: null, grid: null, files: [], issues: [], ver: ++this.ver };
      if (top) { const src = top.raw != null ? IO.source(top.raw, top.name) : null; d.top = await IO.topology(top.text != null ? top.text : src, top.name); d.files.push({ role: 'topoloji', name: top.name, size: top.text != null ? top.text.length : src.size, src, text: top.text }); }
      if (memory) { const t = memory.times ? Float64Array.from(memory.times) : null; d.parts.push({ name: memory.name || d.name, traj: IO.memory(memory.frames, { name: memory.name, times: t }) }); }
      const ctl = () => this.ctl; const signal = { get aborted() { return ctl().cancelled; } };
      for (let i = 0; i < trajs.length; i++) {
        const t = trajs[i]; const src = IO.source(t.raw, t.name);
        const traj = await IO.trajectory(src, { name: t.name, top: d.top, onProgress: (p) => this.onProgress && this.onProgress((i + p) / trajs.length, `${t.name} taranıyor`), signal });
        d.parts.push({ name: t.name, traj }); d.files.push({ role: 'yörünge', name: t.name, size: src.size, src });
        await this.tick((i + 1) / trajs.length, t.name);
      }
      // Topoloji verilmediyse ve yörünge metin biçimindeyse (PDB, GRO, XYZ) ilk kare topoloji olarak okunur
      if (!d.top && trajs.length && /\.(pdb|ent|gro|xyz)$/i.test(trajs[0].name || '')) { const src = IO.source(trajs[0].raw, trajs[0].name); d.top = await IO.topology(src, trajs[0].name); d.issues.push({ level: 'info', code: 'TOPSELF', msg: 'Yapı bilgisi yörünge dosyasının ilk karesinden alındı.' }); }
      if (d.parts.length && !d.top) fail('Yörünge için yapı dosyası (topoloji) gerekli: PDB, mmCIF, GRO, PSF ya da PRMTOP seçin. Atom sırası tahmin edilmez.', 'E_TOPOLOGY');
      let dt = null; let ok = true;
      for (const p of d.parts) { const v = await IO.validate(d.top, p.traj); ok = ok && v.ok; for (const q of v.issues) if (!d.issues.some((x) => x.msg === q.msg)) d.issues.push({ ...q, file: d.parts.length > 1 ? p.name : undefined }); p.dt = v.dt; if (v.dt) { if (dt && Math.abs(v.dt - dt) > 1e-3 * dt) d.issues.push({ level: 'warn', code: 'DTMIX', msg: `Yörüngelerin kare aralığı farklı (${dt} ve ${v.dt} ps); geçiş hızı ve TICA için aynı aralık gerekir.` }); dt = dt || v.dt; } }
      d.ok = ok; d.dt = dt; d.start = []; let n = 0; for (const p of d.parts) { d.start.push(n); n += p.traj.nFrames; } d.nFrames = n;
      this.D.set(id, d); this.drop(id);
      return this.info(id);
    }
    info(id) {
      const d = this.get(id); const res = new Map(); if (d.top) for (const a of d.top.atoms) res.set(`${a.chain}|${a.resi}|${a.resn}`, 1);
      return {
        id, name: d.name, ok: d.ok !== false, issues: d.issues, nFrames: d.nFrames, dt: d.dt, hasTime: d.parts.length ? d.parts.every((p) => p.traj.hasTime || p.traj.times) : !!(d.table && this.timeField(d.table) >= 0),
        parts: d.parts.map((p, i) => ({ name: p.name, format: p.traj.format, frames: p.traj.nFrames, start: d.start[i], dt: p.dt })),
        top: d.top ? { name: d.top.name, format: d.top.format, atoms: d.top.atoms.length, residues: res.size, chains: [...new Set(d.top.atoms.map((a) => a.chain).filter(Boolean))], hasXYZ: d.top.hasXYZ, bonds: d.top.bonds.length, bondSource: d.top.bondSource, hydrogens: d.top.atoms.some((a) => a.elem === 'H') } : null,
        table: d.table ? { name: d.table.name, fields: d.table.fields, periods: d.table.fields.map((q) => periodOf(d.table.set, q)), n: d.table.n, dropped: d.table.dropped, link: d.table.link } : null,
        hills: d.hills ? { name: d.hills.name, names: d.hills.names, n: d.hills.n, biasf: d.hills.biasf, kernel: d.hills.kernel, periodic: d.hills.periodic, sigma: d.hills.sigma ? d.hills.sigma.map((s) => s[0]) : null, height: [d.hills.height[0], d.hills.height[d.hills.n - 1]], pace: d.hills.n > 1 ? (d.hills.time[d.hills.n - 1] - d.hills.time[0]) / (d.hills.n - 1) : null, tEnd: d.hills.time[d.hills.n - 1], range: d.hills.centers.map((c, i) => { let a = Infinity; let b = -Infinity; for (const v of c) { if (v < a) a = v; if (v > b) b = v; } const s = d.hills.sigma ? d.hills.sigma[i][0] : 0; return [a - 3 * s, b + 3 * s]; }) } : null,
        windows: d.windows ? { n: d.windows.length, D: d.windows[0].center.length, list: d.windows.map((w) => ({ name: w.name, center: w.center, k: w.k, n: w.s[0].length, T: w.T })), fields: d.windows.fields, cvs: d.windows.cvs } : null,
        grid: d.grid ? { axes: d.grid.axes, samples: d.grid.count ? d.grid.count.reduce((a, b) => a + b, 0) : null } : null,
        files: d.files.map((f) => ({ role: f.role, name: f.name, size: f.size, sha256: f.sha256 || null })),
        suggestions: d.top && d.parts.length ? suggest(d.top) : [],
      };
    }
    timeField(t) { return t.fields.findIndex((f) => /^(time|zaman|t|t\/ps|time\s*\(ps\)|step|adım)$/i.test(f)); }

    async attach(o) {
      let d = this.D.get(o.id); if (!d) { d = { id: o.id, name: o.name || o.id, top: null, parts: [], files: [], issues: [], start: [], nFrames: 0, dt: null, ok: true, ver: ++this.ver }; this.D.set(o.id, d); }
      const E = { 'kJ/mol': 1, 'kcal/mol': C.KCAL }; const addFile = (role, name, text) => { d.files = d.files.filter((f) => f.role !== role || role === 'pencere'); d.files.push({ role, name, size: text.length, text }); };
      if (o.kind === 'table') {
        const t = { ...IO.table(o.text), name: o.file }; if (d.parts.length) t.link = this.link(d, t); else { d.nFrames = t.n; const k = this.timeField(t); d.dt = k >= 0 && t.n > 1 && !/step|adım/i.test(t.fields[k]) ? (t.cols[k][t.n - 1] - t.cols[k][0]) / (t.n - 1) : null; }
        d.table = t; addFile('sütunlu dosya', o.file, o.text); if (t.dropped) d.issues.push({ level: 'warn', code: 'ROWS', msg: `${o.file}: ${t.dropped} satır okunamadı ve atlandı.` });
      } else if (o.kind === 'hills') { d.hills = { ...IO.hills(o.text, { energy: o.energy || 'kJ/mol' }), name: o.file, energy: o.energy || 'kJ/mol' }; addFile('tepe dosyası', o.file, o.text); if (d.hills.dropped) d.issues.push({ level: 'warn', code: 'ROWS', msg: `${o.file}: ${d.hills.dropped} satır okunamadı ve atlandı.` }); } else if (o.kind === 'windows') {
        const L = o.list ? IO.windows(o.list) : o.windows; const D = L[0].center.length; const by = new Map(o.files.map((f) => [f.name, f])); const miss = L.filter((w) => !by.has(w.file)).map((w) => w.file);
        if (miss.length) fail(`Listedeki ${miss.length} pencere dosyası seçilmedi: ${miss.slice(0, 5).join(', ')}${miss.length > 5 ? ' …' : ''}.`, 'E_WINDOW');
        const kf = E[o.energy || 'kJ/mol']; if (!kf) fail('Enerji birimi tanınmadı.');
        let fields = null; let set = null;
        d.windows = L.map((w) => { const t = IO.table(by.get(w.file).text); if (!fields) { fields = t.fields; set = t.set; } const c = o.columns && o.columns.length === D ? o.columns : Array.from({ length: D }, (_v, i) => i + (t.cols.length > D ? 1 : 0)); if (c.some((i) => !t.cols[i])) fail(`${w.file}: beklenen sütun yok.`, 'E_WINDOW'); return { name: w.file, center: w.center, k: w.k.map((v) => v * kf * (o.half === false ? 2 : 1)), T: w.temperature, s: c.map((i) => t.cols[i]) }; });
        d.windows.fields = fields; const first = o.columns && o.columns.length === D ? o.columns : Array.from({ length: D }, (_v, i) => i + (fields.length > D ? 1 : 0)); d.windows.cvs = first.map((i) => ({ label: fields[i], unit: typeof set[`unit_${fields[i]}`] === 'string' ? set[`unit_${fields[i]}`] : '', period: periodOf(set, fields[i]) })); d.files = d.files.filter((f) => f.role !== 'pencere'); for (const w of L) addFile('pencere', w.file, by.get(w.file).text); if (o.list) addFile('pencere listesi', o.file || 'pencereler.dat', o.list);
      } else if (o.kind === 'grid') { const g = IO.abf(o.grad, o.count); const f = E[o.energy || 'kJ/mol']; d.grid = { axes: g.axes, count: g.count, grad: g.grad.map((v) => v.map((x) => x * f)) }; addFile('gradyan ızgarası', o.file, o.grad); if (o.count) addFile('sayım ızgarası', o.countFile || 'count', o.count); } else fail('Bilinmeyen dosya türü.');
      d.ver = ++this.ver; this.drop(o.id);
      return this.info(o.id);
    }
    /** Sütunlu dosyanın satırlarını karelerle eşler: sayı aynıysa sırayla, değilse zamana göre. Tahminle doldurulmaz. */
    link(d, t) {
      if (t.n === d.nFrames) return { by: 'index', rows: null };
      const k = this.timeField(t); const T = []; for (const p of d.parts) { if (!p.traj.times) fail(`${t.name}: satır sayısı (${t.n}) kare sayısından (${d.nFrames}) farklı ve karelerin zamanı yok; eşleme yapılamıyor.`, 'E_MAP'); for (const v of p.traj.times) T.push(v); }
      if (k < 0 || d.parts.length > 1) fail(`${t.name}: satır sayısı (${t.n}) kare sayısından (${d.nFrames}) farklı; zaman sütunu bulunamadığı ya da birden çok yörünge olduğu için eşleme yapılamıyor.`, 'E_MAP');
      const rows = new Int32Array(d.nFrames).fill(-1); const tt = t.cols[k]; let j = 0; let miss = 0; const tol = Math.max(1e-6, 0.5 * Math.min(d.dt || Infinity, t.n > 1 ? (tt[t.n - 1] - tt[0]) / (t.n - 1) : Infinity) * 0.2 || 1e-3);
      for (let i = 0; i < T.length; i++) { while (j + 1 < t.n && Math.abs(tt[j + 1] - T[i]) <= Math.abs(tt[j] - T[i])) j++; if (Math.abs(tt[j] - T[i]) <= tol) rows[i] = j; else miss++; }
      if (miss > 0.05 * T.length) fail(`${t.name}: karelerin %${Math.round((100 * miss) / T.length)}'i için aynı zamanda satır yok; dosyalar aynı koşudan mı?`, 'E_MAP');
      return { by: 'time', rows, miss };
    }

    /* ---------- kare seçimi ---------- */
    select(d, range = {}) {
      const stride = Math.max(1, Math.round(range.stride || 1)); const disc = Math.min(0.95, Math.max(0, range.discard || 0)); const list = []; const parts = []; const src = d.parts.length ? d.parts.map((p, i) => [d.start[i], p.traj.nFrames]) : [[0, d.nFrames]];
      const lo = Math.max(1, Math.round(range.from || 1)) - 1; const hi = Math.min(d.nFrames, Math.round(range.to || d.nFrames));
      src.forEach(([a, n], i) => { const b = a + Math.floor(disc * n); const s = list.length; for (let g = b; g < a + n; g += stride) if (g >= lo && g < hi) list.push(g); if (list.length > s) parts.push({ at: s, part: i }); });
      if (!list.length) fail('Seçilen aralıkta kare kalmadı; atılan bölümü ya da adımı azaltın.', 'E_EMPTY');
      return { frames: Int32Array.from(list), starts: parts.map((p) => p.at), parts: parts.map((p) => p.part), stride, discarded: src.reduce((s, [, n]) => s + Math.floor(disc * n), 0) };
    }
    where(d, g) { let p = d.start.length - 1; while (p > 0 && d.start[p] > g) p--; return [p, g - d.start[p]]; }
    async read(d, g, un, out) { const [p, i] = this.where(d, g); const f = await d.parts[p].traj.frame(i, out); if (un && f.box) un(f); return f; }
    async reference(d, def, atomsHint) {
      const P = def.params || {}; const t = d.top;
      if (P.ref === 'frame') { const g = Math.round(P.frame || 1) - 1; if (g < 0 || g >= d.nFrames) fail(`Başvuru karesi 1–${d.nFrames} aralığında olmalı.`, 'E_REFERENCE'); const all = atomsHint || Int32Array.from(t.atoms, (_a, i) => i); const f = await this.read(d, g, CV.unwrapper(t, all)); return Float32Array.from(f.xyz); }
      return null;
    }
    usable(d) { if (d.ok === false) fail('Yapı ve yörünge uyuşmuyor; uyarılardaki sorunu giderip yeniden yükleyin.', 'E_MISMATCH'); }

    /* ---------- değişken dizileri ---------- */
    /** → [{ id, sel, time, cvs:[{label, unit, periodic, values, note, meta}] }] */
    async series({ ids, defs, range = {}, length = 'Å' }) {
      if (!defs || !defs.length) fail('En az bir değişken tanımlayın.');
      const out = ids.map((id) => { const d = this.get(id); this.usable(d); if (!d.nFrames) fail(`${d.name}: kare ya da satır yok.`, 'E_EMPTY'); return { id, name: d.name, sel: this.select(d, range), cvs: new Array(defs.length) }; });
      for (let s = 0; s < out.length; s++) await this.direct(out[s], defs, range, length, s / out.length, 1 / out.length);
      for (let k = 0; k < defs.length; k++) if (CV.byId(defs[k].type).projection) await this.projected(out, defs, k, range);
      for (let k = 0; k < defs.length; k++) if (defs[k].type === 'expression') for (const o of out) o.cvs[k] = this.formula(o, defs, k);
      for (const o of out) o.time = this.times(this.get(o.id), o.sel);
      return out;
    }
    times(d, sel) {
      if (d.parts.length) { if (!d.parts.every((p) => p.traj.times)) return null; const t = new Float64Array(sel.frames.length); sel.frames.forEach((g, i) => { const [p, l] = this.where(d, g); t[i] = d.parts[p].traj.times[l]; }); return t; }
      const k = this.timeField(d.table); return k < 0 ? null : Float64Array.from(sel.frames, (g) => d.table.cols[k][g]);
    }
    async direct(o, defs, range, length, p0, span) {
      const d = this.get(o.id); const todo = [];
      for (let k = 0; k < defs.length; k++) {
        const def = defs[k]; const D = CV.byId(def.type); if (D.projection || D.expression) continue;
        if (D.external) { o.cvs[k] = this.column(d, def, o.sel); continue; }
        if (!d.parts.length) fail(`${D.name}: yörünge gerekli; bu veri kümesinde yalnız sütunlu dosya var.`, 'E_TRAJECTORY');
        const key = JSON.stringify(['cv', o.id, d.ver, def.type, def.sels, def.params, range, length]); const h = this.hit(key);
        if (h) { o.cvs[k] = { ...h, label: def.label || h.auto }; continue; }
        todo.push([k, def, key]);
      }
      if (!todo.length) return;
      const C2 = [];
      for (const [k, def, key] of todo) {
        const ctx = { length, ref: await this.reference(d, def) };
        if (CV.byId(def.type).path) { const L = String((def.params || {}).frames || '').split(/[\s,;]+/).filter(Boolean).map(Number); if (L.some((g) => !(g >= 1 && g <= d.nFrames))) fail(`Başvuru kareleri 1–${d.nFrames} aralığında olmalı.`, 'E_REFERENCE'); const u = CV.unwrapper(d.top, CV.resolve(d.top, def.sels.a)); ctx.refs = []; for (const g of L) ctx.refs.push(Float32Array.from((await this.read(d, g - 1, u)).xyz)); }
        C2.push([k, CV.compile(d.top, { ...def, label: '' }, ctx), key, def]);
      }
      const atoms = Int32Array.from(new Set(C2.flatMap(([, c]) => Array.from(c.atoms)))); const un = CV.unwrapper(d.top, atoms); const n = o.sel.frames.length; const V = C2.map(() => new Float64Array(n)); const buf = new Float32Array(3 * d.top.atoms.length);
      for (let t = 0; t < n; t++) { const f = await this.read(d, o.sel.frames[t], un, buf); for (let c = 0; c < C2.length; c++) V[c][t] = C2[c][1].eval(f); if ((t & 15) === 0) await this.tick(p0 + (span * t) / n, `Değişkenler hesaplanıyor: ${o.name}, kare ${t + 1} / ${n}`); }
      C2.forEach(([k, c, key, def], i) => { const bad = V[i].findIndex((v) => !Number.isFinite(v)); if (bad >= 0) fail(`${c.label}: kare ${o.sel.frames[bad] + 1} için geçerli değer çıkmadı.`, 'E_CV'); const v = { type: c.type, auto: c.label, unit: c.unit, periodic: c.periodic, range: c.range, note: c.note, atoms: c.atoms, values: V[i] }; this.put(key, v, 8 * n); o.cvs[k] = { ...v, label: def.label || c.label }; });
    }
    column(d, def, sel, what = 'Sütun') {
      if (!d.table) fail(`${d.name}: sütunlu dosya yüklenmedi.`, 'E_TABLE');
      const P = def.params || {}; const i = d.table.fields.indexOf(P.field); if (i < 0) fail(`${what} bulunamadı: ${P.field || '(seçilmedi)'}. Dosyadaki sütunlar: ${d.table.fields.join(', ')}.`, 'E_TABLE');
      const r = d.table.link && d.table.link.rows; const y = new Float64Array(sel.frames.length); sel.frames.forEach((g, t) => { const q = r ? r[g] : g; y[t] = q < 0 ? NaN : d.table.cols[i][q]; });
      const per = P.period === 'rad' ? [-Math.PI, Math.PI] : P.period === 'deg' ? [-180, 180] : null;
      return { type: 'column', auto: P.field, label: def.label || P.field, unit: P.unit || (P.period === 'rad' ? 'rad' : P.period === 'deg' ? '°' : ''), periodic: per, range: null, note: null, atoms: new Int32Array(0), values: y };
    }
    formula(o, defs, k) {
      const def = defs[k]; const names = defs.map((_d, i) => `cv${i + 1}`); const f = CV.expression((def.params || {}).expr, names); const n = o.sel.frames.length; const v = new Float64Array(n);
      if (f.uses.includes(k)) fail('Formül kendi değişkenini kullanamaz.'); for (const u of f.uses) if (defs[u].type === 'expression') fail('Formül başka bir formülü kullanamaz.');
      const env = new Array(defs.length).fill(0); for (let t = 0; t < n; t++) { for (const u of f.uses) env[u] = o.cvs[u].values[t]; v[t] = f(env); }
      const per = f.uses.some((u) => o.cvs[u].periodic);
      return { type: 'expression', auto: def.params.expr, label: def.label || def.params.expr, unit: (def.params || {}).unit || '', periodic: null, range: null, note: per ? 'Formülde periyodik değişken var; sonuç ±180° sınırında sıçrayabilir.' : null, atoms: new Int32Array(0), values: v };
    }
    /** PCA / TICA: bütün koşulların birleşik verisinde tek bir yön kümesi bulunur, her koşul ona izdüşürülür. */
    async projected(out, defs, k, range) {
      const def = defs[k]; const P = def.params || {}; const comp = Math.max(1, Math.round(P.component || 1)); const ids = out.map((o) => o.id);
      const key = JSON.stringify(['proj', ...ids, ids.map((i) => this.get(i).ver), def.type, def.sels, P.features, P.lag, range]); let B = this.hit(key);
      if (!B) {
        const F = []; let n = 0; let tot = 0; let ref = null;
        for (const o of out) { const d = this.get(o.id); if (!d.parts.length) fail(`${CV.byId(def.type).name}: yörünge gerekli.`, 'E_TRAJECTORY'); const sel = CV.resolve(d.top, def.sels.a, 'Atomlar'); if (!ref && !d.top.hasXYZ) ref = Float32Array.from((await this.read(d, o.sel.frames[0], CV.unwrapper(d.top, sel))).xyz); const f = CV.features(d.top, def, { ref: F.length || ref ? ref : null }); if (F.length && (f.n !== n || f.labels.some((l, i) => l !== F[0].labels[i]))) fail('Koşulların atom seçimleri uyuşmuyor; ortak bileşen uzayı için aynı atomlar gerekir.', 'E_MISMATCH'); if (!F.length && !ref && d.top.hasXYZ) ref = Float32Array.from(d.top.atoms.flatMap((a) => [a.x, a.y, a.z])); n = f.n; tot += o.sel.frames.length; F.push(f); }
        const bytes = tot * n * 8; if (bytes > MAX_FEATURE_BYTES) fail(`${CV.byId(def.type).name} için ${(bytes / 1e9).toFixed(1)} GB bellek gerekir (${tot} kare × ${n} özellik). Kare adımını en az ${Math.ceil(bytes / MAX_FEATURE_BYTES)} katına çıkarın ya da seçimi daraltın.`, 'E_LIMIT');
        const X = new Float64Array(tot * n); const starts = []; let at = 0;
        for (let s = 0; s < out.length; s++) { const o = out[s]; const d = this.get(o.id); const un = CV.unwrapper(d.top, F[s].atoms); const buf = new Float32Array(3 * d.top.atoms.length); for (const q of o.sel.starts) starts.push(at + q); for (let t = 0; t < o.sel.frames.length; t++) { F[s].fill(await this.read(d, o.sel.frames[t], un, buf), X, (at + t) * n); if ((t & 15) === 0) await this.tick((at + t) / tot * 0.7, `Özellikler toplanıyor: kare ${at + t + 1} / ${tot}`); } at += o.sel.frames.length; }
        await this.tick(0.75, 'Bileşenler bulunuyor'); const m = Math.max(comp, 10);
        const r = def.type === 'pca' ? CV.pca(X, tot, n, m) : CV.tica(X, tot, n, P.lag || 10, m, starts);
        B = { r, labels: F[0].labels, atoms: F[0].atoms, n, tot }; this.put(key, B, 8 * tot * r.proj.length);
      }
      if (comp > B.r.proj.length) fail(`Yalnız ${B.r.proj.length} bileşen var.`);
      const v = B.r.vectors[comp - 1]; const top = Array.from(v, (x, i) => [Math.abs(x), i]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([, i]) => ({ label: B.labels[i], weight: v[i] })); const lam = B.r.values; let at = 0;
      for (const o of out) { const d = this.get(o.id); const n = o.sel.frames.length; const dt = d.dt ? d.dt * o.sel.stride : null; const lab = `${def.type === 'pca' ? 'PC' : 'tIC'}${comp}`; o.cvs[k] = { type: def.type, auto: lab, label: def.label || lab, unit: '', periodic: null, range: null, note: def.type === 'pca' ? `Varyansın %${(100 * B.r.explained[comp - 1]).toFixed(1)}'i` : B.r.timescales[comp - 1] ? `Gevşeme ${dt ? `${(B.r.timescales[comp - 1] * dt).toPrecision(3)} ps` : `${B.r.timescales[comp - 1].toPrecision(3)} kare`}` : null, atoms: B.atoms, values: B.r.proj[comp - 1].slice(at, at + n), meta: { features: B.n, explained: B.r.explained ? Array.from(B.r.explained).slice(0, 10) : null, eigen: Array.from(lam).slice(0, 10), timescales: B.r.timescales ? Array.from(B.r.timescales).slice(0, 10) : null, top, pooled: out.length } }; at += n; }
    }

    /* ---------- çözümleme ---------- */
    /**
     * cfg: { method, T, bins:[n,n], lo:[…], hi:[…], minCount, minDepth, smooth, boot, seed, weight:{field, kind, sign}, biasf,
     *        convention, rwmode, coreCut, repSel, reps, blockFrames }
     * axes: gösterilecek değişkenlerin defs içindeki sırası (1 ya da 2 tane)
     */
    async analyze({ ids, defs = [], axes: pick = [0, 1], range = {}, length = 'Å', cfg }) {
      const m = cfg.method; const E = C.byId(m); const T = Number(cfg.T); if (!(T > 0)) fail('Sıcaklık gerekli: kelvin cinsinden sıfırdan büyük bir değer girin.', 'E_TEMPERATURE');
      const t0 = Date.now(); let R;
      if (m === 'metad') R = [await this.runHills(ids[0], cfg, range)]; else if (m === 'wham' || m === 'mbar') R = [await this.runWindows(ids[0], cfg, range)]; else if (m === 'abf') R = [await this.runGrid(ids[0], cfg, range)]; else R = await this.runFrames(ids, defs, pick, range, length, cfg);
      for (const r of R) { r.method = m; r.methodName = E.name; r.formula = E.formula; r.T = T; r.kT = C.KB * T; r.seconds = (Date.now() - t0) / 1000; }
      return R;
    }
    axesFor(cols, cfg) {
      return cols.map((c, d) => {
        const n = Math.round((cfg.bins && cfg.bins[d]) || 50); const lo = cfg.lo && num(cfg.lo[d]) ? cfg.lo[d] : null; const hi = cfg.hi && num(cfg.hi[d]) ? cfg.hi[d] : null;
        if (c.periodic) return C.axis({ lo, hi, n, periodic: c.periodic });
        // Tamsayı değişken (temas, hidrojen bağı): aralık genişliği tamsayı olmalı, yoksa dolu-boş aralık deseni çıkar
        const all = c.parts; let int = true; let a = Infinity; let b = -Infinity; for (const y of all) for (const v of y) { if (v < a) a = v; if (v > b) b = v; if (int && v !== Math.round(v)) int = false; }
        if (!(b >= a)) fail(`${c.label}: geçerli değer yok.`);
        if (int && lo == null && hi == null) { const w = Math.max(1, Math.ceil((b - a + 1) / n)); const k = Math.max(2, Math.ceil((b - a + 1) / w)); return C.axis({ lo: a - 0.5, hi: a - 0.5 + k * w, n: k }); }
        return C.autoAxis([a, b], { n, lo, hi });
      });
    }
    async runFrames(ids, defs, pick, range, length, cfg) {
      const S = await this.series({ ids, defs, range, length }); const use = pick.filter((i) => i != null && i >= 0 && defs[i]); if (!use.length || use.length > 2) fail('Bir ya da iki eksen değişkeni seçin.');
      const ax = this.axesFor(use.map((i) => ({ label: S[0].cvs[i].label, periodic: S[0].cvs[i].periodic, parts: S.map((s) => s.cvs[i].values) })), cfg); const out = [];
      for (let s = 0; s < S.length; s++) {
        const o = S[s]; const d = this.get(o.id); const cvs = use.map((i) => o.cvs[i].values); const input = { cvs, axes: ax, T: Number(cfg.T), minCount: Math.max(1, Math.round(cfg.minCount || 1)) }; const p0 = s / S.length; const notes = [];
        if (cfg.method === 'weighted') Object.assign(input, this.weights(d, o.sel, cfg, input.T));
        if (cfg.method === 'metadrw') {
          const h = d.hills || fail(`${d.name}: tepe dosyası (HILLS) yüklenmedi.`, 'E_HILLS'); input.hills = h; input.biasf = cfg.biasf || undefined; input.convention = cfg.convention; input.mode = cfg.rwmode || 'rct'; input.time = o.time;
          input.biasCvs = h.names.map((nm) => this.column(d, { params: { field: (cfg.biasFields && cfg.biasFields[h.names.indexOf(nm)]) || nm } }, o.sel, 'Sapma değişkeninin sütunu').values);
          input.biasAxes = h.names.map((_n, i) => { const inf = this.info(o.id).hills; return h.periodic[i] ? C.axis({ n: 200, periodic: h.periodic[i] }) : C.axis({ lo: cfg.biasRange ? cfg.biasRange[i][0] : inf.range[i][0], hi: cfg.biasRange ? cfg.biasRange[i][1] : inf.range[i][1], n: h.names.length === 1 ? 400 : 150 }); });
        }
        if (cfg.method === 'histogram' && (d.hills || d.windows || d.grid || (d.table && d.table.fields.some((f) => /bias|sapma/i.test(f))))) notes.push({ level: 'warn', code: 'BIASED', msg: 'Bu veri kümesinde sapma (bias) bilgisi var ama ağırlıklandırma yapılmadı: gösterilen yüzey sapmalı dağılımdır, serbest enerji değildir. Yöntemi değiştirin.' });
        await this.tick(p0, `Yüzey kestiriliyor: ${o.name}`); input.onStep = null; const r = C.byId(cfg.method).estimate(input);
        const res = await this.post(r, { ...input, bins: r.bins, weights: r.weights }, o, d, cfg, use, notes, p0, 1 / S.length); res.id = o.id; res.name = o.name; res.series = { frames: o.sel.frames, starts: o.sel.starts, parts: o.sel.parts.map((i) => (d.parts[i] ? d.parts[i].name : d.name)), time: o.time, stride: o.sel.stride, discarded: o.sel.discarded, cvs: o.cvs.map((c) => ({ ...c, atoms: Array.from(c.atoms) })) }; res.use = use; out.push(res);
      }
      return out;
    }
    weights(d, sel, cfg, T) {
      const w = cfg.weight || {}; if (!w.field) fail('Ağırlık ya da sapma enerjisi sütununu seçin.', 'E_WEIGHTS');
      const y = this.column(d, { params: { field: w.field } }, sel, 'Ağırlık sütunu').values; const kT = C.KB * T; const f = { 'kJ/mol': 1 / kT, 'kcal/mol': C.KCAL / kT, kT: 1 }[w.unit || 'kJ/mol'];
      if (w.kind === 'weight') return { w: y }; if (w.kind === 'log') return { logw: y };
      return { logw: y.map((v) => v * f) };
    }
    /** Kestirimden sonraki ortak çözümleme: havza, engel, yakınsama, belirsizlik, geçiş, temsilci. */
    async post(r, input, o, d, cfg, use, notes, p0, span) {
      const shown = cfg.smooth > 0 ? A.smooth(r, cfg.smooth) : r; if (cfg.smooth > 0) notes.push({ level: 'info', code: 'SMOOTH', msg: `Yüzey görselleştirme için düzleştirildi (σ = ${cfg.smooth} aralık); ham değerler dışa aktarmada ayrıca yer alır.` });
      const B = A.basins(shown, { minDepth: cfg.minDepth || null }); const res = { F: shown.F, rawF: cfg.smooth > 0 ? r.F : null, P: shown.P, N: r.N, axes: r.axes.map((a, i) => ({ lo: a.lo, hi: a.hi, n: a.n, width: a.width, centers: a.centers, periodic: a.periodic, period: a.period, label: o ? o.cvs[use[i]].label : '', unit: o ? o.cvs[use[i]].unit : '' })), smooth: cfg.smooth || 0, samples: r.samples, outside: r.outside || 0, ess: r.ess || null, diagnostics: r.diagnostics, basins: B.list, label: B.label, minDepth: B.minDepth, islands: B.islands, pairs: A.pairs(shown, B), notes: [...notes, ...(r.notes || [])], gamma: r.gamma || null };
      if (r.axes.length === 2) res.marginals = [0, 1].map((k) => { const q = C.marginal(shown, k); return { F: q.F, P: q.P }; });
      if (!B.list.length) return res;
      const cv = input.cvs; const n = cv[0].length; const bl = A.blockSize(cv, r.axes); const blk = Math.max(1, Math.round(cfg.blockFrames || bl.block)); const parts = o.sel.starts;
      res.block = { tau: bl.tau, used: blk, nEff: bl.nEff, blocks: Math.floor(n / blk) }; await this.tick(p0 + span * 0.3, 'Yakınsama denetleniyor');
      const inp = { ...input, bins: r.bins }; res.drift = A.drift(inp, r, B); res.halves = A.halves(inp, r, B); res.robust = A.binScan(inp, B, { minDepth: cfg.minDepth || null });
      if (parts.length > 1) { const kT = C.KB * input.T; res.replicas = parts.map((a, i) => { const e = i + 1 < parts.length ? parts[i + 1] : n; try { const q = C.histogram({ ...inp, cvs: cv.map((c) => c.subarray(a, e)), bins: r.bins.subarray(a, e), weights: r.weights ? r.weights.subarray(a, e) : undefined }); const z = A.rmsDiff(q.F, r.F, 6 * kT); return { name: d.parts[o.sel.parts[i]] ? d.parts[o.sel.parts[i]].name : `${i + 1}`, frames: e - a, rms: z ? z.rms : null, dG: A.dGs(A.masses({ P: q.P, axes: r.axes }, B.label, B.list.length), kT) }; } catch { return { name: `${i + 1}`, frames: e - a, rms: null, dG: [] }; } }); }
      const nb = cfg.boot == null ? 200 : cfg.boot;
      if (nb > 0 && n / blk >= 5) { const g = A.bootstrap(inp, r, B, { n: nb, block: blk, seed: cfg.seed || 1 }); for (;;) { const q = g.next(); if (q.done) { res.boot = q.value; break; } await this.tick(p0 + span * (0.35 + 0.5 * q.value), `Belirsizlik: ${Math.round(100 * q.value)}%`); } }
      if (bl.nEff < 50) res.notes.push({ level: 'warn', code: 'NEFF', msg: `Kareler birbirine çok bağlı: ilişki süresi ${bl.tau.toFixed(0)} kare, bağımsız örnek yaklaşık ${Math.max(1, Math.round(bl.nEff))}. Sonuçlar kaba bir kestirim sayılmalı.` });
      if (nb > 0 && !res.boot) res.notes.push({ level: 'warn', code: 'NOBOOT', msg: 'Bağımsız blok sayısı 5\'ten az; belirsizlik aralığı verilmedi.' });
      if (res.halves && res.halves.onlyOne > 0.25) res.notes.push({ level: 'warn', code: 'HALF', msg: `Örneklenen aralıkların %${Math.round(100 * res.halves.onlyOne)}'i yörüngenin yalnız bir yarısında görülüyor; örnekleme tamamlanmamış.` });
      const un = cfg.method === 'histogram';
      if (un && B.list.length > 1) {
        const dt = d.dt ? d.dt * o.sel.stride : null; const tot = { counts: null, stay: null, events: 0, list: [] }; const st = new Int32Array(n).fill(-1);
        parts.forEach((a, i) => { const e = i + 1 < parts.length ? parts[i + 1] : n; const q = A.transitions(r.bins.subarray(a, e), shown, B, { dt, coreCut: cfg.coreCut || null }); st.set(q.state, a); if (!tot.counts) { tot.counts = q.counts; tot.stay = q.stay; } else { q.counts.forEach((x, k) => x.forEach((v, j) => { tot.counts[k][j] += v; })); q.stay.forEach((v, k) => { tot.stay[k] += v; }); } tot.events += q.total; tot.coreCut = q.coreCut; });
        tot.list = A.ratesFrom(tot.counts, tot.stay, dt); tot.state = st; tot.dt = dt; res.transitions = tot;
        if (!tot.events) res.notes.push({ level: 'warn', code: 'NOTRANS', msg: 'Havzalar arasında hiç geri dönüşlü geçiş gözlenmedi; aralarındaki serbest enerji farkı bu yörüngeden güvenle belirlenemez.' }); else if (tot.events < 10) res.notes.push({ level: 'warn', code: 'FEWTRANS', msg: `Havzalar arasında yalnız ${tot.events} geçiş var; farkların belirsizliği görünenden büyük olabilir.` });
      } else res.noRates = un ? null : 'Sapmalı örneklemede geçiş hızı hesaplanmaz; sapma zaman ölçeğini bozar.';
      await this.tick(p0 + span * 0.9, 'Temsilci kareler seçiliyor'); res.reps = await this.representatives(d, o, cv, r, B, cfg);
      return res;
    }
    async representatives(d, o, cv, r, B, cfg) {
      const out = []; const bins = r.bins; const k = Math.max(1, Math.min(20, cfg.reps || 10)); let atoms = null; let sel = null;
      if (d.parts.length) { for (const q of [cfg.repSel, 'protein ve ad N+CA+C+O', 'ağır']) { if (!q) continue; try { const a = CV.resolve(d.top, q); if (a.length >= 3) { atoms = a; sel = q; break; } } catch (e) { if (q === cfg.repSel) throw e; } } if (!atoms) atoms = Int32Array.from(d.top.atoms, (_a, i) => i); }
      const un = atoms ? CV.unwrapper(d.top, atoms) : null;
      const rmsds = async (list) => { const X = []; for (const t of list) { const f = await this.read(d, o.sel.frames[t], un); X.push(CV.centered(f.xyz, atoms).r); await this.tick(0.95, 'Temsilci kareler'); } const all = Int32Array.from(atoms, (_v, i) => i); return X.map((a, i) => X.map((b, j) => (i === j ? 0 : CV.fit(a, b, all)))); };
      for (const b of B.list) {
        const mask = Uint8Array.from(bins, (q) => (q >= 0 && B.label[q] === b.id ? 1 : 0)); const near = A.nearest(cv, r.axes, b.at, { k, mask }); const e = { basin: b.id, near: near.map((q) => ({ t: q.frame, frame: o.sel.frames[q.frame], distance: q.distance, at: q.at })), frame: near.length ? o.sel.frames[near[0].frame] : null, sel };
        if (atoms && near.length > 1 && atoms.length <= 5000) { const M = A.medoid(await rmsds(near.map((q) => q.frame))); e.frame = o.sel.frames[near[M.index].frame]; const all = []; mask.forEach((v, t) => { if (v) all.push(t); }); const pick = all.length <= 25 ? all : Array.from({ length: 25 }, (_v, i) => all[Math.floor(((i + 0.5) * all.length) / 25)]); if (pick.length > 1) e.diversity = A.medoid(await rmsds(pick)).diversity; }
        out.push(e);
      }
      return out;
    }

    /* ---------- tepe toplamı, şemsiye, ABF ---------- */
    /** Kareden bağımsız yöntemlerde (tepe toplamı, pencereler, ızgara) aynı koşunun kareleri varsa yüzeye bağlanır: noktaya basınca yapı açılır. */
    async linkFrames(res, r, B, d, names, range, cfg) {
      if (!d.nFrames || !d.table) return res;
      const F = names || d.table.fields.filter((q, i) => i !== this.timeField(d.table) && !/bias|sapma|rct|ağırlık|weight|^w$/i.test(q)); if (F.length !== r.axes.length || F.some((q) => !d.table.fields.includes(q))) return res;
      const sel = this.select(d, range); const cvs = F.map((q, i) => ({ ...this.column(d, { params: { field: q } }, sel), label: res.axes[i].label, unit: res.axes[i].unit, periodic: r.axes[i].periodic })); const o = { id: d.id, name: d.name, sel, cvs }; const bins = C.bins(r.axes, cvs.map((c) => c.values));
      res.series = { frames: sel.frames, starts: sel.starts, parts: sel.parts.map((i) => (d.parts[i] ? d.parts[i].name : d.name)), time: this.times(d, sel), stride: sel.stride, discarded: sel.discarded, cvs: cvs.map((c) => ({ ...c, atoms: [] })) }; res.use = F.map((_q, i) => i); res.linked = true;
      if (d.parts.length && B.list.length) { await this.tick(0.96, 'Temsilci kareler seçiliyor'); res.reps = await this.representatives(d, o, cvs.map((c) => c.values), { ...r, bins }, B, cfg); }
      return res;
    }
    label(cfg, d, i, name, unit = '') { return { label: (cfg.axisLabels && cfg.axisLabels[i]) || name, unit: (cfg.axisUnits && cfg.axisUnits[i]) || unit || '' }; }
    async runHills(id, cfg, range = {}) {
      const d = this.get(id); const h = d.hills || fail(`${d.name}: tepe dosyası (HILLS) yüklenmedi.`, 'E_HILLS'); const inf = this.info(id).hills; const T = Number(cfg.T); const D = h.names.length;
      const ax = h.names.map((_n, i) => { const n = Math.round((cfg.bins && cfg.bins[i]) || (D === 1 ? 200 : 80)); const lo = cfg.lo && num(cfg.lo[i]) ? cfg.lo[i] : null; const hi = cfg.hi && num(cfg.hi[i]) ? cfg.hi[i] : null; return h.periodic[i] ? C.axis({ lo, hi, n, periodic: h.periodic[i] }) : C.axis({ lo: lo == null ? inf.range[i][0] : lo, hi: hi == null ? inf.range[i][1] : hi, n }); });
      await this.tick(0.1, 'Tepeler toplanıyor'); const r = C.byId('metad').estimate({ hills: h, axes: ax, T, biasf: cfg.biasf || undefined, convention: cfg.convention, snapshots: 10 }); const fake = { cvs: h.names.map((n, i) => this.label(cfg, d, i, n)) }; const B = A.basins(r, { minDepth: cfg.minDepth || null }); const kT = C.KB * T;
      const res = { ...this.bare(r, fake, B), id, name: d.name, gamma: r.gamma, samples: h.n, sampleKind: 'tepe' };
      // Zaman içinde: aynı havza bölgeleriyle fark; havzadan havzaya geçiş sayısı tepe merkezlerinden
      res.drift = r.snapshots.map((s) => { const P = s.F.map((v) => Math.exp(-v / kT)); const q = A.rmsDiff(Float64Array.from(s.F), r.F, 6 * kT); return { fraction: s.hills / h.n, frames: s.hills, time: s.time, rms: q ? q.rms : null, dG: A.dGs(A.masses({ P, axes: r.axes }, B.label, B.list.length), kT) }; });
      const L = res.drift; const half = L.filter((q) => q.fraction >= 0.5); if (B.list.length > 1 && half.length > 2) { const w = half.map((q) => q.dG[1]).filter(num); const s = Math.max(...w) - Math.min(...w); res.notes.push({ level: s > 2 * kT ? 'warn' : 'info', code: 'DRIFT', msg: `Son yarıda I ile II arasındaki fark ${s.toFixed(1)} kJ/mol aralığında değişti.` }); }
      res.hillSeries = { time: h.time, height: h.height, centers: h.centers }; res.noRates = 'Metadinamikte geçiş hızı doğrudan hesaplanmaz; sapma zaman ölçeğini bozar.'; res.noBoot = 'Tepe toplamında blok önyüklemesi uygulanmaz; belirsizlik için yüzeyin zamanla değişimine bakın ya da kareleri ağırlıklandırın.';
      if (h.kernel !== 'stretched-gaussian' && h.kernel !== 'gaussian') res.notes.push({ level: 'warn', code: 'KERNEL', msg: `Tepe biçimi "${h.kernel}"; kesilmiş Gauss olarak toplandı.` });
      return this.linkFrames(res, r, B, d, h.names, range, cfg);
    }
    bare(r, o, B) { return { F: r.F, P: r.P, N: r.N, axes: r.axes.map((a, i) => ({ lo: a.lo, hi: a.hi, n: a.n, width: a.width, centers: a.centers, periodic: a.periodic, period: a.period, ...o.cvs[i] })), basins: B.list, label: B.label, minDepth: B.minDepth, islands: B.islands, pairs: A.pairs(r, B), notes: [...(r.notes || [])], diagnostics: r.diagnostics, smooth: 0, samples: r.samples, outside: r.outside || 0, ess: r.ess || null, ...(r.axes.length === 2 ? { marginals: [0, 1].map((k) => { const q = C.marginal(r, k); return { F: q.F, P: q.P }; }) } : {}) }; }
    async runWindows(id, cfg, range = {}) {
      const d = this.get(id); const W = d.windows || fail(`${d.name}: pencere listesi yüklenmedi.`, 'E_WINDOW'); const D = W[0].center.length; const per = W.cvs.map((c, i) => (cfg.periods && cfg.periods[i] != null && cfg.periods[i] !== 'auto' ? cfg.periods[i] : c.period)).map((p) => (p === 'deg' ? [-180, 180] : p === 'rad' ? [-Math.PI, Math.PI] : null)); const disc = Math.min(0.95, Math.max(0, cfg.discard || 0)); const T = Number(cfg.T); const kT = C.KB * T;
      // Her pencere ayrı ayrı: dengeleme atılır, ilişkili örnekler seyreltilir (bağımsız örnek sayısı olduğundan büyük görünmesin)
      const axF = Array.from({ length: D }, (_v, i) => ({ period: per[i] ? per[i][1] - per[i][0] : 0 }));
      const win = W.map((w) => { const n = w.s[0].length; const a = Math.floor(disc * n); const s = w.s.map((c) => c.subarray(a)); const g = Math.max(1, Math.round(2 * A.blockSize(s, axF).tau)); return { ...w, s, g, raw: n }; });
      const thin = cfg.subsample === false ? win : win.map((w) => ({ ...w, s: w.s.map((c) => Float64Array.from({ length: Math.ceil(c.length / w.g) }, (_v, i) => c[i * w.g])) }));
      const ax = this.axesFor(Array.from({ length: D }, (_v, i) => ({ label: `Değişken ${i + 1}`, periodic: per[i], parts: win.map((w) => w.s[i]) })), cfg); await this.tick(0.1, 'Pencereler birleştiriliyor');
      const mk = (x, f0) => ({ windows: x, axes: ax, T, minCount: cfg.minCount || 1, f0 }); const r = C.byId(cfg.method).estimate(mk(thin)); const fake = { cvs: ax.map((_a, i) => this.label(cfg, d, i, W.cvs[i].label || `Değişken ${i + 1}`, W.cvs[i].unit)) }; const B = A.basins(r, { minDepth: cfg.minDepth || null }); const res = { ...this.bare(r, fake, B), id, name: d.name, sampleKind: 'örnek' };
      res.windows = { list: win.map((w, i) => ({ name: w.name, center: w.center, k: w.k, raw: w.raw, g: w.g, used: thin[i].s[0].length, f: r.f[i] })), overlap: r.diagnostics.overlap, hist: D === 1 ? win.map((w) => { const h = new Float64Array(ax[0].n); for (const b of C.bins(ax, w.s)) if (b >= 0) h[b]++; return Array.from(h); }) : null }; const wide = win.map((w, i) => { const s = (k) => { const per1 = ax[k].periodic; const m = CV.mean(w.s[k], per1); let q = 0; for (const v of w.s[k]) q += CV.wrap(v - m, per1) ** 2; return Math.sqrt(q / w.s[k].length); }; return { i, off: Math.max(...w.center.map((c, k) => Math.abs(CV.wrap(CV.mean(w.s[k], ax[k].periodic) - c, ax[k].periodic)) / (Math.sqrt(kT / w.k[k]) + s(k)))) }; }).filter((q) => q.off > 6);
      if (wide.length) res.notes.push({ level: 'warn', code: 'CENTER', msg: `${wide.length} pencerenin örnekleri merkezinden çok uzak (${wide.slice(0, 3).map((q) => win[q.i].name).join(', ')}); birim, sütun ya da yay sabiti yanlış olabilir.` });
      if (win.some((w) => w.T == null)) res.notes.push({ level: 'info', code: 'WINT', msg: `Pencere listesinde sıcaklık yazmıyor; hepsi ${T} K sayıldı.` });
      const nb = Math.min(cfg.boot == null ? 50 : cfg.boot, 200);
      if (nb > 0 && B.list.length) {
        const rnd = req('MolMap', './map.js').rng(cfg.seed || 1); const S = r.F.length; const a = new Float64Array(S); const q = new Float64Array(S); const n = new Int32Array(S); const dg = B.list.map(() => []); const M = C.byId('wham');
        for (let b = 0; b < nb; b++) { const x = thin.map((w) => { const N = w.s[0].length; const ix = Int32Array.from({ length: N }, () => Math.floor(rnd() * N)); return { ...w, s: w.s.map((c) => Float64Array.from(ix, (i) => c[i])) }; }); const y = C.wham({ ...mk(x, r.f.map((v) => v / kT)), tol: 1e-5 }); let s = 0; let m = 0; for (let i = 0; i < S; i++) if (r.F[i] < 2 * kT && num(y.F[i])) { s += y.F[i] - r.F[i]; m++; } s = m ? s / m : 0; for (let i = 0; i < S; i++) if (num(y.F[i])) { const v = y.F[i] - s; a[i] += v; q[i] += v * v; n[i]++; } A.dGs(A.masses({ P: y.P, axes: ax }, B.label, B.list.length), kT).forEach((v, i) => { if (v != null) dg[i].push(v); }); await this.tick(0.2 + (0.75 * b) / nb, `Belirsizlik: ${b + 1} / ${nb}`); }
        const sd = Float64Array.from(a, (v, i) => (n[i] > nb / 2 ? Math.sqrt(Math.max(0, q[i] / n[i] - (v / n[i]) ** 2)) : NaN)); res.boot = { sd, n: nb, block: 1, seed: cfg.seed || 1, dG: dg.map((l, i) => { if (!i) return { sd: 0, lo: 0, hi: 0 }; if (l.length < nb / 2) return null; l.sort((u, v) => u - v); const mu = l.reduce((u, v) => u + v, 0) / l.length; return { sd: Math.sqrt(l.reduce((u, v) => u + (v - mu) ** 2, 0) / l.length), lo: l[Math.round(0.025 * (l.length - 1))], hi: l[Math.round(0.975 * (l.length - 1))] }; }), population: null, note: M ? 'Pencere içi önyükleme (ilişkisiz örnekler), histogramlı çözümle' : null };
      }
      res.noRates = 'Şemsiye örneklemede geçiş hızı hesaplanmaz; sapma zaman ölçeğini bozar.'; return this.linkFrames(res, r, B, d, W.cvs.map((c) => c.label), range, cfg);
    }
    async runGrid(id, cfg, range = {}) {
      const d = this.get(id); const g = d.grid || fail(`${d.name}: gradyan dosyası yüklenmedi.`, 'E_GRID'); const ax = g.axes.map((a) => { const hi = a.lo + a.n * a.width; return C.axis({ lo: a.lo, hi, n: a.n, periodic: a.periodic ? [a.lo, hi] : null }); });
      const r = C.byId('abf').estimate({ axes: ax, grad: g.grad, count: g.count, T: Number(cfg.T), minCount: cfg.minCount || 1 }); const B = A.basins(r, { minDepth: cfg.minDepth || null }); const res = this.bare(r, { cvs: ax.map((_a, i) => this.label(cfg, d, i, `Değişken ${i + 1}`)) }, B); res.noRates = 'ABF çıktısından geçiş hızı hesaplanmaz.'; res.noBoot = 'Gradyan ızgarasından belirsizlik çıkarılamaz; ayrı koşuları karşılaştırın.'; return this.linkFrames({ ...res, id, name: d.name, sampleKind: 'örnek' }, r, B, d, null, range, cfg);
    }

    /* ---------- kareler, profiller, özetler ---------- */
    /** Verilen karelerin konumları; ilk kareye (ya da yapıya) hizalı, molekülleri bütün. */
    async frames({ id, list, align = null, ref = null }) {
      const d = this.get(id); if (!d.parts.length) fail('Bu veri kümesinde yörünge yok; yapı gösterilemez.', 'E_TRAJECTORY'); const n = d.top.atoms.length; const all = Int32Array.from({ length: n }, (_v, i) => i); let at = null; for (const q of [align, 'protein ve ad N+CA+C', 'ağır']) { if (!q) continue; try { const a = CV.resolve(d.top, q); if (a.length >= 3) { at = a; break; } } catch { /* sıradaki seçim */ } } if (!at) at = all;
      const un = CV.unwrapper(d.top, all); const X = new Float32Array(3 * n * list.length); const times = []; let base = ref ? CV.centered(ref, at) : d.top.hasXYZ && !d.top.box ? CV.centered(Float32Array.from(d.top.atoms.flatMap((a) => [a.x, a.y, a.z])), at) : null; const o = {};
      for (let k = 0; k < list.length; k++) { const f = await this.read(d, list[k], un); if (!base) base = CV.centered(f.xyz, at); if (at.length >= 3) { CV.fit(base.r, f.xyz, at, o); const { R, c } = o; for (let i = 0; i < n; i++) { const a = f.xyz[3 * i] - c[0]; const b = f.xyz[3 * i + 1] - c[1]; const e = f.xyz[3 * i + 2] - c[2]; X[3 * (k * n + i)] = R[0] * a + R[1] * b + R[2] * e + base.c[0]; X[3 * (k * n + i) + 1] = R[3] * a + R[4] * b + R[5] * e + base.c[1]; X[3 * (k * n + i) + 2] = R[6] * a + R[7] * b + R[8] * e + base.c[2]; } } else X.set(f.xyz, 3 * n * k); times.push(f.time); await this.tick(k / list.length, 'Kareler okunuyor'); }
      return { n, count: list.length, xyz: X, times };
    }
    /** Seçim metninin kaç atom tuttuğu (arayüzde yazarken denetim). */
    count({ id, query }) { const d = this.get(id); if (!d.top) return { n: 0, error: 'Yapı dosyası yok.' }; try { const a = CV.resolve(d.top, query); return { n: a.length, sample: Array.from(a.slice(0, 4), (i) => { const q = d.top.atoms[i]; return `${q.atom || q.elem}${q.resi != null && q.resn ? ` ${q.resn}${q.resi}` : i + 1}`; }) }; } catch (e) { return { n: 0, error: e.message }; } }
    structure({ id }) { const d = this.get(id); return { atoms: d.top.atoms.map((a) => ({ elem: a.elem, atom: a.atom, resn: a.resn, resi: a.resi, chain: a.chain, hetflag: a.hetflag })), bonds: d.top.bonds }; }
    nearest({ id, at, k = 10, series, axes }) { void id; return A.nearest(series, axes, at, { k }); }
    /** Kalıntı başına esneklik (RMSF) ve temas sıklığı: bunlar profildir, yüzey ekseni olan tek değişken değildir. */
    async profile({ id, range = {}, sel = '', cut = 8 }) {
      const d = this.get(id); this.usable(d); const S = this.select(d, range); let at = []; for (const q of sel ? [sel] : ['protein ve ad CA', 'ağır']) { try { const z = CV.resolve(d.top, q); if (z.length > at.length) at = z; } catch (e) { if (sel) throw e; } if (at.length >= 3) break; } if (at.length < 3) fail('En az üç atom seçin.'); if (at.length > 2000) fail('En çok 2000 atom seçin.', 'E_LIMIT');
      const un = CV.unwrapper(d.top, at); const n = at.length; const F = S.frames.length; const X = new Float32Array(3 * n * F); const con = n <= 400 ? new Float64Array(n * n) : null;
      for (let t = 0; t < F; t++) { const f = await this.read(d, S.frames[t], un); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) X[3 * (t * n + i) + c] = f.xyz[3 * at[i] + c]; if (con) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const p = 3 * (t * n + i); const q = 3 * (t * n + j); if ((X[p] - X[q]) ** 2 + (X[p + 1] - X[q + 1]) ** 2 + (X[p + 2] - X[q + 2]) ** 2 < cut * cut) con[i * n + j]++; } if ((t & 15) === 0) await this.tick((0.6 * t) / F, 'Profil hesaplanıyor'); }
      const all = Int32Array.from({ length: n }, (_v, i) => i); let ref = CV.centered(X.subarray(0, 3 * n), all).r; const o = {}; let sq;
      for (let it = 0; it < 3; it++) { const m = new Float64Array(3 * n); sq = new Float64Array(n); const Y = new Float64Array(3 * n); const acc = new Float64Array(3 * n); for (let t = 0; t < F; t++) { const x = X.subarray(3 * n * t, 3 * n * (t + 1)); CV.fit(ref, x, all, o); const { R, c } = o; for (let i = 0; i < n; i++) { const a = x[3 * i] - c[0]; const b = x[3 * i + 1] - c[1]; const e = x[3 * i + 2] - c[2]; for (let q = 0; q < 3; q++) { Y[3 * i + q] = R[3 * q] * a + R[3 * q + 1] * b + R[3 * q + 2] * e; m[3 * i + q] += Y[3 * i + q]; acc[3 * i + q] += Y[3 * i + q] ** 2; } } if ((t & 63) === 0) await this.tick(0.6 + 0.13 * it, 'Ortalama yapıya hizalanıyor'); } for (let i = 0; i < 3 * n; i++) m[i] /= F; for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) sq[i] += acc[3 * i + q] / F - m[3 * i + q] ** 2; ref = m; }
      return { labels: Array.from(at, (i) => { const a = d.top.atoms[i]; return a.resn ? `${a.resn} ${a.resi}${a.chain ? `:${a.chain}` : ''}${a.atom === 'CA' ? '' : ` ${a.atom}`}` : `${a.elem}${i + 1}`; }), rmsf: Float64Array.from(sq, (v) => Math.sqrt(Math.max(0, v))), contacts: con ? con.map((v) => v / F) : null, cut, frames: F };
    }
    async hash({ id }) {
      const d = this.get(id);
      for (const f of d.files) { if (f.sha256) continue; const h = sha256(); if (f.text != null) h.update(new TextEncoder().encode(f.text)); else { const W = 4 << 20; for (let p = 0; p < f.size; p += W) { h.update(await f.src.bytes(p, Math.min(W, f.size - p))); await this.tick(p / f.size, `Dosya özeti: ${f.name}`); } } f.sha256 = h.hex(); }
      return d.files.map((f) => ({ role: f.role, name: f.name, size: f.size, sha256: f.sha256 }));
    }
    remove({ id }) { this.drop(id); return this.D.delete(id); }
    rename({ id, name }) { this.get(id).name = name; return true; }
  }

  M3D.FelSession = FelSession; M3D.FelSession.suggest = suggest; M3D.FelSession.sha256 = sha256;
  if (typeof module !== 'undefined' && module.exports) module.exports = FelSession;
})(typeof window !== 'undefined' ? window : globalThis);
