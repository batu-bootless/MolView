"""Yardımcı işler: bitmiş bir hesabın dizininde, kaydedilmiş dalga işlevinden ek çıktı üretir.

İstek dosyası (hesap dizininde, ör. aux-cubes.json):
  {"schema": 1, "kind": "cubes", "items": ["homo", "lumo", "density", "esp_mapped"],
   "grid": "medium", "wavefunction": "wfn.h5", "resources": {"threads": 4, "memMB": 2000}}
Sonuç: aynı adla .result.json ve stdout'ta {"ev": "aux", "ok": true, "cubes": [...]} olayı.
"""
import json
import os
import re

from . import progress
from .errors import QMError

NAME_RE = re.compile(r'^[\w.-]{1,80}$')


def run_aux(req_path):
    req_path = os.path.abspath(req_path)
    workdir = os.path.dirname(req_path)
    try:
        with open(req_path, encoding='utf-8') as f:
            req = json.load(f)
    except (OSError, ValueError) as e:
        raise QMError('E_INPUT', 'Yardımcı iş dosyası okunamadı', detail=e) from e
    if req.get('schema') != 1:
        raise QMError('E_INPUT', 'Desteklenmeyen yardımcı iş sürümü')

    def path(name):
        if not isinstance(name, str) or not NAME_RE.match(name) or name.startswith('.'):
            raise QMError('E_INPUT', 'Geçersiz dosya adı')
        return os.path.join(workdir, name)

    res = req.get('resources') or {}
    threads = str(max(1, int(res.get('threads') or 1)))
    for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
        os.environ[k] = threads
    os.environ['PYSCF_MAX_MEMORY'] = str(max(500, int(res.get('memMB') or 2000)))
    kind = req.get('kind')
    if kind != 'cubes':
        raise QMError('E_UNSUP', f'Bilinmeyen yardımcı iş: {kind}')
    wfn_path = path(req.get('wavefunction') or 'wfn.h5')
    if not os.path.isfile(wfn_path):
        raise QMError('E_INPUT', 'Bu hesapta kaydedilmiş dalga işlevi yok',
                      hint='Yüzeyler HF ve DFT hesaplarında üretilir; hesabı yeniden çalıştırın')
    from pyscf import lib
    lib.num_threads(int(threads))
    from .props import cubes
    wfn = cubes.Wavefunction.from_chk(wfn_path)
    out = cubes.generate(wfn, req.get('items'), req.get('grid') or 'medium', path, title='MolView')
    result = {'schema': 1, 'ok': True, 'kind': kind, 'cubes': out}
    tmp = req_path[:-5] + '.result.json.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(progress._clean(result), f, ensure_ascii=False)
    os.replace(tmp, req_path[:-5] + '.result.json')
    progress.emit('aux', **result)
    return result
