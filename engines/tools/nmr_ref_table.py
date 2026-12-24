"""NMR referans tablosunu (props/nmr_refs.py › TABLE) üretir.

Kullanım: <paket python> -I engines/tools/nmr_ref_table.py <yöntem>/<temel set> <bileşik> [iş parçacığı]
Çıktı: tek satır JSON {"key", "compound", "values"}.
"""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))


def main():
    xc, basis = sys.argv[1].split('/', 1)
    comp = sys.argv[2]
    os.environ['OMP_NUM_THREADS'] = sys.argv[3] if len(sys.argv) > 3 else '1'
    os.environ['OPENBLAS_NUM_THREADS'] = os.environ['MKL_NUM_THREADS'] = '1'
    from molview_qm import progress
    from molview_qm.job import Context
    from molview_qm.level import normalize
    from molview_qm.props import nmr_refs
    progress.emit = lambda *a, **k: None
    lv = {'method': 'hf', 'basis': basis} if xc == 'hf' else {'method': 'dft', 'xc': xc, 'basis': basis}
    lv = normalize(dict(lv, df=True, grid=4))
    with tempfile.TemporaryDirectory() as d:
        ctx = Context(d, {'resources': {'threads': int(os.environ['OMP_NUM_THREADS']), 'memMB': 4000}})
        v = nmr_refs.compute(ctx, lv, None, comp)
    print(json.dumps({'key': nmr_refs.level_key(lv, None), 'compound': comp, 'values': v}), flush=True)


if __name__ == '__main__':
    main()
