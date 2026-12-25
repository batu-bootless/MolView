"""Katmanlı hesapta mikro yinelemeli iyileştirme.

Pahalı katmanın enerjisi yalnız iç bölgeye (model, ara katman ve sınır atomları) bağlıdır. Her adımda önce çevre, iç bölge
yerindeyken düşük düzeyde en küçüğüne getirilir; ardından iç bölge, çevresi gevşemiş enerjinin gradyanıyla bir adım atar.
Çevrenin gradyanı sıfır olduğundan bu, iç bölge gradyanının kendisidir. Böylece yüksek düzey hesap sayısı çevrenin
büyüklüğünden bağımsız kalır (Vreven ve ark., Mol. Phys. 104, 701 (2006)).

Mekanik gömmede çevrenin en küçüğü yüksek katmanın yönteminden bağımsızdır. Bu yüzden pahalı yöntem (DFT ve ötesi) yerine modele
GFN2 konan ucuz katmanlı yüzey aynı çevreyi paylaşır, ikisinin farkı yalnız modele bağlıdır; katmansız iyileştirmedeki gibi
öğrenilir ve yüksek düzey gradyan sayısı birkaç kat azalır (optimizer.run_learned).

Yüksek katman da ucuzsa (GFN2, GFN-FF) mikro yinelemeye gerek yoktur: bütün atomlar aynı model Hessian'ıyla birlikte indirilir
(together). 300-500 atomlu ceplerde bu, iç bölge adımlarından 3-9 kat hızlıdır.

Elektronik gömmede çevre, son yüksek düzey hesabın nokta yüklere uyguladığı kuvveti de sabit bir terim olarak duyar."""
import numpy as np

from . import constraints as C, optimizer, progress
from .errors import QMError
from .units import BOHR_ANG

TOGETHER = 3                # bütün katmanlar ucuzsa: bir döngü olarak bildirilen adım sayısı
MICRO_ABOVE = 40            # çevrede bundan çok atom varsa mikro yineleme
MICRO_STEPS = 400
MICRO_LOOSE = 0.1, 2e-3     # iç bölge denge dışındayken çevre, iç gradyanın bu oranına dek gevşetilir (Eh/bohr, en çok)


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
        self.symbols = list(mol.symbols)
        self.gmax = 0.5 * optimizer.CRITERIA[conv][2]
        self.push = None                                    # elektronik gömmede yüksek katmanın çevreye uyguladığı gradyan
        pos = {int(a): k for k, a in enumerate(self.inner)}
        keep = []
        for c in constraints:
            at = [pos[i] for i in c['atoms'] if i in pos]
            if at and (c['type'] in ('atom', 'xyz') or len(at) == len(c['atoms'])):
                keep.append(dict(c, atoms=at))
        self.fixed, self.constraints = keep, C.to_text(keep) if keep else None
        self.field = 'çevre'                                # iç bölge boşlukta değil: net kuvveti sıfır olmak zorunda değildir
        self.at, self.frames = None, []                     # çevresi son gevşetilen iç yapı; yüksek düzeyde hesaplanan bütün yapılar
        self.steps, self.curv = 0, {}                       # curv: çevrenin eğriliği adımlar arasında taşınır
        self.pull = None                                    # iç bölgenin son en büyük gradyanı (kısıtlıysa hiç sıfırlanmaz: kullanılmaz)

    def full(self, xi):
        x = self.x.copy()
        x[self.inner] = xi
        return x

    def energy_gradient(self, xi, need_grad=True):  # noqa: ARG002
        e, g = self.on(self.eng, xi)
        self.frames.append((self.at, self.x))
        return e, g

    def on(self, eng, xi):
        """eng yüzeyinde (gerçek ya da ucuz katmanlı motor) çevresi gevşemiş enerji ve iç bölge gradyanı."""
        xi = np.array(xi, dtype=float).reshape(-1, 3)
        same = self.at is not None and np.array_equal(xi, self.at)      # iki yüzey aynı noktada aynı çevreyi görür
        x = self.x if same else self._relax(self.full(xi))
        for _ in range(4 if eng.embed else 1):
            e, g = eng.energy_gradient(x, need_grad=True)
            if not eng.embed or np.abs(g[self.env]).max() < max(self.gmax, self._goal()):
                break
            # çevre, güncel kuvvetle yeniden dengelenir
            low = eng.terms[0][1]
            self.push = (g - low.energy_gradient(x)[1])[self.env]
            x = self._relax(x)
        self.at, self.x, self.pull = xi, x, None if self.fixed else np.abs(g[self.inner]).max()
        return e, g[self.inner]

    def whole(self, xi):
        """Yüksek düzeyde hesaplanmış bir iç yapının, o andaki çevresiyle bütün molekülü."""
        return next((x for at, x in reversed(self.frames) if np.array_equal(at, xi)), self.x)

    def _goal(self):
        far = 0.0 if self.pull is None else min(MICRO_LOOSE[0] * self.pull, MICRO_LOOSE[1])
        return max(0.6 * self.gmax, far)

    def _relax(self, x):
        """Çevreyi düşük düzeyde (ve varsa sabit kuvvet altında) en küçüğüne indirir (fast/relax.py)."""
        from .fast import relax
        low, env = self.eng.terms[0][1], self.env
        ref = x[env].copy()

        def fun(y):
            e, g = low.energy_gradient(y)
            self.steps += 1
            if self.push is None:
                return e, g
            g = np.array(g)
            g[env] += self.push
            return e + float((self.push * (y[env] - ref)).sum()) / BOHR_ANG, g
        return relax.minimize(fun, x, env, self.symbols, self._goal(), MICRO_STEPS, self.curv)[0]


class _Cheap:
    """Relaxed'in yüksek katmanı GFN2 olan eşi; çevre ortaktır."""

    def __init__(self, red, ctx):
        import copy
        self.red, self.eng = red, None
        high = None if red.eng.embed else optimizer.cheap_engine(ctx, red.eng.model.mol, red.eng.high_level['method'])
        if high is not None:
            self.eng = copy.copy(red.eng)
            self.eng.high = high

    def energy_gradient(self, xi, need_grad=True):  # noqa: ARG002
        return self.red.on(self.eng, xi)


def _cheap_everywhere(eng, constraints):
    from .level import FORCEFIELD, TIGHT_BINDING
    methods = [eng.high.level['method']] + [t[1].level['method'] for t in eng.terms]
    return not eng.embed and all(m in TIGHT_BINDING or m in FORCEFIELD for m in methods) \
        and all(c['type'] == 'atom' and c.get('value') is None for c in constraints)


def together(eng, mol, conv, maxcycles, constraints, traj, emit=True):
    """Bütün hareketli atomlar birlikte. Dönüş run() gibi; ilerleyemezse yakınsadı=False ve son nokta."""
    from .fast import relax
    thr = optimizer.CRITERIA[conv]
    fixed = {i for c in constraints for i in c['atoms']}
    move = np.array([i for i in range(len(mol.symbols)) if i not in fixed])
    seen = {'step': 0, 'cycle': 0, 'x': None, 'e': None, 'shown': None}
    energies = []

    def check(x, e, g):
        gn = np.sqrt((g[move] ** 2).sum(1))
        met = {'grms': float(np.sqrt((gn ** 2).mean())), 'gmax': float(gn.max())}
        de = None if seen['e'] is None else e - seen['e']
        if seen['x'] is not None:
            d = np.sqrt(((x - seen['x'])[move] ** 2).sum(1))
            met.update(drms=float(np.sqrt((d ** 2).mean())), dmax=float(d.max()))
        flags = {'energy': de is not None and abs(de) < thr[0], 'grms': met['grms'] < thr[1], 'gmax': met['gmax'] < thr[2],
                 'drms': 'drms' in met and met['drms'] < thr[3], 'dmax': 'dmax' in met and met['dmax'] < thr[4]}
        ok = all(flags.values())
        if ok or seen['step'] % TOGETHER == 0:
            seen['cycle'] += 1
            energies.append(e)
            if emit:
                progress.emit('opt', cycle=seen['cycle'], E=e, dE=None if seen['shown'] is None else e - seen['shown'], converged=flags,
                              xyz=x.round(6).tolist(), **met)
            if traj:
                traj.add(x, f"cycle {seen['cycle']} E={e:.10f}")
            seen['shown'] = e
        seen.update(step=seen['step'] + 1, x=x, e=e)
        return ok or seen['cycle'] >= maxcycles

    x0 = np.array(mol.coords, dtype=float)
    try:
        x, *_ = relax.minimize(eng.energy_gradient, x0, move, list(mol.symbols), 0.0, 2 * TOGETHER * maxcycles, None, check)
    except QMError as e:
        if e.code != 'E_SCF' or seen['x'] is None:
            raise
        x = seen['x']                                       # bir adımda elektronik çözüm yakınsamadı: olağan yol oradan sürer
        return False, x, seen['cycle'], energies
    gn = np.sqrt((eng.energy_gradient(x)[1][move] ** 2).sum(1))
    return bool(gn.max() < thr[2] and np.sqrt((gn ** 2).mean()) < thr[1]), x, seen['cycle'], energies


def run(eng, ctx, mol, conv, maxcycles, constraints, traj):
    """(yakınsadı mı, son koordinatlar, döngü sayısı, enerjiler)."""
    from .geom import Z_OF, Molecule
    if _cheap_everywhere(eng, constraints or []):
        r = together(eng, mol, conv, maxcycles, constraints or [], traj)
        if r[0] or r[2] >= maxcycles:
            return r
        mol = mol.with_coords(r[1].tolist())
    red = Relaxed(eng, ctx, mol, constraints or [], conv)
    cheap = _Cheap(red, ctx)
    if cheap.eng is not None and _cheap_everywhere(cheap.eng, constraints or []):
        progress.emit('status', msg='Yapı önce GFN2 katmanlı yüzeyde gevşetiliyor')
        red.x = together(cheap.eng, mol, 'loose', maxcycles, constraints or [], None, emit=False)[1]
    if not len(red.env):
        raise QMError('E_INPUT', 'Çevrede hareketli atom yok')
    progress.emit('status', msg=f'Çevre ({len(red.env)} atom) düşük katmanda gevşetiliyor')
    red.x = red._relax(red.x)                               # noqa: SLF001
    z = [mol.symbols[i] for i in red.inner]
    odd = sum(Z_OF[a.lower()] for a in z) % 2               # iyileştirici yalnız simge ve koordinat kullanır; çokluk geçerli olsun yeter
    inner = Molecule(z, red.x[red.inner].tolist(), 0, 1 + odd)
    kw = dict(constraints=red.constraints, traj=traj, expand=red.whole)
    state, known = {}, []
    if cheap.eng is not None and len(z) <= optimizer.LEARN_ATOMS:
        x0 = np.asarray(inner.coords, dtype=float)
        first = (x0, *red.energy_gradient(x0))
        r = optimizer.run_learned(red, cheap, ctx, inner, first, conv, maxcycles, fixed=red.fixed, state=state, **kw)
        if r is not None:
            return r[0], red.whole(r[1]), r[2], r[3]
        known = [state.get('last') or first]                # öğrenen yol yürümedi: en iyi noktadan olağan yolla
        inner = inner.with_coords(known[0][0].tolist())
    ok, x, n, en = optimizer.run_internal(red, ctx, inner, conv, maxcycles, known=known, state=state, **kw)
    return ok, red.whole(x), n, en
