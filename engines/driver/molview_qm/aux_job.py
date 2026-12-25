"""Yardımcı işler: bitmiş bir hesabın dizininde, kaydedilmiş dalga işlevinden ek çıktı üretir.

İstek dosyası (hesap dizininde, ör. aux-cubes.json):
  {"schema": 1, "kind": "cubes", "items": ["homo", "lumo", "density", "esp_mapped"],
   "grid": "medium" | {"spacing": 0.2, "margin": 6} (bohr), "wavefunction": "wfn.h5", "resources": {"threads": 4, "memMB": 2000}}
Sonuç: aynı adla .result.json ve stdout'ta {"ev": "aux", "ok": true, "cubes": [...]} olayı.
"""
import json
import os
import re

from . import progress
from .errors import QMError
from .job import set_threads

NAME_RE = re.compile(r'^[\w.-]{1,80}$')


def _solvent(job_path):
    """Hesabın son adımındaki örtük çözücü (kovuk yüzeyi için); gaz fazında None."""
    from .engines.pyscf_eng import PySCFEngine
    from .solvent import resolve
    try:
        with open(job_path, encoding='utf-8') as f:
            steps = json.load(f).get('steps') or []
        sv = next((s['solvent'] for s in reversed(steps) if s.get('solvent')), None)
        return resolve(sv, PySCFEngine.solvent_family) if sv and sv.get('model') not in (None, '', 'none', 'gas') else None
    except (OSError, ValueError, KeyError, AttributeError, QMError):
        return None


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
    set_threads(threads)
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
    dm1 = path('nmr-dm1.npy')
    if os.path.isfile(dm1):
        from .props import fields
        wfn.dm1 = fields.load_dm1(dm1, wfn.mol.nao_nr())
    out = cubes.generate(wfn, req.get('items'), req.get('grid') or 'medium', path, title='MolView',
                         solvent=_solvent(os.path.join(workdir, 'job.json')))
    result = {'schema': 1, 'ok': True, 'kind': kind, 'cubes': out}
    tmp = req_path[:-5] + '.result.json.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(progress._clean(result), f, ensure_ascii=False)
    os.replace(tmp, req_path[:-5] + '.result.json')
    progress.emit('aux', **result)
    return result
