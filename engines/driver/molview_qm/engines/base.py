"""Ortak motor arayüzü.

energy_gradient(coords_ang) → (E [Eh], grad [Eh/Bohr], (N,3) numpy dizisi)
properties() → son hesaplanan geometrideki özellikler (sözlük; result.json'a yazılır)
dipole_au() → son hesaplanan geometride dipol (e·Bohr, sabit başlangıç noktası) ya da None
hessian() → son geometride analitik (H [Eh/Bohr², 3N×3N], APT ya da None) ya da None (yoksa sayısal)
native_opt: motorun kendi iyileştiricisi varsa True; optimize(...) onu çalıştırır.
solvent_family: motorun kabul ettiği çözücü modeli ailesi (molview_qm.solvent.resolve).
"""
import numpy as np


class Engine:
    name = ''
    native_opt = False
    solvent_family = None

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        from ..solvent import resolve
        self.ctx = ctx
        self.level = level
        self.mol = mol
        self.solvent = solvent if (solvent and solvent.get('model') not in (None, '', 'none', 'gas')) else None
        self.solv = resolve(self.solvent, self.solvent_family) if (self.solvent and self.solvent_family) else None
        self.options = options or {}
        self.coords = np.asarray(mol.coords, dtype=float)
        self.last = None  # son hesabın ham sonucu

    @property
    def natoms(self):
        return len(self.mol.symbols)

    def energy(self, coords=None):
        return self.energy_gradient(self.coords if coords is None else coords, need_grad=False)[0]

    def energy_gradient(self, coords, need_grad=True):
        raise NotImplementedError

    def properties(self):
        return {}

    def dipole_au(self):
        return None

    def hessian(self):
        return None

    def solvent_info(self):
        if not self.solv:
            return None
        return {k: self.solv.get(k) for k in ('model', 'label', 'name', 'eps') if self.solv.get(k) is not None}

    def optimize(self, conv, maxcycles, on_cycle):
        raise NotImplementedError

    def files(self):
        """Motorun iş dizinine yazdığı dosyalar (ad, tür)."""
        return []

    def close(self):
        pass
