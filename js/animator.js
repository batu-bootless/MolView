/*
 * Animatörün saf çekirdeği (DOM ve çizici yok): sunum modeli, 34 efekt, hız eğrileri ve bir karenin hesabı.
 *
 * Sunum: { id, name, begin, end, mode, dt, watermark, view, items }. Öğe: { id, type, target, keys: [{ f, v? }], params,
 * ease, on }. Hedef: { kind: 'all' | 'atoms' | 'overlay', atoms, id, rep, label }; rep verilirse aynı atomların ayrı bir
 * gösterimi (kurdele, çubuk …) canlanır. Efektler listedeki sırayla uygulanır: alttaki satır üsttekinin sonucunu değiştirir.
 *
 *   TYPES, CATS                 efektler ve kümeleri
 *   ease(ad, t), EASES          doğrusal + 10 aile × (giriş, çıkış, giriş-çıkış)
 *   make(tür, sunum, kare, hedef, ek)    varsayılan anahtarlarla yeni öğe
 *   act(öğe, kare)              öğenin o karedeki etkisi ya da null
 *   partition(sunum, katmanlar) atomları aynı efektleri gören parçalara böler
 *   evaluate(sunum, kare, plan, ctx)     parçaların saydamlığı, yeri, parlaması; kamera ve zemin
 *   flow(sunum, f0, f1)         aralıktaki ilk duraklatma ya da durdurma
 *   clean(sunum, n) / remap(sunum, eşle, aynı)   proje dosyası ve yapı değişikliği
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const VF = () => M3D.ViewFx || (typeof require === 'function' ? require('./view-fx.js') : null);

  /* ---------- hız eğrileri ---------- */
  const pow = (n) => (t) => t ** n;
  const bounceOut = (t) => {
    const n = 7.5625;
    const d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t - 1.5 / d) ** 2 + 0.75;
    if (t < 2.5 / d) return n * (t - 2.25 / d) ** 2 + 0.9375;
    return n * (t - 2.625 / d) ** 2 + 0.984375;
  };
  const IN = {
    sine: (t) => 1 - Math.cos((t * Math.PI) / 2), quad: pow(2), cubic: pow(3), quart: pow(4), quint: pow(5),
    expo: (t) => (t <= 0 ? 0 : 2 ** (10 * t - 10)), circ: (t) => 1 - Math.sqrt(Math.max(0, 1 - t * t)),
    back: (t) => 2.70158 * t ** 3 - 1.70158 * t * t, elastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : -(2 ** (10 * t - 10)) * Math.sin(((t * 10 - 10.75) * 2 * Math.PI) / 3)),
    bounce: (t) => 1 - bounceOut(1 - t),
  };
  const FAMILY = [['sine', 'Sinüs'], ['quad', 'Karesel'], ['cubic', 'Kübik'], ['quart', 'Dördüncü derece'], ['quint', 'Beşinci derece'], ['expo', 'Üstel'], ['circ', 'Dairesel'], ['back', 'Geri çekilerek'], ['elastic', 'Esnek'], ['bounce', 'Sekerek']];
  const EASES = [['linear', 'Doğrusal'], ...FAMILY.flatMap(([k, n]) => [[`in-${k}`, `${n}: yavaş başla`], [`out-${k}`, `${n}: yavaş bitir`], [`inout-${k}`, `${n}: yavaş başla ve bitir`]])];
  const EASE_SET = new Set(EASES.map((e) => e[0]));
  function ease(name, x) {
    const t = Math.max(0, Math.min(1, x));
    const m = /^(in|out|inout)-(\w+)$/.exec(name || '');
    const f = m && IN[m[2]];
    if (!f) return t;
    if (m[1] === 'in') return f(t);
    if (m[1] === 'out') return 1 - f(1 - t);
    return t < 0.5 ? f(2 * t) / 2 : 1 - f(2 - 2 * t) / 2;
  }

  /* ---------- efektler ---------- */
  const CATS = [['vis', 'Görünürlük'], ['asm', 'Montaj'], ['move', 'Hareket'], ['path', 'Yol'], ['cam', 'Kamera'], ['pres', 'Sunum']];
  const AXES = [['sy', 'Ekranın dikeyi'], ['sx', 'Ekranın yatayı'], ['sz', 'Ekrana dik'], ['x', 'x'], ['y', 'y'], ['z', 'z']];
  const UNITS = [['auto', 'Kendiliğinden'], ['atom', 'Atom'], ['residue', 'Kalıntı'], ['chain', 'Zincir'], ['comp', 'Bağlı parça']];
  const ORDERS = [['index', 'Sırayla'], ['center', 'Ortadan dışa'], ['rim', 'Dıştan ortaya'], ['random', 'Rastgele']];
  const num = (id, label, def, min, max, step, unit) => ({ id, label, type: 'num', def, min, max, step, unit });
  const sel = (id, label, def, options) => ({ id, label, type: 'select', def, options });
  const axis = (d = 'sy') => sel('axis', 'Eksen', d, AXES);
  const col = (id, label, def) => ({ id, label, type: 'color', def });
  /** [kimlik, ad, küme, hedef gerekir mi, anahtar adları, parametreler, açıklama] */
  const RAW = [
    ['appear', 'Belir', 'vis', 1, ['Gizli başlar', 'Belirmeye başlar', 'Tam görünür', 'Biter'], [], 'Önce gizli, sonra yavaş yavaş görünür olur'],
    ['disappear', 'Kaybol', 'vis', 1, ['Görünür başlar', 'Kaybolmaya başlar', 'Tam gizli', 'Biter'], [], 'Yavaş yavaş görünmez olur'],
    ['reveal', 'Atomları ortaya çıkar', 'vis', 1, ['Gizli başlar', 'İlk atom', 'Son atom', 'Biter'], [sel('order', 'Sıra', 'index', ORDERS)], 'Atomlar birer birer görünür'],
    ['conceal', 'Atomları gizle', 'vis', 1, ['Görünür başlar', 'İlk atom', 'Son atom', 'Biter'], [sel('order', 'Sıra', 'index', ORDERS)], 'Atomlar birer birer gizlenir'],
    ['show', 'Göster', 'vis', 1, ['Gizli başlar', 'Görünür olur', 'Biter'], [], 'Bir anda görünür olur'],
    ['hide', 'Gizle', 'vis', 1, ['Görünür başlar', 'Gizlenir', 'Biter'], [], 'Bir anda gizlenir'],
    ['shown', 'Görünür', 'vis', 1, ['Başlar', 'Biter'], [], 'Aralık boyunca görünür kalır'],
    ['hidden', 'Gizli', 'vis', 1, ['Başlar', 'Biter'], [], 'Aralık boyunca gizli kalır'],
    ['flash', 'Çak', 'vis', 1, ['Başlar', 'En parlak', 'Sönmeye başlar', 'Biter'], [col('color', 'Renk', '#ffd54a'), num('power', 'Güç', 80, 5, 100, 5, '%')], 'Renkli bir parlamayla öne çıkar'],
    ['pulse', 'Nabız', 'vis', 1, ['Başlar', 'Sönük', 'Görünür', 'Sönük', 'Biter'], [num('low', 'En düşük görünürlük', 20, 0, 90, 5, '%')], 'Görünürlüğü nabız gibi azalıp artar'],
    ['assemble', 'Birleştir', 'asm', 1, ['Dağınık', 'Birleşmiş'], [sel('unit', 'Birim', 'auto', UNITS), num('dist', 'Uzaklık', 14, 1, 200, 1, 'Å'), num('spread', 'Sırayla gelme', 60, 0, 95, 5, '%'), { id: 'fade', label: 'Gelirken belir', type: 'check', def: true }], 'Parçalar dışarıdan gelip yerine oturur'],
    ['disassemble', 'Dağıt', 'asm', 1, ['Birleşmiş', 'Dağınık'], [sel('unit', 'Birim', 'auto', UNITS), num('dist', 'Uzaklık', 14, 1, 200, 1, 'Å'), num('spread', 'Sırayla gitme', 60, 0, 95, 5, '%'), { id: 'fade', label: 'Giderken kaybol', type: 'check', def: true }], 'Parçalar yerinden ayrılıp dışarı dağılır'],
    ['dock', 'Kenetle', 'asm', 1, ['Uzakta', 'Yerinde'], [num('dist', 'Uzaklık', 18, 1, 300, 1, 'Å'), num('turn', 'Dönme', 90, -720, 720, 15, '°'), sel('from', 'Geliş yönü', 'out', [['out', 'Yapının dışından'], ['right', 'Sağdan'], ['left', 'Soldan'], ['up', 'Yukarıdan'], ['down', 'Aşağıdan'], ['front', 'Önden']])], 'Bütün olarak yaklaşıp yerine oturur'],
    ['undock', 'Ayır', 'asm', 1, ['Yerinde', 'Uzakta'], [num('dist', 'Uzaklık', 18, 1, 300, 1, 'Å'), num('turn', 'Dönme', 90, -720, 720, 15, '°'), sel('from', 'Gidiş yönü', 'out', [['out', 'Yapının dışına'], ['right', 'Sağa'], ['left', 'Sola'], ['up', 'Yukarı'], ['down', 'Aşağı'], ['front', 'Öne']])], 'Bütün olarak yerinden uzaklaşır'],
    ['hold', 'Atomları tut', 'move', 1, ['Başlar', 'Biter'], [{ id: 'conf', label: 'Konum', type: 'conf', def: '' }], 'Üstteki hareketleri durdurup atomları yerinde tutar'],
    ['move', 'Atomları taşı', 'move', 1, ['Başlar', 'Biter'], [], 'Atomlar anahtar kareler arasında taşınır ve döner'],
    ['rock', 'Salla', 'move', 1, ['Başlar', 'Biter'], [axis(), num('angle', 'Açı', 25, 1, 180, 1, '°'), num('cycles', 'Yineleme', 2, 1, 50, 1)], 'Kendi ortası çevresinde ileri geri sallanır'],
    ['rotate', 'Döndür', 'move', 1, ['Başlar', 'Biter'], [axis(), num('angle', 'Açı', 360, -7200, 7200, 15, '°')], 'Kendi ortası çevresinde döner'],
    ['simulate', 'Benzet', 'move', 1, ['Başlar', 'Biter'], [num('T', 'Sıcaklık', 300, 1, 3000, 10, 'K'), num('steps', 'Kare başına adım', 6, 1, 60, 1)], 'Atomlar canlı benzetimle hareket eder'],
    ['play', 'Yol oynat', 'path', 1, ['Başlar', 'Biter'], [{ id: 'path', label: 'Yol', type: 'path', def: '' }], 'Saklanan yolu baştan sona oynatır'],
    ['reverse', 'Ters oynat', 'path', 1, ['Başlar', 'Biter'], [{ id: 'path', label: 'Yol', type: 'path', def: '' }], 'Saklanan yolu sondan başa oynatır'],
    ['record', 'Yol kaydet', 'path', 1, ['Başlar', 'Biter'], [], 'Aralıktaki hareketi yeni bir yol olarak belgeye saklar'],
    ['cam-move', 'Kamerayı taşı', 'cam', 0, ['Başlar', 'Biter'], [], 'Kamera anahtar görünümler arasında yol alır'],
    ['cam-hold', 'Kamerayı tut', 'cam', 0, ['Başlar', 'Biter'], [], 'Kamera aralık boyunca saklanan görünümde kalır'],
    ['cam-orbit', 'Kamera yörüngesi', 'cam', 0, ['Başlar', 'Biter'], [axis(), num('angle', 'Açı', 360, -7200, 7200, 15, '°')], 'Kamera sahnenin çevresinde döner'],
    ['cam-zoom', 'Kamerayla yakınlaş', 'cam', 0, ['Başlar', 'Biter'], [num('zoom', 'Büyütme', 2, 0.1, 20, 0.1, '×')], 'Görüntü büyür ya da küçülür'],
    ['cam-dolly', 'Kamerayı ilerlet', 'cam', 0, ['Başlar', 'Biter'], [num('dist', 'Yol', 20, -400, 400, 1, 'Å')], 'Kamera baktığı yönde ilerler'],
    ['cam-truck', 'Kamerayı yana kaydır', 'cam', 0, ['Başlar', 'Biter'], [num('dist', 'Yol', 10, -400, 400, 1, 'Å')], 'Kamera sağa ya da sola kayar'],
    ['cam-pedestal', 'Kamerayı dikey kaydır', 'cam', 0, ['Başlar', 'Biter'], [num('dist', 'Yol', 10, -400, 400, 1, 'Å')], 'Kamera yukarı ya da aşağı kayar'],
    ['cam-look', 'Atomlara bak', 'cam', 1, ['Başlar', 'Biter'], [num('zoom', 'Büyütme', 1, 0.1, 20, 0.1, '×')], 'Kamera seçilen atomları ortaya alır'],
    ['cam-follow', 'Atomları izle', 'cam', 1, ['Başlar', 'Biter'], [], 'Kamera hareket eden atomları ortada tutar'],
    ['background', 'Zemini değiştir', 'pres', 0, ['Başlar', 'Biter'], [col('from', 'İlk renk', '#8dabc7'), col('to', 'Son renk', '#101a2b')], 'Zemin rengi yavaş yavaş değişir'],
    ['pause', 'Duraklat', 'pres', 0, ['Durur'], [num('sec', 'Süre (0: düğmeye basana dek)', 1, 0, 60, 0.5, 's')], 'Oynatma bu karede bekler'],
    ['stop', 'Durdur', 'pres', 0, ['Durur'], [], 'Oynatma bu karede biter'],
  ];
  const TYPES = Object.fromEntries(RAW.map(([id, name, cat, tgt, keys, params, desc]) => [id, { id, name, cat, target: !!tgt, keys, params, desc }]));
  /** Anahtarı değer taşıyanlar: kamera görünümü ya da yer değiştirme. */
  const KEYED = new Set(['cam-move', 'cam-hold', 'move']);
  const SOFT = new Set(['play', 'reverse', 'simulate']);
  const MULTI = new Set(['cam-move', 'move']); // ikiden çok anahtar alabilir
  const EASED = new Set(['appear', 'disappear', 'reveal', 'conceal', 'flash', 'pulse', 'assemble', 'disassemble', 'dock', 'undock', 'move', 'rotate', 'play', 'reverse', 'cam-move', 'cam-orbit', 'cam-zoom', 'cam-dolly', 'cam-truck', 'cam-pedestal', 'cam-look', 'background']);
  const REPS = [['', 'Şu anki gösterim'], ['cartoon', 'Kurdele'], ['stick', 'Çubuk'], ['ballstick', 'Top-çubuk'], ['spacefill', 'Van der Waals'], ['line', 'Tel']];
  const REP_SET = new Set(REPS.map((r) => r[0]));

  /* ---------- katı hareket: x' = R(q)·x + t ---------- */
  const ID = Object.freeze({ q: [0, 0, 0, 1], t: [0, 0, 0] });
  const qmul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  function rot(q, v) {
    const [x, y, z, w] = q;
    const tx = 2 * (y * v[2] - z * v[1]);
    const ty = 2 * (z * v[0] - x * v[2]);
    const tz = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
  }
  const qAxis = (u, deg) => { const h = (deg * Math.PI) / 360; const l = Math.hypot(...u) || 1; const s = Math.sin(h) / l; return [u[0] * s, u[1] * s, u[2] * s, Math.cos(h)]; };
  const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
  const apply = (m, p) => { const r = rot(m.q, p); return [r[0] + m.t[0], r[1] + m.t[1], r[2] + m.t[2]]; };
  const mul = (a, b) => ({ q: qmul(a.q, b.q), t: apply(a, b.t) });
  const about = (c, q, d = [0, 0, 0]) => { const r = rot(q, c); return { q, t: [c[0] - r[0] + d[0], c[1] - r[1] + d[1], c[2] - r[2] + d[2]] }; };
  const euler = (r) => qmul(qAxis([0, 0, 1], r[2] || 0), qmul(qAxis([0, 1, 0], r[1] || 0), qAxis([1, 0, 0], r[0] || 0)));
  const lerp3 = (a, b, t) => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t);
  /** Küçük, yinelenebilir rastgele sayı (0–1). */
  const rnd = (i, s = 1) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

  /* ---------- sunum ve öğe ---------- */
  let seq = 0;
  const uid = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
  const blank = (name, view = null) => ({ id: uid('s'), name, begin: 1, end: 180, mode: 'loop', dt: 0.033, watermark: '', view, items: [] });
  const sameTarget = (a, b) => a && b && a.kind === b.kind && (a.rep || '') === (b.rep || '') && a.id === b.id && (a.atoms || []).length === (b.atoms || []).length && (a.atoms || []).every((x, i) => x === b.atoms[i]);
  const defaults = (type) => Object.fromEntries(TYPES[type].params.map((p) => [p.id, p.def]));

  /** Aynı hedefin o karedeki görünürlüğü (0–1): yeni Belir efektinin baştan mı, bu kareden mi gizli başlayacağını belirler. */
  function shownAt(show, target, f) {
    let op = 1;
    for (const it of show.items) if (it.on !== false && sameTarget(it.target, target)) { const a = act(it, f); if (a && a.op != null) op = a.op; else if (a && a.chunk != null) op = a.show ? a.chunk : 1 - a.chunk; }
    return op;
  }
  function make(type, show, frame, target = null, extra = {}) {
    const t = TYPES[type];
    if (!t) return null;
    const { begin: b, end: e } = show;
    const len = e - b;
    const f = Math.max(b, Math.min(e, Math.round(frame)));
    const d = Math.max(1, Math.round(Math.min(len / 4, 45)));
    const to = (n) => Math.min(e, f + n);
    const early = target && f > b && shownAt(show, target, f - 1) < 0.5 ? f : b - 10;
    const late = e + 10;
    const K = {
      appear: [early, f, to(d), late], reveal: [early, f, to(d * 2), late], disappear: [f, f, to(d), late], conceal: [f, f, to(d * 2), late],
      show: [early, f, late], hide: [f, f, late], shown: [f, late], hidden: [f, late],
      flash: [f, f + 5, f + 12, f + 24], pulse: [f, f + 8, f + 16, f + 24, f + 32], pause: [f], stop: [f],
    }[type] || (['assemble', 'dock'].includes(type) ? [f, to(d * 2)] : f >= e ? [b, e] : [f, ['rotate', 'rock', 'simulate', 'record', 'cam-orbit', 'cam-hold', 'cam-follow', 'hold', 'play', 'reverse'].includes(type) ? e : to(d * 2)]);
    const v = extra.view ? extra.view.slice(0, 8) : null;
    const keys = K.map((x) => ({ f: x }));
    if (type === 'cam-move') { keys[0].v = extra.from ? extra.from.slice(0, 8) : v; keys[1].v = v; }
    if (type === 'cam-hold') keys[0].v = v;
    if (type === 'move') { keys[0].v = { t: [0, 0, 0], r: [0, 0, 0] }; keys[1].v = { t: extra.shift || [6, 0, 0], r: [0, 0, 0] }; }
    if (extra.thumb && keys[0].v && type.startsWith('cam-')) for (const k of keys) if (k.v) k.p = extra.thumb;
    return { id: uid('e'), type, target: t.target ? target || { kind: 'all', atoms: null, id: null, rep: '', label: '' } : null, keys, params: { ...defaults(type), ...(extra.params || {}) }, ease: ['appear', 'disappear', 'reveal', 'conceal', 'play', 'reverse', 'rotate', 'cam-orbit'].includes(type) ? 'linear' : 'inout-sine', on: true };
  }
  /** Anahtarı taşır: komşularını geçemez. */
  function setKey(it, j, f) {
    const k = it.keys.map((x) => ({ ...x }));
    const lo = j ? k[j - 1].f : -100000;
    const hi = k[j + 1] ? k[j + 1].f : 100000;
    k[j].f = Math.max(lo, Math.min(hi, Math.round(f)));
    return { ...it, keys: k };
  }
  const shift = (it, d) => ({ ...it, keys: it.keys.map((k) => ({ ...k, f: k.f + Math.round(d) })) });

  /* ---------- tek öğenin etkisi ---------- */
  const mix = (a, b, f) => (b <= a ? (f >= b ? 1 : 0) : Math.max(0, Math.min(1, (f - a) / (b - a))));
  function act(it, f) {
    const k = it.keys.map((x) => x.f);
    const n = k.length;
    const p = it.params;
    const E = (t) => ease(it.ease, t);
    const inside = f >= k[0] && f <= k[n - 1];
    switch (it.type) {
      case 'appear': return inside ? { op: E(mix(k[1], k[2], f)) } : null;
      case 'disappear': return inside ? { op: 1 - E(mix(k[1], k[2], f)) } : null;
      case 'reveal': case 'conceal': return inside ? { chunk: E(mix(k[1], k[2], f)), show: it.type === 'reveal' } : null;
      case 'show': return inside ? { op: f >= k[1] ? 1 : 0 } : null;
      case 'hide': return inside ? { op: f >= k[1] ? 0 : 1 } : null;
      case 'shown': return inside ? { op: 1 } : null;
      case 'hidden': return inside ? { op: 0 } : null;
      case 'flash': return inside ? { glow: (f < k[2] ? E(mix(k[0], k[1], f)) : 1 - E(mix(k[2], k[3], f))) * (p.power / 100), color: p.color } : null;
      case 'pulse': {
        if (!inside) return null;
        let u = 0;
        for (let j = 0; j < 4; j++) if (f >= k[j]) { const t = E(mix(k[j], k[j + 1], f)); u = j % 2 ? 1 - t : t; }
        return { op: 1 - u * (1 - p.low / 100), pulse: true };
      }
      case 'assemble': return { asm: E(mix(k[0], k[1], f)) };
      case 'disassemble': return f < k[0] ? null : { asm: 1 - E(mix(k[0], k[1], f)) };
      case 'dock': return { dock: 1 - E(mix(k[0], k[1], f)) };
      case 'undock': return f < k[0] ? null : { dock: E(mix(k[0], k[1], f)) };
      case 'hold': return inside ? { hold: true, conf: p.conf || null } : null;
      case 'move': case 'cam-move': {
        if (f < k[0]) return null;
        let j = 0;
        while (j < n - 2 && f >= k[j + 1]) j++;
        return { a: it.keys[j].v, b: it.keys[j + 1].v, t: E(mix(k[j], k[j + 1], f)), ...(it.type === 'move' ? { move: true } : { cam: 'move' }) };
      }
      case 'rock': return inside ? { turn: p.angle * Math.sin(2 * Math.PI * p.cycles * mix(k[0], k[1], f)), axis: p.axis } : null;
      case 'rotate': return f < k[0] ? null : { turn: p.angle * E(mix(k[0], k[1], f)), axis: p.axis };
      case 'simulate': return f < k[0] ? null : { sim: Math.min(f, k[1]) - k[0] };
      case 'play': return f < k[0] ? null : { path: E(mix(k[0], k[1], f)), id: p.path };
      case 'reverse': return f < k[0] ? null : { path: 1 - E(mix(k[0], k[1], f)), id: p.path };
      case 'cam-hold': return inside ? { cam: 'hold', a: it.keys[0].v } : null;
      case 'cam-orbit': return f < k[0] ? null : { cam: 'orbit', turn: p.angle * E(mix(k[0], k[1], f)), axis: p.axis };
      case 'cam-zoom': return f < k[0] ? null : { cam: 'zoom', by: p.zoom ** E(mix(k[0], k[1], f)) };
      case 'cam-dolly': return f < k[0] ? null : { cam: 'dolly', by: p.dist * E(mix(k[0], k[1], f)) };
      case 'cam-truck': return f < k[0] ? null : { cam: 'pan', by: [p.dist * E(mix(k[0], k[1], f)), 0, 0] };
      case 'cam-pedestal': return f < k[0] ? null : { cam: 'pan', by: [0, p.dist * E(mix(k[0], k[1], f)), 0] };
      case 'cam-look': return f < k[0] ? null : { cam: 'look', t: E(mix(k[0], k[1], f)), zoom: p.zoom };
      case 'cam-follow': return inside ? { cam: 'follow' } : null;
      case 'background': return f < k[0] ? null : { bg: [p.from, p.to, E(mix(k[0], k[1], f))] };
      default: return null;
    }
  }

  /* ---------- parçalara bölme ---------- */
  const MAX_CHUNK = 72;
  const layerOf = (t) => (!t ? null : t.kind === 'overlay' ? `ov:${t.id}` : t.rep ? `rep:${t.rep}` : 'base');
  const centroid = (P, idx) => { const c = [0, 0, 0]; for (const i of idx) { c[0] += P[3 * i]; c[1] += P[3 * i + 1]; c[2] += P[3 * i + 2]; } return c.map((x) => x / Math.max(1, idx.length)); };
  /** Birer birer görünme ve parça parça birleşme için atomları kümelere ayırır: [[dizin, …], …] */
  function chunks(it, idx, L) {
    if (it.type === 'reveal' || it.type === 'conceal') {
      const c = centroid(L.xyz, idx);
      const d = (i) => (L.xyz[3 * i] - c[0]) ** 2 + (L.xyz[3 * i + 1] - c[1]) ** 2 + (L.xyz[3 * i + 2] - c[2]) ** 2;
      const o = it.params.order;
      const l = idx.slice();
      if (o === 'center') l.sort((a, b) => d(a) - d(b)); else if (o === 'rim') l.sort((a, b) => d(b) - d(a)); else if (o === 'random') l.sort((a, b) => rnd(a) - rnd(b));
      const K = Math.min(l.length, MAX_CHUNK);
      return Array.from({ length: K }, (_, k) => l.slice(Math.floor((k * l.length) / K), Math.floor(((k + 1) * l.length) / K)));
    }
    if (it.type === 'assemble' || it.type === 'disassemble') {
      let u = it.params.unit;
      const by = (key) => { const m = new Map(); for (const i of idx) { const k = key(i); if (!m.has(k)) m.set(k, []); m.get(k).push(i); } return [...m.values()]; };
      const key = { atom: (i) => i, residue: (i) => (L.res ? L.res[i] : i), chain: (i) => (L.chain ? L.chain[i] : 0), comp: (i) => (L.comp ? L.comp[i] : 0) };
      if (u === 'auto' || !key[u]) u = L.comp && new Set(idx.map(key.comp)).size > 1 ? 'comp' : L.res && new Set(idx.map(key.residue)).size > 1 ? 'residue' : 'atom';
      let g = by(key[u]);
      if (g.length > MAX_CHUNK) { const K = MAX_CHUNK; g = Array.from({ length: K }, (_, k) => g.slice(Math.floor((k * g.length) / K), Math.floor(((k + 1) * g.length) / K)).flat()); }
      return g;
    }
    return [idx];
  }
  /**
   * layers: { base: { n, xyz, res, chain, comp }, 'ov:…': …, 'rep:…': … }. Her katman için parçalar:
   * { layer, atoms, by: [[öğe sırası, küme, küme sayısı]], soft }. Kamera hedefleri için ağırlıklar aim'dedir.
   */
  function partition(show, layers) {
    const parts = [];
    const info = show.items.map(() => null);
    for (const [name, L] of Object.entries(layers)) {
      const sig = Array.from({ length: L.n }, () => '');
      const by = new Map([['', []]]);
      show.items.forEach((it, i) => {
        if (it.on === false || !it.target || layerOf(it.target) !== name) return;
        const idx = (it.target.atoms || Array.from({ length: L.n }, (_, k) => k)).filter((k) => k < L.n);
        if (!idx.length) return;
        info[i] = { layer: name, atoms: idx, center: centroid(L.xyz, idx) };
        if (it.type.startsWith('cam-')) return; // kamera efektleri atomları bölmez
        const g = chunks(it, idx, L);
        info[i].centers = g.length > 1 ? g.map((l) => centroid(L.xyz, l)) : null;
        g.forEach((l, k) => { for (const a of l) sig[a] += `${i}.${k}.${g.length};`; });
      });
      const m = new Map();
      sig.forEach((s, a) => { if (!m.has(s)) m.set(s, []); m.get(s).push(a); });
      by.clear();
      for (const [s, atoms] of m) {
        const list = s.split(';').filter(Boolean).map((x) => x.split('.').map(Number));
        parts.push({ layer: name, atoms, by: list, soft: list.some(([i]) => SOFT.has(show.items[i].type) || (show.items[i].type === 'hold' && show.items[i].params.conf) || (show.items[i].type === 'move' && show.items[i].keys.some((k) => k.v && k.v.conf))), glow: list.some(([i]) => show.items[i].type === 'flash') });
      }
    }
    return { parts, info, layers };
  }
  /** Parçaların yeniden kurulmasını gerektiren her şey (anahtar kareler ve sayısal parametreler gerektirmez). */
  const planKey = (show) => JSON.stringify(show.items.map((it) => (it.on === false || !it.target ? 0 : [it.type, it.target, it.params.order, it.params.unit, it.params.conf, it.type === 'move' && it.keys.map((k) => (k.v && k.v.conf) || 0)])));

  /* ---------- bir karenin hesabı ---------- */
  function evaluate(show, f, plan, ctx) {
    const acts = show.items.map((it) => (it.on === false ? null : act(it, f)));
    const view0 = show.view || ctx.view;
    const q0 = view0 ? view0.slice(4, 8) : [0, 0, 0, 1];
    const E3 = { sx: [1, 0, 0], sy: [0, 1, 0], sz: [0, 0, 1], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    const axisOf = (a) => (a && a[0] === 's' ? rot(conj(q0), E3[a]) : E3[a] || E3.y);
    const parts = plan.parts.map((part) => {
      const L = plan.layers[part.layer];
      const s = { op: 1, m: ID, glow: 0, color: null, pos: null };
      for (const [i, k, K] of part.by) {
        const it = show.items[i];
        const a = acts[i];
        if (!a) continue;
        const C = plan.info[i].center;
        if (a.op != null) s.op = a.pulse ? s.op * a.op : a.op;
        else if (a.chunk != null) { const u = Math.max(0, Math.min(1, a.chunk * K - k)); s.op = a.show ? u : 1 - u; } else if (a.glow != null) { if (a.glow > s.glow) { s.glow = a.glow; s.color = a.color; } } else if (a.asm != null) {
          const w = 1 - it.params.spread / 100; // her birimin payına düşen süre
          const at = K > 1 ? (k / (K - 1)) * (1 - w) : 0;
          const u = Math.max(0, Math.min(1, (a.asm - at) / Math.max(0.05, w)));
          const c = plan.info[i].centers ? plan.info[i].centers[k] : C;
          let d = [c[0] - C[0], c[1] - C[1], c[2] - C[2]];
          const l = Math.hypot(...d);
          const r = [rnd(k, 1) - 0.5, rnd(k, 2) - 0.5, rnd(k, 3) - 0.5];
          d = l > 0.2 ? d.map((x, j) => x / l + r[j] * 0.5) : r.map((x) => x * 2);
          const n = Math.hypot(...d) || 1;
          if (u < 1) s.m = mul(about(c, qAxis(r, 160 * (1 - u)), d.map((x) => (x / n) * it.params.dist * (1 - u) * (0.7 + 0.6 * rnd(k, 4)))), s.m);
          if (it.params.fade) s.op *= Math.min(1, u * 1.6);
        } else if (a.dock != null) {
          const from = it.params.from;
          let d = { right: [1, 0, 0], left: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0], front: [0, 0, 1] }[from];
          d = d ? rot(conj(q0), d) : ctx.center ? [C[0] - ctx.center[0], C[1] - ctx.center[1], C[2] - ctx.center[2]] : [1, 0, 0];
          const l = Math.hypot(...d);
          d = l > 0.2 ? d.map((x) => x / l) : rot(conj(q0), [1, 0, 0]);
          if (a.dock > 0) { const c = apply(s.m, C); s.m = mul(about(c, qAxis(axisOf('sy'), it.params.turn * a.dock), d.map((x) => x * it.params.dist * a.dock)), s.m); }
        } else if (a.hold) { s.m = ID; s.pos = a.conf && ctx.conf ? ctx.conf(a.conf) : null; } else if (a.move) {
          const A = a.a || {};
          const B = a.b || {};
          if ((A.conf || B.conf) && ctx.conf && part.layer === 'base') {
            const p = (A.conf && ctx.conf(A.conf)) || L.xyz;
            const q = (B.conf && ctx.conf(B.conf)) || L.xyz;
            s.pos = p.length === q.length ? blend(p, q, a.t) : s.pos;
          }
          const qa = euler(A.r || [0, 0, 0]);
          const qb = euler(B.r || [0, 0, 0]);
          s.m = mul(about(apply(s.m, C), VF().slerp(qa, qb, a.t), lerp3(A.t || [0, 0, 0], B.t || [0, 0, 0], a.t)), s.m);
        } else if (a.turn != null) { if (a.turn) s.m = mul(about(apply(s.m, C), qAxis(axisOf(a.axis), a.turn)), s.m); } else if (a.sim != null) { const p = ctx.sim && ctx.sim(it, a.sim); if (p) s.pos = p; } else if (a.path != null) {
          const F = ctx.path && ctx.path(a.id);
          if (F && F.length && F[0].length === L.xyz.length) { const u = a.path * (F.length - 1); const j = Math.min(F.length - 2, Math.floor(u)); s.pos = F.length === 1 ? F[0] : blend(F[j], F[j + 1], u - j); }
        }
      }
      return s;
    });
    // kamera: satır sırasıyla; hedefli efektler atomların o karedeki yerini kullanır
    let cam = null;
    const moved = (i) => {
      const x = plan.info[i];
      if (!x) return null;
      if (!x.at) { x.at = []; const on = new Set(x.atoms); plan.parts.forEach((p, j) => { if (p.layer === x.layer) { const l = p.atoms.filter((a) => on.has(a)); if (l.length) x.at.push([j, l, centroid(plan.layers[x.layer].xyz, l)]); } }); }
      const c = [0, 0, 0];
      for (const [j, l, mid] of x.at) {
        const s = parts[j];
        const p = apply(s.m, s.pos ? centroid(s.pos, l) : mid);
        for (let k = 0; k < 3; k++) c[k] += (p[k] * l.length) / x.atoms.length;
      }
      return c;
    };
    let bg = null;
    show.items.forEach((it, i) => {
      const a = acts[i];
      if (!a) return;
      if (a.bg) bg = a.bg;
      if (!a.cam) return;
      let v = cam || (view0 ? view0.slice(0, 8) : null);
      if (a.cam === 'move') { if (a.a && a.b) v = VF().mixView(a.a, a.b, a.t); } else if (a.cam === 'hold') { if (a.a) v = a.a.slice(0, 8); } else if (v) {
        if (a.cam === 'orbit') { const q = v.slice(4, 8); const u = a.axis[0] === 's' ? E3[a.axis] : rot(q, E3[a.axis]); v = v.slice(0, 4).concat(qmul(qAxis(u, a.turn), q)); } else if (a.cam === 'zoom') v[3] = 150 - (150 - v[3]) / a.by;
        else if (a.cam === 'dolly') v[3] = Math.min(148, v[3] + a.by);
        else if (a.cam === 'pan') { const d = rot(conj(v.slice(4, 8)), a.by); for (let k = 0; k < 3; k++) v[k] -= d[k]; } else {
          const c = moved(i);
          if (c && a.cam === 'follow') { for (let k = 0; k < 3; k++) v[k] = -c[k]; } else if (c) { for (let k = 0; k < 3; k++) v[k] += (-c[k] - v[k]) * a.t; v[3] = 150 - (150 - v[3]) / a.zoom ** a.t; }
        }
      }
      cam = v;
    });
    return { parts, cam, bg: bg ? mixColor(bg[0], bg[1], bg[2]) : null };
  }
  function blend(a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    const o = new Float32Array(a.length);
    for (let i = 0; i < o.length; i++) o[i] = a[i] + (b[i] - a[i]) * t;
    return o;
  }
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mixColor = (a, b, t) => { const p = rgb(a); const q = rgb(b); return `#${p.map((x, i) => Math.round(x + (q[i] - x) * t).toString(16).padStart(2, '0')).join('')}`; };

  /** (f0, f1] aralığındaki ilk duraklatma ya da durdurma: { f, stop, sec } */
  function flow(show, f0, f1) {
    let best = null;
    for (const it of show.items) {
      if (it.on === false || (it.type !== 'pause' && it.type !== 'stop')) continue;
      const f = it.keys[0].f;
      const hit = f1 >= f0 ? f > f0 && f <= f1 : f < f0 && f >= f1;
      if (hit && (!best || Math.abs(f - f0) < Math.abs(best.f - f0))) best = { f, stop: it.type === 'stop', sec: it.params.sec || 0 };
    }
    return best;
  }

  /* ---------- okurken doğrulama ---------- */
  const fin = Number.isFinite;
  const hex = (s, d) => (/^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : d);
  const vec = (v, n) => (Array.isArray(v) && v.length >= n && v.slice(0, n).every(fin) ? v.slice(0, n) : null);
  function clean(raw, n = Infinity) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
    const int = (x, a, b, d) => (fin(x) ? Math.max(a, Math.min(b, Math.round(x))) : d);
    const begin = int(raw.begin, -10000, 100000, 1);
    const s = { id: String(raw.id || uid('s')).slice(0, 40), name: String(raw.name || 'Sunum').slice(0, 80), begin, end: Math.max(begin + 1, int(raw.end, -10000, 100000, 180)), mode: ['once', 'loop', 'bounce'].includes(raw.mode) ? raw.mode : 'loop', dt: fin(raw.dt) ? Math.max(0.001, Math.min(1, raw.dt)) : 0.033, watermark: String(raw.watermark || '').slice(0, 80), view: vec(raw.view, 8), items: [] };
    for (const it of raw.items.slice(0, 200)) {
      const t = it && TYPES[it.type];
      if (!t || !Array.isArray(it.keys)) continue;
      const keys = it.keys.slice(0, MULTI.has(it.type) ? 60 : t.keys.length).filter((k) => k && fin(k.f)).map((k) => {
        const o = { f: int(k.f, -100000, 100000, 0) };
        if (it.type === 'move') { const v = k.v || {}; o.v = { t: vec(v.t, 3) || [0, 0, 0], r: vec(v.r, 3) || [0, 0, 0] }; if (typeof v.conf === 'string' && v.conf) o.v.conf = v.conf.slice(0, 40); } else if (KEYED.has(it.type) && vec(k.v, 8)) o.v = vec(k.v, 8);
        if (typeof k.p === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(k.p) && k.p.length < 60000) o.p = k.p;
        return o;
      }).sort((a, b) => a.f - b.f);
      if (keys.length < t.keys.length) continue;
      if (it.type === 'cam-move' && keys.some((k) => !k.v)) continue;
      if (it.type === 'cam-hold' && !keys[0].v) continue;
      let target = null;
      if (t.target) {
        const g = it.target || {};
        const kind = ['all', 'atoms', 'overlay'].includes(g.kind) ? g.kind : 'all';
        const atoms = kind === 'atoms' ? [...new Set((Array.isArray(g.atoms) ? g.atoms : []).filter((i) => Number.isInteger(i) && i >= 0 && i < n))] : null;
        if (kind === 'atoms' && !atoms.length) continue;
        target = { kind, atoms, id: kind === 'overlay' ? g.id : null, rep: kind !== 'overlay' && REP_SET.has(g.rep) ? g.rep : '', label: String(g.label || '').slice(0, 80) };
      }
      const params = {};
      for (const p of t.params) {
        const v = it.params && it.params[p.id];
        params[p.id] = p.type === 'num' ? (fin(v) ? Math.max(p.min, Math.min(p.max, v)) : p.def) : p.type === 'select' ? (p.options.some((o) => o[0] === v) ? v : p.def) : p.type === 'color' ? hex(v, p.def) : p.type === 'check' ? (v == null ? p.def : !!v) : String(v || '').slice(0, 40);
      }
      const o = { id: String(it.id || uid('e')).slice(0, 40), type: it.type, target, keys, params, ease: EASE_SET.has(it.ease) ? it.ease : 'linear', on: it.on !== false };
      if (it.name) o.name = String(it.name).slice(0, 80);
      s.items.push(o);
    }
    return s;
  }
  function remap(show, go, same) {
    if (same) return show;
    return { ...show, items: show.items.map((it) => (it.target && it.target.kind === 'atoms' ? { ...it, target: { ...it.target, atoms: go(it.target.atoms) } } : it)).filter((it) => !it.target || it.target.kind !== 'atoms' || it.target.atoms.length) };
  }

  M3D.Animator = { TYPES, CATS, EASES, EASED, KEYED, MULTI, REPS, AXES, ease, blank, make, setKey, shift, act, partition, planKey, evaluate, flow, clean, remap, uid, layerOf, sameTarget, shownAt, math: { ID, rot, apply, mul, about, qAxis, conj, euler } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Animator;
})(typeof window !== 'undefined' ? window : globalThis);
