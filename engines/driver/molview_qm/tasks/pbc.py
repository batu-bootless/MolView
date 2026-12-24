"""Periyodik hesap: kristal, katman ya da zincirde HF/DFT (fast/pbc.py), bant yapısı, durum yoğunluğu, kuvvetler.

options: cell {lattice [[a],[b],[c]] Å, dim 3|2|1}, kmesh [n1, n2, n3], shift, quality 'fast'|'normal'|'fine', cutoff (Eh),
symmetry, smearing {kind 'gauss'|'fermi', width_eV}, moments [μB, …] (açık kabuk) ve total_moment, relax 'none'|'atoms'|'cell',
forces, bands {path [[{label, k}, …], …], points}, dos {kmesh}, density (yoğunluk küpü).
k noktaları verilen hücrenin ters örgüsünde kesirlidir. Enerjiler birim hücre başınadır.
"""
import numpy as np

from .. import progress
from ..errors import QMError
from ..geom import Z_OF, Molecule
from ..job import task
from ..level import functional, label, normalize
from ..units import BOHR_ANG, HARTREE_EV

BASES = ('gth-szv-molopt-sr', 'gth-dzvp-molopt-sr', 'gth-tzvp-molopt', 'gth-tzv2p-molopt', 'gth-szv', 'gth-dzvp', 'gth-tzvp', 'gth-tzv2p')
# örgü toplamı eşiği; ızgara kesme enerjisi (Eh) = çarpan × en keskin temel fonksiyonu üsteli.
# 32: enerji < 0,02 mEh / atom (elmas, LiF, MgO; tek nokta kaydırmasıyla ölçüldü), 20: < 0,2 mEh
PRECISION = {'fast': (1e-6, 20), 'normal': (1e-7, 32), 'fine': (1e-9, 60)}
VACUUM = 7.0            # Å: yoğunluğun boşluğa taşan kısmı için kalınlığa eklenen pay
GPA = 29421.02648       # Eh/bohr³ → GPa
N_M = 1556.893          # Eh/bohr² → N/m
NANO_N = 82.38723       # Eh/bohr → nN
MAX_BANDS_ABOVE = 24


def _bad(msg, hint=None, code='E_INPUT'):
    return QMError(code, msg, hint=hint)


class Structure:
    """Örgü (Å, satır vektörleri), kesirli koordinatlar, boyut."""

    def __init__(self, symbols, lattice, frac, dim):
        self.symbols, self.dim = list(symbols), dim
        self.lattice, self.frac = np.asarray(lattice, dtype=float), np.asarray(frac, dtype=float)

    @classmethod
    def from_options(cls, mol, opts):
        c = opts.get('cell') or {}
        try:
            a = np.array(c.get('lattice'), dtype=float).reshape(3, 3)
            dim = int(c.get('dim') or 3)
        except (TypeError, ValueError) as e:
            raise _bad('Birim hücre tanımı eksik ya da geçersiz', 'Yapıya hücre vektörleri verin') from e
        if dim not in (1, 2, 3) or not np.all(np.isfinite(a)) or abs(np.linalg.det(a)) < 0.5:
            raise _bad('Birim hücre tanımı geçersiz', 'Hücre vektörleri aynı düzlemde olmamalı')
        x = np.array(mol.coords, dtype=float)
        s = cls(mol.symbols, a, x @ np.linalg.inv(a), dim)
        s._vacuum()
        d = s.cart()[:, None] - s.cart()[None]
        f = d @ np.linalg.inv(s.lattice)
        r = np.linalg.norm((f - np.round(f)) @ s.lattice, axis=2) + 10 * np.eye(len(d))
        if r.min() < 0.4:
            i, j = np.unravel_index(r.argmin(), r.shape)
            raise _bad(f'{i + 1}. ve {j + 1}. atomlar üst üste ({r.min():.2f} Å)', 'Hücrenin iki yüzünde yinelenen atomları silin')
        return s

    def _vacuum(self):
        """Düşük boyutta boşluk yönleri dik ve yeterince uzun; yapı kutunun ortasında."""
        if self.dim == 3:
            return
        x, a = self.cart(), self.lattice.copy()
        if self.dim == 2:
            n = np.cross(a[0], a[1])
            n /= np.linalg.norm(n)
            z = x @ n
            h = max(abs(a[2] @ n), 2 * (np.ptp(z) + VACUUM))
            new = np.array([a[0], a[1], n * h])
            x = x + n * (h / 2 - 0.5 * (z.max() + z.min()))
        else:
            u = a[0] / np.linalg.norm(a[0])
            v = np.eye(3)[np.abs(u).argmin()]
            v = np.cross(u, v)
            v /= np.linalg.norm(v)
            w = np.cross(u, v)
            p, q = x @ v, x @ w
            size = 2 * (max(np.ptp(p), np.ptp(q)) + VACUUM)
            h = max(size, min(np.linalg.norm(a[1]), np.linalg.norm(a[2])))
            new = np.array([a[0], v * h, w * h])
            x = x + v * (h / 2 - 0.5 * (p.max() + p.min())) + w * (h / 2 - 0.5 * (q.max() + q.min()))
        self.lattice, self.frac = new, x @ np.linalg.inv(new)

    def cart(self):
        return self.frac @ self.lattice

    def scaled(self, s):
        """Periyodik yönleri s katına çıkmış yapı; boşluk yönünde atomlar arası uzaklıklar korunur."""
        a = self.lattice.copy()
        a[:self.dim] *= s
        return Structure(self.symbols, a, self.frac, self.dim)

    def moved(self, cart):
        return Structure(self.symbols, self.lattice, np.asarray(cart) @ np.linalg.inv(self.lattice), self.dim)

    def measure(self):
        """Hacim (bohr³), alan (bohr²) ya da uzunluk (bohr)."""
        a = self.lattice / BOHR_ANG
        if self.dim == 3:
            return abs(np.linalg.det(a))
        return float(np.linalg.norm(np.cross(a[0], a[1]))) if self.dim == 2 else float(np.linalg.norm(a[0]))


# Hartree–Fock çekirdek potansiyelinde değerlik elektronu sayısı temel setlerinkinden farklı olan elementler
HF_OTHER = {'Cu', 'Zn', 'Ag', 'Cd', 'Au', 'Pb', 'Bi'}


def pseudo_for(xc, method):
    if method == 'hf':
        return 'gth-hf-rev'
    if xc.startswith(('lda', 'svwn')):
        return 'gth-pade'
    if 'blyp' in xc or 'b3lyp' in xc:
        return 'gth-blyp'
    return 'gth-pbe'


def make_cell(st, basis, pseudo, quality='normal', cutoff=None, charge=0, mem=4000, mesh=None):
    from pyscf.pbc import gto
    from pyscf.pbc.gto import basis as bas, pseudo as pse
    precision, sharp = PRECISION[quality]
    bs, ps = {}, {}
    for s in sorted(set(st.symbols)):
        for name in dict.fromkeys(('gth-pbe' if pseudo == 'gth-hf-rev' and s in HF_OTHER else pseudo, 'gth-pbe')):
            try:
                ps[s] = pse.load(name, s)
                break
            except Exception:  # noqa: BLE001 — bu elementte yok
                continue
        try:
            bs[s] = bas.load(basis, s)
        except Exception:  # noqa: BLE001
            pass
    miss = sorted({s for s in st.symbols if s not in ps or s not in bs})
    if miss:
        raise _bad(f"{', '.join(miss)} için {basis_label(basis)} temel seti yok", 'Bütün elementleri kapsayan DZVP-MOLOPT-SR setini seçin', 'E_BASIS')
    c = gto.Cell()
    c.a, c.unit = st.lattice / BOHR_ANG, 'Bohr'
    c.atom = [[s, tuple(x)] for s, x in zip(st.symbols, st.cart() / BOHR_ANG)]
    c.basis, c.pseudo, c.charge, c.precision, c.verbose, c.max_memory = bs, ps, charge, precision, 0, mem
    c.spin = None
    if mesh is not None:
        c.mesh = [int(v) for v in mesh]
    else:
        top = max(e[0] for b in bs.values() for sh in b for e in sh[1:] if not isinstance(e, (int, float)))
        c.ke_cutoff = float(cutoff) if cutoff else sharp * float(top)
    c.build(dump_input=False, parse_arg=False)
    return c


def basis_label(b):
    return b.replace('gth-', '').upper() + ' (GTH)'


class Model:
    """Verilen yapı için kurulmuş çözücü; geometri ve hacim değişirken ayarları ve son yoğunluğu taşır."""

    def __init__(self, ctx, level, mol, opts):
        self.ctx, self.level, self.opts, self.charge = ctx, level, opts, mol.charge
        self.xc = 'HF' if level['method'] == 'hf' else functional(level['xc'])['xc']
        self.pseudo = pseudo_for(self.xc.lower(), level['method'])
        self.ncalc, self.rho, self.mesh = 0, None, None
        q = str(opts.get('quality') or 'normal')
        if q not in PRECISION:
            raise _bad(f'Bilinmeyen ızgara düzeyi: {q}')
        self.quality = q
        sm = opts.get('smearing') or {}
        self.smear = str(sm.get('kind') or 'gauss')
        self.sigma = float(sm.get('width_eV') or 0) / HARTREE_EV
        if self.smear not in ('gauss', 'fermi') or not 0 <= self.sigma < 0.2:
            raise _bad('Doluluk genişletmesi 0–5 eV arasında olmalı')
        self.moments = opts.get('moments')
        if self.moments is not None:
            self.moments = [float(v or 0) for v in self.moments]
            if len(self.moments) != len(mol.symbols):
                raise _bad('Manyetik moment sayısı atom sayısıyla aynı olmalı')
        try:
            self.kmesh = [max(1, min(40, int(v))) for v in (opts.get('kmesh') or [1, 1, 1])][:3]
        except (TypeError, ValueError) as e:
            raise _bad('k ağı üç tam sayı olmalı') from e

    def solver(self, st, mesh=None, conv=1e-7, tag=True):
        from ..fast import pbc
        cell = make_cell(st, self.level['basis'], self.pseudo, self.quality, self.opts.get('cutoff'), self.charge, self.ctx.mem_mb,
                         mesh if mesh is not None else self.mesh)
        kinds = [f'{s}{m:g}' for s, m in zip(st.symbols, self.moments)] if self.moments else list(st.symbols)
        box = pbc.Box(cell, st.dim, self.opts.get('symmetry', True) is not False, kinds)
        spin = None
        if self.moments is not None:
            spin = self.opts.get('total_moment')
            spin = 'free' if spin in (None, '') else float(spin)
        self.ncalc += 1

        def log(it, e, de, err):
            progress.emit('scf', calc=self.ncalc, iter=it, E=float(e), dE=None if de is None else float(de), gnorm=None if err is None else float(err))
        try:
            s = pbc.Solver(box, self.xc, self.kmesh, self.opts.get('shift') or (0, 0, 0), spin, self.moments, self.sigma, self.smear,
                           conv=conv, maxcycle=self.level['scf']['maxcycle'], max_memory=self.ctx.mem_mb, log=log)
        except ValueError as e:
            if 'perdelenmemiş' in str(e):
                raise _bad('Tam değişimli bu yöntem katman ve zincirlerde yapılmaz', 'HSE06 (perdelenmiş değişim) ya da PBE seçin', 'E_UNSUP') from e
            raise
        if s.nelec <= 0:
            raise _bad('Hücrede değerlik elektronu yok')
        rho = self.rho if self.rho is not None and self.rho.shape == (s.ns, 1 + s.deriv, box.ng) else None
        s.kernel(rho)
        if not s.converged:
            e = QMError('E_SCF', f'SCF {s.cycles} döngüde yakınsamadı', hint='Doluluk genişletmesi ekleyin, k ağını sıklaştırın ya da döngü sayısını artırın')
            raise e
        self.rho = s.rho
        lost = abs(float(s.rho[:, 0].sum()) * box.w - s.nelec)
        if lost > 0.02 * max(1, len(st.symbols)):
            raise QMError('E_SCF', f'Yoğunluk ızgarası elektron sayısını tutturamadı (fark {lost:.3f})', hint='Izgarayı "İnce" yapın')
        s.disp, s.disp_grad = self.dispersion(st)
        s.total = s.e_zero + s.disp if s.sigma > 0 else s.e_tot + s.disp
        return s

    def dispersion(self, st, grad=True):
        kind = self.level.get('disp') or 'none'
        zero = np.zeros((len(st.symbols), 3))
        if kind == 'none':
            return 0.0, zero
        z = np.array([Z_OF[s.lower()] for s in st.symbols])
        x, a = st.cart() / BOHR_ANG, st.lattice / BOHR_ANG
        per = np.arange(3) < st.dim
        f = functional(self.level['xc']) if self.level['method'] == 'dft' else {'d3': 'hf', 'd4': 'hf'}
        try:
            if kind == 'd4':
                from dftd4.interface import DampingParam, DispersionModel
                r = DispersionModel(z, x, lattice=a, periodic=per).get_dispersion(DampingParam(method=f['d4']), grad=True)
            else:
                from dftd3.interface import DispersionModel, RationalDampingParam, ZeroDampingParam
                p = (RationalDampingParam if kind == 'd3bj' else ZeroDampingParam)(method=f['d3'], atm=False)
                r = DispersionModel(z, x, lattice=a, periodic=per).get_dispersion(p, grad=True)
        except Exception as e:  # noqa: BLE001 — parametre yok
            raise _bad('Bu fonksiyonel için seçilen dispersiyon parametresi yok') from e
        return float(r['energy']), np.asarray(r['gradient']).reshape(-1, 3)

    def forces(self, s):
        g = s.gradient() + s.disp_grad
        return g - g.mean(axis=0)


# ---------------------------------------------------------------- geometri

def relax_atoms(model, st, s, conv, maxcycles=100):
    """Sabit hücrede atom konumları: BFGS, Kartezyen; simetri kuvvetlerden korunur."""
    lim = {'loose': 1.7e-3, 'normal': 4.5e-4, 'tight': 1.0e-4}.get(conv or 'normal', 4.5e-4)
    x = st.cart() / BOHR_ANG
    n = x.size
    h, trust = np.eye(n) * 0.25, 0.25
    g = model.forces(s)
    e, traj = s.total, []
    ok = False
    for it in range(1, maxcycles + 1):
        gm = float(np.sqrt((g ** 2).sum(1)).max())
        traj.append({'E': float(e), 'gmax': gm})
        progress.emit('opt', cycle=it, E=float(e), gmax=gm, grms=float(np.sqrt((g ** 2).mean())), xyz=np.round(st.cart(), 6).tolist())
        if gm < lim:
            ok = True
            break
        if it == maxcycles:
            break
        w, u = np.linalg.eigh(h)
        dx = -(u @ ((u.T @ g.ravel()) / np.maximum(np.abs(w), 0.02)))
        big = np.abs(dx).max()
        dx *= min(1.0, trust / big)
        new = st.moved((x + dx.reshape(-1, 3)) * BOHR_ANG)
        s2 = model.solver(new, s.box.mesh)
        g2 = model.forces(s2)
        pred = g.ravel() @ dx + 0.5 * dx @ h @ dx
        ratio = (s2.total - e) / pred if pred < 0 else 0
        y, k = (g2 - g).ravel(), h @ dx
        if y @ dx > 0.1 * (dx @ k):
            h = h + np.outer(y, y) / (y @ dx) - np.outer(k, k) / (dx @ k)
        if s2.total > e + 1e-5:                              # yükseldi: adımı küçült, yeni eğrilikle yeniden dene
            trust = max(0.02, 0.4 * min(trust, np.abs(dx).max()))
            model.rho = s.rho
            continue
        trust = min(0.6, 1.6 * trust) if ratio > 0.6 else trust
        st, s, x, g, e = new, s2, x + dx.reshape(-1, 3), g2, s2.total
    return st, s, g, {'converged': ok, 'cycles': len(traj), 'steps': traj, 'limit': lim}


def birch(v, e):
    """Üçüncü derece Birch–Murnaghan: E, V^(−2/3)'ün üçüncü derece çokterimlisi. Dönen: (V0, E0, B0, B0')."""
    x = np.asarray(v) ** (-2.0 / 3.0)
    c = np.polyfit(x, e, 3)
    r = np.roots(np.polyder(c))
    r = [float(q.real) for q in r if abs(q.imag) < 1e-9 and q.real > 0 and np.polyval(np.polyder(c, 2), q.real) > 0]
    if not r:
        return None
    x0 = min(r, key=lambda q: abs(q - np.mean(x)))
    v0 = x0 ** -1.5
    d2, d3 = np.polyval(np.polyder(c, 2), x0), np.polyval(np.polyder(c, 3), x0)
    b0 = v0 * 4.0 / 9.0 * x0 ** 5 * d2                    # V d²E/dV²; (dx/dV)² = 4/9 x⁵, dE/dx = 0
    return v0, float(np.polyval(c, x0)), b0, 4.0 + 2.0 / 3.0 * x0 * d3 / d2


def relax_cell(model, st, points=7, span=0.06):
    """Örgü sabiti: periyodik yönler birlikte ölçeklenir, atomların kesirli yerleri sabit; hal denklemi uydurulur."""
    info, centre = None, 1.0
    seen = {}
    for attempt in range(4):
        scale = [centre * (1 + d) ** (1.0 / st.dim) for d in np.linspace(-span, span, points)]
        if model.mesh is None:                               # bütün hacimlerde aynı ızgara
            big = make_cell(st.scaled(max(scale)), model.level['basis'], model.pseudo, model.quality, model.opts.get('cutoff'), model.charge)
            model.mesh = [int(v) for v in big.mesh]
        for i, c in enumerate(scale):
            k = round(c, 6)
            if k in seen:
                continue
            progress.emit('status', msg=f'Hal denklemi: {len(seen) + 1}. hacim hesaplanıyor')
            t = st.scaled(c)
            seen[k] = (t.measure(), model.solver(t, conv=1e-8).total)
        pts = sorted(seen[round(c, 6)] for c in scale)
        v, e = np.array(pts).T
        if st.dim == 3:
            fit = birch(v, e)
        else:
            c = np.polyfit(v, e, 3)
            r = [float(q.real) for q in np.roots(np.polyder(c)) if abs(q.imag) < 1e-9 and np.polyval(np.polyder(c, 2), q.real) > 0]
            v0 = min(r, key=lambda q: abs(q - v.mean())) if r else None
            fit = None if v0 is None else (v0, float(np.polyval(c, v0)), v0 * float(np.polyval(np.polyder(c, 2), v0)), None)
        if fit and v[0] < fit[0] < v[-1]:
            info = fit
            break
        # en küçük uçta: aralığı o yana kaydır
        centre *= (1 + (span * 1.2 if e.argmin() > points // 2 else -span * 1.2)) ** (1.0 / st.dim)
    if info is None:
        raise QMError('E_OPT', 'Hal denkleminde en küçük nokta bulunamadı', hint='Başlangıç örgü sabitini deneysel değere yaklaştırın')
    v0, e0, b0, bp = info
    s0 = (v0 / st.measure()) ** (1.0 / st.dim)
    unit, fac = {3: ('GPa', GPA), 2: ('N/m', N_M), 1: ('nN', NANO_N)}[st.dim]
    k = BOHR_ANG ** st.dim
    fit, x = _eos_fit(v, e, st.dim), np.linspace(v[0], v[-1], 61)
    eos = {'curve': {'v': (x * k).tolist(), 'E': fit(x).tolist()}, 'v': (v * k).tolist(), 'E': e.tolist(), 'v0': v0 * k, 'E0': e0, 'modulus': b0 * fac, 'unit': unit, 'bp': bp, 'scale': s0, 'dim': st.dim,
           'fit_rms_mEh': float(np.sqrt(np.mean((fit(v) - e) ** 2)) * 1000)}
    return st.scaled(s0), eos


def _eos_fit(v, e, dim):
    c = np.polyfit(v ** (-2.0 / 3.0) if dim == 3 else v, e, 3)
    return lambda q: np.polyval(c, q ** (-2.0 / 3.0) if dim == 3 else q)


# ---------------------------------------------------------------- bant ve durum yoğunluğu

def _reference(s, extra=()):
    """(metal mi, spin başına dolu bant sayısı, VBM, CBM listeleri). extra: ek (E[spin][k, bant], k) kümeleri."""
    sets = [([np.array([s.e[sp][k][:min(len(x) for x in s.e[sp])] for k in range(len(s.k.w))]) for sp in range(s.ns)], s.k.k)] + list(extra)
    occ = []
    for sp in range(s.ns):
        n = {int(round(o.sum() / s.cap)) for o in s.occ[sp]}
        occ.append(n.pop() if len(n) == 1 else None)
    metal = None in occ or s.sigma > 0 and s.gap < 1e-3
    vbm, cbm = (-np.inf, None, None), (np.inf, None, None)
    direct = np.inf
    if not metal:
        for ev, ks in sets:
            for sp in range(s.ns):
                n = occ[sp]
                hi = ev[sp][:, n - 1] if n > 0 else np.full(len(ks), -np.inf)
                lo = ev[sp][:, n] if n < ev[sp].shape[1] else np.full(len(ks), np.inf)
                i, j = int(np.argmax(hi)), int(np.argmin(lo))
                if hi[i] > vbm[0] + 1e-9:
                    vbm = (float(hi[i]), ks[i], sp)
                if lo[j] < cbm[0] - 1e-9:
                    cbm = (float(lo[j]), ks[j], sp)
        for ev, ks in sets:
            top = np.max([ev[sp][:, occ[sp] - 1] if occ[sp] else np.full(len(ks), -np.inf) for sp in range(s.ns)], axis=0)
            bot = np.min([ev[sp][:, occ[sp]] for sp in range(s.ns)], axis=0)
            direct = min(direct, float((bot - top).min()))
        if cbm[0] - vbm[0] < 1e-4:
            metal = True
    return metal, occ, vbm, cbm, direct


def band_path(opts):
    """Seçenekteki yol [[{label, k}, …], …] → (parçalar [[(etiket, k)]], ortalama parça uzunluğuna düşen nokta sayısı) ya da None."""
    b = opts.get('bands') or {}
    path = b.get('path') or []
    if not path:
        return None
    try:
        n = max(4, min(200, int(b.get('points') or 30)))
        segs = [[(str(p.get('label') or '')[:12], np.array(p['k'], dtype=float).reshape(3)) for p in seg] for seg in path]
    except (KeyError, TypeError, ValueError) as e:
        raise _bad('Bant yolu geçersiz', 'Her nokta bir etiket ve üç kesirli koordinat içermeli') from e
    if any(len(s) < 2 for s in segs) or sum(len(s) for s in segs) > 80:
        raise _bad('Bant yolunun her parçasında en az iki nokta olmalı')
    return segs, n


def run_bands(s, segs, npts):
    ks, xs, marks, x0 = [], [], [], 0.0
    lens = [np.linalg.norm((q[1] - p[1]) @ s.box.b) for seg in segs for p, q in zip(seg[:-1], seg[1:])]
    ref = np.mean([v for v in lens if v > 0] or [1.0])
    for seg in segs:
        for i, (p, q) in enumerate(zip(seg[:-1], seg[1:])):
            ln = float(np.linalg.norm((q[1] - p[1]) @ s.box.b))
            m = max(3, int(round(npts * ln / ref)))
            if i == 0:
                marks.append({'label': p[0], 'x': round(x0, 6), 'k': p[1].tolist(), 'start': True})
                ks.append(p[1])
                xs.append(x0)
            for t in np.arange(1, m + 1) / m:
                ks.append(p[1] + t * (q[1] - p[1]))
                xs.append(x0 + t * ln)
            x0 += ln
            marks.append({'label': q[0], 'x': round(x0, 6), 'k': q[1].tolist()})
    ks = np.array(ks)
    uniq, inv = np.unique(np.round(ks, 9), axis=0, return_inverse=True)
    progress.emit('status', msg=f'Bant yapısı hesaplanıyor ({len(uniq)} k noktası)')
    ev = [e[np.ravel(inv)] for e in s.bands(uniq)]
    return ev, ks, np.array(xs), marks


def _where(k, marks):
    """k noktasının okunur yeri: özel nokta, iki özel nokta arası ya da kesirli koordinat."""
    if k is None:
        return ''
    k = np.asarray(k, dtype=float)
    if np.abs(k).max() < 1e-6:
        return 'Γ'
    for m in marks:
        d = k - np.array(m['k'])
        if np.abs(d - np.round(d)).max() < 1e-4:
            return m['label']
    for a, b in zip(marks[:-1], marks[1:]):
        if b.get('start'):
            continue
        p, q = np.array(a['k']), np.array(b['k'])
        t = float((k - p) @ (q - p) / max((q - p) @ (q - p), 1e-12))
        if 0 < t < 1 and np.abs(p + t * (q - p) - k).max() < 1e-4:
            return f"{a['label']}–{b['label']} ({t:.2f})"
    return '(' + ', '.join(f'{v:.3f}' for v in k) + ')'


def run_dos(s, kmesh):
    """Yoğun ağda özdeğerler ve Löwdin izdüşümleri: gruplar eşdeğer atom kümesi × açısal momentum."""
    from ..fast import pbc
    km = pbc.KMesh(s.box, kmesh, use_ops=True, trim=False)
    progress.emit('status', msg=f'Durum yoğunluğu hesaplanıyor ({len(km.k)} k noktası)')
    ev, vec = s.bands(km.k, vectors=True)
    cell = s.cell
    cls = np.arange(cell.natm)
    for o in s.box.ops:
        cls = np.minimum(cls, cls[o[2]])
    for _ in range(3):
        for o in s.box.ops:
            cls = np.minimum(cls, cls[o[2]])
    lab = cell.ao_labels(fmt=False)
    groups, index = [], {}
    gi = np.empty(cell.nao_nr(), dtype=int)
    for i, (a, sym, nl, _) in enumerate(lab):
        ang = ''.join(ch for ch in nl if ch.isalpha())[:1]
        key = (int(cls[a]), ang)
        if key not in index:
            index[key] = len(groups)
            groups.append({'el': cell.atom_pure_symbol(a), 'l': ang, 'atoms': sorted(int(j) + 1 for j in np.where(cls == cls[a])[0])})
        gi[i] = index[key]
    nb = ev[0].shape[1]
    pr = np.zeros((s.ns, len(km.k), nb, len(groups)))
    for sp, k, c, ov in vec:
        w, u = np.linalg.eigh(ov)
        y = np.abs((u * np.sqrt(np.maximum(w, 0))) @ (u.conj().T @ c)) ** 2
        for g in range(len(groups)):
            pr[sp, k, :c.shape[1], g] = y[gi == g].sum(axis=0)
    return ev, km.w, groups, pr


# ---------------------------------------------------------------- iş

@task('pbc')
def periodic(ctx, step, mol):
    raw = dict(step.get('level') or {})
    raw.setdefault('basis', 'gth-dzvp-molopt-sr')
    level = normalize(raw)
    if level['method'] not in ('hf', 'dft'):
        raise _bad('Periyodik hesap HF ve DFT ile yapılır', 'DFT ve PBE seçin', 'E_UNSUP')
    if level['basis'].lower() not in BASES:
        raise _bad(f"Periyodik hesapta {level['basis']} temel seti kullanılmaz", 'GTH temel setlerinden birini seçin', 'E_UNSUP')
    if step.get('solvent') and (step['solvent'].get('model') or 'none') != 'none':
        raise _bad('Periyodik hesapta örtük çözücü yok', 'Gaz fazı seçin', 'E_UNSUP')
    if level['method'] == 'dft' and functional(level['xc'])['builtin']:
        raise _bad(f"{functional(level['xc'])['label']} periyodik hesapta sunulmuyor", 'PBE, r²SCAN ya da HSE06 seçin', 'E_UNSUP')
    opts = dict(step.get('options') or {})
    st = Structure.from_options(mol, opts)
    model = Model(ctx, level, mol, opts)
    path = band_path(opts)
    res = {'level': level, 'method_label': label(dict(level, basis='def2-svp')).split('/')[0] + '/' + basis_label(level['basis']), 'natoms': len(st.symbols),
           'charge': mol.charge, 'mult': mol.mult, 'files': []}
    out = {'dim': st.dim, 'kmesh': model.kmesh[:st.dim] + [1] * (3 - st.dim), 'pseudo': model.pseudo.upper(), 'basis': basis_label(level['basis'])}
    warnings = []
    relax = str(opts.get('relax') or 'none')
    if relax == 'cell':
        st, out['eos'] = relax_cell(model, st, max(5, min(15, int(opts.get('eos_points') or 7))))
    progress.emit('status', msg='Elektron yoğunluğu hesaplanıyor')
    s = model.solver(st, conv=1e-7 if relax != 'atoms' else 1e-8)
    grad = None
    if relax == 'atoms' and len(st.symbols) > 1:
        st, s, grad, out['opt'] = relax_atoms(model, st, s, opts.get('convergence'), max(1, min(500, int(opts.get('maxcycles') or 100))))
        res['converged'] = out['opt']['converged']
        if not res['converged']:
            warnings.append({'code': 'W_OPT_CONV', 'msg': f"Atom konumları {out['opt']['cycles']} adımda tam yakınsamadı"})
    elif opts.get('forces'):
        progress.emit('status', msg='Kuvvetler hesaplanıyor')
        grad = model.forces(s)
    if s.auto_sigma and s.gap * HARTREE_EV < 0.5:            # aralık sonra açıldıysa genişletme sonucu etkilemez
        warnings.append({'code': 'W_PBC_METAL', 'msg': 'Bant aralığı kapandı: metalik doluluk için 0,1 eV Gauss genişletmesi uygulandı'})
    if s.removed:
        warnings.append({'code': 'W_PBC_LINDEP', 'msg': f'Temel sette doğrusal bağımlılık: {s.removed} fonksiyon çıkarıldı'})

    extra, bands, marks = [], None, []
    if path:
        ev, ks, xs, marks = run_bands(s, *path)
        extra.append((ev, ks))
        bands = (ev, ks, xs)
    dos = None
    want = opts.get('dos')
    if want:
        km = (want.get('kmesh') if isinstance(want, dict) else None) or [2 * n if n > 1 else 1 for n in out['kmesh']]
        dos = run_dos(s, km)
        out['dos_kmesh'] = [int(v) if i < st.dim else 1 for i, v in enumerate(km)]
    metal, occ, vbm, cbm, direct = _reference(s, extra)
    ref = max(s.mu) if metal else vbm[0]
    top = max([o for o in occ if o is not None] or [int(np.ceil(s.nelec / 2)) + 4]) + MAX_BANDS_ABOVE

    def ev_list(a):
        return [[None if not np.isfinite(v) else round(float(v), 4) for v in row] for row in np.asarray(a)[:, :top] * HARTREE_EV]
    if bands:
        ev, ks, xs = bands
        out['bands'] = {'x': np.round(xs, 6).tolist(), 'k': np.round(ks, 6).tolist(), 'marks': marks, 'E': [ev_list(e) for e in ev]}
    if dos:
        ev, w, groups, pr = dos
        out['dos'] = {'w': np.round(w, 10).tolist(), 'E': [ev_list(e) for e in ev], 'groups': groups,
                      'proj': [[[[round(float(v), 4) for v in b] for b in k[:top]] for k in sp] for sp in pr], 'cap': s.cap}
    p = s.populations()
    out.update({
        'lattice': np.round(st.lattice, 8).tolist(), 'measure': st.measure() * BOHR_ANG ** st.dim, 'volume_A3': abs(np.linalg.det(st.lattice)),
        'nk': len(s.k.w), 'nk_full': int(np.prod(s.k.n)), 'nops': len(s.k.ops), 'mesh': [int(v) for v in s.box.mesh], 'nao': s.nao, 'nelec': s.nelec,
        'cutoff_Eh': float(min((np.pi * n / np.linalg.norm(v)) ** 2 / 2 for n, v in zip(s.box.mesh, s.box.a))),
        'metal': bool(metal), 'fermi_eV': float(max(s.mu) if metal else 0.5 * (vbm[0] + cbm[0])) * HARTREE_EV, 'ref_eV': float(ref) * HARTREE_EV,
        'sigma_eV': s.sigma * HARTREE_EV, 'smear': s.smear if s.sigma > 0 else None, 'vacuum_ref': st.dim < 3, 'cycles': s.cycles,
        'charges': np.round(s.box.z - p.sum(axis=0), 5).tolist(),
    })
    if s.ns == 2:
        out['moments'] = np.round(p[0] - p[1], 5).tolist()
        out['total_moment'] = float((p[0] - p[1]).sum())
    if not metal:
        out['gap'] = {'value_eV': (cbm[0] - vbm[0]) * HARTREE_EV, 'direct_eV': direct * HARTREE_EV, 'direct': bool(direct - (cbm[0] - vbm[0]) < 5e-5),
                      'vbm_eV': vbm[0] * HARTREE_EV, 'cbm_eV': cbm[0] * HARTREE_EV, 'vbm_at': _where(vbm[1], marks), 'cbm_at': _where(cbm[1], marks),
                      'vbm_spin': vbm[2], 'cbm_spin': cbm[2]}
    if grad is not None:
        res['gradient_EhBohr'] = np.round(grad, 10).tolist()
        gn = np.sqrt((grad ** 2).sum(1))
        res['force_max'], res['force_rms'] = float(gn.max()), float(np.sqrt((gn ** 2).mean()))
    res['energy'] = {'total_Eh': float(s.total), 'scf_Eh': float(s.e_tot), 'disp_Eh': float(s.disp)}
    if s.sigma > 0:
        res['energy'].update(free_Eh=float(s.e_free + s.disp), internal_Eh=float(s.e_int + s.disp))
    out['parts_Eh'] = {k: float(v) for k, v in s.parts.items()}
    if opts.get('density'):
        _density_cube(ctx, st, s)
        res['cubes'] = [{'name': 'density.cube', 'kind': 'density', 'label': 'Elektron yoğunluğu'}]
        res['files'].append({'name': 'density.cube', 'kind': 'cube'})
    res['pbc'] = out
    x = st.cart()
    end = Molecule(st.symbols, x.tolist(), mol.charge, mol.mult)
    cellline = ' '.join(f'{v:.8f}' for v in st.lattice.ravel())
    with open(ctx.path('final.xyz'), 'w', encoding='utf-8') as f:
        f.write(end.xyz(f'Lattice="{cellline}" Properties=species:S:1:pos:R:3 pbc="{" ".join("T" if i < st.dim else "F" for i in range(3))}" E={s.total:.10f}'))
    res['geometry'] = 'final.xyz'
    res['atoms'] = [[sy, *np.round(c, 8).tolist()] for sy, c in zip(st.symbols, x)]
    res['files'].insert(0, {'name': 'final.xyz', 'kind': 'geometry'})
    progress.emit('file', name='final.xyz', kind='geometry')
    if warnings:
        res['warnings'] = warnings
        for w in warnings:
            progress.emit('warn', **w)
    ctx.prev_level = level
    return res, end


def _density_cube(ctx, st, s):
    """Hücrenin ızgarasındaki elektron yoğunluğu, Gauss küp biçimi (eğik eksenli olabilir)."""
    m, a = s.box.mesh, s.box.a
    rho = s.rho[:, 0].sum(axis=0).reshape(m)
    k = [max(1, int(np.ceil(n / 80))) for n in m]            # çok ince ızgara seyreltilir
    k = [q if n % q == 0 else 1 for n, q in zip(m, k)]
    rho = rho[::k[0], ::k[1], ::k[2]]
    with open(ctx.path('density.cube'), 'w', encoding='utf-8') as f:
        f.write('MolView\nElektron yogunlugu (birim hucre)\n')
        f.write(f'{len(st.symbols):5d}{0:12.6f}{0:12.6f}{0:12.6f}\n')
        for n, v in zip(rho.shape, a):
            f.write(f'{n:5d}' + ''.join(f'{q / n:12.6f}' for q in v) + '\n')
        for sy, x in zip(st.symbols, st.cart() / BOHR_ANG):
            f.write(f'{Z_OF[sy.lower()]:5d}{0:12.6f}' + ''.join(f'{q:12.6f}' for q in x) + '\n')
        for row in rho.reshape(-1, rho.shape[2]):
            for i in range(0, len(row), 6):
                f.write(''.join(f'{v:13.5E}' for v in row[i:i + 6]) + '\n')
