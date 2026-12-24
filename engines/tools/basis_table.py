"""Arayüz için temel set kapsam tablosu: her temel setin hangi elementleri içerdiği ve element başına
küresel temel fonksiyon sayısı. Motor paketinin kendi çözümleyicisiyle (molview_qm.basis) üretilir;
arayüz doğrulaması ve maliyet tahmini bu tabloyu kullanır (js/data/basis-table.js).

  <paket python> -I engines/tools/basis_table.py js/data/basis-table.js
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'driver'))

from molview_qm.basis import resolve  # noqa: E402
from molview_qm.geom import SYMBOLS  # noqa: E402

BASES = ['sto-3g', '3-21g', '6-31g', '6-31g(d)', '6-31g(d,p)', '6-31+g(d,p)', '6-311g(d,p)', '6-311+g(2d,p)',
         '6-311++g(d,p)', 'cc-pvdz', 'cc-pvtz', 'cc-pvqz', 'aug-cc-pvdz', 'aug-cc-pvtz', 'def2-svp', 'def2-svpd',
         'def2-tzvp', 'def2-tzvpp', 'def2-tzvpd', 'def2-qzvp', 'pcseg-1', 'pcseg-2', 'pcsseg-1', 'pcsseg-2',
         'pcj-1', 'pcj-2', 'iglo-ii', 'iglo-iii', 'aug-cc-pvtz-j', 'lanl2dz',
         'aug-cc-pvqz', 'cc-pv(d+d)z', 'cc-pv(t+d)z', 'cc-pv(q+d)z', 'aug-cc-pv(d+d)z', 'aug-cc-pv(t+d)z', 'aug-cc-pv(q+d)z', 'cc-pwcvdz', 'cc-pwcvtz',
         'x2c-svpall', 'x2c-tzvpall', 'x2c-tzvppall', 'x2c-qzvpall']
ZMAX = 86


def nbf(shells):
    # pyscf biçimi: [[l, [üs, katsayı...], ...], ...]; küresel: 2l+1, kabuktaki katsayı sütunu sayısı kadar
    n = 0
    for sh in shells:
        l = sh[0]
        prims = [p for p in sh[1:] if isinstance(p, (list, tuple))]
        ncol = len(prims[0]) - 1 if prims else 1
        n += (2 * l + 1) * ncol
    return n


def main(out):
    from molview_qm.errors import QMError
    table = {}
    for b in BASES:
        row = {}
        for z in range(1, ZMAX + 1):
            el = SYMBOLS[z - 1]
            try:
                basis, ecp = resolve([el], b)
            except QMError:
                continue
            row[el] = [nbf(basis[el]), 1 if ecp and el in ecp else 0]
        table[b] = row
        print(b, len(row), file=sys.stderr)
    js = ('/* Üretildi: engines/tools/basis_table.py — elle düzenlemeyin.\n'
          ' * temel set → { element: [küresel temel fonksiyon sayısı, ECP var mı (1/0)] } */\n'
          '(function (root) {\n  const M3D = (root.M3D = root.M3D || {});\n  M3D.BASIS_TABLE = '
          + json.dumps(table, separators=(',', ':')) + ';\n'
          '  if (typeof module !== \'undefined\' && module.exports) module.exports = M3D.BASIS_TABLE;\n'
          '})(typeof window !== \'undefined\' ? window : globalThis);\n')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(js)


if __name__ == '__main__':
    main(sys.argv[1])
