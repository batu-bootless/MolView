/*
 * Yayın şekli biçemi: grafikleri basılı ölçüde okunur, renk körlüğüne dayanıklı ve denetlenmiş biçimde hazırlar.
 *
 *   M3D.FigStyle.plan({profile, dpi, base, aspect})   → {mm, dpi, layout:[en,boy], px:[en,boy], fontSize, line, pt(px), mmOf(px)}
 *   M3D.FigStyle.format(plan, {colors, n})            → grafiğe uygulanacak görünüm (plot.setFormat için)
 *   M3D.FigStyle.colors(n, mode)                      → [{color, dash}] (6 renk + çizgi deseniyle çoğaltma)
 *   M3D.FigStyle.check(info, plan)                    → [{id, level:'iyi'|'uyari'|'sorun', text}]
 *   M3D.FigStyle.compose(paneller, {cols, plan, harf}) → {w, h, svg(), canvas(doc, scale)}
 *   Renk araçları: oklab(hex) · cvd(hex, 'protan'|'deutan'|'tritan') · dE(a, b) · contrast(hex, bg)
 *
 * Ölçüler fizikseldir: genişlik mm, yazı ve çizgi punto (1 pt = 1/72 inç). Yerleşim 96 px/inç kurulur
 * (js/plot-props.js'teki görüntü kaydıyla aynı kural), böylece ekrandaki grafik basılınca da aynı görünür.
 *
 * Renk dizisi altı renkle sınırlıdır; yedinci eğri yeni bir renk almaz, aynı renkler çizgi desenleriyle
 * (düz, kesik, noktalı) ikinci bir ayrım kazanır. Diziyi tasarlarken her komşu çift renk körlüğü
 * benzetimiyle ölçüldü (OKLab, ΔE×100): en yakın çift 11,0 (yeşil–kiremit, deutan); bütün renklerin
 * beyaz zemine karşıtlığı 3:1 üstünde. Sıralı skala tek renktendir (açıktan koyuya), ayrışan skala iki
 * renk ve nötr orta tondur: gökkuşağı skalası kullanılmaz.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  /** Sütun genişlikleri (mm): basılı yayınların alışılmış ölçüleri. */
  const PROFILES = {
    tek: { mm: 85, label: 'Tek sütun (85 mm)', base: 8 },
    bucuk: { mm: 114, label: 'Bir buçuk sütun (114 mm)', base: 8 },
    cift: { mm: 174, label: 'Çift sütun (174 mm)', base: 9 },
    sunum: { mm: 254, label: 'Sunum (254 mm)', base: 14 },
    poster: { mm: 400, label: 'Poster (400 mm)', base: 20 },
  };
  const DPIS = [300, 600, 1200];
  /** Altı renk: komşu çiftler renk körlüğünde ayrışır, hepsi beyaz zeminde 3:1 üstü karşıtlıkta. */
  const PALETTE = ['#0072b2', '#d55e00', '#009e73', '#8a6d00', '#b3126c', '#a05ac4'];
  const DASHES = ['solid', 'dash', 'dot', 'dashdot'];
  /** Gri tonlama: tek renkli baskı için açıktan koyuya ayrık tonlar. */
  const GRAYS = ['#111827', '#4b5563', '#6b7280', '#9ca3af', '#374151', '#d1d5db'];
  /** Sıralı skala (tek renk, açıktan koyuya) ve ayrışan skala (iki renk, nötr orta). */
  const SEQ = ['#eaf2f8', '#c6dcee', '#95bfdf', '#5b9ecb', '#2a7fb5', '#0a5c90', '#073b5e'];
  const DIV = ['#08519c', '#4a92c4', '#a8cbe2', '#f0f0f0', '#f0b38a', '#d2691e', '#a63603'];
  const RAINBOW = /^(rainbow|jet|hsv|gokkusagi|gökkuşağı|spectral)$/i;

  const MM_IN = 25.4;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN);

  /* ---- renk araçları ---------------------------------------------------- */

  function rgb(hex) {
    const s = String(hex || '').trim().replace('#', '');
    const t = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
    if (!/^[0-9a-fA-F]{6}$/.test(t)) return null;
    return [parseInt(t.slice(0, 2), 16) / 255, parseInt(t.slice(2, 4), 16) / 255, parseInt(t.slice(4, 6), 16) / 255];
  }
  const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055);
  const hex2 = (v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0');

  /** OKLab (Ottosson): algısal uzaklık için. */
  function oklab(hex) {
    const c = rgb(hex);
    if (!c) return null;
    const [r, g, b] = c.map(toLin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return {
      L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    };
  }
  /** İki rengin algısal uzaklığı (OKLab, 100 ile ölçeklenmiş). */
  function dE(a, b) {
    const x = typeof a === 'string' ? oklab(a) : a;
    const y = typeof b === 'string' ? oklab(b) : b;
    if (!x || !y) return NaN;
    return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b) * 100;
  }
  // Machado, Oliveira, Fernandes (2009) tam şiddet dönüşümleri (doğrusal RGB).
  const CVD = {
    protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
    deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
    tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  };
  /** Rengin renk körlüğündeki karşılığı. */
  function cvd(hex, kind) {
    const c = rgb(hex);
    const m = CVD[kind];
    if (!c || !m) return null;
    const [r, g, b] = c.map(toLin);
    const out = [m[0] * r + m[1] * g + m[2] * b, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b];
    return `#${out.map((v) => hex2(toSrgb(v))).join('')}`;
  }
  const lum = (hex) => { const c = rgb(hex); if (!c) return NaN; const [r, g, b] = c.map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  /** WCAG karşıtlık oranı. */
  function contrast(hex, bg = '#ffffff') {
    const a = lum(hex); const b = lum(bg);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  /** İki renk arasında renk körlüğü dâhil en kötü ayrım. */
  function worstDE(x, y) {
    const vals = [dE(x, y)];
    for (const k of Object.keys(CVD)) vals.push(dE(cvd(x, k), cvd(y, k)));
    return Math.min(...vals.filter(Number.isFinite));
  }
  /** Kırmızı–yeşil karşıtlığı: iki rengin tonu kabaca kırmızı ve yeşilse doğru/yanlış anlamı renge kalır. */
  function redGreen(x, y) {
    const hue = (h) => { const c = oklab(h); return c && Math.hypot(c.a, c.b) > 0.04 ? (Math.atan2(c.b, c.a) * 180) / Math.PI : NaN; };
    const near = (v, t, w) => Number.isFinite(v) && Math.abs(((v - t + 540) % 360) - 180) < w;
    const hx = hue(x); const hy = hue(y);
    return (near(hx, 30, 30) && near(hy, 150, 40)) || (near(hy, 30, 30) && near(hx, 150, 40));
  }

  /* ---- ölçü planı -------------------------------------------------------- */

  /**
   * Fiziksel ölçüden yerleşim: yerleşim 96 px/inç kurulur, yazı ve çizgi puntodan piksele çevrilir.
   * q: {profile|mm, dpi, base (pt), aspect (en/boy), height (mm)}
   */
  function plan(q = {}) {
    const prof = PROFILES[q.profile] || PROFILES.tek;
    const mm = clamp(num(q.mm) || prof.mm, 20, 600);
    const dpi = DPIS.includes(Number(q.dpi)) ? Number(q.dpi) : 600;
    const base = clamp(num(q.base) || prof.base, 5, 32);
    const aspect = clamp(num(q.aspect) || 1.5, 0.4, 4);
    const inch = mm / MM_IN;
    const lw = Math.round(clamp(inch * 96, 260, 960));
    const mmH = num(q.height) > 0 ? clamp(num(q.height), 20, 600) : mm / aspect;
    const lh = Math.round((lw * mmH) / mm);
    const ptPx = (inch * 72) / lw; // 1 piksel kaç punto
    const px = (pt) => Math.round((pt / ptPx) * 10) / 10;
    return {
      profile: PROFILES[q.profile] ? q.profile : 'tek',
      label: prof.label,
      mm, mmH, dpi, base, aspect: mm / mmH,
      layout: [lw, lh],
      px: [Math.round((inch * dpi) / 1) , Math.round((inch * dpi * mmH) / mm)],
      fontSize: clamp(px(base), 7, 28),
      line: Math.max(0.5, px(0.75)),
      axis: Math.max(0.5, px(0.5)),
      pt: (v) => Math.round(v * ptPx * 100) / 100,
      mmOf: (v) => Math.round(((v * ptPx) / 72) * MM_IN * 100) / 100,
    };
  }

  /** n eğri için renk ve çizgi deseni: altıdan sonra desen değişir, yeni renk üretilmez. */
  function colors(n, mode = 'renk') {
    const list = mode === 'gri' ? GRAYS : PALETTE;
    const out = [];
    for (let i = 0; i < Math.max(0, n | 0); i++) {
      out.push({ color: list[i % list.length], dash: DASHES[Math.floor(i / list.length) % DASHES.length] });
    }
    return out;
  }

  /** Plana göre grafik görünümü (js/plot.js format nesnesi). series: eğri anahtarları sırayla. */
  function format(p, q = {}) {
    const f = { fontSize: p.fontSize, grid: q.grid || 'none', bg: '#ffffff', legend: q.legend !== false };
    const keys = q.keys || [];
    if (keys.length) {
      const cs = colors(keys.length, q.mode);
      const ser = {};
      keys.forEach((k, i) => { ser[k] = { color: cs[i].color, width: p.line, dash: cs[i].dash }; });
      f.series = ser;
    }
    return f;
  }

  /* ---- şekil denetimi ---------------------------------------------------- */

  const L = { ok: 'iyi', warn: 'uyari', bad: 'sorun' };
  const one = (v) => (Math.round(v * 10) / 10).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  const hasUnit = (s) => /[([][^)\]]+[)\]]\s*$/.test(String(s || '').trim()) || /\b(yok|birimsiz|oran|sayı)\b/i.test(String(s || ''));

  /**
   * info: {series:[{name, color, dash, hidden}], xLabel, yLabel, legend, fontSize, line, colormap, panels, letters, bg}
   * plan: plan() çıktısı. Ölçüler plana göre puntoya çevrilir.
   */
  function check(info = {}, p = plan()) {
    const out = [];
    const add = (id, level, text) => out.push({ id, level, text });
    const vis = (info.series || []).filter((s) => s && !s.hidden);
    const bg = info.bg || '#ffffff';

    const fpt = p.pt(num(info.fontSize) || p.fontSize);
    if (fpt < 5) add('yazi', L.bad, `En küçük yazı ${one(fpt)} punto: basıldığında okunmaz (en az 5 punto).`);
    else if (fpt < 6) add('yazi', L.warn, `Yazı ${one(fpt)} punto: küçük sayılır (6 punto önerilir).`);
    else add('yazi', L.ok, `Yazı ${one(fpt)} punto, ${one(p.mm)} mm genişlikte okunur.`);

    const lpt = p.pt(num(info.line) || p.line);
    if (lpt < 0.25) add('cizgi', L.warn, `Çizgi ${one(lpt)} punto: baskıda kaybolabilir (en az 0,25 punto).`);
    else add('cizgi', L.ok, `Çizgi kalınlığı ${one(lpt)} punto.`);

    if (vis.length > PALETTE.length) {
      const dashed = new Set(vis.map((s) => s.dash || 'solid')).size > 1;
      add('renk-sayisi', dashed ? L.warn : L.bad, `${vis.length} eğri var; ${PALETTE.length} ayrık renk kullanılıyor.${dashed ? ' Çizgi deseni ikinci ayrımı veriyor.' : ' Çizgi deseni ya da ayrı paneller gerekir.'}`);
    } else if (vis.length) add('renk-sayisi', L.ok, `${vis.length} eğri, ${Math.min(vis.length, PALETTE.length)} ayrık renk.`);

    const cs = vis.map((s) => s.color).filter((c) => rgb(c));
    if (cs.length > 1) {
      const dashOf = (i) => vis[i].dash || 'solid';
      // Komşu eğriler (gösterge sırasında yan yana duranlar) birbirinden kesin ayrılmalı.
      let adj = Infinity; let same = true;
      for (let i = 1; i < cs.length; i++) {
        const d = worstDE(cs[i - 1], cs[i]);
        if (d < adj) { adj = d; same = dashOf(i - 1) === dashOf(i); }
      }
      if (adj < 6 && same) add('renk-korlugu', L.bad, `Yan yana iki eğri renk körlüğünde ΔE ${one(adj)}: ayırt edilmez (8 ve üstü gerekir).`);
      else if (adj < 8 && same) add('renk-korlugu', L.warn, `Yan yana iki eğri renk körlüğünde ΔE ${one(adj)}: sınırda; çizgi deseni ya da doğrudan etiket ekleyin.`);
      else add('renk-korlugu', L.ok, `Renk körlüğünde yan yana en yakın çift ΔE ${one(adj)}.`);
      // Uzaktaki çiftler: okuyucu yalnız renge bakarak eşleştirirse yanılabilir.
      let far = Infinity; let fp = null;
      for (let i = 0; i < cs.length; i++) {
        for (let j = i + 2; j < cs.length; j++) {
          const d = worstDE(cs[i], cs[j]);
          if (d < far) { far = d; fp = [i, j]; }
        }
      }
      if (fp && far < 6 && dashOf(fp[0]) === dashOf(fp[1])) add('renk-uzak', L.warn, `${fp[0] + 1}. ve ${fp[1] + 1}. eğri renk körlüğünde yakın (ΔE ${one(far)}): doğrudan etiket ya da ayrı panel gerekir.`);
      if (cs.some((x, i) => cs.some((y, j) => j > i && redGreen(x, y)))) add('kirmizi-yesil', L.warn, 'Kırmızı ve yeşil birlikte kullanılıyor: karşıt anlamları yalnız renge bırakmayın.');
    }
    const low = cs.filter((c) => contrast(c, bg) < 3);
    if (low.length) add('karsitlik', L.warn, `${low.length} renk zemine karşı 3:1 altında: etiket ya da veri çizelgesi gerekir.`);

    for (const [k, v] of [['x', info.xLabel], ['y', info.yLabel]]) {
      if (!String(v || '').trim()) add(`eksen-${k}`, L.bad, `${k === 'x' ? 'Yatay' : 'Dikey'} eksenin adı yok.`);
      else if (!hasUnit(v)) add(`eksen-${k}`, L.warn, `${k === 'x' ? 'Yatay' : 'Dikey'} eksende birim görünmüyor: "${v}".`);
      else add(`eksen-${k}`, L.ok, `${k === 'x' ? 'Yatay' : 'Dikey'} eksen birimli: "${v}".`);
    }

    const named = vis.filter((s) => s.name).length;
    if (named > 1 && info.legend === false) add('gosterge', L.warn, 'Birden çok eğri var ama gösterge kapalı: eğrileri doğrudan etiketleyin.');
    else if (named > 1) add('gosterge', L.ok, 'Gösterge açık.');

    if (info.colormap && RAINBOW.test(info.colormap)) add('skala', L.bad, 'Gökkuşağı renk skalası büyüklüğü yanlış okutur: tek renk (sıralı) ya da nötr ortalı ayrışan skala kullanın.');
    else if (info.colormap) add('skala', L.ok, 'Renk skalası sıralı/ayrışan.');

    if (num(info.panels) > 1) {
      if (info.letters === false) add('panel', L.warn, 'Çok panelli şekilde panel harfleri yok (a, b, c…).');
      else add('panel', L.ok, `${info.panels} panel, harfli.`);
    }
    return out;
  }
  const worstLevel = (list) => (list.some((q) => q.level === L.bad) ? L.bad : list.some((q) => q.level === L.warn) ? L.warn : L.ok);

  /* ---- çok panelli şekil -------------------------------------------------- */

  const letterOf = (i, kind) => (kind === 'A' ? String.fromCharCode(65 + i) : String.fromCharCode(97 + i));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /**
   * Panelleri ızgaraya dizer. panels: [{svg?, canvas?, plot?, title?}]; her panel plana göre aynı boyda çizilir.
   * q: {cols, plan, harf:'a'|'A'|false, gap (px), pad (px)}
   * → {w, h, cell:[en,boy], svg(), canvas(doc, scale)}
   */
  function compose(panels, q = {}) {
    const list = (panels || []).filter(Boolean);
    const p = q.plan || plan();
    const cols = clamp(Math.round(num(q.cols) || Math.min(2, list.length || 1)), 1, 4);
    const rows = Math.max(1, Math.ceil(list.length / cols));
    const gap = num(q.gap) >= 0 ? num(q.gap) : Math.round(p.fontSize * 0.8);
    const lead = q.harf === false ? 0 : Math.round(p.fontSize * 1.4); // panel harfi için üst boşluk
    const cw = Math.round((p.layout[0] - gap * (cols - 1)) / cols);
    const ch = Math.round(cw / (num(q.aspect) || p.aspect));
    const w = cw * cols + gap * (cols - 1);
    const h = (ch + lead) * rows + gap * (rows - 1);
    const at = (i) => ({ x: (i % cols) * (cw + gap), y: Math.floor(i / cols) * (ch + lead + gap) });
    const kind = q.harf === 'A' ? 'A' : 'a';

    const svg = () => {
      const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="IBM Plex Sans, Segoe UI, sans-serif">`,
        `<rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff"/>`];
      list.forEach((panel, i) => {
        const { x, y } = at(i);
        if (q.harf !== false) parts.push(`<text x="${x}" y="${y + lead - Math.round(p.fontSize * 0.35)}" fill="#16202f" font-size="${(p.fontSize * 1.05).toFixed(1)}" font-weight="700">${esc(panel.letter || letterOf(i, kind))}</text>`);
        let inner = panel.svg || (panel.plot && panel.plot.toSVG(cw, ch)) || '';
        if (inner) {
          inner = inner.replace(/^\s*<svg\b/, `<svg x="${x}" y="${y + lead}"`).replace(/\swidth="[^"]*"\sheight="[^"]*"/, ` width="${cw}" height="${ch}"`);
          parts.push(inner);
        }
      });
      parts.push('</svg>');
      return parts.join('\n');
    };

    const canvas = (doc, scale = 1) => {
      const cv = doc.createElement('canvas');
      cv.width = Math.round(w * scale);
      cv.height = Math.round(h * scale);
      const g = cv.getContext('2d');
      g.scale(scale, scale);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      list.forEach((panel, i) => {
        const { x, y } = at(i);
        const src = panel.canvas || (panel.plot && panel.plot.toCanvas(scale, cw, ch));
        if (src) g.drawImage(src, x, y + lead, cw, ch);
        if (q.harf !== false) {
          g.fillStyle = '#16202f';
          g.font = `700 ${(p.fontSize * 1.05).toFixed(1)}px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif`;
          g.textAlign = 'left';
          g.textBaseline = 'alphabetic';
          g.fillText(panel.letter || letterOf(i, kind), x, y + lead - Math.round(p.fontSize * 0.35));
        }
      });
      return cv;
    };

    return { w, h, cell: [cw, ch], cols, rows, lead, svg, canvas };
  }

  const api = { PROFILES, DPIS, PALETTE, GRAYS, SEQ, DIV, DASHES, plan, colors, format, check, worstLevel, compose, letterOf, oklab, cvd, dE, worstDE, contrast, redGreen, LEVELS: L };
  M3D.FigStyle = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
