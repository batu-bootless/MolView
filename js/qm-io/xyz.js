/*
 * Çok çerçeveli xyz (yörünge) okuma ve yazma.
 *
 * parse(text) → { frames: [{ atoms: [[el, x, y, z]], comment, E }] }  — E: yorum satırından okunabilen enerji (Eh)
 *   ("E=-76.4", "energy: -76.4", "-76.4" tek sayı, genişletilmiş xyz'de energy=…); okunamazsa null.
 * write(frames) → metin
 * toResult(parsed, {title}) → içe aktarılan sonuç kaydı: bir "yörünge" adımı, kareler ilerleme olayı olarak.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const EL = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
    + 'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu '
    + 'Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn').split(' ');
  const normEl = (t) => {
    if (/^\d+$/.test(t)) return EL[Number(t) - 1] || null;
    const s = t.replace(/[^A-Za-z]/g, '');
    if (!s) return null;
    const e = s.length > 1 ? s[0].toUpperCase() + s[1].toLowerCase() : s.toUpperCase();
    if (EL.includes(e)) return e;
    return EL.includes(e[0]) ? e[0] : null;
  };

  function energyOf(comment) {
    const c = String(comment || '');
    let m;
    if ((m = /(?:^|[\s,;])(?:E|energy|Energy|ENERGY|E_tot|Etot)\s*[=:]\s*(-?\d+\.\d+(?:[eE][-+]?\d+)?)/.exec(c))) return Number(m[1]);
    if ((m = /^\s*(-?\d+\.\d+(?:[eE][-+]?\d+)?)\s*$/.exec(c))) return Number(m[1]);
    if ((m = /energy:\s*(-?\d+\.\d+)/i.exec(c))) return Number(m[1]);
    return null;
  }

  function parse(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const frames = [];
    let i = 0;
    while (i < lines.length) {
      while (i < lines.length && !lines[i].trim()) i++;
      if (i >= lines.length) break;
      const n = Number(lines[i].trim());
      if (!Number.isInteger(n) || n <= 0) throw new Error(`${i + 1}. satırda atom sayısı bekleniyordu`);
      const comment = lines[i + 1] != null ? lines[i + 1] : '';
      const atoms = [];
      for (let k = 0; k < n; k++) {
        const l = lines[i + 2 + k];
        if (l == null || !l.trim()) throw new Error(`${frames.length + 1}. karede ${n} atom bekleniyordu, ${k} bulundu`);
        const t = l.trim().split(/\s+/);
        const el = normEl(t[0]);
        const xyz = t.slice(1, 4).map(Number);
        if (!el || xyz.length < 3 || xyz.some((v) => !Number.isFinite(v))) throw new Error(`${i + 3 + k}. satır okunamadı: ${l.slice(0, 60)}`);
        atoms.push([el, xyz[0], xyz[1], xyz[2]]);
      }
      if (frames.length && atoms.length !== frames[0].atoms.length) throw new Error('Karelerin atom sayıları farklı');
      frames.push({ atoms, comment: comment.trim(), E: energyOf(comment) });
      i += n + 2;
    }
    if (!frames.length) throw new Error('Dosyada kare yok');
    return { frames };
  }

  function write(frames) {
    return frames.map((f) => `${f.atoms.length}\n${String(f.comment || (Number.isFinite(f.E) ? `E=${f.E}` : '')).replace(/\n/g, ' ')}\n${f.atoms.map((a) => `${a[0]} ${a[1].toFixed(8)} ${a[2].toFixed(8)} ${a[3].toFixed(8)}`).join('\n')}\n`).join('');
  }

  function toResult(parsed, opts = {}) {
    const fr = parsed.frames;
    const last = fr[fr.length - 1];
    const allE = fr.every((f) => Number.isFinite(f.E));
    const st = {
      type: fr.length > 1 ? 'traj' : 'sp', ok: true, imported: true, level: { method: 'external', basis: '' }, method_label: 'Yörünge',
      atoms: last.atoms.map((a) => a.slice()), natoms: last.atoms.length, charge: 0, mult: 1, frames: fr.length, files: [],
    };
    if (Number.isFinite(last.E)) st.energy = { total_Eh: last.E, scf_Eh: last.E, disp_Eh: 0, kind: 'external' };
    const events = [];
    if (fr.length > 1) {
      fr.forEach((f, k) => events.push({ ev: 'opt', step: 0, cycle: k + 1, E: Number.isFinite(f.E) ? f.E : null, dE: k && allE ? f.E - fr[k - 1].E : null, xyz: f.atoms.map((a) => [a[1], a[2], a[3]]) }));
      if (allE) st.opt_energies_Eh = fr.map((f) => f.E);
      st.cycles = fr.length;
      st.trajectory = 'traj.xyz';
    }
    const files = { 'final.xyz': write([last]) };
    if (fr.length > 1) files['traj.xyz'] = write(fr);
    st.geometry = 'final.xyz';
    const result = { schema: 1, ok: true, driver: 'import', imported: { kind: 'xyz' }, steps: [st] };
    const job = { schema: 1, title: opts.title || fr[0].comment || 'Yörünge', imported: true, molecule: { atoms: fr[0].atoms.map((a) => a.slice()), charge: 0, mult: 1, units: 'angstrom' }, steps: [{ type: st.type, level: st.level }] };
    return { job, result, events, files, notes: allE || fr.length === 1 ? [] : ['Yorum satırlarında enerji bulunamadı; yalnız geometriler alındı'] };
  }

  const api = { parse, write, toResult, energyOf };
  M3D.Xyz = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
