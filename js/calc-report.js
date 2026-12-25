/*
 * Kurumsal hesap raporu: tamamlanmış bir hesaptan bölüm numaralı, imzalanabilir belge (HTML; js/report.js düzenleyicisi).
 *
 *   await M3D.CalcReport.build(rec, { header, signature, shot, unit, sha256, user, T }) → html
 *
 * Bölümler: özet · hesaplanan yapı · yöntem · sonuçlar (hesabın türüne göre tablolar ve grafikler) · uyarılar ve sınırlar ·
 * kaynakça (DOI) · yeniden üretilebilirlik · onay. Verisi olmayan bölüm yazılmaz; hiçbir değer elle doldurulmaz.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (name, file) => M3D[name] || (typeof require === 'function' ? require(file) : null);
  const U = () => req('QMUnits', './qm-units.js');
  const D = () => req('CalcData', './calc-data.js');
  const S = () => req('CalcSetup', './calc-setup.js');
  const R = () => req('CalcResults', './calc-results.js');
  const V = () => req('CalcVib', './calc-vib.js');
  const EL = () => req('CalcElec', './calc-elec.js');
  const XE = () => req('CalcExcited', './calc-excited.js');
  const MG = () => req('CalcMagnetic', './calc-magnetic.js');
  const CF = () => req('CalcConformers', './calc-conformers.js');
  const PA = () => req('CalcPaths', './calc-paths.js');
  const AN = () => req('CalcAnharm', './calc-anharm.js');
  const PB = () => req('CalcPeriodic', './calc-periodic.js');
  const RF = () => req('CalcRefs', './calc-refs.js');

  const ROWS = 40;          // uzun tabloların rapordaki satır sınırı (tamamı hesap klasöründeki dosyalarda)
  const SCF_TOL = { loose: '10⁻⁶', normal: '10⁻⁸', tight: '10⁻¹⁰', verytight: '10⁻¹¹' };
  const GEOM = 150;         // bundan çok atomda koordinat tablosu yazılmaz

  const isEn = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const tr2 = (tr, en) => (isEn() ? en : tr);
  // Hesap modüllerinden gelen hazır Türkçe etiketler sözlükten çevrilir (arayüz metni gibi)
  const L = (s) => (isEn() && M3D.I18N.t ? M3D.I18N.t(String(s ?? '')) : String(s ?? ''));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v, d) => (v == null || !Number.isFinite(Number(v)) ? '—' : U().fmt(Number(v), d));

  const kv = (rows) => (rows.length ? `<table class="rp-kv"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table>` : '');
  const grid = (heads, rows, max = ROWS) => (rows.length ? `<table class="rp-grid"><tbody><tr>${heads.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${
    rows.slice(0, max).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${
    rows.length > max ? `<p class="rp-muted">${esc(tr2(`İlk ${max} satır gösterildi; toplam ${rows.length} satırın tamamı hesap kaydındadır.`, `First ${max} rows shown; all ${rows.length} rows are in the calculation record.`))}</p>` : ''}` : '');
  const figure = (src, cap) => (src ? `<figure class="rp-fig"><img src="${esc(src)}" alt="${esc(cap)}" width="560"><figcaption>${esc(tr2('Şekil', 'Figure'))}: ${esc(cap)}</figcaption></figure>` : '');
  const para = (t, cls) => (t ? `<p${cls ? ` class="${cls}"` : ''}>${esc(t)}</p>` : '');

  /** Grafiği ekrana çizmeden PNG'ye çevirir; tuval yoksa (birim testi) ''. */
  function plotPNG(o, w = 700, h = 330) {
    if (!M3D.Plot || typeof document === 'undefined') return '';
    const p = M3D.Plot.create(document.createElement('div'), o);
    try { return p.toPNG(2, w, h) || ''; } finally { p.destroy(); }
  }

  /** Atomları en geniş yüzleri görünecek biçimde döndürür: [[x, y, derinlik] …] (Å). */
  function orient(P) {
    const n = P.length;
    const c = [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / n);
    const Q = P.map((p) => p.map((v, k) => v - c[k]));
    const M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => Q.reduce((a, q) => a + q[i] * q[j], 0)));
    const quad = (v) => v.reduce((s, x, i) => s + x * (M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]), 0);
    const strip = (v, skip) => {
      let w = v;
      for (const s of skip) { const d = w[0] * s[0] + w[1] * s[1] + w[2] * s[2]; w = w.map((x, k) => x - d * s[k]); }
      const l = Math.hypot(...w);
      return l > 1e-6 ? w.map((x) => x / l) : null;
    };
    // Üç başlangıçtan kuvvet yinelemesi: eşit özdeğerlerde (halka, küre) tek başlangıç yanlış ekseni verebilir
    const axis = (skip) => {
      let best = null;
      for (const s of [[0.36, 0.48, 0.8], [0.8, -0.36, 0.48], [-0.48, 0.8, 0.36]]) {
        let v = strip(s, skip);
        for (let it = 0; v && it < 200; it++) {
          const w = strip(M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), skip);
          if (!w) break;
          v = w;
        }
        if (v && (!best || quad(v) > quad(best) + 1e-9)) best = v;
      }
      return best;
    };
    const a = axis([]);
    const b = axis([a]);
    const z = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    // Hafif eğim: düzleme dik bağlar üst üste binmesin
    const dot = (q, u) => q[0] * u[0] + q[1] * u[1] + q[2] * u[2];
    const [cx, sx, cy, sy] = [Math.cos(0.3), Math.sin(0.3), Math.cos(0.22), Math.sin(0.22)];
    return Q.map((q) => {
      const [x, y, w] = [dot(q, a), dot(q, b), dot(q, z)];
      const y1 = y * cx - w * sx;
      const w1 = y * sx + w * cx;
      return [x * cy + w1 * sy, y1, -x * sy + w1 * cy];
    });
  }

  /** Numaralı top-çubuk görüntüsü (PNG); numaralar geometri tablosundakilerle aynıdır. Tuval yoksa ''. */
  function structurePNG(atoms, { width = 800, maxHeight = 460 } = {}) {
    if (typeof document === 'undefined' || !atoms || !atoms.length || atoms.length > 1500) return '';
    const cv = document.createElement('canvas');
    const g = cv.getContext && cv.getContext('2d');
    if (!g) return '';
    const P = orient(atoms.map((a) => [a[1], a[2], a[3]]));
    const xs = P.map((p) => p[0]);
    const ys = P.map((p) => p[1]);
    const mid = (v) => (Math.max(...v) + Math.min(...v)) / 2;
    const span = (v) => Math.max(...v) - Math.min(...v);
    const s = Math.min((width - 40) / (span(xs) + 1.6), (maxHeight - 40) / (span(ys) + 1.6), 105);
    const height = Math.round(Math.max(140, (span(ys) + 1.6) * s + 40));
    const k = 2;
    cv.width = width * k; cv.height = height * k;
    g.scale(k, k);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, width, height);
    const X = P.map((p) => [width / 2 + (p[0] - mid(xs)) * s, height / 2 - (p[1] - mid(ys)) * s, p[2]]);
    const color = (el) => (M3D.elementColorHex ? M3D.elementColorHex(el) : '#94a3b8');
    const mix = (hex, t2, to) => { const v = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map((b) => Math.round(((v >> b) & 255) * (1 - t2) + to * t2)).join(',')})`; };
    const rad = (el) => (el === 'H' ? 0.23 : 0.36) * s;
    const items = X.map((p, i) => ({ z: p[2], i }));
    for (const [a, b] of req('CalcLayers', './calc-layers.js').bonds(atoms)) items.push({ z: Math.min(X[a][2], X[b][2]) + 1e-3, a, b });
    items.sort((p, q) => p.z - q.z);
    const label = atoms.length <= 60 && s > 16;
    for (const it of items) {
      if (it.i == null) {
        // Çubuk kürelerin yüzeyinden başlar: atom numaraları kapanmaz
        const L3 = Math.hypot(...P[it.a].map((v, c) => v - P[it.b][c])) * s || 1;
        const on = (u, w, el) => { const f = Math.min(0.45, (0.93 * rad(el)) / L3); return [u[0] + (w[0] - u[0]) * f, u[1] + (w[1] - u[1]) * f]; };
        const p = on(X[it.a], X[it.b], atoms[it.a][0]);
        const q = on(X[it.b], X[it.a], atoms[it.b][0]);
        const m = [(X[it.a][0] + X[it.b][0]) / 2, (X[it.a][1] + X[it.b][1]) / 2];
        g.lineCap = 'butt';
        for (const [w, f] of [[0.2, () => '#334155'], [0.155, (e) => mix(color(e), 0.12, 255)]]) {
          for (const [u, e] of [[p, atoms[it.a][0]], [q, atoms[it.b][0]]]) {
            g.lineWidth = Math.max(1, w * s); g.strokeStyle = f(e);
            g.beginPath(); g.moveTo(u[0], u[1]); g.lineTo(m[0], m[1]); g.stroke();
          }
        }
        continue;
      }
      const [x, y] = X[it.i];
      const el = atoms[it.i][0];
      const R0 = rad(el);
      const c = color(el);
      const gr = g.createRadialGradient(x - R0 * 0.35, y - R0 * 0.35, R0 * 0.08, x, y, R0);
      gr.addColorStop(0, mix(c, 0.65, 255)); gr.addColorStop(0.45, c); gr.addColorStop(1, mix(c, 0.35, 0));
      g.fillStyle = gr;
      g.beginPath(); g.arc(x, y, R0, 0, 2 * Math.PI); g.fill();
      g.lineWidth = 0.8; g.strokeStyle = '#334155'; g.stroke();
      if (label) {
        const v = parseInt(c.slice(1), 16);
        const lum = 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
        const t = el === 'H' ? String(it.i + 1) : `${el}${it.i + 1}`;
        g.font = `600 ${Math.max(7, Math.min(15, (1.5 * R0) / Math.max(1.4, t.length * 0.62)))}px Inter, Segoe UI, Arial, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = lum > 140 ? '#0f172a' : '#ffffff';
        g.fillText(t, x, y + 0.5);
      }
    }
    return cv.toDataURL('image/png');
  }

  /* ---------- Bölümler ---------- */
  function resultRows(rec, unit) {
    return R().extractSummary(rec).map((r) => {
      let v;
      if (r.kind === 'energy') v = `${fmt(r.value, 8)} Eₕ${['total', 'H', 'G'].includes(r.key) || Math.abs(r.value) > 1 ? '' : ` (${fmt(U().fromEh(r.value, unit), 3)} ${unit})`}`;
      else if (r.kind === 'text') v = L(r.value);
      else v = `${fmt(r.value, r.digits ?? 3)}${r.unit ? ` ${L(r.unit)}` : ''}`;
      return [L(r.label), `${esc(v)}${r.detail ? ` <span class="rp-muted">(${esc(L(r.detail))})</span>` : ''}`];
    });
  }

  /** Kullanılan yöntemi anlatan cümleler. */
  const WHOLE = new Set(['casscf', 'ipea', 'cbs', 'composite', 'bs']);   // düzeyi iş türünün belirlediği adımlar: kaydın kendi etiketi yazılır
  function methodText(rec) {
    const job = (rec && rec.job) || {};
    const out = [];
    let cur = null;
    const jt = (k) => L(((D().JOB_TYPES.find((j) => j.key === k) || {}).label || k));
    for (const s of (job && job.steps) || []) {
      const lv = !s.level || s.level === '@prev' ? null : s.level;
      if (lv) cur = lv;
      const o = s.options || {};
      const name = jt(s.type);
      const own = rec.state && rec.state.label;
      const label = own && (!cur || cur.oniom || WHOLE.has(s.type)) ? own : cur ? S().methodLabel(cur) : '';
      const solv = s.solvent && s.solvent.model && s.solvent.model !== 'none' ? L(R().solventText(s.solvent)) : '';
      const bits = [];
      if (lv && lv.scf && lv.basis) {
        const tol = SCF_TOL[lv.scf.conv];
        if (tol && s.type !== 'pbc') bits.push(tr2(`SCF yakınsaması ${tol} Eₕ`, `SCF convergence ${tol} Eₕ`));
        if (lv.method === 'dft' && lv.grid != null) bits.push(tr2(`sayısal ızgara düzeyi ${lv.grid}`, `integration grid level ${lv.grid}`));
        if (lv.df != null) bits.push(lv.df ? tr2('yoğunluk uydurma (RI) açık', 'density fitting (RI) on') : tr2('yoğunluk uydurma kapalı', 'density fitting off'));
        if (lv.rel === 'x2c') bits.push(tr2('X2C göreli Hamiltonyen', 'X2C relativistic Hamiltonian'));
      }
      if (o.convergence && ['opt', 'ts', 'composite'].includes(s.type)) {
        const c = D().OPT_CONV.find((x) => x.key === o.convergence);
        if (c) bits.push(tr2(`iyileştirme ölçütü: ${c.label.toLocaleLowerCase('tr')}`, `optimization criterion: ${L(c.label).toLowerCase()}`));
      }
      if (s.type === 'freq' && Number.isFinite(o.temperature)) bits.push(`T = ${fmt(o.temperature, 2)} K`, `P = ${fmt(o.pressure ?? 1, 2)} atm`);
      if (o.qrrho) bits.push(tr2(`düşük frekanslarda yarı-RRHO (${fmt(o.freq0 || 100, 0)} cm⁻¹)`, `quasi-RRHO for low modes (${fmt(o.freq0 || 100, 0)} cm⁻¹)`));
      if (o.freq_scale && o.freq_scale !== 1) bits.push(tr2(`frekans ölçeği ${fmt(o.freq_scale, 4)}`, `frequency scale factor ${fmt(o.freq_scale, 4)}`));
      if (s.type === 'td' && o.nstates) bits.push(tr2(`${o.nstates} durum`, `${o.nstates} states`));
      const env = solv || tr2('gaz fazı', 'gas phase');
      out.push(`${name}: ${label}, ${env}${bits.length ? ` (${bits.join('; ')})` : ''}.`);
    }
    return out;
  }

  const xyzRows = (atoms) => atoms.map((a, i) => [String(i + 1), a[0], fmt(a[1], 6), fmt(a[2], 6), fmt(a[3], 6)]);

  function optSection(rec, unit) {
    const opt = R().extractOpt(rec.events, rec.result, rec.job);
    if (!opt || opt.cycles.length < 2) return '';
    const k = U().fromEh(1, unit) / U().fromEh(1, 'kcal/mol');
    return figure(plotPNG({ xLabel: tr2('Döngü', 'Cycle'), yLabel: `ΔE (${unit})`, integerX: true, series: [{ name: tr2('Enerji', 'Energy'), x: opt.x, y: opt.dEkcal.map((v) => v * k) }] }),
      tr2('İyileştirme boyunca enerji (son geometriye göre)', 'Energy along the optimization (relative to the final geometry)'));
  }

  function freqSection(rec, unit) {
    const fd = V().extractFreq(rec);
    if (!fd) return [];
    const out = [];
    const strip = (html) => html.replace(/^<h2>[\s\S]*?<\/h2>/, '').replace(/(<p><br><\/p>)+$/, '');
    if (fd.thermo) {
      const s = V().defaultSettings(fd);
      const res = V().recompute(fd, s, null);
      out.push([tr2('Termokimya', 'Thermochemistry'), strip(V().thermoBlock(rec, res.thermo, s, res.std1M || 0, unit))]);
    }
    const scale = fd.options && fd.options.freq_scale && fd.options.freq_scale !== 1 ? fd.options.freq_scale : 1;
    const spec = [];
    for (const [kind, on] of [['ir', fd.ir], ['raman', fd.raman], ['vcd', fd.vcd], ['roa', fd.roa]]) {
      if (!on) continue;
      const png = V().spectrumPNG(fd, { kind, scale, fwhm: 10, shape: 'lorentz', irMode: 'kmmol', ramanMode: 'activity', laserNm: 532, T: 298.15 }, { width: 700, height: 330 });
      if (png) spec.push(figure(png, `${L(V().specTitle(kind))}${scale !== 1 ? ` (${tr2('ölçek', 'scale')} ${fmt(scale, 4)})` : ''}, FWHM 10 cm⁻¹`));
    }
    out.push([tr2('Titreşimler', 'Vibrations'), spec.join('') + strip(V().modesBlock(rec, scale))]);
    return out;
  }

  function excitedSection(rec) {
    const xd = XE().extract(rec);
    if (!xd || !xd.done || !(xd.states || []).length) return '';
    const st = xd.states;
    const rows = st.map((s) => [s.label, fmt(s.E_eV, 3), fmt(s.nm, 1), s.f == null ? '—' : fmt(s.f, 4), s.R_velocity == null ? '—' : fmt(s.R_velocity, 2),
      (s.transitions || []).slice(0, 2).map((t) => `${XE().transLabel(t, xd.homo)} (${fmt(t.weight, 0)} %)`).join(', ')]);
    const nm = (e) => 1239.841984 / e;
    const pic = (r, name, y) => (r.sticks.length ? plotPNG({ xLabel: tr2('Dalga boyu (nm)', 'Wavelength (nm)'), yLabel: y, ...(name === 'ε' ? { yMin: 0 } : {}), series: [{ name, x: Array.from(r.x, nm), y: Array.from(r.y) }] }) : '');
    const uv = figure(pic(XE().uvvis(st), 'ε', 'ε (L mol⁻¹ cm⁻¹)'), tr2('UV-Vis soğurma spektrumu (Gauss, σ = 0,4 eV)', 'UV–Vis absorption spectrum (Gaussian, σ = 0.4 eV)'));
    const chir = st.some((s) => Math.abs(s.R_velocity || 0) > 0.05);
    const cd = chir ? figure(pic(XE().ecd(st), 'Δε', 'Δε (L mol⁻¹ cm⁻¹)'), tr2('ECD spektrumu (Gauss, σ = 0,3 eV)', 'ECD spectrum (Gaussian, σ = 0.3 eV)')) : '';
    const o = xd.opt;
    const em = o && o.emission_eV != null ? kv([
      [tr2('Dikey emisyon', 'Vertical emission'), `${fmt(o.emission_eV, 3)} eV (${fmt(o.emission_nm, 1)} nm)`],
      [tr2('Dikey soğurma', 'Vertical absorption'), `${fmt(o.absorption_eV, 3)} eV (${fmt(o.absorption_nm, 1)} nm)`],
      [tr2('Stokes kayması', 'Stokes shift'), `${fmt(o.stokes_eV, 3)} eV (${fmt(o.stokes_cm, 0)} cm⁻¹)`],
      [tr2('Adyabatik uyarılma', 'Adiabatic excitation'), `${fmt(o.adiabatic_eV, 3)} eV`]]) : '';
    const soc = xd.soc ? XE().socPairs(xd.soc, 0.05).filter((p) => p.a[0] === 'S') : [];
    const ph = xd.soc && xd.soc.phosphorescence;
    const so = soc.length ? para(tr2('Tekli–üçlü spin–yörünge eşleşmesi (Breit–Pauli, ortalama alan):', 'Singlet–triplet spin–orbit coupling (Breit–Pauli, mean field):'))
      + grid([tr2('Durumlar', 'States'), '|H_SO| (cm⁻¹)'], soc.map((p) => [`${p.a} – ${p.b}`, fmt(p.soc_cm, 2)]))
      + (ph ? para(tr2(`T₁ → S₀: ${fmt(ph.E_eV, 3)} eV; ışımalı ömür ${XE().lifetime(ph.tau_avg_s, fmt)} (vakum).`, `T₁ → S₀: ${fmt(ph.E_eV, 3)} eV; radiative lifetime ${XE().lifetime(ph.tau_avg_s, fmt)} (vacuum).`)) : '') : '';
    return `${em}${uv}${cd}${so}${grid([tr2('Durum', 'State'), 'E (eV)', 'λ (nm)', 'f', 'R (10⁻⁴⁰ cgs)', tr2('Baskın geçişler', 'Dominant transitions')], rows)}`;
  }

  /** Kutuplanabilirlik, hiperkutuplanabilirlik ve optik dönme. */
  function responseSection(rec) {
    const p = [...((rec.result && rec.result.steps) || [])].reverse().map((s) => s && s.polarizability).find(Boolean);
    if (!p) return '';
    const rows = EL().polarRows(p).map((r) => [L(r.label), fmt(r.au, 3), Number.isFinite(r.si) ? `${fmt(r.si, 4)} ${r.siUnit}` : '—']);
    const o = EL().optrotLines(p.optrot);
    const ax = EL().OR_AXES;
    const up = o.slice().reverse();
    const pic = o.length > 2 ? figure(plotPNG({ xLabel: L(ax.xLabel), yLabel: ax.yLabel, series: [{ name: '[α]', x: up.map((r) => r.wavelength_nm), y: up.map((r) => r.specific), markers: true }] }), tr2('Optik dönme dağılımı (ORD)', 'Optical rotatory dispersion (ORD)')) : '';
    return grid(['', 'au', tr2('Birim', 'Unit')], rows) + pic
      + (o.length ? grid(['λ (nm)', '[α] (° cm³ dm⁻¹ g⁻¹)', '[φ] (° cm² dmol⁻¹)'], o.map((r) => [fmt(r.wavelength_nm, 1), fmt(r.specific, 2), fmt(r.molar, 2)])) : '');
  }

  function magneticSection(rec) {
    const xd = MG().extract(rec);
    if (!xd || (!xd.nmr && !xd.epr)) return '';
    if (xd.kind === 'epr' || xd.epr) {
      const e = xd.epr;
      const g = e.g ? kv([[tr2('g değerleri', 'g values'), esc([...e.g.principal, e.g.iso].map((v) => fmt(v, 5)).join(' · '))]]) : '';
      return g + grid([tr2('Atom', 'Atom'), 'A_iso (MHz)', 'A₁', 'A₂', 'A₃'], (e.hfc || []).map((a) => [`${a.el}${a.atom + 1} (${a.isotope})`, fmt(a.iso_MHz, 2), ...a.principal_MHz.map((v) => fmt(v, 2))]));
    }
    const n = xd.nmr;
    const sh = new Map();
    for (const el of new Set((n.shieldings || []).map((s) => s.el))) for (const [i, v] of MG().shifts(n, el)) sh.set(i, v);
    return grid([tr2('Atom', 'Atom'), 'δ (ppm)', 'σ_iso (ppm)', 'Δσ (ppm)'], (n.shieldings || []).map((s) => [`${s.el}${s.atom + 1}`, sh.has(s.atom) ? fmt(sh.get(s.atom), 2) : '—', fmt(s.iso, 2), fmt(s.aniso, 2)]))
      + grid([tr2('Çift', 'Pair'), 'J (Hz)', tr2('Bağ sayısı', 'Bonds')], (n.couplings || []).filter((c) => Math.abs(c.J_Hz) >= 0.5).sort((a, b) => Math.abs(b.J_Hz) - Math.abs(a.J_Hz))
        .map((c) => [`${xd.symbols[c.i]}${c.i + 1}–${xd.symbols[c.j]}${c.j + 1}`, fmt(c.J_Hz, 2), c.nbonds == null ? '—' : String(c.nbonds)]));
  }

  function conformerSection(rec) {
    const xd = CF().extract(rec);
    if (!xd || !xd.c || !(xd.c.list || []).length) return '';
    const W = CF().weightsOf(xd);
    return para(L(CF().summaryLine(xd, 'kcal/mol')))
      + grid(['#', 'ΔE (kcal/mol)', 'ΔG (kcal/mol)', tr2('Pay (%)', 'Population (%)'), 'RMSD (Å)'], xd.c.list.map((c, i) => [String(c.id), fmt(c.dE_kcal, 2), fmt(c.dG_kcal, 2), fmt(100 * W.w[i], 1), fmt(c.rmsd, 2)]))
      + para(tr2(`Boltzmann ağırlıkları ${fmt(W.T, 2)} K için ${W.basis === 'G' ? 'Gibbs serbest enerjisinden' : 'elektronik enerjiden'} hesaplandı.`, `Boltzmann weights at ${fmt(W.T, 2)} K from ${W.basis === 'G' ? 'Gibbs free energies' : 'electronic energies'}.`), 'rp-muted');
  }

  function pathSection(rec, unit) {
    const p = PA().extractPath(rec);
    if (!p || !p.done) return '';
    const k = U().fromEh(1, unit);
    const line = (y, x, xl, cap) => figure(plotPNG({ xLabel: xl, yLabel: `ΔE (${unit})`, series: [{ name: 'ΔE', x, y, markers: true }] }), cap);
    if (p.kind === 'scan') {
      const E = p.energies_Eh.map((r) => (Array.isArray(r) ? r[0] : r));
      if (p.axes.length !== 1) return para(tr2(`${p.axes[0].values.length} × ${p.axes[1].values.length} noktalı iki boyutlu tarama; enerji haritası hesap kaydındadır.`, `Two-dimensional scan with ${p.axes[0].values.length} × ${p.axes[1].values.length} points; the energy map is in the calculation record.`));
      const m = Math.min(...E.filter(Number.isFinite));
      const y = E.map((e) => (Number.isFinite(e) ? (e - m) * k : NaN));
      const lab = `${L({ bond: 'Bağ (Å)', angle: 'Açı (°)', dihedral: 'Dihedral (°)' }[p.axes[0].type] || p.axes[0].type)} ${p.axes[0].atoms.map((a) => a + 1).join('–')}`;
      return line(y, p.axes[0].values, lab, tr2('Tarama boyunca enerji', 'Energy along the scan')) + grid([lab, 'E (Eₕ)', `ΔE (${unit})`], p.axes[0].values.map((v, i) => [fmt(v, 3), fmt(E[i], 8), fmt(y[i], 2)]));
    }
    if (p.kind === 'irc' && Array.isArray(p.energies_Eh)) {
      const top = Math.max(...p.energies_Eh);
      const x = p.s || p.energies_Eh.map((_, i) => i + 1);
      return line(p.energies_Eh.map((e) => (e - top) * k), x, tr2('Yol (nokta)', 'Path (point)'), tr2('Tepkime yolu boyunca enerji (geçiş durumuna göre)', 'Energy along the reaction path (relative to the transition state)'));
    }
    if (p.kind === 'neb' && Array.isArray(p.rel_kcal)) {
      const c = k / U().fromEh(1, 'kcal/mol');
      return line(p.rel_kcal.map((v) => v * c), p.rel_kcal.map((_, i) => i + 1), tr2('Görüntü', 'Image'), tr2('Bant boyunca enerji (ilk uca göre)', 'Energy along the band (relative to the first end)'));
    }
    if (p.kind === 'md' && Array.isArray(p.t_fs)) {
      return figure(plotPNG({ xLabel: tr2('Zaman (fs)', 'Time (fs)'), yLabel: 'T (K)', series: [{ name: 'T', x: p.t_fs, y: p.T_K }] }), tr2('Benzetim boyunca sıcaklık', 'Temperature during the simulation'));
    }
    return '';
  }

  function anharmSection(rec) {
    const xa = AN().extractAnharm(rec);
    if (xa) {
      return para(L(AN().summaryLine(rec))) + grid([tr2('Geçiş', 'Transition'), tr2('Harmonik (cm⁻¹)', 'Harmonic (cm⁻¹)'), tr2('Anharmonik (cm⁻¹)', 'Anharmonic (cm⁻¹)'), 'IR (km/mol)'],
        AN().bandRows(xa, { kind: 'fund' }).map((r) => [r.label, fmt(r.harm, 1), fmt(r.cm, 1), fmt(r.ir, 2)]));
    }
    return AN().extractVibronic(rec) ? para(L(AN().summaryLine(rec))) : '';
  }

  /** Hesabın türüne göre alt bölümler: [[başlık, html] …] */
  function detailSections(rec, unit) {
    const out = [];
    const add = (t, f) => { let html = ''; try { html = f(); } catch { html = ''; } if (html) out.push([t, html]); };
    add(tr2('Geometri iyileştirme', 'Geometry optimization'), () => optSection(rec, unit));
    try { out.push(...freqSection(rec, unit)); } catch { /* frekans verisi eksik */ }
    add(tr2('Uyarılmış durumlar', 'Excited states'), () => excitedSection(rec));
    add(tr2('Kutuplanabilirlik ve optik dönme', 'Polarizability and optical rotation'), () => responseSection(rec));
    add(tr2('Manyetik özellikler', 'Magnetic properties'), () => magneticSection(rec));
    add(tr2('Konformerler', 'Conformers'), () => conformerSection(rec));
    add(tr2('Tepkime yolu', 'Reaction path'), () => pathSection(rec, unit));
    add(tr2('Titreşim spektroskopisi', 'Vibrational spectroscopy'), () => anharmSection(rec));
    add(tr2('Elektronik yapı', 'Electronic structure'), () => { const x = PB() && PB().extract(rec); return x ? para(L(PB().summaryLine(x))) : ''; });
    add(tr2('Atom yükleri', 'Atomic charges'), () => (EL().chargesBlock(rec) || '').replace(/^<h3>[\s\S]*?<\/h3>/, ''));
    return out;
  }

  /** Sonucun nasıl okunacağı: yönteme ve hesabın çıktısına göre sınırlar. */
  function limits(rec) {
    const out = [];
    const st = R().lastStep(rec.result) || {};
    const fam = S().family((st.level && st.level.method) || (((rec.job || {}).steps || [])[0] || { level: {} }).level.method || '');
    const os = R().stepOf(rec.result, 'opt');
    const fq = V().freqStep(rec.result);
    if (os && os.converged === false) out.push(tr2('Geometri iyileştirme yakınsama ölçütlerine ulaşmadı; enerjiler ve özellikler son geometriye aittir.', 'The geometry optimization did not meet the convergence criteria; energies and properties refer to the last geometry.'));
    if (!os && fq) out.push(tr2('Frekanslar verilen geometride hesaplandı; yalnız aynı düzeyde iyileştirilmiş yapıda geçerlidir.', 'Frequencies were computed at the given geometry; they are valid only for a structure optimized at the same level.'));
    if (fq && fq.imaginary > 0) out.push(tr2(`Yapının ${fq.imaginary} sanal frekansı var; bir enerji minimumu değildir.`, `The structure has ${fq.imaginary} imaginary frequencies; it is not an energy minimum.`));
    if (fam === 'nddo') out.push(tr2('Yarı-ampirik toplam enerjiler yalnız yöntem içinde karşılaştırılır; termokimyada oluşum ısısı kullanılır.', 'Semi-empirical total energies compare only within the method; use the heat of formation for thermochemistry.'));
    if (fam === 'tb' || fam === 'ff') out.push(tr2('Sıkı bağlanma ve kuvvet alanı enerjileri yalnız aynı yöntemle hesaplanmış yapılar arasında karşılaştırılır.', 'Tight-binding and force-field energies compare only between structures computed with the same method.'));
    if (fam === 'ab' || fam === 'corr') out.push(tr2('Toplam enerjiler yalnız aynı yöntem, temel set, ızgara ve çözücü modeliyle hesaplanmış yapılar arasında karşılaştırılır.', 'Total energies compare only between structures computed with the same method, basis set, grid and solvent model.'));
    return out;
  }

  function reproRows(rec, o) {
    const s = rec.state || {};
    const job = rec.job || {};
    const eng = (rec.result && rec.result.engine) || {};
    const time = (iso) => (iso && Number.isFinite(Date.parse(iso)) ? new Date(iso).toLocaleString(isEn() ? 'en-GB' : 'tr-TR') : '');
    const t0 = Date.parse(s.startedAt || '');
    const t1 = Date.parse(s.finishedAt || '');
    return [
      [tr2('Hesap kimliği', 'Calculation ID'), s.id],
      [tr2('İş özeti (sha256)', 'Job digest (sha256)'), s.hash || o.sha256],
      [tr2('Uygulama sürümü', 'Application version'), job.app ? `MolView ${job.app}` : ''],
      [tr2('Hesap motoru paketi', 'Calculation engine package'), eng.pack && eng.pack.packVersion],
      [tr2('Kaynak', 'Resources'), job.resources ? tr2(`${job.resources.threads} iş parçacığı, ${fmt(job.resources.memMB / 1024, 1)} GB bellek`, `${job.resources.threads} threads, ${fmt(job.resources.memMB / 1024, 1)} GB memory`) : ''],
      [tr2('Başlangıç', 'Started'), time(s.startedAt)],
      [tr2('Bitiş', 'Finished'), time(s.finishedAt)],
      [tr2('Süre', 'Duration'), Number.isFinite(t0) && Number.isFinite(t1) ? L(U().duration((t1 - t0) / 1000)) : ''],
      [tr2('Hesabı gönderen', 'Submitted by'), s.createdBy],
    ].filter(([, v]) => v).map(([k, v]) => [k, esc(v)]);
  }

  async function build(rec, o = {}) {
    if (!rec || !rec.state || rec.state.status !== 'done') throw new Error(tr2('Tamamlanmış bir hesap yok', 'There is no finished calculation'));
    const unit = o.unit && o.unit !== 'Eh' ? o.unit : 'kcal/mol';
    const s = rec.state;
    const job = rec.job || {};
    const title = s.title || s.formula || '';
    let no = 0;
    const h2 = (t) => `<h2>${++no}. ${esc(t)}</h2>`;
    const out = [];
    if (o.header) out.push(o.header(tr2('Hesap Raporu', 'Calculation Report')));
    out.push(`<p class="rp-meta">${esc([title, s.formula, L(R().jobLabel(s.jobType)), s.label].filter((x, i, a) => x && a.indexOf(x) === i).join(' · '))}</p>`);

    out.push(h2(tr2('Özet', 'Summary')), kv(resultRows(rec, unit)));

    const start = (job.molecule && job.molecule.atoms) || null;
    const fin = R().finalAtoms(rec) || start;
    out.push(h2(tr2('Hesaplanan yapı', 'Structure')));
    out.push(kv([[tr2('Formül', 'Formula'), esc(`${s.formula || ''}${s.natoms ? ` (${s.natoms} atom)` : ''}`)], [tr2('Yük · çokluk', 'Charge · multiplicity'), esc(`${(job.molecule && job.molecule.charge) || 0} · ${(job.molecule && job.molecule.mult) || 1}`)]]));
    out.push(figure(o.shot || structurePNG(fin), `${title}${fin && fin.length <= 60 ? tr2(' (atom numaraları tablodakiyle aynıdır)', ' (atom numbers as in the table)') : ''}`));
    if (fin && fin.length <= GEOM) {
      const moved = !!R().stepOf(rec.result, 'opt');
      out.push(`<h3>${esc(moved ? tr2('Son geometri (Å)', 'Final geometry (Å)') : tr2('Geometri (Å)', 'Geometry (Å)'))}</h3>`, grid(['#', tr2('Element', 'Element'), 'x', 'y', 'z'], xyzRows(fin), GEOM));
    } else if (fin) out.push(para(tr2(`Yapı ${fin.length} atomlu; koordinatlar hesap kaydındadır.`, `The structure has ${fin.length} atoms; the coordinates are in the calculation record.`), 'rp-muted'));

    out.push(h2(tr2('Yöntem', 'Method')), ...methodText(rec).map((t) => para(t)));
    const skip = new Set(['Gönderildi', 'Kaynak', 'Formül', 'Yük · çokluk', 'Süre', 'İş türü']);
    out.push(kv(R().extractInfo(rec).filter(([k]) => !skip.has(k)).map(([k, v]) => [L(k), esc(L(v))])));

    const det = detailSections(rec, unit);
    if (det.length) {
      out.push(h2(tr2('Sonuçlar', 'Results')));
      det.forEach(([t, html], i) => out.push(`<h3>${no}.${i + 1} ${esc(t)}</h3>`, html));
    }

    const warns = R().extractWarnings(rec.events).map((w) => L(w.msg));
    const lim = limits(rec);
    if (warns.length || lim.length) {
      out.push(h2(tr2('Uyarılar ve geçerlilik', 'Warnings and validity')), `<ul>${[...warns, ...lim].map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`);
    }

    const refs = RF().forJob(job);
    if (refs.length) {
      let k = 0;
      out.push(h2(tr2('Kaynakça', 'References')), refs.map((g) => `<p><b>${esc(L(g.topic))}</b></p>${g.refs.map((r) => `<p>[${++k}] ${esc(r.text)}. doi: ${esc(r.doi)}</p>`).join('')}`).join(''));
    }

    out.push(h2(tr2('Yeniden üretilebilirlik', 'Reproducibility')), kv(reproRows(rec, o)),
      para(tr2('İş özeti; yapı, yük, çokluk ve bütün hesap ayarlarından üretilir. Aynı özetle yinelenen hesap aynı girdiyi kullanır.', 'The digest covers the structure, charge, multiplicity and every calculation setting. A repeated run with the same digest uses the same input.'), 'rp-muted'));
    if (o.signature) out.push(h2(tr2('Onay', 'Approval')), o.signature());
    return out.filter(Boolean).join('');
  }

  M3D.CalcReport = { build, structurePNG, orient, methodText, detailSections, limits, ROWS, GEOM };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcReport;
})(typeof window !== 'undefined' ? window : globalThis);
