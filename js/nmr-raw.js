/*
 * Ham NMR verisi işleme: FID okuma, pencereleme, sıfır doldurma, Fourier, faz, temel çizgi,
 * referanslama, tepe seçimi, integral ve çokluk çözümlemesi.
 *
 *   parseFid(metin) → { re, im, dwell, sf, nucleus, offset, title, n }
 *     JCAMP-DX NTUPLES (NMR FID) ya da iki/üç sütunlu metin okur. dwell: s, sf: MHz.
 *   process(fid, { lb, gb, window, zf, ph0, ph1, auto, baseline, ref }) → { x, re, im, hz, meta }
 *     x: ppm (azalan), re: gerçek bileşen (spektrum).
 *   pick(x, y, {...}) → tepe listesi · integrate(x, y, bölgeler) → alanlar
 *   multiplets(peaks, { sf }) → merkez, çokluk, J (Hz), alan
 *
 * Saf hesap: DOM yok, ağ yok (tests/unit/nmr-raw.test.js).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const SP = () => M3D.Spectrum || (typeof require === 'function' ? (require('./spectrum.js'), M3D.Spectrum) : null);

  const MAX_POINTS = 1 << 20;                       // 1 M nokta

  /* ------------------------------------------------------------------ okuma */

  /** JCAMP-DX başlıklarını okur (büyük harf, boşluksuz anahtar). */
  function headers(text) {
    const meta = {};
    for (const line of String(text).split(/\r?\n/)) {
      const m = /^##([^=]+)=(.*)$/.exec(line.trim());
      if (!m) continue;
      const key = m[1].trim().toUpperCase().replace(/[\s_$-]/g, '');
      if (!(key in meta)) meta[key] = m[2].trim();
    }
    return meta;
  }

  /** Sayı listesi: JCAMP sıkıştırmasını (SQZ/DIF/DUP) ya da düz sayıları çözer. */
  function decodeBlock(lines) {
    const S = SP();
    const out = [];
    let prevLastDif = false;
    for (const raw of lines) {
      const line = raw.replace(/\$\$.*$/, '').trim();
      if (!line || /^##/.test(line)) continue;
      if (S && /[@-ir-s%J-R]/.test(line.replace(/^[\d.+-]+/, ''))) {
        const { values, lastDif } = S.decodeLine(line);
        let v = values.slice(1);                     // ilk değer X çapası
        if (prevLastDif && out.length) { v = v.slice(1); }
        out.push(...v);
        prevLastDif = lastDif;
        continue;
      }
      const nums = line.split(/[\s,;]+/).filter(Boolean).map(Number).filter((x) => Number.isFinite(x));
      if (nums.length > 1) out.push(...nums.slice(1));
      prevLastDif = false;
    }
    return out;
  }

  /**
   * FID okur: JCAMP-DX NTUPLES (R/I sayfaları) ya da sütunlu metin
   * ("zaman gerçek sanal" ya da "gerçek sanal").
   */
  function parseFid(text, o = {}) {
    const s = String(text || '');
    if (!s.trim()) throw new Error('Dosya boş');
    const meta = headers(s);
    const num = (k, d) => {
      const v = parseFloat(meta[k]);
      return Number.isFinite(v) ? v : d;
    };
    const title = meta.TITLE || o.title || 'FID';
    let sf = num('OBSERVEFREQUENCY', num('SF', num('BF1', 0)));
    let nucleus = (meta.OBSERVENUCLEUS || meta.NUCLEUS || '1H').replace(/[^0-9A-Za-z]/g, '');
    if (/NTUPLES/i.test(s) || /\bFID\b/i.test(meta.DATATYPE || '')) {
      const lines = s.split(/\r?\n/);
      const pages = [];
      let cur = null;
      for (const line of lines) {
        const m = /^##([^=]+)=(.*)$/.exec(line.trim());
        if (m) {
          const key = m[1].trim().toUpperCase().replace(/[\s_$-]/g, '');
          if (key === 'PAGE') { cur = { name: m[2].trim(), lines: [] }; pages.push(cur); continue; }
          if (key === 'ENDNTUPLES' || key === 'END') cur = null;
          if (key === 'DATATABLE' || key === 'XYDATA') continue;
          continue;
        }
        if (cur) cur.lines.push(line);
      }
      const rp = pages.find((p) => /R/i.test(p.name)) || pages[0];
      const ip = pages.find((p) => p !== rp && /I/i.test(p.name)) || pages[1] || null;
      if (!rp) throw new Error('NTUPLES sayfası bulunamadı');
      const re = decodeBlock(rp.lines);
      const im = ip ? decodeBlock(ip.lines) : re.map(() => 0);
      const n = Math.min(re.length, im.length || re.length);
      if (!(n > 3)) throw new Error('FID noktası yok');
      let dwell = Number(o.dwell) || 0;
      if (!dwell) {
        const first = num('FIRSTR', num('FIRST', 0));
        const last = num('LASTR', num('LAST', 0));
        const sw = num('SW', num('SPECTRALWIDTH', 0));            // Hz
        if (last > first && n > 1) dwell = (last - first) / (n - 1);
        else if (sw > 0) dwell = 1 / sw;
      }
      if (!(dwell > 0)) dwell = 1 / 10000;
      return { re: re.slice(0, n), im: im.slice(0, n), dwell, sf: sf || 400, nucleus, offset: num('OFFSET', 0), title, n };
    }
    // sütunlu metin
    const rows = s.split(/\r?\n/).map((l) => l.replace(/[#;].*$/, '').trim()).filter((l) => l && /[\d.]/.test(l[0]) || /^[+-]/.test(l))
      .map((l) => l.split(/[\s,;\t]+/).map(Number).filter((x) => Number.isFinite(x)))
      .filter((r) => r.length >= 2);
    if (rows.length < 4) throw new Error('FID okunamadı: en az dört satır gerekir');
    const three = rows[0].length >= 3;
    const re = rows.map((r) => (three ? r[1] : r[0]));
    const im = rows.map((r) => (three ? r[2] : r[1]));
    let dwell = Number(o.dwell) || 0;
    if (!dwell && three) dwell = (rows[rows.length - 1][0] - rows[0][0]) / (rows.length - 1);
    if (!(dwell > 0)) dwell = 1 / 10000;
    return { re, im, dwell, sf: sf || Number(o.sf) || 400, nucleus, offset: 0, title, n: re.length };
  }

  /* ------------------------------------------------------------- dönüşümler */

  /** Pencere işlevi: üstel (lb Hz), Gauss (gb Hz) ve sinüs çanı. */
  function apodize(re, im, o = {}) {
    const n = re.length;
    const dwell = Number(o.dwell) || 1 / 10000;
    const lb = Number(o.lb || 0);
    const gb = Number(o.gb || 0);
    const kind = o.window || (gb ? 'gauss' : lb ? 'üstel' : 'yok');
    const R = new Float64Array(n); const I = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const t = i * dwell;
      let w = 1;
      if (kind === 'üstel') w = Math.exp(-Math.PI * lb * t);
      else if (kind === 'gauss') w = Math.exp(-((Math.PI * gb * t) ** 2) / (4 * Math.LN2)) * Math.exp(-Math.PI * lb * t);
      else if (kind === 'sinüs') w = Math.sin((Math.PI * (i + 0.5)) / n);
      else if (kind === 'sinüs²') w = Math.sin((Math.PI * (i + 0.5)) / n) ** 2;
      R[i] = re[i] * w; I[i] = (im[i] || 0) * w;
    }
    return { re: R, im: I };
  }

  /** İki kuvvetine tamamlar; mult ≥ 1 ile sıfır doldurma (2× gibi). */
  function zeroFill(re, im, mult = 1) {
    const want = Math.max(1, Math.round(mult)) * re.length;
    let n = 1;
    while (n < want) n *= 2;
    if (n > MAX_POINTS) throw new Error(`Nokta sayısı ${n}; en çok ${MAX_POINTS}`);
    const R = new Float64Array(n); const I = new Float64Array(n);
    R.set(re.slice(0, Math.min(re.length, n)));
    I.set((im || []).slice(0, Math.min((im || []).length, n)));
    return { re: R, im: I, n };
  }

  /** Yerinde karmaşık hızlı Fourier dönüşümü (radix-2, uzunluk ikinin kuvveti). */
  function fft(re, im, inverse = false) {
    const n = re.length;
    if (n & (n - 1)) throw new Error('Fourier için nokta sayısı ikinin kuvveti olmalı');
    const R = Float64Array.from(re); const I = Float64Array.from(im || new Float64Array(n));
    for (let i = 1, j = 0; i < n; i++) {                 // bit ters çevirme
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [R[i], R[j]] = [R[j], R[i]]; [I[i], I[j]] = [I[j], I[i]]; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = ((inverse ? 2 : -2) * Math.PI) / len;
      const wr = Math.cos(ang); const wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1; let ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const ur = R[i + k]; const ui = I[i + k];
          const vr = R[i + k + len / 2] * cr - I[i + k + len / 2] * ci;
          const vi = R[i + k + len / 2] * ci + I[i + k + len / 2] * cr;
          R[i + k] = ur + vr; I[i + k] = ui + vi;
          R[i + k + len / 2] = ur - vr; I[i + k + len / 2] = ui - vi;
          const nr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
    if (inverse) for (let i = 0; i < n; i++) { R[i] /= n; I[i] /= n; }
    return { re: R, im: I };
  }

  /** Sıfır frekansı ortaya alır. */
  function shift(re, im) {
    const n = re.length; const h = n >> 1;
    const R = new Float64Array(n); const I = new Float64Array(n);
    for (let i = 0; i < n; i++) { R[i] = re[(i + h) % n]; I[i] = im[(i + h) % n]; }
    return { re: R, im: I };
  }

  /** Faz düzeltmesi: ph0 (derece) ve ph1 (derece, uçtan uca eğim). */
  function phase(re, im, ph0 = 0, ph1 = 0, pivot = 0.5) {
    const n = re.length;
    const R = new Float64Array(n); const I = new Float64Array(n);
    const a0 = (ph0 * Math.PI) / 180; const a1 = (ph1 * Math.PI) / 180;
    for (let i = 0; i < n; i++) {
      const f = a0 + a1 * (i / (n - 1) - pivot);
      const c = Math.cos(f); const s = Math.sin(f);
      R[i] = re[i] * c - im[i] * s;
      I[i] = re[i] * s + im[i] * c;
    }
    return { re: R, im: I };
  }

  /** Kendiliğinden faz: en küçük entropi (türevin düzgünlüğü) + pozitif alan cezası. */
  function autoPhase(re, im, o = {}) {
    const cost = (p0, p1) => {
      const { re: R } = phase(re, im, p0, p1);
      let sum = 0; let neg = 0; let tot = 0;
      for (let i = 1; i < R.length; i++) {
        const d = Math.abs(R[i] - R[i - 1]);
        sum += d;
        tot += Math.abs(R[i]);
        if (R[i] < 0) neg += -R[i];
      }
      if (!tot) return Infinity;
      const h = sum / tot;                           // türev entropisi vekili
      return h + 6 * (neg / tot);                    // negatif alan cezası
    };
    let best = { p0: 0, p1: 0, c: cost(0, 0) };
    const span = Number(o.p1Max ?? 90);
    for (let p0 = -180; p0 < 180; p0 += 10) {
      for (let p1 = -span; p1 <= span; p1 += 15) {
        const c = cost(p0, p1);
        if (c < best.c) best = { p0, p1, c };
      }
    }
    for (const step of [4, 1, 0.25]) {               // yerel iyileştirme
      let improved = true;
      while (improved) {
        improved = false;
        for (const [d0, d1] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
          const c = cost(best.p0 + d0, best.p1 + d1);
          if (c < best.c - 1e-12) { best = { p0: best.p0 + d0, p1: best.p1 + d1, c }; improved = true; }
        }
      }
    }
    return { ph0: best.p0, ph1: best.p1, cost: best.c };
  }

  /**
   * Temel çizgi: dengesiz en küçük kareler (asimetrik ağırlık). Tepe olan yerler az ağırlık alır.
   * lambda büyüdükçe daha düz, p küçüldükçe tepelere daha az uyar.
   */
  function baseline(y, o = {}) {
    const n = y.length;
    const lam = Number(o.lambda ?? 1e5);
    const p = Math.min(0.5, Math.max(1e-4, Number(o.p ?? 0.01)));
    const iter = Math.max(1, Math.round(o.iterations ?? 10));
    const w = new Float64Array(n).fill(1);
    let z = Float64Array.from(y);
    for (let it = 0; it < iter; it++) {
      z = solvePenalized(y, w, lam);
      for (let i = 0; i < n; i++) w[i] = y[i] > z[i] ? p : 1 - p;
    }
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = y[i] - z[i];
    return { base: z, y: out };
  }

  /** (W + λ DᵀD) z = W y — beşli bant çözümü (D: ikinci fark). */
  function solvePenalized(y, w, lam) {
    const n = y.length;
    const d0 = new Float64Array(n); const d1 = new Float64Array(n); const d2 = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let a = 0; let b = 0; let c = 0;
      // ikinci fark matrisinin bantları
      if (i === 0 || i === n - 1) a = 1;
      else if (i === 1 || i === n - 2) a = 5;
      else a = 6;
      if (i < n - 1) b = (i === 0 || i === n - 2) ? -2 : -4;
      if (i < n - 2) c = 1;
      d0[i] = w[i] + lam * a; d1[i] = lam * b; d2[i] = lam * c;
    }
    // Cholesky (bant genişliği 2)
    const l0 = new Float64Array(n); const l1 = new Float64Array(n); const l2 = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = d0[i];
      if (i >= 1) s -= l1[i - 1] * l1[i - 1];
      if (i >= 2) s -= l2[i - 2] * l2[i - 2];
      l0[i] = Math.sqrt(Math.max(s, 1e-12));
      if (i + 1 < n) {
        let t = d1[i];
        if (i >= 1) t -= l1[i - 1] * l2[i - 1];
        l1[i] = t / l0[i];
      }
      if (i + 2 < n) l2[i] = d2[i] / l0[i];
    }
    const b = new Float64Array(n);
    for (let i = 0; i < n; i++) b[i] = w[i] * y[i];
    const t = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = b[i];
      if (i >= 1) s -= l1[i - 1] * t[i - 1];
      if (i >= 2) s -= l2[i - 2] * t[i - 2];
      t[i] = s / l0[i];
    }
    const z = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = t[i];
      if (i + 1 < n) s -= l1[i] * z[i + 1];
      if (i + 2 < n) s -= l2[i] * z[i + 2];
      z[i] = s / l0[i];
    }
    return z;
  }

  /** FID'den spektrum: pencere → sıfır doldurma → Fourier → faz → temel çizgi → ppm ekseni. */
  function process(fid, o = {}) {
    if (!fid || !fid.re || fid.re.length < 4) throw new Error('FID verisi yok');
    const dwell = Number(fid.dwell) || 1 / 10000;
    const sf = Number(fid.sf) || 400;
    const w = apodize(fid.re, fid.im, { ...o, dwell });
    const z = zeroFill(w.re, w.im, o.zf ?? 1);
    const t = fft(z.re, z.im);
    const f = shift(t.re, t.im);
    const n = z.n;
    const sw = 1 / dwell;                                   // Hz
    // Fourier çıktısı artan frekanstadır; NMR ekseni azalan çizilir, bu yüzden ters çevrilir.
    let re = new Float64Array(n); let im = new Float64Array(n);
    const hz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const k = n - 1 - i;
      re[i] = f.re[k]; im[i] = f.im[k];
      hz[i] = ((k - n / 2) * sw) / n;                      // azalan: +sw/2 → −sw/2
    }
    let ph = { ph0: Number(o.ph0 || 0), ph1: Number(o.ph1 || 0) };
    if (o.auto !== false && o.ph0 == null && o.ph1 == null) ph = autoPhase(re, im);
    const p = phase(re, im, ph.ph0, ph.ph1);
    re = p.re; im = p.im;
    let base = null;
    if (o.baseline !== false) {
      const b = baseline(re, o.baselineOpts || {});
      base = b.base; re = b.y;
    }
    const ref = Number(o.ref ?? 0);                         // ppm kayması (referans)
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = hz[i] / sf + ref + (Number(fid.offset) || 0);
    return { x, re, im, hz, base, n, meta: { sf, sw, dwell, nucleus: fid.nucleus, title: fid.title, ph0: ph.ph0, ph1: ph.ph1, ref } };
  }

  /** Ekseni kaydırır: at (ppm) noktasındaki tepe to (ppm) olsun. */
  function reference(x, at, to = 0) {
    const d = to - at;
    const out = new Float64Array(x.length);
    for (let i = 0; i < x.length; i++) out[i] = x[i] + d;
    return out;
  }

  /** Gürültü: en sessiz dilimin standart sapması. */
  function noise(y, parts = 16) {
    const n = y.length;
    const m = Math.max(8, Math.floor(n / parts));
    let best = Infinity;
    for (let s = 0; s + m <= n; s += m) {
      let mean = 0;
      for (let i = s; i < s + m; i++) mean += y[i] / m;
      let v = 0;
      for (let i = s; i < s + m; i++) v += (y[i] - mean) ** 2 / m;
      best = Math.min(best, Math.sqrt(v));
    }
    return Number.isFinite(best) ? best : 0;
  }

  /** Tepe seçimi: gürültünün katı eşiğin üstündeki yerel en büyükler, parabolik ince ayarla. */
  function pick(x, y, o = {}) {
    const nz = noise(y);
    const snr = Number(o.snr ?? 5);
    let mx = 0;
    for (const v of y) mx = Math.max(mx, v);
    const thr = Math.max(nz * snr, mx * Number(o.minRel ?? 0.005));
    const out = [];
    for (let i = 1; i < y.length - 1; i++) {
      if (!(y[i] > y[i - 1] && y[i] >= y[i + 1] && y[i] >= thr)) continue;
      const d = y[i - 1] - 2 * y[i] + y[i + 1];
      const off = d ? (0.5 * (y[i - 1] - y[i + 1])) / d : 0;    // parabolik tepe
      const px = x[i] + (off * (x[i + 1] - x[i - 1])) / 2;
      const py = d ? y[i] - (d / 8) * (off * 2) ** 2 : y[i];       // parabolün tepesi
      out.push({ x: px, y: py, i, snr: nz ? y[i] / nz : Infinity });
    }
    out.sort((a, b) => b.y - a.y);
    const max = Math.max(1, Math.round(o.max ?? 200));
    return out.slice(0, max).sort((a, b) => b.x - a.x);
  }

  /** Bölge integralleri: [{from, to}] ppm; normalize: toplam ya da bir bölgenin değeri. */
  function integrate(x, y, regions, o = {}) {
    const list = (regions || []).map((r) => {
      const lo = Math.min(r.from, r.to); const hi = Math.max(r.from, r.to);
      let sum = 0;
      for (let i = 1; i < x.length; i++) {
        const xa = x[i - 1]; const xb = x[i];
        const mid = (xa + xb) / 2;
        if (mid < lo || mid > hi) continue;
        sum += ((y[i - 1] + y[i]) / 2) * Math.abs(xa - xb);
      }
      return { from: hi, to: lo, area: sum, label: r.label || '' };
    });
    const tot = list.reduce((a, b) => a + b.area, 0);
    const norm = Number(o.normalize) > 0 ? Number(o.normalize) : 0;
    const base = norm ? (list[o.normIndex || 0] || { area: tot }).area : tot;
    for (const r of list) {
      r.rel = base ? r.area / base : 0;
      r.protons = norm ? r.rel * norm : (tot ? (r.area / tot) * (Number(o.totalProtons) || 0) : 0);
    }
    return { regions: list, total: tot };
  }

  /** Bölgeleri tepe öbeklerinden kendiliğinden çıkarır. */
  function regionsOf(peaks, o = {}) {
    const gap = Number(o.gap ?? 0.12);                 // ppm
    const pad = Number(o.pad ?? 0.08);
    const sorted = [...peaks].sort((a, b) => b.x - a.x);
    const out = [];
    let cur = null;
    for (const p of sorted) {
      if (cur && cur.to - p.x <= gap) { cur.to = p.x; cur.peaks.push(p); continue; }
      cur = { from: p.x, to: p.x, peaks: [p] };
      out.push(cur);
    }
    return out.map((r) => ({ from: r.from + pad, to: r.to - pad, peaks: r.peaks }));
  }

  const MULT = { 1: 's', 2: 'd', 3: 't', 4: 'q', 5: 'quint', 6: 'sext', 7: 'sept' };

  /** Çokluk çözümlemesi: bir öbekteki çizgilerden J (Hz) ve çokluk adı. */
  function multiplets(peaks, o = {}) {
    const sf = Number(o.sf) || 400;
    const tol = Number(o.tol ?? 0.6);                   // Hz
    const groups = regionsOf(peaks, o);
    return groups.map((g) => {
      const lines = [...g.peaks].sort((a, b) => b.x - a.x);
      const hz = lines.map((p) => p.x * sf);
      const area = lines.reduce((a, b) => a + b.y, 0);
      const center = hz.reduce((a, b, i) => a + b * lines[i].y, 0) / (area || 1) / sf;
      const gaps = [];
      for (let i = 1; i < hz.length; i++) gaps.push(hz[i - 1] - hz[i]);
      const js = [];
      for (const d of gaps) {
        const near = js.find((j) => Math.abs(j.v - d) <= tol);
        if (near) { near.v = (near.v * near.n + d) / (near.n + 1); near.n++; } else js.push({ v: d, n: 1 });
      }
      js.sort((a, b) => b.v - a.v);
      let name = MULT[lines.length] || 'm';
      if (lines.length === 4 && js.length >= 2 && Math.abs(js[0].v - js[1].v) > tol) name = 'dd';
      if (lines.length === 6 && js.length >= 2) name = 'dt';
      if (lines.length > 7) name = 'm';
      return {
        center,
        from: g.from,
        to: g.to,
        lines: lines.length,
        multiplicity: name,
        j: js.map((x) => Math.round(x.v * 10) / 10),
        area,
      };
    });
  }

  /** Tepe listesini "δ (çokluk, J = … Hz)" biçiminde yazar. */
  function reportLine(m, o = {}) {
    const d = (v) => v.toFixed(Number(o.digits ?? 2));
    const js = m.j && m.j.length && m.multiplicity !== 's' && m.multiplicity !== 'm'
      ? `, J = ${m.j.slice(0, 3).map((v) => v.toFixed(1)).join(', ')} Hz` : '';
    const h = o.protons ? `, ${o.protons}H` : '';
    return `${d(m.center)} (${m.multiplicity}${js}${h})`;
  }

  const api = { MAX_POINTS, headers, decodeBlock, parseFid, apodize, zeroFill, fft, shift, phase, autoPhase, baseline, solvePenalized, process, reference, noise, pick, integrate, regionsOf, multiplets, reportLine, MULT };
  M3D.NmrRaw = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
