"""Öğrenmeli kuvvet alanı motoru: enerji ve gradyan eğitilmiş bir modelden gelir.

Model süreç başına bir kez yüklenir (havuzdaki her işçi kendi kopyasını yükler); konum değişince
yalnız yeni konumlar verilir. Hessian analitik değildir: hessian() None döner, sayısal yol
(props/hessian.py) devreye girer — gradyan ucuz olduğu için frekans hesabı da hızlıdır.

Elektronik büyüklükler (dipol, yük, orbital) bu motorda yoktur; isteyen özellikler sessizce
atlanmaz, görev katmanı yöntem ailesine bakar.
"""
import numpy as np

from ..errors import QMError
from ..units import BOHR_ANG
from .base import Engine

_CACHE = {}             # (arka uç, yol) → hesaplayıcı: aynı süreçte yeniden yüklenmez


def _calc(model):
    key = ((model or {}).get('backend') or 'auto', (model or {}).get('path') or '')
    c = _CACHE.get(key)
    if c is None:
        from .. import mlpot
        c = mlpot.load(model)
        _CACHE[key] = c
    return c


class MLPotEngine(Engine):
    name = 'mlpot'

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        super().__init__(ctx, level, mol, solvent, options)
        if self.solvent:
            raise QMError('E_UNSUP', 'Öğrenmeli kuvvet alanında çözücü modeli yok',
                          hint='Çözücüyü "Gaz fazı" yapın ya da çözücü moleküllerini açıkça ekleyin')
        self.model = dict(level.get('model') or {})
        self.calc = None
        self.e = None

    def energy_gradient(self, coords, need_grad=True):
        coords = np.asarray(coords, dtype=float).reshape(-1, 3)
        if self.calc is None:
            self.calc = _calc(self.model)
        e, g = self.calc.compute(self.mol.numbers, coords / BOHR_ANG,
                                 charge=self.mol.charge, spin=self.mol.spin, need_grad=need_grad)
        if not np.isfinite(e) or (g is not None and not np.all(np.isfinite(g))):
            raise QMError('E_ENGINE', 'Model sayısal olmayan değer döndürdü',
                          hint='Yapıyı ve modelin kapsadığı elementleri denetleyin')
        self.coords = coords
        self.e = float(e)
        return self.e, (np.asarray(g, dtype=float).reshape(-1, 3) if g is not None else None)

    def properties(self):
        out = {}
        if self.e is not None:
            out['energy'] = {'total_Eh': self.e}
        info = dict(getattr(self.calc, 'info', None) or {})
        if self.model.get('name') and not info.get('model'):
            info['model'] = self.model['name']
        if info:
            out['mlpot'] = info
        if info.get('backend') == 'stub':
            out['warnings'] = [{'code': 'W_MLPOT', 'msg': 'Sınama potansiyeli kullanıldı: sonuçlar kimyasal değildir',
                                'hint': 'Ayarlar › Hesap motorları bölümünden gerçek bir model gösterin'}]
        return out
