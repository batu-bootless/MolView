"""Katmanlı hesapta mikro yinelemeli iyileştirme.

Pahalı katmanın enerjisi yalnız iç bölgeye (model, ara katman ve sınır atomları) bağlıdır. Her adımda önce çevre, iç bölge
yerindeyken düşük düzeyde en küçüğüne getirilir; ardından iç bölge, çevresi gevşemiş enerjinin gradyanıyla bir adım atar.
Çevrenin gradyanı sıfır olduğundan bu, iç bölge gradyanının kendisidir. Böylece yüksek düzey hesap sayısı çevrenin
büyüklüğünden bağımsız kalır (Vreven ve ark., Mol. Phys. 104, 701 (2006)).

Elektronik gömmede çevre, son yüksek düzey hesabın nokta yüklere uyguladığı kuvveti de sabit bir terim olarak duyar."""
import numpy as np

from . import constraints as C, optimizer, progress
from .errors import QMError
from .units import BOHR_ANG

MICRO_ABOVE = 40            # çevrede bundan çok atom varsa mikro yineleme
MICRO_STEPS = 400


def usable(eng, nfixed=0):
    """Çevre atomlarının (dondurulmamış) sayısı mikro yinelemeye değer mi ve düşük katman ucuz mu."""
    from .level import BASIS_SET
    if getattr(eng, 'name', '') != 'oniom' or eng.terms[0][1].level['method'] in BASIS_SET:
        return False
    return eng.natoms - len(inner_atoms(eng)) - nfixed >= MICRO_ABOVE


def inner_atoms(eng):
    """Yüksek ve ara katman ile bunlara bağ atomuyla bağlı sınır atomları."""
    s = set()
    for part in [eng.model] + [t[2] for t in eng.terms if t[2] is not None]:
        s |= set(part.atoms) | {o for _, o in part.links}
    return sorted(s)


class Relaxed:
    """İç bölgenin koordinatlarına bağlı etkin enerji; optimizer.run_internal'a motor gibi verilir."""

    def __init__(self, eng, ctx, mol, constraints, conv):
        self.eng, self.level, self.natoms = eng, eng.level, 0
        fixed = {i for c in constraints if c['type'] in ('atom', 'xyz') for i in c['atoms']}
        inner = set(inner_atoms(eng)) | {i for c in constraints if c['type'] not in ('atom', 'xyz') for i in c['atoms']}
        self.inner = np.array(sorted(inner))
        self.env = np.array([i for i in range(len(mol.symbols)) if i not in inner and i not in fixed])
        self.frozen = [i for i in range(len(mol.symbols)) if i in inner or i in fixed]
        self.x = np.array(mol.coords, dtype=float)
        self.gmax = 0.5 * optimizer.CRITERIA[conv][2]
        self.push = None                                    # elektronik gömmede yüksek katmanın çevreye uyguladığı gradyan
        pos = {int(a): k for k, a in enumerate(self.inner)}
        keep = []
        for c in constraints:
            at = [pos[i] for i in c['atoms'] if i in pos]
            if at and (c['type'] in ('atom', 'xyz') or len(at) == len(c['atoms'])):
                keep.append(dict(c, atoms=at))
        self.constraints = C.to_text(keep) if keep else None
        self.steps = 0

    def full(self, xi):
        x = self.x.copy()
        x[self.inner] = xi
        return x

    def energy_gradient(self, xi, need_grad=True):
        x = self._relax(self.full(np.asarray(xi, dtype=float).reshape(-1, 3)))
        for _ in range(4 if self.eng.embed else 1):
            e, g = self.eng.energy_gradient(x, need_grad=True)
            if not self.eng.embed or np.abs(g[self.env]).max() < self.gmax:
                break
            # çevre, güncel kuvvetle yeniden dengelenir
            low = self.eng.terms[0][1]
            self.push = (g - low.energy_gradient(x)[1])[self.env]
            x = self._relax(x)
        self.x = x
        return e, g[self.inner]

    def _relax(self, x):
        """Çevreyi düşük düzeyde (ve varsa sabit kuvvet altında) L-BFGS ile en küçüğüne indirir."""
        from scipy.optimize import minimize
        low, env = self.eng.terms[0][1], self.env
        push = np.zeros((len(env), 3)) if self.push is None else self.push
        ref = x[env].copy()

        def fun(v):
            y = x.copy()
            y[env] = v.reshape(-1, 3)
            e, g = low.energy_gradient(y)
            self.steps += 1
            return e + float((push * (y[env] - ref)).sum()) / BOHR_ANG, (g[env] + push).ravel() / BOHR_ANG
        r = minimize(fun, ref.ravel(), jac=True, method='L-BFGS-B', options={'maxiter': MICRO_STEPS, 'maxfun': MICRO_STEPS, 'gtol': 0.6 * self.gmax / BOHR_ANG, 'ftol': 1e-13, 'maxcor': 20})
        out = x.copy()
        out[env] = r.x.reshape(-1, 3)
        return out


def run(eng, ctx, mol, conv, maxcycles, constraints, traj):
    """(yakınsadı mı, son koordinatlar, döngü sayısı, enerjiler)."""
    from .geom import Molecule
    red = Relaxed(eng, ctx, mol, constraints or [], conv)
    if not len(red.env):
        raise QMError('E_INPUT', 'Çevrede hareketli atom yok')
    progress.emit('status', msg=f'Çevre ({len(red.env)} atom) düşük katmanda gevşetiliyor')
    red.x = red._relax(red.x)                               # noqa: SLF001
    z = [mol.symbols[i] for i in red.inner]
    ne = Molecule(['H'], [[0, 0, 0]], 0, 2)                 # iç bölgenin elektron sayısı burada kullanılmaz
    ne.symbols, ne.coords, ne.charge, ne.mult = z, red.x[red.inner].tolist(), 0, 1
    ok, x, n, en = optimizer.run_internal(red, ctx, ne, conv, maxcycles, constraints=red.constraints, traj=traj, expand=lambda xi: red.x)
    return ok, red.x, n, en
