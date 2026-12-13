/*
 * Kuantum kimya birimleri (CODATA 2018) ve sayı biçimleri.
 * Enerjiler içeride Hartree (Eh) tutulur; arayüz istenen birime çevirir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const EH = {
    Eh: 1,
    'kcal/mol': 627.5094740631,
    'kJ/mol': 2625.4996394799,
    eV: 27.211386245988,
    'cm⁻¹': 219474.6313632,
  };
  const BOHR_ANG = 0.529177210903;
  const DEBYE_AU = 0.393430269; // 1 D = 0.3934… e·a₀
  const HC_EV_NM = 1239.8419843320026; // λ(nm) = 1239.84 / E(eV)

  /** Hartree'den birime: fromEh(-76.4, 'kcal/mol') */
  function fromEh(v, unit) {
    const f = EH[unit];
    if (f == null) throw new Error(`Bilinmeyen enerji birimi: ${unit}`);
    return v * f;
  }
  function toEh(v, unit) {
    const f = EH[unit];
    if (f == null) throw new Error(`Bilinmeyen enerji birimi: ${unit}`);
    return v / f;
  }
  /** Herhangi iki enerji birimi arasında */
  function convert(v, from, to) { return fromEh(toEh(v, from), to); }
  const eVToNm = (e) => (e > 0 ? HC_EV_NM / e : NaN);
  const nmToEV = (nm) => (nm > 0 ? HC_EV_NM / nm : NaN);

  function locale() {
    return (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
  }
  /** Sabit basamaklı sayı (dil biçimiyle); geçersizse — */
  function fmt(v, digits = 6) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
    return v.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
  }
  /** Bilimsel gösterim (yakınsama ölçütleri gibi küçük sayılar) */
  function sci(v, digits = 2) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
    if (v === 0) return '0';
    const s = v.toExponential(digits);
    const [m, e] = s.split('e');
    const loc = locale();
    const mm = Number(m).toLocaleString(loc, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    const ee = Number(e);
    return `${mm}×10${String(ee).replace(/-/, '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])}`;
  }
  /** Süre: 12 sn · 3 dk 20 sn · 2 sa 5 dk */
  function duration(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '—';
    const en = locale().startsWith('en');
    const S = en ? 's' : 'sn';
    const M = en ? 'min' : 'dk';
    const H = en ? 'h' : 'sa';
    if (sec < 1) return `<1 ${S}`;
    if (sec < 60) return `${Math.round(sec)} ${S}`;
    if (sec < 3600) {
      const m = Math.floor(sec / 60);
      const s = Math.round(sec % 60);
      return s ? `${m} ${M} ${s} ${S}` : `${m} ${M}`;
    }
    const h = Math.floor(sec / 3600);
    const m = Math.round((sec % 3600) / 60);
    return m ? `${h} ${H} ${m} ${M}` : `${h} ${H}`;
  }
  /** Saat biçimi: 0:07 · 12:05 · 1:02:09 */
  function clock(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '—';
    const t = Math.floor(sec);
    const hh = Math.floor(t / 3600);
    const mm = Math.floor((t % 3600) / 60);
    const ss = t % 60;
    const p2 = (n) => String(n).padStart(2, '0');
    return hh ? `${hh}:${p2(mm)}:${p2(ss)}` : `${mm}:${p2(ss)}`;
  }
  /** Bayt: 1,2 GB · 640 MB */
  function bytes(n) {
    if (!Number.isFinite(n) || n < 0) return '—';
    const loc = locale();
    if (n >= 1073741824) return `${(n / 1073741824).toLocaleString(loc, { maximumFractionDigits: 1 })} GB`;
    if (n >= 1048576) return `${Math.round(n / 1048576).toLocaleString(loc)} MB`;
    return `${Math.max(1, Math.round(n / 1024)).toLocaleString(loc)} KB`;
  }

  M3D.QMUnits = { EH, BOHR_ANG, DEBYE_AU, HC_EV_NM, UNITS: Object.keys(EH), fromEh, toEh, convert, eVToNm, nmToEV, fmt, sci, duration, clock, bytes };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.QMUnits;
})(typeof window !== 'undefined' ? window : globalThis);
