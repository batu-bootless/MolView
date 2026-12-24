/*
 * Spektrum yardımcıları: çizgi genişletme, birim dönüşümü, IR/Raman şiddetleri, deneysel spektrum içe
 * aktarma (JCAMP-DX ve CSV) ve dışa aktarma.
 *
 *   broaden(sticks, {shape, fwhm, xmin, xmax, points, normalize}) → {x, y}
 *     sticks: [{x, y}] — örn. frekans (cm⁻¹) ve IR yoğunluğu (km/mol). Gauss ve Lorentz profilleri
 *     birim alanlıdır: eğrinin alanı = Σ yᵢ (normalize:'none').
 *   vcdEpsilon(ν̃, R) → Δε ölçeği (R: 10⁻⁴⁴ esu²·cm²); overlap(a, b) → işaretli eğrilerin benzerliği (−1…1)
 *   irEpsilon(km/mol) → ε (L mol⁻¹ cm⁻¹) ölçeği; ramanCrossSection(ν̃, S, {laserNm, T}) → dσ/dΩ (cm²/sr)
 *   parseJCAMP(metin) / parseCSV(metin) → {x, y, xUnit, yUnit, title, kind}
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const PLANCK = 6.62607015e-34;
  const LIGHT = 299792458.0;
  const BOLTZMANN = 1.380649e-23;
  const AMU = 1.66053906660e-27;
  const HC_EV_NM = 1239.8419843320026;
  const GAUSS_C = 2 * Math.sqrt(2 * Math.LN2); // FWHM = GAUSS_C · σ

  // ---- Profiller (birim alanlı) ----
  function gauss(dx, fwhm) {
    const s = fwhm / GAUSS_C;
    return Math.exp(-(dx * dx) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
  }
  function lorentz(dx, fwhm) {
    const g = fwhm / 2;
    return g / (Math.PI * (dx * dx + g * g));
  }
  /** Sözde-Voigt: η·Lorentz + (1−η)·Gauss (aynı FWHM). */
  function pseudoVoigt(dx, fwhm, eta = 0.5) {
    return eta * lorentz(dx, fwhm) + (1 - eta) * gauss(dx, fwhm);
  }
  const PROFILES = { gauss, lorentz, voigt: pseudoVoigt };

  function profile(shape) {
    const f = PROFILES[shape || 'gauss'];
    if (!f) throw new Error(`Bilinmeyen çizgi biçimi: ${shape}`);
    return f;
  }

  /** Eşit aralıklı ızgara. */
  function grid(xmin, xmax, points) {
    const n = Math.max(2, Math.floor(points));
    const x = new Float64Array(n);
    const step = (xmax - xmin) / (n - 1);
    for (let i = 0; i < n; i++) x[i] = xmin + i * step;
    return x;
  }

  /**
   * Çubuk spektrumu genişletme.
   * opts: shape ('gauss'|'lorentz'|'voigt'), fwhm (x biriminde), eta (voigt), xmin/xmax (yoksa çubuklardan
   * ±4·FWHM), points (varsayılan 2000) ya da step, normalize ('none'|'max'), scale (y çarpanı)
   */
  function broaden(sticks, opts = {}) {
    const fwhm = Number(opts.fwhm) > 0 ? Number(opts.fwhm) : 10;
    const f = profile(opts.shape);
    const eta = opts.eta == null ? 0.5 : Number(opts.eta);
    const xs = sticks.map((s) => Number(s.x)).filter(Number.isFinite);
    let xmin = opts.xmin != null ? Number(opts.xmin) : (xs.length ? Math.min(...xs) - 4 * fwhm : 0);
    let xmax = opts.xmax != null ? Number(opts.xmax) : (xs.length ? Math.max(...xs) + 4 * fwhm : 1);
    if (xmax < xmin) [xmin, xmax] = [xmax, xmin];
    const points = opts.step > 0 ? Math.round((xmax - xmin) / opts.step) + 1 : (opts.points || 2000);
    const x = grid(xmin, xmax, Math.min(1000000, points));
    const y = new Float64Array(x.length);
    const scale = opts.scale == null ? 1 : Number(opts.scale);
    // Gauss kuyrukları 8σ ötesinde ihmal edilir; Lorentz için bütün ızgara
    const cut = (opts.shape || 'gauss') === 'gauss' ? 8 * fwhm / GAUSS_C : Infinity;
    const dx0 = x.length > 1 ? x[1] - x[0] : 1;
    for (const s of sticks) {
      const sx = Number(s.x);
      const sy = Number(s.y) * scale;
      if (!Number.isFinite(sx) || !Number.isFinite(sy) || sy === 0) continue;
      let i0 = 0;
      let i1 = x.length - 1;
      if (Number.isFinite(cut)) {
        i0 = Math.max(0, Math.floor((sx - cut - xmin) / dx0));
        i1 = Math.min(x.length - 1, Math.ceil((sx + cut - xmin) / dx0));
      }
      for (let i = i0; i <= i1; i++) y[i] += sy * f(x[i] - sx, fwhm, eta);
    }
    if (opts.normalize === 'max') {
      let mx = 0;
      for (const v of y) mx = Math.max(mx, Math.abs(v));
      if (mx > 0) for (let i = 0; i < y.length; i++) y[i] /= mx;
    }
    return { x, y };
  }

  /** Eğri altındaki alan (yamuk kuralı). */
  function area(x, y) {
    let s = 0;
    for (let i = 1; i < x.length; i++) s += 0.5 * (y[i] + y[i - 1]) * (x[i] - x[i - 1]);
    return s;
  }

  /** x'te en çok katkı veren çubuk (tıklanan tepe → mod). */
  function nearestStick(sticks, xv, opts = {}) {
    const fwhm = Number(opts.fwhm) > 0 ? Number(opts.fwhm) : 10;
    const f = profile(opts.shape);
    let best = -1;
    let bv = 0;
    sticks.forEach((s, i) => {
      const v = Math.abs(Number(s.y)) * f(xv - Number(s.x), fwhm, opts.eta == null ? 0.5 : opts.eta);
      if (v > bv) {
        bv = v;
        best = i;
      }
    });
    // Hiçbir çubuk anlamlı katkı vermiyorsa en yakın konumdaki
    if (best < 0 && sticks.length) {
      let d = Infinity;
      sticks.forEach((s, i) => {
        const di = Math.abs(Number(s.x) - xv);
        if (di < d) {
          d = di;
          best = i;
        }
      });
    }
    return best;
  }

  /** Yerel tepe noktaları (yükseklik sırasıyla). minRel: en yüksek tepeye göre alt sınır. */
  function peaks(x, y, { minRel = 0.02, max = 50 } = {}) {
    let mx = 0;
    for (const v of y) mx = Math.max(mx, v);
    const out = [];
    for (let i = 1; i < y.length - 1; i++) {
      if (y[i] > y[i - 1] && y[i] >= y[i + 1] && y[i] >= minRel * mx) out.push({ x: x[i], y: y[i], i });
    }
    out.sort((a, b) => b.y - a.y);
    return out.slice(0, max);
  }

  // ---- Şiddetler ----
  /** IR: km/mol yoğunluğu → ∫ε dν̃ (L mol⁻¹ cm⁻²) çarpanı: A(km/mol) · 100 / ln 10. */
  const IR_EPS_PER_KMMOL = 100 / Math.LN10;
  function irEpsilon(kmmol) {
    return kmmol * IR_EPS_PER_KMMOL;
  }

  /** VCD: dönme şiddeti R (10⁻⁴⁴ esu²·cm²) → ∫Δε dν̃ (L mol⁻¹ cm⁻²): 4 ν̃ R / 9,184·10⁻³⁹. */
  function vcdEpsilon(nu, r) {
    return (4e-44 / 9.184e-39) * nu * r;
  }
  /** İki eğrinin benzerliği: ∫fg / √(∫f² ∫g²), ortak aralıkta (g, f'nin ızgarasına doğrusal aradeğerlenir). */
  function overlap(f, g) {
    const n = g.x.length;
    if (n < 2) return null;
    const idx = Array.from(g.x, (_, i) => i).sort((a, b) => g.x[a] - g.x[b]);
    let ff = 0;
    let gg = 0;
    let fg = 0;
    let j = 0;
    for (let i = 0; i < f.x.length; i++) {
      const x = f.x[i];
      if (x < g.x[idx[0]] || x > g.x[idx[n - 1]]) continue;
      while (j < n - 2 && g.x[idx[j + 1]] < x) j++;
      const [a, b] = [idx[j], idx[j + 1]];
      const w = g.x[b] > g.x[a] ? (x - g.x[a]) / (g.x[b] - g.x[a]) : 0;
      const v = g.y[a] + w * (g.y[b] - g.y[a]);
      ff += f.y[i] * f.y[i];
      gg += v * v;
      fg += f.y[i] * v;
    }
    return ff > 0 && gg > 0 ? fg / Math.sqrt(ff * gg) : null;
  }

  /**
   * Raman diferansiyel saçılma kesiti (cm²/sr), Polavarapu, J. Phys. Chem. 94, 8106 (1990):
   *   dσ/dΩ = (2π)⁴/45 · (ν̃₀ − ν̃ᵢ)⁴ · h / (8π² c ν̃ᵢ) · Sᵢ / (1 − exp(−h c ν̃ᵢ / kT))
   * nu: cm⁻¹, act: Å⁴/amu, laserNm: uyarıcı dalga boyu (nm), T: K.
   */
  function ramanCrossSection(nu, act, { laserNm = 532, T = 298.15 } = {}) {
    const n = Number(nu);
    const s = Number(act);
    if (!(n > 0) || !Number.isFinite(s)) return 0;
    const nu0 = 1e7 / Number(laserNm); // cm⁻¹
    const d = (nu0 - n) * 100; // m⁻¹
    if (!(d > 0)) return 0;
    const nuM = n * 100;
    const bose = 1 - Math.exp(-(PLANCK * LIGHT * nuM) / (BOLTZMANN * Number(T)));
    const sSI = s * 1e-40 / AMU; // m⁴/kg
    const sigma = (2 * Math.PI) ** 4 / 45 * d ** 4 * PLANCK / (8 * Math.PI * Math.PI * LIGHT * nuM) * sSI / bose; // m²/sr
    return sigma * 1e4; // cm²/sr
  }

  // ---- Birimler ----
  const X_UNITS = {
    'cm-1': { label: 'cm⁻¹' },
    nm: { label: 'nm' },
    um: { label: 'µm' },
    eV: { label: 'eV' },
  };
  /** Birimi yazılmamış elektronik spektrum ekseni: değer aralığından eV, nm ya da cm⁻¹. */
  function guessUnit(x) {
    let top = 0;
    for (const v of x) if (Number.isFinite(v)) top = Math.max(top, v);
    return top < 30 ? 'eV' : top < 2500 ? 'nm' : 'cm-1';
  }
  /** Dalga sayısı / dalga boyu / enerji dönüşümü. */
  function convertX(v, from, to) {
    if (from === to) return v;
    let cm;
    if (from === 'cm-1') cm = v;
    else if (from === 'nm') cm = 1e7 / v;
    else if (from === 'um') cm = 1e4 / v;
    else if (from === 'eV') cm = (v / HC_EV_NM) * 1e7;
    else throw new Error(`Bilinmeyen birim: ${from}`);
    if (to === 'cm-1') return cm;
    if (to === 'nm') return 1e7 / cm;
    if (to === 'um') return 1e4 / cm;
    if (to === 'eV') return (cm / 1e7) * HC_EV_NM;
    throw new Error(`Bilinmeyen birim: ${to}`);
  }

  // ---- JCAMP-DX ----
  const SQZ = { '@': 0, A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 9, a: -1, b: -2, c: -3, d: -4, e: -5, f: -6, g: -7, h: -8, i: -9 };
  const DIF = { '%': 0, J: 1, K: 2, L: 3, M: 4, N: 5, O: 6, P: 7, Q: 8, R: 9, j: -1, k: -2, l: -3, m: -4, n: -5, o: -6, p: -7, q: -8, r: -9 };
  const DUP = { S: 1, T: 2, U: 3, V: 4, W: 5, X: 6, Y: 7, Z: 8, s: 9 };

  /**
   * Bir veri satırını çözer: AFFN (boşluk/virgül ayrılı, işaretli), PAC, SQZ, DIF ve DUP sıkıştırmaları.
   * Dönüş: {values: [x, y1, y2, …], lastDif: son değer DIF biçimindeyse true}
   */
  function decodeLine(line) {
    const vals = [];
    let lastWasDif = false;
    let prevDif = null; // son DIF farkı (DUP için)
    let i = 0;
    const L = line.length;
    const readDigits = () => {
      let s = '';
      while (i < L && /[0-9.]/.test(line[i])) s += line[i++];
      // AFFN üs gösterimi (E+05) nadiren veri satırında bulunur
      if (i < L && (line[i] === 'E' || line[i] === 'e') && /[+-]?\d/.test(line.slice(i + 1, i + 3))) {
        s += line[i++];
        if (line[i] === '+' || line[i] === '-') s += line[i++];
        while (i < L && /[0-9]/.test(line[i])) s += line[i++];
      }
      return s;
    };
    while (i < L) {
      const ch = line[i];
      if (ch === ' ' || ch === '\t' || ch === ',' || ch === ';') {
        i++;
        continue;
      }
      if (ch === '$' && line[i + 1] === '$') break; // yorum
      if (/[0-9.]/.test(ch) || ch === '+' || ch === '-') {
        let sign = 1;
        if (ch === '+' || ch === '-') {
          sign = ch === '-' ? -1 : 1;
          i++;
        }
        const d = readDigits();
        if (d === '' || d === '.') throw new Error(`JCAMP: çözülemeyen veri "${line}"`);
        vals.push(sign * parseFloat(d));
        lastWasDif = false;
        prevDif = null;
      } else if (ch in SQZ) {
        i++;
        const d = readDigits();
        const v = SQZ[ch];
        const num = parseFloat(String(Math.abs(v)) + d);
        vals.push(v < 0 ? -num : num);
        lastWasDif = false;
        prevDif = null;
      } else if (ch in DIF) {
        i++;
        const d = readDigits();
        const v = DIF[ch];
        const diff = (v < 0 ? -1 : 1) * parseFloat(String(Math.abs(v)) + d);
        if (!vals.length) throw new Error('JCAMP: DIF değeri öncesiz');
        vals.push(vals[vals.length - 1] + diff);
        lastWasDif = true;
        prevDif = diff;
      } else if (ch in DUP) {
        i++;
        const d = readDigits();
        const count = parseInt(String(DUP[ch]) + d, 10);
        if (!vals.length) throw new Error('JCAMP: DUP değeri öncesiz');
        for (let k = 1; k < count; k++) {
          vals.push(prevDif != null ? vals[vals.length - 1] + prevDif : vals[vals.length - 1]);
        }
      } else if (ch === '?') {
        vals.push(NaN); // eksik nokta
        i++;
        lastWasDif = false;
        prevDif = null;
      } else {
        throw new Error(`JCAMP: tanınmayan karakter "${ch}"`);
      }
    }
    return { values: vals, lastDif: lastWasDif };
  }

  function normUnit(u) {
    const s = String(u || '').trim().toUpperCase().replace(/\s+/g, '');
    if (/^(1\/CM|CM-1|CM\^-1|WAVENUMBERS?)/.test(s)) return 'cm-1';
    if (/^(MICROMETERS?|MICRONS?|UM|µM)/.test(s)) return 'um';
    if (/^(NANOMETERS?|NM)/.test(s)) return 'nm';
    if (/^EV/.test(s)) return 'eV';
    return s.toLowerCase();
  }

  /**
   * JCAMP-DX 4.24/5.01 okuma: ##XYDATA=(X++(Y..Y)) (AFFN/ASDF), ##XYPOINTS ve ##PEAK TABLE=(XY..XY).
   * Çoklu blok (LINK) dosyalarında veri içeren ilk blok alınır. x her zaman cm⁻¹'e (ya da nm'ye)
   * çevrilir; geçirgenlik soğurmaya çevrilebilir (toAbsorbance).
   */
  function parseJCAMP(text, { toAbsorbance = true } = {}) {
    const lines = String(text).split(/\r?\n/);
    const meta = {};
    let mode = null; // okunan veri bloğu: 'xyy' | 'xy'
    let dataMode = null; // verinin geldiği biçim
    const xs = []; // (X++(Y..Y)) için: [y sırası, X] çapaları; (XY..XY) için x değerleri
    const ys = [];
    let prevLastDif = false;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li].replace(/\$\$.*$/, '').trimEnd();
      if (!line.trim()) continue;
      const m = /^##([^=]+)=(.*)$/.exec(line.trim());
      if (m) {
        const key = m[1].trim().toUpperCase().replace(/[\s_-]/g, '');
        const val = m[2].trim();
        if (mode && ys.length) {
          // Veri bloğu bitti: ilk veri bloğu yeterli (çoklu blok dosyaları)
          if (key === 'END') break;
          mode = null;
        }
        if (key === 'XYDATA' && !ys.length) mode = dataMode = /\(X\+\+\(Y\.\.Y\)\)/i.test(val.replace(/\s/g, '')) ? 'xyy' : 'xy';
        else if ((key === 'XYPOINTS' || key === 'PEAKTABLE') && !ys.length) mode = dataMode = 'xy';
        else if (key !== 'END' && !(key in meta)) meta[key] = val;
        continue;
      }
      if (!mode) continue;
      if (mode === 'xy') {
        const nums = line.trim().split(/[\s,;]+/).filter(Boolean).map(Number);
        for (let k = 0; k + 1 < nums.length; k += 2) {
          xs.push(nums[k]);
          ys.push(nums[k + 1]);
        }
        continue;
      }
      const { values, lastDif } = decodeLine(line);
      if (values.length < 2) continue;
      let yv = values.slice(1);
      let at = ys.length; // bu satırın X'i hangi y'ye ait
      // DIF biçiminde biten satırdan sonra gelen satırın ilk y değeri önceki son noktanın denetimidir
      if (prevLastDif && ys.length) {
        if (Math.abs(yv[0] - ys[ys.length - 1]) > 1e-6 * Math.max(1, Math.abs(yv[0]))) {
          throw new Error(`JCAMP: y denetim değeri uyuşmuyor (satır ${li + 1})`);
        }
        yv = yv.slice(1);
        at -= 1;
      }
      prevLastDif = lastDif;
      xs.push([at, values[0]]);
      ys.push(...yv);
    }
    if (!ys.length) throw new Error('JCAMP: veri bulunamadı');
    const num = (k, d) => (meta[k] != null && meta[k] !== '' && Number.isFinite(Number(meta[k])) ? Number(meta[k]) : d);
    const xf = num('XFACTOR', 1);
    const yf = num('YFACTOR', 1);
    let x;
    if (dataMode === 'xyy') {
      const n = ys.length;
      const first = num('FIRSTX', NaN);
      const last = num('LASTX', NaN);
      let x0;
      let x1;
      if (Number.isFinite(first) && Number.isFinite(last)) {
        x0 = [0, first];
        x1 = [n - 1, last];
      } else {
        x0 = [xs[0][0], xs[0][1] * xf];
        x1 = [xs[xs.length - 1][0], xs[xs.length - 1][1] * xf];
        if (x1[0] === x0[0]) {
          const dx = num('DELTAX', 1);
          x1 = [x0[0] + 1, x0[1] + dx];
        }
      }
      const d = (x1[1] - x0[1]) / ((x1[0] - x0[0]) || 1);
      x = Array.from({ length: n }, (_, i) => x0[1] + (i - x0[0]) * d);
    } else {
      x = xs.map((v) => v * xf);
    }
    let y = ys.map((v) => v * yf);
    let xUnit = normUnit(meta.XUNITS);
    if (xUnit === 'um') {
      x = x.map((v) => 1e4 / v);
      xUnit = 'cm-1';
    }
    let yUnit = String(meta.YUNITS || '').trim().toUpperCase();
    let kind = /TRANSMIT/.test(yUnit) ? 'transmittance' : /ABSORB/.test(yUnit) ? 'absorbance' : /RAMAN|COUNTS|INTENSITY|ARBITRARY/.test(yUnit) ? 'intensity' : 'unknown';
    if (kind === 'transmittance' && toAbsorbance) {
      let mx = 0;
      for (const v of y) if (Number.isFinite(v)) mx = Math.max(mx, v);
      const pct = mx > 1.5;
      y = y.map((v) => {
        const t = pct ? v / 100 : v;
        return t > 0 ? -Math.log10(t) : NaN;
      });
      kind = 'absorbance';
      yUnit = 'ABSORBANCE';
    }
    const order = x.map((_, i) => i).sort((p, q) => x[p] - x[q]);
    const npts = num('NPOINTS', NaN);
    return {
      title: meta.TITLE || '',
      x: order.map((i) => x[i]),
      y: order.map((i) => y[i]),
      xUnit,
      yUnit,
      kind,
      dataType: meta.DATATYPE || '',
      npointsDeclared: Number.isFinite(npts) ? npts : null,
      meta,
    };
  }

  /** İki sütunlu CSV/TSV/boşluklu metin (başlık satırları atlanır; ondalık virgül desteklenir). */
  function parseCSV(text) {
    const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    if (!lines.length) throw new Error('CSV: veri yok');
    const split = (l, d) => (d === 'ws' ? l.split(/\s+/) : l.split(d)).map((p) => p.trim().replace(/^"|"$/g, ''));
    const toNum = (s, dc) => {
      if (s === '' || s == null) return NaN;
      return Number(dc && s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
    };
    // Ayırıcı ve ondalık işareti: ilk 50 satırda en çok sayısal çift veren seçim
    const sample = lines.slice(0, 50);
    let best = { d: ',', dc: false, n: -1 };
    for (const d of ['\t', ';', ',', 'ws']) {
      for (const dc of d === ',' ? [false] : [false, true]) {
        let n = 0;
        for (const l of sample) {
          const p = split(l, d);
          if (p.length >= 2 && Number.isFinite(toNum(p[0], dc)) && Number.isFinite(toNum(p[1], dc))) n++;
        }
        if (n > best.n) best = { d, dc, n };
      }
    }
    const x = [];
    const y = [];
    let head = null;
    for (const l of lines) {
      const parts = split(l, best.d);
      if (parts.length < 2) continue;
      const a = toNum(parts[0], best.dc);
      const b = toNum(parts[1], best.dc);
      if (!Number.isFinite(a) || !Number.isFinite(b)) {
        if (!x.length && !head) head = parts;
        continue;
      }
      x.push(a);
      y.push(b);
    }
    if (x.length < 2) throw new Error('CSV: en az iki sayısal satır gerekli');
    const hx = head ? head[0] : '';
    let xUnit = /cm|wavenum|dalga say/i.test(hx) ? 'cm-1' : /\bnm\b|nanomet/i.test(hx) ? 'nm' : /\bev\b/i.test(hx) ? 'eV' : /µm|\bum\b|micro|mikro/i.test(hx) ? 'um' : '';
    const xGuessed = !xUnit; // başlık birimi söylemiyor: dalga sayısı varsayılır
    if (xGuessed) xUnit = 'cm-1';
    let xv = x;
    if (xUnit === 'um') {
      xv = x.map((v) => 1e4 / v);
      xUnit = 'cm-1';
    }
    const order = xv.map((_, i) => i).sort((p, q) => xv[p] - xv[q]);
    return { title: '', x: order.map((i) => xv[i]), y: order.map((i) => y[i]), xUnit, yUnit: head ? head[1] : '', kind: 'unknown', xGuessed };
  }

  /** Dosya adına ya da içeriğe göre içe aktar. */
  function parseSpectrum(text, name = '') {
    if (/\.(jdx|dx|jcamp)$/i.test(name) || /^\s*##TITLE=/m.test(text)) return parseJCAMP(text);
    return parseCSV(text);
  }

  /** En büyük değeri 1 olacak şekilde ölçekle (karşılaştırma için). */
  function normalizeMax(y) {
    let mx = 0;
    for (const v of y) if (Number.isFinite(v)) mx = Math.max(mx, Math.abs(v));
    return mx > 0 ? Array.from(y, (v) => v / mx) : Array.from(y);
  }

  /** Spektrumu x aralığına kırp (çizim için). */
  function clip(x, y, lo, hi) {
    const xo = [];
    const yo = [];
    for (let i = 0; i < x.length; i++) {
      if (x[i] >= lo && x[i] <= hi) {
        xo.push(x[i]);
        yo.push(y[i]);
      }
    }
    return { x: xo, y: yo };
  }

  /** Seriler → CSV (ondalık nokta). */
  function toCSV(series, xLabel = 'x') {
    const head = [];
    series.forEach((s) => head.push(`"${xLabel}"`, `"${String(s.name || 'y').replace(/"/g, '""')}"`));
    const n = Math.max(0, ...series.map((s) => s.x.length));
    const rows = [head.join(',')];
    for (let i = 0; i < n; i++) {
      const r = [];
      for (const s of series) r.push(i < s.x.length ? String(s.x[i]) : '', i < s.y.length ? String(s.y[i]) : '');
      rows.push(r.join(','));
    }
    return `${rows.join('\n')}\n`;
  }

  M3D.Spectrum = {
    gauss, lorentz, pseudoVoigt, broaden, area, grid, nearestStick, peaks,
    IR_EPS_PER_KMMOL, irEpsilon, vcdEpsilon, overlap, ramanCrossSection, X_UNITS, convertX, guessUnit,
    decodeLine, parseJCAMP, parseCSV, parseSpectrum, normalizeMax, clip, toCSV,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Spectrum;
})(typeof window !== 'undefined' ? window : globalThis);
