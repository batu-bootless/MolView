"""Ortak motor arayüzü.

energy_gradient(coords_ang) → (E [Eh], grad [Eh/Bohr], (N,3) numpy dizisi)
properties() → son hesaplanan geometrideki özellikler (sözlük; result.json'a yazılır)
native_opt: motorun kendi iyileştiricisi varsa True; optimize(...) onu çalıştırır.
"""
import numpy as np


class Engine:
    name = ''
    native_opt = False

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        self.ctx = ctx
        self.level = level
        self.mol = mol
        self.solvent = solvent if (solvent and solvent.get('model') not in (None, '', 'none')) else None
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

    def optimize(self, conv, maxcycles, on_cycle):
        raise NotImplementedError

    def files(self):
        """Motorun iş dizinine yazdığı dosyalar (ad, tür)."""
        return []

    def close(self):
        pass
