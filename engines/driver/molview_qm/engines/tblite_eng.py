"""GFN1 / GFN2 sıkı bağlanma motoru (kütüphane arabirimi, süreç içinde).

Konum değişince hesaplayıcı yeniden kurulmaz, yalnızca konumlar güncellenir ve önceki dalga
fonksiyonu ilk tahmin olarak kullanılır.
"""
import numpy as np

from ..errors import QMError
from ..units import BOHR_ANG
from .base import Engine

EH_EV = 27.211386245988
EBOHR_DEBYE = 2.541746473  # e·Bohr → Debye
METHOD = {'gfn2': 'GFN2-xTB', 'gfn1': 'GFN1-xTB'}


class TBLiteEngine(Engine):
    name = 'tblite'
    solvent_family = 'tb'

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        super().__init__(ctx, level, mol, solvent, options)
        self.calc = None
        self.res = None
        self.etemp = float(self.options.get('etemp', 300.0))

    def _calc(self, coords_bohr):
        from tblite.interface import Calculator
        c = Calculator(METHOD[self.level['method']], np.asarray(self.mol.numbers),
                       coords_bohr, float(self.mol.charge), int(self.mol.spin))
        c.set('verbosity', 0)
        c.set('max-iter', int(self.options.get('maxiter', 250)))
        c.set('temperature', self.etemp * 3.166811563e-6)
        if self.solv:
            try:
                c.add(f"{self.solv['model']}-solvation", self.solv['engine_name'])
            except Exception as e:  # noqa: BLE001 — yöntem/çözücü için parametre yok
                raise QMError('E_UNSUP', f"{self.solv['label']} modelinde bu yöntem için çözücü parametresi yok",
                              detail=e, hint='GFN2 ya da ALPB modelini deneyin') from e
        return c

    def energy_gradient(self, coords, need_grad=True):
        coords = np.asarray(coords, dtype=float).reshape(-1, 3)
        xb = coords / BOHR_ANG
        try:
            if self.calc is None:
                self.calc = self._calc(xb)
            else:
                self.calc.update(positions=xb)
            self.res = self.calc.singlepoint(self.res) if self.res is not None else self.calc.singlepoint()
        except Exception as e:  # noqa: BLE001 — kütüphane hataları tek türde gelir
            msg = str(e)
            if 'converge' in msg.lower() or 'scf' in msg.lower():
                # Bir kez sıfırdan dene (kötü ilk tahmin)
                try:
                    self.calc = self._calc(xb)
                    self.res = self.calc.singlepoint()
                except Exception as e2:  # noqa: BLE001
                    raise QMError('E_SCF', 'Yarı-ampirik SCF yakınsamadı', detail=e2) from e2
            else:
                raise QMError('E_ENGINE', 'Yarı-ampirik hesap başarısız', detail=e) from e
        self.coords = coords
        e = float(self.res.get('energy'))
        g = np.asarray(self.res.get('gradient')).reshape(-1, 3) if need_grad else None
        return e, g

    def dipole_au(self):
        if self.res is None:
            return None
        return np.asarray(self.res.get('dipole'), dtype=float)

    def properties(self):
        r = self.res
        if r is None:
            return {}
        eps = np.asarray(r.get('orbital-energies'), dtype=float)
        occ = np.asarray(r.get('orbital-occupations'), dtype=float)
        orbs = {'spin': 'restricted'}
        if eps.ndim == 2:  # açık kabukta α/β ayrı gelebilir
            orbs = {'spin': 'unrestricted'}
            blocks = [('alpha', eps[0], occ[0]), ('beta', eps[1], occ[1])]
        else:
            blocks = [(None, eps, occ)]
        homos, lumos = [], []
        for name, e, o in blocks:
            filled = np.where(o > 1e-3)[0]
            empty = np.where(o <= 1e-3)[0]
            h = int(filled.max()) if len(filled) else None
            lu = int(empty.min()) if len(empty) else None
            b = {'eps_Eh': e.tolist(), 'occ': o.tolist(), 'homo': h, 'lumo': lu}
            if name:
                orbs[name] = b
            else:
                orbs.update(b)
            if h is not None:
                homos.append(e[h])
            if lu is not None:
                lumos.append(e[lu])
        if homos:
            orbs['homo_eV'] = float(max(homos)) * EH_EV
        if lumos:
            orbs['lumo_eV'] = float(min(lumos)) * EH_EV
        if homos and lumos:
            orbs['gap_eV'] = orbs['lumo_eV'] - orbs['homo_eV']
        mu = np.asarray(r.get('dipole'), dtype=float) * EBOHR_DEBYE
        out = {
            'energy': {'total_Eh': float(r.get('energy'))},
            'orbitals': orbs,
            'dipole_D': mu.tolist(),
            'charges': {'mulliken': np.asarray(r.get('charges'), dtype=float).tolist()},
            'electronic_temperature_K': self.etemp,
        }
        try:
            wbo = np.asarray(r.get('bond-orders'), dtype=float)
            if wbo.ndim == 3:  # son eksen spin kanalı
                wbo = wbo.sum(-1)
            n = wbo.shape[0]
            out['bond_orders'] = {'wiberg': [[i, j, round(float(wbo[i, j]), 4)]
                                             for i in range(n) for j in range(i + 1, n) if wbo[i, j] > 0.1]}
        except Exception:  # noqa: BLE001 — bağ dereceleri isteğe bağlı
            pass
        return out
