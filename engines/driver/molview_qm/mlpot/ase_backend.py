"""ASE uyumlu hesaplayıcıyla öğrenmeli kuvvet alanı.

Hesaplayıcı, model yanındaki tanım dosyasının (descriptor.py) 'import' ve 'factory' alanlarıyla
kurulur; böylece uygulama belirli bir kitaplığa bağlanmaz ve yeni modeller tanım dosyasıyla eklenir.
Enerji Eh'ye, kuvvetler Eh/bohr gradyanına çevrilir.
"""
import importlib
import os

import numpy as np

from ..errors import QMError
from ..units import BOHR_ANG
from . import descriptor

EH_EV = 27.211386245988


class AseCalc:
    def __init__(self, path, model=None):
        if not path or not os.path.exists(path):
            raise QMError('E_INPUT', 'Model dosyası bulunamadı', detail=path,
                          hint='Ayarlar › Hesap motorları bölümünden modeli yeniden gösterin')
        d = descriptor.find(path)
        mod, fac = d.get('import'), d.get('factory')
        if not mod or not fac:
            raise QMError('E_INPUT', 'Model tanım dosyası (mlpot.json) eksik',
                          detail=f'{path}: import/factory alanı yok',
                          hint='Modelin yanına tanım dosyasını koyun; ek paketle gelen modellerde hazır gelir')
        try:
            import ase  # noqa: F401
            from ase import Atoms
        except Exception as e:  # noqa: BLE001
            raise QMError('E_ENGINE', 'Öğrenmeli kuvvet alanı eki kurulu değil', detail=e,
                          hint='Ayarlar › Hesap motorları bölümünden eki kurun') from e
        try:
            m = importlib.import_module(str(mod))
            f = getattr(m, str(fac))
            self.calc = f(path, **(d.get('args') or {}))
        except Exception as e:  # noqa: BLE001 — model kitaplığı eksik ya da ağırlık okunamadı
            raise QMError('E_ENGINE', 'Model yüklenemedi', detail=e,
                          hint='Model dosyası ve tanım dosyası uyumlu mu bakın') from e
        self._Atoms = Atoms
        self.unit = str(d.get('unit') or 'eV')
        self.info = {'backend': 'ase', 'model': d.get('name') or (model or {}).get('name') or os.path.basename(path),
                     'unit': self.unit}
        if d.get('license'):
            self.info['license'] = str(d['license'])[:200]

    def compute(self, numbers, coords_bohr, charge=0, spin=0, need_grad=True):
        x = np.asarray(coords_bohr, dtype=float).reshape(-1, 3) * BOHR_ANG
        atoms = self._Atoms(numbers=list(numbers), positions=x)
        atoms.info['charge'] = int(charge)
        atoms.info['spin'] = int(spin)
        atoms.calc = self.calc
        try:
            e = float(atoms.get_potential_energy())
            g = -np.asarray(atoms.get_forces(), dtype=float) if need_grad else None
        except Exception as e2:  # noqa: BLE001
            raise QMError('E_ENGINE', 'Öğrenmeli kuvvet alanı hesabı başarısız', detail=e2) from e2
        k = 1.0 / EH_EV if self.unit == 'eV' else 1.0
        if g is not None:
            g = g * k * BOHR_ANG            # eV/Å → Eh/bohr
        return e * k, g
