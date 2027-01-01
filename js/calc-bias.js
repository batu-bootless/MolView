/*
 * Dinamikte geliştirilmiş örnekleme (arayüz ve iş tanımı): metadinamik, şemsiye pencereleri, uyarlanır sapma kuvveti.
 * Hesabın kendisi engines/driver/molview_qm/bias.py; sonuçlar serbest enerji ekranında açılır.
 *
 * Model: mdBias = null | { kind, cvs:[{ type, atoms, atoms2, r0, lo, hi }], height, pace, gamma, sigma:[…],
 *                          k:[…], from:[…], to:[…], n:[…], equil, bins, full }
 *   uzaklık Å, açı °, enerji kJ/mol; açısal yay sabiti kJ/mol/rad² (sürücü dereceye çevirir)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const LOC = () => (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
  const MAX_WIN = 200;
  const KIND = { metad: 'Metadinamik (iyi ayarlı)', umbrella: 'Şemsiye pencereleri', abf: 'Uyarlanır sapma kuvveti' };
  const ABOUT = {
    metad: 'Değişkenin gezdiği yerlere küçük enerji tepeleri bırakılır; sistem aynı yere dönmek yerine engelleri aşar. Tepelerin toplamından serbest enerji yüzeyi çıkar.',
    umbrella: 'Değişken sırayla pencerelerde yayla tutulur; komşu pencerelerin dağılımları örtüşmelidir. Yüzey pencereler birleştirilerek hesaplanır. Yazılan süre her pencere içindir.',
    abf: 'Değişken boyunca ortalama kuvvet ölçülür ve ters yönde geri verilir; yüzey bu kuvvetin toplanmasıyla bulunur.',
  };
  const TYPE = {
    distance: { label: 'Uzaklık', n: [2, 2], unit: 'Å', sigma: 0.1, k: 2000 },
    angle: { label: 'Açı', n: [3, 3], unit: '°', sigma: 12, k: 200 },
    dihedral: { label: 'Dihedral', n: [4, 4], unit: '°', sigma: 12, k: 200, periodic: true },
    rg: { label: 'Dönme yarıçapı', n: [2, 5000], unit: 'Å', sigma: 0.1, k: 2000 },
    coordination: { label: 'Koordinasyon', n: [1, 2000], unit: '', sigma: 0.3, k: 50 },
  };
  const has = (v) => v !== '' && v != null && Number.isFinite(Number(v));
  const fx = (v, d) => (Number(v.toFixed(d)) + 0).toLocaleString(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d });
  const num = (v, d) => (has(v) ? Number(v) : d);
  const at = (a, i, d) => num(Array.isArray(a) ? a[i] : a, d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const active = (m) => (m && m.mdBias && KIND[m.mdBias.kind] ? m.mdBias : null);
  const types = (kind) => Object.keys(TYPE).filter((t) => kind !== 'abf' || ['distance', 'angle', 'dihedral'].includes(t));
  /** Yöntemin aldığı değişkenler (uyarlanır sapma kuvveti tek değişkenlidir). */
  const cvsOf = (b) => (b.cvs || []).slice(0, b.kind === 'abf' ? 1 : 2);

  /** Şemsiye merkezleri; iki değişkende komşular yan yana kalsın diye yılan düzeninde. */
  function centers(b) {
    const L = cvsOf(b).map((c, i) => {
      const a = at(b.from, i, NaN); const z = at(b.to, i, NaN); const n = Math.round(at(b.n, i, 0));
      if (!Number.isFinite(a) || !Number.isFinite(z) || !(n >= 1)) return null;
      const turn = TYPE[c.type].periodic && Math.abs(Math.abs(z - a) - 360) < 1e-6;
      return Array.from({ length: Math.min(n, 1000) }, (_v, k) => +(a + ((z - a) * k) / (turn ? n : Math.max(1, n - 1))).toFixed(5));
    });
    if (!L.length || L.some((q) => !q)) return null;
    if (L.length === 1) return L[0].map((v) => [v]);
    return L[0].flatMap((v, i) => (i % 2 ? L[1].slice().reverse() : L[1]).map((w) => [v, w]));
  }
  /** Toplam süre çarpanı: şemsiyede pencere sayısı. */
  const times = (m) => { const b = active(m); if (!b || b.kind !== 'umbrella') return 1; const c = centers(b); return c ? Math.max(1, c.length) : 1; };

  /** İş tanımındaki 'bias' seçeneği (engines/driver tasks/md.py). */
  function options(m) {
    const b = active(m);
    if (!b) return null;
    const L = cvsOf(b);
    const o = { kind: b.kind, cvs: L.map((c, i) => {
      const q = { type: c.type, atoms: (c.atoms || []).slice(), name: name(c, i, L) };
      if (c.type === 'coordination') { q.atoms2 = (c.atoms2 || []).slice(); q.r0 = clamp(num(c.r0, 2.5), 0.5, 20); }
      if (!TYPE[c.type].periodic) { if (has(c.lo)) q.lo = Number(c.lo); if (has(c.hi)) q.hi = Number(c.hi); }
      return q;
    }) };
    if (b.kind === 'metad') {
      o.height = clamp(num(b.height, 1.2), 1e-4, 1000); o.pace_fs = clamp(num(b.pace, 50), 0.05, 1e6); o.biasfactor = num(b.gamma, 10) > 1 ? Number(num(b.gamma, 10)) : 0;
      o.sigma = L.map((c, i) => Math.max(1e-4, at(b.sigma, i, TYPE[c.type].sigma)));
    } else if (b.kind === 'umbrella') {
      o.centers = centers(b) || []; o.k = L.map((c, i) => Math.max(1e-3, at(b.k, i, TYPE[c.type].k))); o.equil = clamp(num(b.equil, 20), 0, 90) / 100;
    } else { o.bins = Math.round(clamp(num(b.bins, L[0] && TYPE[L[0].type].periodic ? 72 : 50), 5, 2000)); o.full = Math.round(clamp(num(b.full, 200), 1, 1e6)); }
    return o;
  }
  const name = (c, i, L) => { const s = { distance: 'uzaklik', angle: 'aci', dihedral: 'dihedral', rg: 'rg', coordination: 'koordinasyon' }[c.type]; return L.filter((q) => q.type === c.type).length > 1 ? `${s}${i + 1}` : s; };

  function validate(m, mol) {
    const b = active(m); const errors = []; const warnings = [];
    if (!b) return { errors, warnings };
    const bad = (msg) => errors.push({ code: 'E_INPUT', msg });
    const N = mol ? mol.atoms.length : Infinity; const L = cvsOf(b);
    if (m.mdThermostat === 'none') bad('Geliştirilmiş örnekleme için termostat seçin (NVT)');
    if (!(num(m.mdTemp, 298.15) > 0)) bad('Geliştirilmiş örneklemede sıcaklık sıfırdan büyük olmalı');
    if (!L.length) bad('Geliştirilmiş örnekleme için en az bir değişken tanımlayın');
    L.forEach((c, i) => {
      const t = TYPE[c.type]; const w = `${i + 1}. değişken (${t ? t.label : c.type})`;
      if (!t || !types(b.kind).includes(c.type)) { bad(`${w}: bu yöntemle kullanılamaz`); return; }
      const a = c.atoms || [];
      if (a.length < t.n[0] || a.length > t.n[1]) bad(`${w}: ${t.n[0] === t.n[1] ? t.n[0] : `en az ${t.n[0]}`} atom seçin`);
      if ([...a, ...(c.type === 'coordination' ? c.atoms2 || [] : [])].some((q) => q < 0 || q >= N)) bad(`${w}: atom numarası yapıda yok`);
      if (c.type === 'coordination' && (!(c.atoms2 || []).length || c.atoms2.some((q) => a.includes(q)))) bad(`${w}: ikinci grup boş olmamalı ve birinciyle atom paylaşmamalı`);
      if (has(c.lo) && has(c.hi) && !(Number(c.hi) > Number(c.lo))) bad(`${w}: üst sınır alt sınırdan büyük olmalı`);
      if (b.kind === 'abf' && !t.periodic && !(has(c.lo) && has(c.hi))) bad(`${w}: uyarlanır sapma kuvvetinde alt ve üst sınır gerekir`);
      if (b.kind === 'metad' && ['distance', 'rg'].includes(c.type) && !has(c.hi)) warnings.push({ code: 'W_BIAS_OPEN', msg: `${w}: üst sınır yok; parçalar ayrılıp uzaklaşabilir` });
    });
    const steps = num(m.mdTime, 1000) / num(m.mdStep, 0.5);
    if (b.kind === 'umbrella') {
      const c = centers(b);
      if (!c) bad('Şemsiye pencereleri için başlangıç, bitiş ve pencere sayısı gerekir');
      else if (c.length > MAX_WIN) bad(`En çok ${MAX_WIN} pencere (${c.length} istendi)`);
      else {
        if (steps * c.length > 200000) bad(`Bütün pencerelerin toplamı en çok 200 000 adım (${Math.round(steps * c.length)} istendi): pencere sayısını ya da süreyi azaltın`);
        const kT = 0.00831446 * num(m.mdTemp, 298.15);
        L.forEach((q, i) => {
          const t = TYPE[q.type]; const n = Math.round(at(b.n, i, 0)); if (n < 2) return;
          const gap = Math.abs(at(b.to, i, 0) - at(b.from, i, 0)) / (n - 1); const sd = Math.sqrt(kT / at(b.k, i, t.k)) * (t.unit === '°' ? 180 / Math.PI : 1);
          if (gap > 4 * sd) warnings.push({ code: 'W_BIAS_GAP', msg: `${i + 1}. değişken: pencere aralığı ${fx(gap, 2)} ${t.unit}, beklenen yayılma ±${fx(sd, 2)} ${t.unit}; komşu pencereler örtüşmeyebilir` });
        });
      }
    }
    if (b.kind === 'metad' && num(m.mdTime, 1000) / num(b.pace, 50) < 20) warnings.push({ code: 'W_BIAS_SHORT', msg: 'Süre çok kısa: 20\'den az tepe bırakılacak; yüzey güvenilir olmaz' });
    return { errors, warnings };
  }

  /** Kurulum alanı. env: calc-paths buildSetup ortamı + parse(metin, n) → { atoms, error }. */
  function build(env) {
    const { h, opt } = env; const M = () => env.model(); const box = h('div', { class: 'calc-sub calc-bias', 'data-show': 'md', id: 'calc-bias' });
    const write = (fn) => { const b = JSON.parse(JSON.stringify(M().mdBias || {})); fn(b); M().mdBias = b; env.changed(); };
    const list = (b, k, i, v) => { const a = Array.isArray(b[k]) ? b[k].slice() : []; while (a.length <= i) a.push(null); a[i] = v; b[k] = a; };
    const inp = (val, run, o = {}) => { const e = h('input', { type: o.text ? 'text' : 'number', class: o.text ? 'calc-cons-atoms' : 'calc-num', step: 'any', min: o.min, max: o.max, placeholder: o.ph == null ? null : String(o.ph), 'aria-label': o.aria || null, id: o.id || null, onchange: () => run(o.text ? e.value : e.value === '' ? null : Number(e.value)) }); e.value = val == null ? '' : val; return e; };
    const F = (label, el, title) => h('label', { class: 'calc-field', title: title || null }, h('span', { text: label }), el);
    const show = (a) => (a || []).map((q) => q + 1).join(' ');
    const pick = h('select', { id: 'calc-bias-kind', 'aria-label': 'Geliştirilmiş örnekleme', onchange: () => { const v = pick.value; if (v === 'none') { if (M().mdBias) write((b) => { b.kind = 'none'; }); return; } write((b) => { b.kind = v; if (!b.cvs || !b.cvs.length) b.cvs = [{ type: 'distance', atoms: [] }]; if (v === 'abf' && !types('abf').includes(b.cvs[0].type)) b.cvs[0] = { type: 'distance', atoms: [] }; }); } }, opt('none', 'Yok'), ...Object.entries(KIND).map(([k, l]) => opt(k, l)));
    const atoms = (i, key) => {
      const c = cvsOf(M().mdBias)[i];
      const put = (a) => write((b) => { b.cvs[i][key] = a; });
      const t = inp(show(c[key]), (v) => { const n = (env.mol() || { atoms: [] }).atoms.length; const p = v.trim() ? env.parse(v, n) : { atoms: [] }; if (p.error) { env.toast(p.error, 'error'); return; } put(p.atoms); }, { text: true, ph: { distance: '1 2', angle: '1 2 3', dihedral: '1 2 3 4' }[c.type] || '1-5 8', aria: `${i + 1}. değişkenin atomları`, id: `calc-bias-${key}${i}` });
      return [t, h('button', { type: 'button', class: 'btn ghost small', text: 'Seçimden', title: '3B görüntüde tıklanan atomları alır', onclick: () => { const s = env.selection(); if (!s.length) { env.toast('Önce 3B görüntüde atomlara tıklayın.', 'error'); return; } if (TYPE[c.type].n[0] === TYPE[c.type].n[1]) { const ty = { 2: 'distance', 3: 'angle', 4: 'dihedral' }[s.length]; write((b) => { b.cvs[i].atoms = s.slice(); if (ty) b.cvs[i].type = ty; }); } else put(s.slice()); } })];
    };
    function sync() {
      const m = M(); const b = active(m); pick.value = b ? b.kind : 'none'; box.textContent = ''; box.append(h('h4', { text: 'Geliştirilmiş örnekleme' }), F('Yöntem', pick, 'Engelleri aşmak için değişken boyunca sapma uygular; serbest enerji yüzeyi için veri üretir'));
      if (!b) return;
      box.append(h('p', { class: 'calc-note muted', text: ABOUT[b.kind] })); const mol = env.mol(); const P = M3D.CalcPaths;
      cvsOf(b).forEach((c, i) => {
        const t = TYPE[c.type]; const put = (k) => (v) => write((q) => { q.cvs[i][k] = v; }); const cur = mol && P && ['distance', 'angle', 'dihedral'].includes(c.type) && (c.atoms || []).length === t.n[0] && c.atoms.every((q) => q < mol.atoms.length) ? P.measure(mol.atoms, c.type, c.atoms) : null;
        const ty = h('select', { 'aria-label': `${i + 1}. değişkenin türü`, id: `calc-bias-type${i}`, onchange: () => write((q) => { q.cvs[i] = { type: ty.value, atoms: [] }; for (const k of ['sigma', 'k', 'from', 'to']) list(q, k, i, null); }) }, types(b.kind).map((k) => opt(k, TYPE[k].label))); ty.value = c.type;
        box.append(h('div', { class: 'calc-bias-cv', 'data-cv': i }, h('div', { class: 'calc-cons-row' }, h('b', { text: `${i + 1}.` }), ty, ...atoms(i, 'atoms'), i ? h('button', { type: 'button', class: 'btn ghost small', text: '✕', 'aria-label': `${i + 1}. değişkeni kaldır`, onclick: () => write((q) => { q.cvs.splice(i, 1); }) }) : null),
          c.type === 'coordination' ? h('div', { class: 'calc-cons-row' }, h('span', { text: 'İkinci grup' }), ...atoms(i, 'atoms2'), F('Kesme (Å)', inp(c.r0, put('r0'), { ph: 2.5, min: 0.5 }), 'Bu uzaklıktaki çift yarım sayılır')) : null,
          cur != null ? h('p', { class: 'calc-note muted', text: `Şimdiki değer: ${fx(cur, t.unit === 'Å' ? 3 : 1)} ${t.unit}` }) : null,
          t.periodic ? null : h('div', { class: 'calc-grid2' }, F(`Alt sınır${t.unit ? ` (${t.unit})` : ''}`, inp(c.lo, put('lo'), { ph: 'yok', id: `calc-bias-lo${i}` }), 'Değişken bu değerin altına inerse yumuşak bir duvar geri iter'), F(`Üst sınır${t.unit ? ` (${t.unit})` : ''}`, inp(c.hi, put('hi'), { ph: 'yok', id: `calc-bias-hi${i}` }), 'Değişken bu değeri aşarsa yumuşak bir duvar geri iter')),
          b.kind === 'umbrella' ? h('div', { class: 'calc-grid2' }, F('İlk merkez', inp(at(b.from, i, null), (v) => write((q) => list(q, 'from', i, v)), { id: `calc-bias-from${i}` })), F('Son merkez', inp(at(b.to, i, null), (v) => write((q) => list(q, 'to', i, v)), { id: `calc-bias-to${i}` })), F('Pencere sayısı', inp(at(b.n, i, null), (v) => write((q) => list(q, 'n', i, v)), { min: 1, id: `calc-bias-n${i}` })), F(t.unit === '°' ? 'Yay (kJ/mol/rad²)' : t.unit ? 'Yay (kJ/mol/Å²)' : 'Yay (kJ/mol)', inp(at(b.k, i, null), (v) => write((q) => list(q, 'k', i, v)), { ph: t.k, min: 0 }), 'U = ½ k (s − s₀)²')) : null,
          b.kind === 'metad' ? F(`Tepe genişliği σ${t.unit ? ` (${t.unit})` : ''}`, inp(at(b.sigma, i, null), (v) => write((q) => list(q, 'sigma', i, v)), { ph: t.sigma, min: 0 }), 'Değişkenin dar bir çukurdaki doğal salınımının yaklaşık yarısı') : null));
      });
      if (b.kind !== 'abf' && cvsOf(b).length < 2) box.append(h('button', { type: 'button', class: 'btn ghost small', id: 'calc-bias-add', text: '+ İkinci değişken', onclick: () => write((q) => { q.cvs.push({ type: 'distance', atoms: [] }); }) }));
      const one = (label, k, ph, title, o = {}) => F(label, inp(b[k], (v) => write((q) => { q[k] = v; }), { ph, id: `calc-bias-${k}`, ...o }), title);
      if (b.kind === 'metad') box.append(h('div', { class: 'calc-grid2' }, one('Tepe yüksekliği (kJ/mol)', 'height', 1.2, 'Küçük tepe yavaş ama pürüzsüz bir yüzey verir'), one('Tepe aralığı (fs)', 'pace', 50, 'İki tepe arasındaki süre'), one('Sapma çarpanı γ', 'gamma', 10, 'Engeller yaklaşık (γ − 1)·kT\'ye kadar aşılır; 1 yazılırsa tepeler küçülmez')));
      else if (b.kind === 'umbrella') box.append(h('div', { class: 'calc-grid2' }, one('Dengelenme payı (%)', 'equil', 20, 'Her pencerenin başından atılan bölüm', { min: 0, max: 90 })));
      else box.append(h('div', { class: 'calc-grid2' }, one('Aralık sayısı', 'bins', cvsOf(b)[0] && TYPE[cvsOf(b)[0].type].periodic ? 72 : 50), one('Tam sapma için örnek', 'full', 200, 'Aralıkta bu kadar örnek birikince ortalama kuvvet tam uygulanır')));
      const w = times(m); const n = Math.round(num(m.mdTime, 1000) / num(m.mdStep, 0.5)); const tx = b.kind === 'umbrella' ? `${w} pencere × ${n.toLocaleString(LOC())} adım = ${(w * n).toLocaleString(LOC())} adım` : b.kind === 'metad' ? `Yaklaşık ${Math.floor(num(m.mdTime, 1000) / num(b.pace, 50)).toLocaleString(LOC())} tepe bırakılacak` : ''; if (tx) box.append(h('p', { class: 'calc-note muted', id: 'calc-bias-info', text: tx }));
    }
    return { el: box, sync };
  }

  /** Sonuç ekranındaki özet: değişkenin zaman çizgisi, tepe yükseklikleri, sayılar. env: calc-paths renderPath ortamı. */
  function result(box, env, P, ui) {
    const b = P.bias; const { h } = env; const { kv, plotBox, fmt } = ui; if (!b) return;
    box.append(h('h4', { text: 'Geliştirilmiş örnekleme' }));
    b.cvs.forEach((c, i) => {
      const host = plotBox('small'); box.append(host); const label = `${TYPE[c.type].label}${c.unit ? ` (${c.unit})` : ''}`;
      env.addPlot(M3D.Plot.create(host, { xLabel: 'Zaman (fs)', yLabel: label, ariaLabel: `${label} zamanla`, series: [{ name: label, x: P.t_fs, y: b.values.map((v) => v[i]), markers: c.periodic, line: !c.periodic }] }));
    });
    const rows = [['Yöntem', KIND[b.kind]], ['Değişken', b.cvs.map((c) => `${TYPE[c.type].label} (${c.atoms.length > 8 ? `${c.atoms.length} atom` : c.atoms.map((a) => a + 1).join('–')})`).join(' · ')]];
    if (b.kind === 'metad') rows.push(['Bırakılan tepe', String(b.hills)], ['Sapma çarpanı γ', b.biasfactor ? fmt(b.biasfactor, 1) : 'yok'], ['Son tepe yüksekliği', b.last_height == null ? '—' : `${fmt(b.last_height, 3)} kJ/mol`]);
    if (b.kind === 'umbrella') rows.push(['Pencere', String(b.centers.length)], ['Pencere başına örnek', `${Math.min(...b.samples)}–${Math.max(...b.samples)}`]);
    if (b.kind === 'abf') rows.push(['Örneklenen aralık', `${b.sampled} / ${b.bins}`], ['Toplam örnek', String(b.samples)]);
    box.append(kv(rows));
  }

  /** Serbest enerji ekranına verilecek veri. read(ad) → metin; frames() → [[ [el,x,y,z], … ], …] */
  async function payload(P, { title, atoms, read, frames }) {
    const b = P.bias; const fr = await frames(); if (!fr || !fr.length) throw new Error('Dinamiğin kareleri okunamadı; iş klasörü taşınmış ya da silinmiş olabilir.');
    const o = { name: title, atoms: atoms || fr[0], frames: fr, times: P.t_fs.map((t) => t / 1000), T: P.target_T };
    if (!b) return o;
    o.axes = b.cvs.map((c, i) => ({ name: TYPE[c.type].label + (b.cvs.filter((q) => q.type === c.type).length > 1 ? ` ${i + 1}` : ''), unit: c.unit }));
    o.colvar = await read('colvar.dat');
    if (b.kind === 'umbrella') { const text = await read('pencereler.dat'); const names = text.split(/\r?\n/).filter((l) => l.trim() && l[0] !== '#').map((l) => l.split(/\s+/)[0]); o.windows = { list: text, files: [] }; for (const n of names) o.windows.files.push({ name: n, text: await read(n) }); } else if (b.kind === 'abf') o.grid = { grad: await read('abf.grad'), count: await read('abf.count') }; else o.hills = await read('hills.dat');
    return o;
  }

  M3D.CalcBias = { KIND, TYPE, MAX_WIN, active, centers, times, options, validate, build, result, payload };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcBias;
})(typeof window !== 'undefined' ? window : globalThis);
