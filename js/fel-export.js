/*
 * Serbest enerji çıktıları (saf): CSV, JSON, HDF5, rapor ve hepsini toplayan ZIP. Arayüz js/fel-studio.js.
 *
 *   record({ results, sets, defs, cfg, range, length, version, date })   → köken kaydı (dosya özetleri, ayarlar, uyarılar)
 *   csv(r, kind, unit)   kind: 'surface' | 'basins' | 'pairs' | 'series' | 'rates' | 'drift'
 *   hdf5(r, rec)         → Uint8Array (HDF5 1.8 uyumlu, sıkıştırmasız)
 *   report(r, rec, o)    → { md, html }   Yöntem bölümü çözümlemenin gerçek ayarlarından kurulur
 *   bundle(files)        → ZIP (js/docx.js)
 *
 * Değerler ham ızgaradan yazılır; düzleştirme açıksa düzleştirilmiş sütun ayrıca ve adıyla eklenir. Örneklenmemiş aralık boş bırakılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const LOC = () => (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
  const tr = (s) => (typeof s === 'string' && M3D.I18N && M3D.I18N.t ? M3D.I18N.t(s) : s);
  const req = (k, f) => M3D[k] || (typeof require === 'function' ? require(f) : null);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const q = (s) => { const t = String(s); return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const n6 = (v) => (num(v) ? String(Number(v.toPrecision(8))) : '');
  const row = (a) => a.map((v) => (typeof v === 'number' ? n6(v) : v == null ? '' : q(v))).join(',');
  const head = (ax) => `${tr(ax.label)}${ax.unit ? ` (${ax.unit})` : ''}`;
  const UNITS = { 'kJ/mol': 1, 'kcal/mol': 1 / 4.184 };

  function csv(r, kind, unit = 'kJ/mol') {
    const k = UNITS[unit] || 1; const note = [`# ${r.name}`, `# ${tr(r.methodName)}; T = ${r.T} K; ${tr('en düşük değer = 0')}; ${tr('boş alan örneklenmemiştir')}`]; const L = []; const two = r.axes.length === 2; const [a, b] = r.axes;
    if (kind === 'surface') {
      const sd = r.boot && r.boot.sd; L.push([...r.axes.map(head), `F (${unit})`, ...(r.rawF ? [`F düzleştirilmiş, σ = ${r.smooth} aralık (${unit})`] : []), 'olasılık yoğunluğu', ...(r.N ? ['kare sayısı'] : []), ...(sd ? [`standart sapma (${unit})`] : []), 'havza'].map((x) => q(tr(x))).join(','));
      const raw = r.rawF || r.F; for (let i = 0; i < raw.length; i++) { const c = two ? [a.centers[Math.floor(i / b.n)], b.centers[i % b.n]] : [a.centers[i]]; L.push(row([...c, raw[i] * k, ...(r.rawF ? [r.F[i] * k] : []), r.P[i], ...(r.N ? [r.N[i]] : []), ...(sd ? [sd[i] * k] : []), r.label[i] >= 0 ? r.basins[r.label[i]].name : ''])); }
    } else if (kind === 'basins') { L.push(['havza', ...r.axes.map(head), `F minimum (${unit})`, `ΔG havza (${unit})`, `ΔG %95 alt (${unit})`, `ΔG %95 üst (${unit})`, 'pay', 'kare sayısı', 'temsilci kare'].map((x) => q(tr(x))).join(',')); r.basins.forEach((x) => { const c = r.boot && r.boot.dG[x.id]; const rep = (r.reps || [])[x.id]; L.push(row([x.name, ...x.at, x.F * k, x.dG * k, c ? c.lo * k : null, c ? c.hi * k : null, x.population, x.frames, rep && rep.frame != null ? rep.frame + 1 : null])); }); } else if (kind === 'pairs') { L.push(['başlangıç', 'bitiş', `ΔF minimum (${unit})`, `ΔG havza (${unit})`, `geçit ileri (${unit})`, `geçit geri (${unit})`, 'geçitteki kare sayısı', ...r.axes.map((x) => `geçit ${head(x)}`)].map((x) => q(tr(x))).join(',')); for (const p of r.pairs) L.push(row([r.basins[p.a].name, r.basins[p.b].name, p.dFmin * k, p.dG == null ? null : p.dG * k, p.barrier == null ? null : p.barrier * k, p.reverse == null ? null : p.reverse * k, p.thin, ...(p.top || r.axes.map(() => null))])); } else if (kind === 'series') { const s = r.series; L.push(['kare', ...(s.time ? ['zaman (ps)'] : []), ...s.cvs.map(head), ...(r.transitions ? ['durum'] : [])].map((x) => q(tr(x))).join(',')); for (let t = 0; t < s.frames.length; t++) { const z = r.transitions ? r.transitions.state[t] : -1; L.push(row([s.frames[t] + 1, ...(s.time ? [s.time[t]] : []), ...s.cvs.map((c) => c.values[t]), ...(r.transitions ? [z >= 0 ? r.basins[z].name : ''] : [])])); } } else if (kind === 'rates') { L.push(['başlangıç', 'bitiş', 'geçiş sayısı', 'hız (1/ps)', 'ortalama bekleme (ps)', '%95 alt (ps)', '%95 üst (ps)'].map((x) => q(tr(x))).join(',')); for (const e of r.transitions.list) L.push(row([r.basins[e.from].name, r.basins[e.to].name, e.count, e.rate, e.tau, e.tauLo, e.tauHi])); } else if (kind === 'drift') { L.push(['kullanılan pay', 'kare', `son yüzeye RMS fark (${unit})`, ...r.basins.map((x) => `ΔG ${x.name} (${unit})`)].map((x) => q(tr(x))).join(',')); for (const d of r.drift || []) L.push(row([d.fraction, d.frames, d.rms == null ? null : d.rms * k, ...d.dG.map((v) => (v == null ? null : v * k))])); }
    return `\ufeff${[...note, ...L].join('\r\n')}\r\n`;
  }

  /* ---------- köken kaydı ---------- */
  function record({ results, sets, defs = [], cfg, range, length = 'Å', version = '', date = new Date().toISOString() }) {
    return {
      schema: 'molview/serbest-enerji/1', date, software: { name: 'MolView', version }, method: { id: results[0].method, name: results[0].methodName, formula: results[0].formula }, temperature_K: results[0].T, energyUnit: 'kJ/mol', lengthUnit: length, reference: 'en düşük değer = 0',
      variables: defs.map((d, i) => ({ no: i + 1, type: d.type, label: d.label || null, selections: d.sels || {}, parameters: d.params || {} })), axes: results[0].axes.map((a) => ({ label: a.label, unit: a.unit, low: a.lo, high: a.hi, bins: a.n, width: a.width, periodic: a.periodic || null })), settings: cfg, frames: range,
      datasets: results.map((r) => { const s = sets.find((x) => x.id === r.id) || {}; const I = s.info || {}; return { name: r.name, topology: I.top || null, parts: I.parts || [], frameInterval_ps: I.dt || null, files: (s.files || I.files || []).map((f) => ({ role: f.role, name: f.name, size: f.size, sha256: f.sha256 || null })), sampling: s.sampled || null, samples: r.samples, outsideRange: r.outside, discardedFrames: r.series ? r.series.discarded : null, stride: r.series ? r.series.stride : null, effectiveSamples: r.ess || null, correlation: r.block || null, bootstrap: r.boot ? { copies: r.boot.n, block: r.boot.block, seed: r.boot.seed } : null, biasFactor: r.gamma || null, smoothing_bins: r.smooth || 0, minDepth: r.minDepth, unresolvedIslands: r.islands || 0, warnings: (r.notes || []).map((x) => ({ level: x.level, code: x.code, message: x.msg })) }; }),
    };
  }
  const clean = (k, v) => (ArrayBuffer.isView(v) ? Array.from(v, (x) => (num(x) ? x : null)) : typeof v === 'number' && !Number.isFinite(v) ? null : v);
  function json(r, rec) { return `${JSON.stringify({ ...rec, results: [].concat(r).map((x) => ({ name: x.name, freeEnergy_kJ_mol: x.rawF || x.F, smoothed: x.rawF ? x.F : undefined, density: x.P, counts: x.N || undefined, standardDeviation_kJ_mol: x.boot ? x.boot.sd : undefined, basins: x.basins.map((b) => ({ ...b, uncertainty: x.boot ? x.boot.dG[b.id] : null, representative: ((x.reps || [])[b.id] || {}).frame != null ? x.reps[b.id].frame + 1 : null })), transitions: x.transitions ? { events: x.transitions.events, counts: x.transitions.counts, rates: x.transitions.list, coreCut: x.transitions.coreCut } : null, paths: x.pairs, drift: x.drift || null, halves: x.halves ? { rms: x.halves.rms, onlyOne: x.halves.onlyOne, dG: x.halves.dG } : null, robustness: x.robust || null, replicas: x.replicas || null })) }, clean, 1)}\n`; }

  /* ---------- HDF5 (sürüm 0 üst blok, eski biçim gruplar; her okuyucu açar) ---------- */
  /** tree: { ad: TypedArray | {data, dims} | string | {alt ağaç} }. Sayı dizileri f64/i32, metin sabit boylu UTF-8. */
  function h5(tree) {
    const te = new TextEncoder(); let buf = new Uint8Array(1 << 16); let dv = new DataView(buf.buffer); let len = 0; const UND = 0xffffffff;
    const room = (n) => { if (len + n > buf.length) { const b = new Uint8Array(Math.max(buf.length * 2, len + n)); b.set(buf); buf = b; dv = new DataView(buf.buffer); } }; const alloc = (n) => { const a = (len + 7) & ~7; len = a; room(n); len += n; return a; };
    const u8 = (a, v) => { buf[a] = v; }; const u16 = (a, v) => dv.setUint16(a, v, true); const u32 = (a, v) => dv.setUint32(a, v, true); const u64 = (a, v) => { if (v === -1) { u32(a, UND); u32(a + 4, UND); } else { u32(a, v % 2 ** 32); u32(a + 4, Math.floor(v / 2 ** 32)); } }; const sig = (a, s) => { for (let i = 0; i < s.length; i++) buf[a + i] = s.charCodeAt(i); };
    const header = (msgs) => { const size = msgs.reduce((s, m) => s + 8 + m.data.length, 0); const a = alloc(16 + size); u8(a, 1); u16(a + 2, msgs.length); u32(a + 4, 1); u32(a + 8, size); let p = a + 16; for (const m of msgs) { u16(p, m.type); u16(p + 2, m.data.length); u8(p + 4, m.flags || 0); buf.set(m.data, p + 8); p += 8 + m.data.length; } return a; };
    const pad8 = (n) => (n + 7) & ~7; const msg = (n, fn) => { const d = new Uint8Array(pad8(n)); fn(new DataView(d.buffer), d); return d; };
    const space = (dims) => msg(8 + 8 * dims.length, (v) => { v.setUint8(0, 1); v.setUint8(1, dims.length); dims.forEach((d, i) => v.setUint32(8 + 8 * i, d, true)); });
    const f64 = () => msg(24, (v, d) => { d.set([0x11, 0x20, 0x3f, 0x00]); v.setUint32(4, 8, true); v.setUint16(8, 0, true); v.setUint16(10, 64, true); d.set([52, 11, 0, 52], 12); v.setUint32(16, 1023, true); });
    const i32 = () => msg(16, (v, d) => { d.set([0x10, 0x08, 0x00, 0x00]); v.setUint32(4, 4, true); v.setUint16(8, 0, true); v.setUint16(10, 32, true); });
    const str = (n) => msg(8, (v, d) => { d.set([0x13, 0x11, 0x00, 0x00]); v.setUint32(4, n, true); });
    const dataset = (val) => {
      let data = val; let dims = null; if (val && val.data) { data = val.data; dims = val.dims; } let type; let bytes; let n;
      if (typeof data === 'string') { bytes = te.encode(data); if (!bytes.length) bytes = new Uint8Array(1); type = str(bytes.length); dims = []; n = bytes.length; } else { const int = data instanceof Int32Array; const A = int ? data : Float64Array.from(data); type = int ? i32() : f64(); dims = dims || [A.length]; bytes = new Uint8Array(A.buffer, A.byteOffset, A.byteLength); n = bytes.length; }
      const at = alloc(Math.max(8, n)); buf.set(bytes, at); const lay = msg(18, (v) => { v.setUint8(0, 3); v.setUint8(1, 1); v.setUint32(2, at % 2 ** 32, true); v.setUint32(6, Math.floor(at / 2 ** 32), true); v.setUint32(10, n % 2 ** 32, true); v.setUint32(14, Math.floor(n / 2 ** 32), true); }); const fill = msg(8, (v) => { v.setUint8(0, 2); v.setUint8(1, 2); v.setUint8(2, 2); v.setUint8(3, 0); });
      return { at: header([{ type: 1, data: space(dims) }, { type: 3, data: type, flags: 1 }, { type: 5, data: fill }, { type: 8, data: lay }]) };
    };
    const group = (t) => {
      // Simge tablosu düğümü en çok 8 girdi alır (k = 4); adlar bayt sırasında yazılır
      const kids = Object.entries(t).map(([name, v]) => { const plain = v && typeof v === 'object' && !ArrayBuffer.isView(v) && !Array.isArray(v) && !v.data; const o = plain ? group(v) : dataset(v); return { name: te.encode(name), ...o }; }).sort((a, b) => { for (let i = 0; i < Math.min(a.name.length, b.name.length); i++) if (a.name[i] !== b.name[i]) return a.name[i] - b.name[i]; return a.name.length - b.name.length; });
      let hs = 8; const off = kids.map((k) => { const o = hs; hs += pad8(k.name.length + 1); return o; }); const seg = alloc(hs); buf.fill(0, seg, seg + hs); kids.forEach((k, i) => buf.set(k.name, seg + off[i])); const heap = alloc(32); sig(heap, 'HEAP'); u64(heap + 8, hs); u64(heap + 16, 1); u64(heap + 24, seg);
      const leaves = []; for (let i = 0; i < Math.max(1, kids.length); i += 8) { const a = alloc(8 + 40 * 8); buf.fill(0, a, a + 328); sig(a, 'SNOD'); u8(a + 4, 1); const part = kids.slice(i, i + 8); u16(a + 6, part.length); part.forEach((k, j) => { const e = a + 8 + 40 * j; u64(e, off[i + j]); u64(e + 8, k.at); if (k.btree) { u32(e + 16, 1); u64(e + 24, k.btree); u64(e + 32, k.heap); } }); leaves.push([a, part.length ? off[i + part.length - 1] : 0]); }
      if (leaves.length > 32) throw new Error('HDF5 grubunda çok fazla öğe var.'); const bt = alloc(24 + 32 * 16 + 8 + 8); buf.fill(0, bt, bt + 24 + 32 * 16 + 16); sig(bt, 'TREE'); u16(bt + 6, leaves.length); u64(bt + 8, -1); u64(bt + 16, -1); u64(bt + 24, 0); leaves.forEach(([a, last], i) => { u64(bt + 32 + 16 * i, a); u64(bt + 40 + 16 * i, last); });
      const m = new Uint8Array(16); const v = new DataView(m.buffer); v.setUint32(0, bt % 2 ** 32, true); v.setUint32(4, Math.floor(bt / 2 ** 32), true); v.setUint32(8, heap % 2 ** 32, true); v.setUint32(12, Math.floor(heap / 2 ** 32), true); return { at: header([{ type: 17, data: m }]), btree: bt, heap };
    };
    alloc(96); const g = group(tree); buf.set([0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a], 0); u8(13, 8); u8(14, 8); u16(16, 4); u16(18, 16); u64(24, 0); u64(32, -1); u64(40, len); u64(48, -1); u64(56, 0); u64(64, g.at); u32(72, 1); u64(80, g.btree); u64(88, g.heap);
    return buf.slice(0, len);
  }
  function hdf5(results, rec) {
    const T = { kayit_json: JSON.stringify(rec, clean) };
    [].concat(results).forEach((r, i) => { const dims = r.axes.map((a) => a.n); const g = { ad: r.name, serbest_enerji_kJ_mol: { data: r.rawF || r.F, dims }, olasilik_yogunlugu: { data: r.P, dims }, havza: { data: Int32Array.from(r.label), dims } }; r.axes.forEach((a, d) => { g[`eksen${d + 1}`] = Float64Array.from(a.centers); g[`eksen${d + 1}_ad`] = head(a); }); if (r.rawF) g.serbest_enerji_duzlestirilmis_kJ_mol = { data: r.F, dims }; if (r.N) g.kare_sayisi = { data: Float64Array.from(r.N), dims }; if (r.boot) g.standart_sapma_kJ_mol = { data: r.boot.sd, dims }; if (r.series) { const s = {}; s.kare = Int32Array.from(r.series.frames, (v) => v + 1); if (r.series.time) s.zaman_ps = r.series.time; r.series.cvs.forEach((c, j) => { s[`degisken${j + 1}`] = c.values; s[`degisken${j + 1}_ad`] = head(c); }); if (r.transitions) s.durum = Int32Array.from(r.transitions.state); g.dizi = s; } T[`kosul${i + 1}`] = g; });
    return h5(T);
  }

  /* ---------- rapor ---------- */
  const f = (v, d = 1) => (num(v) ? (Number(v.toFixed(d)) + 0).toLocaleString(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function cvText(d) { const D = req('FelCV', './fel-cv.js').DEFS.find((x) => x.id === d.type) || { name: d.type, sels: [], params: [] }; const s = D.sels.map((x) => [x.label, (d.selections || d.sels || {})[x.id]]).filter(([, v]) => v).map(([l, v]) => `${tr(l).toLocaleLowerCase(LOC())}: "${v}"`); const p = D.params.map((x) => [x, (d.parameters || d.params || {})[x.id]]).filter(([, v]) => v !== undefined && v !== '').map(([x, v]) => `${tr(x.label)} = ${x.type === 'choice' ? tr((x.options.find((o) => o[0] === v) || [])[1] || v) : v}`); return `${tr(D.name)}${d.label && d.label !== D.name ? ` (${d.label})` : ''}${s.length || p.length ? ` — ${[...s, ...p].join('; ')}` : ''}`; }
  /** Yöntem paragrafı: yalnız gerçekten kullanılan ayarlar. */
  function methods(rec, r) {
    const S = []; const d = rec.datasets.find((x) => x.name === r.name) || rec.datasets[0]; const tot = (d.parts || []).reduce((s, p) => s + p.frames, 0);
    if (rec.variables.length && r.series) S.push(`Değişkenler ${d.topology ? `${d.topology.atoms.toLocaleString(LOC())} atomlu yapıdan` : 'sütunlu dosyadan'} ${r.series.frames.length.toLocaleString(LOC())} karede hesaplandı${tot ? ` (toplam ${tot.toLocaleString(LOC())} kare; baştan ${f(r.series.discarded, 0)} kare atıldı, her ${r.series.stride}. kare alındı)` : ''}. ${rec.variables.map((v) => cvText(v)).join('. ')}.`);
    if (d.sampling) S.push(`Kareler dosyadan gelmedi: uygulamada açık molekülden örneklendi (${d.sampling.engine}; T = ${f(d.sampling.T, 0)} K, adım ${f(d.sampling.dt, 2)} fs, toplam ${f(d.sampling.length, 1)} ps, her ${d.sampling.stride} adımda bir kare, denge ${d.sampling.equil} adım, tohum ${d.sampling.seed}).${d.sampling.turns && d.sampling.turns.tried ? ` Dinamik adımlarının arasına ${d.sampling.turns.tried} dönme hamlesi girdi, ${d.sampling.turns.taken} tanesi kabul edildi.` : ''}${d.sampling.beads ? ` Ağ: ${d.sampling.beads} nokta, ${d.sampling.springs} yay, kesme ${f(d.sampling.cut, 1)} Å${d.sampling.cutN ? ` (nükleik asitte ${f(d.sampling.cutN, 1)} Å)` : ''}.` : ''} ${d.sampling.note}`);
    S.push(`Serbest enerji yüzeyi ${rec.method.name} yöntemiyle, T = ${f(rec.temperature_K, 2)} K'de kestirildi: ${rec.method.formula}. Sıfır noktası en düşük değerdir.`);
    S.push(`${tr('Izgara')}: ${rec.axes.map((a) => `${tr(a.label)} ${f(a.low, 2)} – ${f(a.high, 2)}${a.unit ? ` ${a.unit}` : ''}, ${a.bins} ${tr('aralık')}${a.periodic ? ` (${tr('periyodik')})` : ''}`).join('; ')}. ${tr('Örneklenmemiş aralıklar boş bırakıldı, değer türetilmedi.')} ${tr(r.smooth ? `Gösterim için Gauss düzleştirmesi uygulandı (σ = ${r.smooth} aralık).` : 'Düzleştirme uygulanmadı.')}`);
    if (r.gamma) S.push(`Sapma çarpanı γ = ${f(r.gamma, 1)}.`); if (r.windows) S.push(`${r.windows.list.length} şemsiye penceresi birleştirildi; ilişkili örnekler istatistiksel verimsizliğe göre seyreltildi.`);
    S.push(`Havzalar, derinliği en az ${f(r.minDepth, 2)} kJ/mol ve sayım gürültüsünün iki katından büyük olan minimumlardır${r.islands ? `; bu ölçütü geçmeyen ${r.islands} küçük ada havza sayılmadı` : ''}. ΔG havza paylarından hesaplandı: ΔG = −kT ln(p/p_I).`);
    S.push(r.boot ? `Belirsizlik: ${r.boot.note || `blok önyükleme, ${r.boot.n} kopya, blok ${r.boot.block} kare, tohum ${r.boot.seed}`}.` : `Belirsizlik aralığı verilmedi${r.noBoot ? `: ${r.noBoot}` : '.'}`);
    if (r.transitions) S.push(`Geçişler çekirdek ölçütüyle sayıldı (minimumdan ${f(r.transitions.coreCut, 1)} kJ/mol içinde); aralıklar Poisson varsayımıyla verildi.`);
    return S;
  }
  /** o: { unit, figures:[{title, svg|png}], company } → { md, html } */
  function report(results, rec, o = {}) {
    const I = req('FelInterpret', './fel-interpret.js'); const unit = o.unit || 'kJ/mol'; const k = UNITS[unit]; const B = []; const P = (t, x) => B.push([t, t === 'table' ? { head: x.head.map(tr), rows: x.rows.map((w) => w.map(tr)) } : t === 'ul' ? x.map(tr) : t === 'fig' ? x : tr(x)]); const R = [].concat(results);
    P('h1', 'Serbest enerji yüzeyi raporu'); P('p', `${rec.datasets.map((d) => d.name).join(' · ')} — ${new Date(rec.date).toLocaleString(LOC())} — ${rec.software.name} ${rec.software.version}`); if (o.figures && o.figures.length) P('fig', o.figures);
    for (const r of R) {
      B.push(['h2', r.name]); const c = r.boot; P('table', { head: ['Havza', ...r.axes.map(head), `ΔG (${unit})`, '%95 aralık', 'Pay', 'Kare', 'Temsilci kare'], rows: r.basins.map((b) => { const u = c && c.dG[b.id]; const rep = (r.reps || [])[b.id]; return [b.name, ...b.at.map((v, i) => f(v, Math.max(0, Math.min(3, Math.ceil(-Math.log10(r.axes[i].width)) + 1)))), f(b.dG * k, 2), b.id === 0 ? 'başvuru' : u ? `${f(u.lo * k, 2)} – ${f(u.hi * k, 2)}` : 'verilmedi', LOC() === 'en-US' ? `${f(100 * b.population, 1)}%` : `%${f(100 * b.population, 1)}`, b.frames ? f(b.frames, 0) : '—', rep && rep.frame != null ? String(rep.frame + 1) : '—']; }) });
      const pr = r.pairs.slice(0, 10); if (pr.length) P('table', { head: ['Çift', `Geçit ileri (${unit})`, `Geçit geri (${unit})`, 'Geçitteki kare'], rows: pr.map((p) => [`${r.basins[p.a].name} → ${r.basins[p.b].name}`, p.barrier == null ? 'örneklenmemiş' : f(p.barrier * k, 2), p.reverse == null ? '—' : f(p.reverse * k, 2), p.thin == null ? '—' : f(p.thin, 0)]) });
      if (r.transitions && r.transitions.list.length) P('table', { head: ['Geçiş', 'Sayı', 'Ortalama bekleme (ps)', '%95 aralık (ps)'], rows: r.transitions.list.map((e) => [`${r.basins[e.from].name} → ${r.basins[e.to].name}`, String(e.count), f(e.tau, 1), e.tau ? `${f(e.tauLo, 1)} – ${f(e.tauHi, 1)}` : '—']) });
      P('h3', 'Güvenilirlik denetimleri'); P('table', { head: ['Denetim', 'Değer', 'Ölçüt', 'Sonuç'], rows: I.checks(r).map((q2) => [q2.name, q2.value, q2.rule, q2.ok ? 'sağlandı' : 'SAĞLANMADI']) }); P('p', 'Bu denetimlerin sağlanması yakınsamayı kanıtlamaz; yalnız bilinen sorun işaretlerinin görülmediğini gösterir.');
      const w = (r.notes || []).filter((x) => x.level !== 'info'); if (w.length) { P('h3', 'Uyarılar'); P('ul', w.map((x) => x.msg)); }
      P('h3', 'Yorum (yalnız hesaplanan değerlerden)'); P('ul', I.interpret(r, { unit, k }).map((x) => `[${tr(x.kind)}] ${tr(x.text)}`)); P('h3', 'Yöntem'); for (const s of methods(rec, r)) P('p', s);
    }
    P('h2', 'Yeniden üretim bilgileri'); P('table', { head: ['Dosya', 'Görev', 'Boyut (bayt)', 'SHA-256'], rows: rec.datasets.flatMap((d) => d.files.map((x) => [x.name, x.role, String(x.size), x.sha256 || 'hesaplanmadı'])) }); P('p', 'Bütün ayarlar köken kaydında (ayarlar.json) yer alır.');
    const mdt = (t) => [`| ${t.head.join(' | ')} |`, `|${t.head.map(() => '---').join('|')}|`, ...t.rows.map((x) => `| ${x.map((v) => String(v).replace(/\|/g, '\\|')).join(' | ')} |`)].join('\n'); const md = B.map(([t, x]) => (t === 'h1' ? `# ${x}` : t === 'h2' ? `## ${x}` : t === 'h3' ? `### ${x}` : t === 'ul' ? x.map((s) => `- ${s}`).join('\n') : t === 'table' ? mdt(x) : t === 'fig' ? x.map((g) => `![${g.title}](${g.file || ''})`).join('\n\n') : x)).join('\n\n');
    const html = `<!doctype html><html lang="${LOC().slice(0, 2)}"><head><meta charset="utf-8"><title>${tr('Serbest enerji yüzeyi raporu')}</title><style>body{font:11.5px/1.5 "IBM Plex Sans","Segoe UI",sans-serif;color:#16202f;margin:24px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:20px 0 6px;border-bottom:1px solid #cbd5e1}h3{font-size:12.5px;margin:14px 0 4px}table{border-collapse:collapse;width:100%;margin:6px 0 10px}th,td{border:1px solid #cbd5e1;padding:3px 6px;text-align:left;font-size:10.5px;word-break:break-word}th{background:#eef2f7}figure{margin:10px 0;break-inside:avoid}figure svg,figure img{width:100%;height:auto;border:1px solid #e2e8f0}figcaption{font-size:10.5px;color:#475569}</style></head><body>${B.map(([t, x]) => (t === 'ul' ? `<ul>${x.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : t === 'table' ? `<table><thead><tr>${x.head.map((s) => `<th>${esc(s)}</th>`).join('')}</tr></thead><tbody>${x.rows.map((w) => `<tr>${w.map((s) => `<td>${esc(s)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : t === 'fig' ? x.map((g) => `<figure>${g.svg || `<img alt="" src="${g.png}">`}<figcaption>${esc(g.title)}</figcaption></figure>`).join('') : `<${t}>${esc(x)}</${t}>`)).join('\n')}</body></html>`;
    return { md: `${md}\n`, html };
  }
  const bundle = (files) => req('Docx', './docx.js').zip(files);

  M3D.FelExport = { csv, record, json, h5, hdf5, report, methods, cvText, bundle, UNITS };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelExport;
})(typeof window !== 'undefined' ? window : globalThis);
