/*
 * Makro: kullanıcının yaptığı işlemleri (js/activity.js olayları) betiğe çevirir.
 * Saf: olay dizisi → betik metni. Betikten yinelenemeyen işlemler satır olarak değil,
 * açıklama olarak yazılır — makro, olmayan bir şeyi yapıyormuş gibi görünmez.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const q = (s) => `'${String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n]+/g, ' ').slice(0, 200)}'`;

  /** olay → betik satırı ({ code } yinelenebilir, { note } yalnız açıklama). */
  const RULES = {
    'molecule.open': (e) => ({ code: `await api.ac(${q(e.q || e.title)});` }),
    'molecule.file': (e) => ({ note: `yapı dosyası açıldı: ${e.title} (dosya açma betikten yapılamaz)` }),
    'molecule.draw': () => ({ note: 'çizim 3B\'ye aktarıldı' }),
    'analysis.table': (e) => ({ note: `tabloya aktarıldı: ${e.title}` }),
    'analysis.align': () => ({ note: 'yapılar çakıştırıldı' }),
    'analysis.dock': (e) => ({ note: `kenetlenme: ${e.title}` }),
    'analysis.qm': (e) => ({ note: `hesap bitti: ${e.title}` }),
    'calc.submit': (e) => ({ code: 'await api.hesap.baslat();', before: `hesap gönderildi: ${e.title || ''}`.trim() }),
    'calc.done': () => ({ note: 'hesap tamamlandı' }),
    'calc.error': () => ({ note: 'hesap başarısız' }),
    'calc.cancel': () => ({ note: 'hesap iptal edildi' }),
    'calc.export': (e) => ({ note: `hesap girdisi dışa aktarıldı: ${e.title || ''}`.trim() }),
    'safety.card': (e) => ({ code: `await api.guvenlik(${q(e.title)});` }),
    'export': (e) => ({ code: `await api.disaAktar(${q(String(e.action || '').toLowerCase())});` }),
    'project.open': (e) => ({ note: `proje açıldı: ${e.title}` }),
    'report.create': (e) => ({ note: `rapor oluşturuldu: ${e.title}` }),
    'protocol.start': (e) => ({ note: `protokol başlatıldı: ${e.title}` }),
    'mol.ask': () => ({ note: 'Mol\'e soruldu' }),
  };

  /** Bir olayın karşılığı. */
  function line(ev) {
    if (!ev || !ev.type) return null;
    const r = RULES[`${ev.type}.${ev.action}`] || RULES[ev.type];
    if (!r) return { note: `${ev.type} · ${ev.action || ''}`.trim() };
    try { return r(ev); } catch { return null; }
  }

  /** Olay dizisinden betik metni. */
  function toScript(events, { baslik = 'Kaydedilen işlemler' } = {}) {
    const out = [`// ${baslik}`];
    let n = 0;
    for (const ev of events || []) {
      const l = line(ev);
      if (!l) continue;
      if (l.before) out.push(`// ${l.before}`);
      if (l.code) { out.push(l.code); n += 1; } else if (l.note) out.push(`// ${l.note}`);
    }
    if (!n) out.push('// (yinelenebilir işlem kaydedilmedi)');
    return `${out.join('\n')}\n`;
  }

  const api = { toScript, line, RULES: Object.freeze({ ...RULES }) };
  M3D.Macro = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
