"""js/data/isotopes.js üretici: sürücünün izotop kütle tablosu (props/masses.py) arayüze aynen taşınır.

Çalıştırma (herhangi bir Python 3 ile; motor gerekmez):
    python3 -I tools/build_isotopes.py

engines/tests/test_f3_freq.py üretilen dosyanın tabloyla aynı olduğunu sınar.
"""
import ast
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'engines', 'driver', 'molview_qm', 'props', 'masses.py')
OUT = os.path.join(ROOT, 'js', 'data', 'isotopes.js')


def load_table(path=SRC):
    """ISOTOPES sözlüğünü kaynak koddan okur (paket içe aktarılmadan; motor kurulu olmasa da çalışır)."""
    with open(path, encoding='utf-8') as f:
        tree = ast.parse(f.read())
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(getattr(t, 'id', '') == 'ISOTOPES' for t in node.targets):
            return ast.literal_eval(node.value)
    raise SystemExit('ISOTOPES tablosu bulunamadı')


def render(table):
    rows = ',\n'.join(f'    {json.dumps(sym)}: {json.dumps([[int(a), float(m)] for a, m in iso])}'
                      for sym, iso in table.items())
    return ('/* Üretildi: tools/build_isotopes.py — elle düzenlemeyin.\n'
            ' * İzotop kütleleri (u; NIST AME2020). Her elementte ilk satır varsayılan (en bol) izotoptur.\n'
            ' * Kaynak: engines/driver/molview_qm/props/masses.py (frekans ve termokimya aynı kütleleri kullanır). */\n'
            '(function (root) {\n  \'use strict\';\n  const M3D = (root.M3D = root.M3D || {});\n'
            f'  const ISOTOPES = {{\n{rows},\n  }};\n'
            '  const defaultMass = (sym) => (ISOTOPES[sym] ? ISOTOPES[sym][0][1] : null);\n'
            '  const massOf = (sym, A) => {\n'
            '    const hit = (ISOTOPES[sym] || []).find((r) => r[0] === Number(A));\n'
            '    return hit ? hit[1] : null;\n  };\n'
            '  M3D.ISOTOPES = { table: ISOTOPES, defaultMass, massOf };\n'
            '  if (typeof module !== \'undefined\' && module.exports) module.exports = M3D.ISOTOPES;\n'
            '})(typeof window !== \'undefined\' ? window : globalThis);\n')


def main():
    table = load_table()
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(render(table))
    print(f'{len(table)} element → {OUT}')


if __name__ == '__main__':
    main()
