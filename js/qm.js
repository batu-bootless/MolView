/*
 * Yarı-ampirik kuantum hesap (xtb) — renderer tarafı.
 * Görüntüleyicideki atomlardan XYZ üretir, masaüstü köprüsüyle (window.desktop.runXtb)
 * geometri iyileştirme/özellik hesabı yaptırır. Yalnızca masaüstünde ve ikili varken çalışır.
 */
(function () {
  'use strict';
  const M3D = (window.M3D = window.M3D || {});
  const desktop = window.desktop;

  let info = { available: false, maxAtoms: 300 };

  async function init() {
    if (desktop && desktop.xtbInfo) {
      try {
        info = await desktop.xtbInfo();
      } catch {
        info = { available: false, maxAtoms: 300 };
      }
    }
    return info;
  }

  const available = () => !!info.available;
  const maxAtoms = () => info.maxAtoms || 300;

  // Görüntüleyici atomlarından XYZ metni (atom sırası korunur)
  function xyzFromAtoms(atoms) {
    const body = atoms
      .map((a) => `${a.elem} ${(+a.x).toFixed(6)} ${(+a.y).toFixed(6)} ${(+a.z).toFixed(6)}`)
      .join('\n');
    return `${atoms.length}\n\n${body}\n`;
  }

  // current: app'in etkin molekülü (entry.meta.props olabilir)
  async function optimize(atoms, meta) {
    if (!available()) return { available: false };
    const p = (meta && meta.props) || {};
    const charge = Number.isFinite(+p.Charge) ? Math.round(+p.Charge) : 0;
    const res = await desktop.runXtb({
      xyz: xyzFromAtoms(atoms),
      charge,
      uhf: 0,
      task: 'opt',
      atomCount: atoms.length,
    });
    return res;
  }

  M3D.QM = { init, available, maxAtoms, optimize, xyzFromAtoms };
})();
