"""Yetenek raporu: pakette hangi motorlar, yöntemler ve sürümler var.

Arayüz yalnızca burada "var" görünenleri sunar (bir bileşen bir platformda çalışmazsa
CI'daki selftest bunu yakalar ve ilgili yöntem burada görünmez).
"""
import importlib
import platform
import sys

from . import DRIVER_VERSION
from .paths import bin_path, pack_info


def _ver(mod):
    try:
        m = importlib.import_module(mod)
        return getattr(m, '__version__', None) or 'var'
    except Exception:  # noqa: BLE001 — eksik modül "yok" demektir
        return None


def report():
    versions = {
        'python': platform.python_version(),
        'numpy': _ver('numpy'),
        'scipy': _ver('scipy'),
        'pyscf': _ver('pyscf'),
        'geometric': _ver('geometric'),
        'tblite': _ver('tblite'),
        'dftd3': _ver('dftd3'),
        'dftd4': _ver('dftd4'),
        'basis_set_exchange': _ver('basis_set_exchange'),
        'pyscf_properties': None,
    }
    try:
        importlib.import_module('pyscf.prop')
        versions['pyscf_properties'] = 'var'
    except Exception:  # noqa: BLE001
        pass
    bins = {'xtb': bool(bin_path('xtb')), 'mopac': bool(bin_path('mopac'))}

    methods = []
    if versions['tblite']:
        methods += ['gfn2', 'gfn1']
    if bins['xtb']:
        methods += ['gfnff'] + ([] if versions['tblite'] else ['gfn2', 'gfn1'])
    if bins['mopac']:
        methods += ['pm7', 'pm6', 'pm6-d3h4', 'am1', 'pm3', 'rm1']
    if versions['pyscf']:
        methods += ['hf', 'dft']
    disp = [d for d, ok in (('d3zero', versions['dftd3']), ('d3bj', versions['dftd3']), ('d4', versions['dftd4'])) if ok]
    return {
        'driver': DRIVER_VERSION,
        'pack': pack_info(),
        'platform': {'system': platform.system(), 'machine': platform.machine(), 'python': sys.version.split()[0]},
        'versions': versions,
        'binaries': bins,
        'methods': methods,
        'dispersion': disp,
        'jobs': _jobs(),
        'functionals': _functionals(versions),
        'solvents': _solvents(versions, bins),
        'freq': {
            'analytic_hessian': bool(versions['pyscf']),
            'raman': bool(versions['pyscf_properties']),
            'ir': True,
        },
    }


def _solvents(versions, bins):
    """Yöntem ailesine göre kullanılabilen örtük çözücü modelleri ve çözücü adları."""
    from . import solvent
    out = {'ab_initio': [], 'tb': [], 'nddo': [], 'names': {}, 'smd_cds': None}
    if versions.get('pyscf'):
        out['ab_initio'] = list(solvent.MODELS_AB_INITIO)
        try:
            from pyscf.solvent._solvent_data import solvent_db
            out['smd_cds'] = 'yerlesik'
            out['names']['smd'] = sorted(k for k in solvent_db if k)
        except Exception:  # noqa: BLE001 — SMD yoksa listeden çıkar
            out['ab_initio'] = [m for m in out['ab_initio'] if m != 'smd']
    if versions.get('tblite') or bins.get('xtb'):
        out['tb'] = list(solvent.MODELS_TB)
        out['names']['alpb'] = sorted(solvent.ALPB)
        out['names']['gbsa'] = sorted(solvent.GBSA)
    if bins.get('mopac'):
        out['nddo'] = list(solvent.MODELS_NDDO)
    return out


def _jobs():
    try:
        from .job import TASKS, _load_tasks
        _load_tasks()
        return sorted(TASKS)
    except Exception:  # noqa: BLE001
        return []


def _functionals(versions):
    if not versions.get('pyscf'):
        return {}
    from .level import FUNCTIONALS
    out = {}
    for k, f in FUNCTIONALS.items():
        disp = [d for d in f[2] if d == 'none' or (d.startswith('d3') and versions.get('dftd3'))
                or (d == 'd4' and versions.get('dftd4'))]
        out[k] = {'label': f[0], 'disp': disp, 'builtin': f[5]}
    return out
