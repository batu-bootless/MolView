/*
 * xtb çıktı ayrıştırıcıları — saf işlevler (Electron bağımlılığı yok), hem ana süreç
 * (electron/xtb.js) hem birim testler bunları kullanır. xtb 6.7.x çıktısına göre.
 */
'use strict';

// XYZ metnini atomlara çevirir; yorum satırındaki "energy: <Eh>" varsa döndürür.
function parseXyz(text) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const n = parseInt(lines[0], 10);
  if (!Number.isFinite(n) || n <= 0) throw new Error('Geçersiz XYZ: atom sayısı okunamadı.');
  const comment = lines[1] || '';
  const em = comment.match(/energy:\s*(-?\d+\.\d+)/i);
  const atoms = [];
  for (let i = 0; i < n; i++) {
    const p = (lines[2 + i] || '').trim().split(/\s+/);
    if (p.length < 4) throw new Error(`Geçersiz XYZ: ${2 + i}. satır eksik.`);
    atoms.push({ elem: p[0], x: +p[1], y: +p[2], z: +p[3] });
  }
  return { atoms, energy: em ? +em[1] : null };
}

// Atomlardan ({elem,x,y,z}) XYZ metni üretir.
function buildXyz(atoms, comment = '') {
  const body = atoms
    .map((a) => `${a.elem} ${(+a.x).toFixed(6)} ${(+a.y).toFixed(6)} ${(+a.z).toFixed(6)}`)
    .join('\n');
  return `${atoms.length}\n${comment}\n${body}\n`;
}

// mol.charges: her satırda bir kısmi yük (giriş atom sırasıyla).
function parseCharges(text) {
  return String(text)
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length)
    .map((l) => parseFloat(l))
    .filter((v) => Number.isFinite(v));
}

// Son eşleşmenin ilk yakalama grubunu sayı olarak döndürür (yoksa null).
function lastNum(text, re) {
  let m, last = null;
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  while ((m = g.exec(text))) last = m[1];
  return last == null ? null : parseFloat(last);
}

// xtb standart çıktısından enerji/HOMO-LUMO/dipol çıkarır.
function parseXtbStdout(text) {
  const t = String(text).replace(/\r/g, '');
  // Toplam enerji (Hartree) — özet kutusu, yoksa :: satırı
  const energy =
    lastNum(t, /\|\s*TOTAL ENERGY\s+(-?\d+\.\d+)\s+Eh/) ??
    lastNum(t, /::\s*total energy\s+(-?\d+\.\d+)\s+Eh/);
  // HOMO-LUMO aralığı (eV)
  const gap =
    lastNum(t, /\|\s*HOMO-LUMO GAP\s+(\d+\.\d+)\s+eV/) ??
    lastNum(t, /::\s*HOMO-LUMO gap\s+(\d+\.\d+)\s+eV/);
  // HOMO ve LUMO orbital enerjileri (eV) — satır "(HOMO)"/"(LUMO)" ile biter;
  // eV değeri işaretçiden önceki son sayıdır
  const homo = lastNum(t, /(-?\d+\.\d+)\s+\(HOMO\)/);
  const lumo = lastNum(t, /(-?\d+\.\d+)\s+\(LUMO\)/);
  // Dipol momenti (Debye): "molecular dipole:" bölümündeki "full:" satırının son sütunu
  let dipole = null;
  const di = t.indexOf('molecular dipole:');
  if (di >= 0) {
    const seg = t.slice(di, di + 400);
    const fm = seg.match(/full:\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/);
    if (fm) dipole = parseFloat(fm[4]);
  }
  return { energy, gap, homo, lumo, dipole };
}

module.exports = { parseXyz, buildXyz, parseCharges, parseXtbStdout };
