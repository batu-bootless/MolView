"""Periyodik HF/DFT: Gauss temel seti + düzlem dalga yardımcı ızgarası (GTH sözde potansiyelleri).

Lippert, Hutter, Parrinello, Mol. Phys. 92, 477 (1997) yaklaşımı. Birim hücre başına, atomik birimle:
    E = Σ_k w_k Tr D_k(T + V_nl) + ∫ρ V_yerel + ½∫∫ρ v ρ + E_xc[ρ, ∇ρ, τ] + E_çekirdek − T·S
Hartree, yerel potansiyel ve ∇ρ düzgün ızgarada FFT ile; fonksiyonelin potansiyeli ızgaradaki enerjinin tam türevidir
(v = v_ρ − ∇·v_∇ρ), bu yüzden kuvvetler sayısal türevle örtüşür. Hız: temel fonksiyonlarının ızgara değerleri bir kez
hesaplanıp küçük bloklarda saklanır; yoğunluk dolu Bloch orbitallerinden toplanır; k noktaları uzay grubuyla ve zaman
tersinmesiyle azaltılır, yoğunluk ızgarada simetriklenir.

Boyut: 3 → olağan Coulomb (G = 0 dışarıda); 2 (c boşluk) ve 1 (b, c boşluk) → kesilmiş Coulomb (Ismail-Beigi, Phys. Rev. B
73, 233103 (2006); Rozzi ve ark., Phys. Rev. B 73, 205119 (2006)): görüntüler birbirini görmez, vakum düzeyi 0'dır.
Tam değişim (HF, melez) çift yoğunlukların FFT'siyle; G + q = 0 terimi Madelung sabitiyle ya da perdelenmiş çekirdeğin sınırıyla.
"""
import itertools

import numpy as np
import scipy.fft
import scipy.special
from pyscf import lib
from pyscf.dft import libxc, numint

from .par import nthreads, pmap

AO_EPS = 1e-9           # |φ|√(hücre hacmi) bundan küçükse temel fonksiyonu blokta atlanır
LINDEP = 1e-8           # örtüşme özdeğeri eşiği
BRICK = 14              # blok kenarı (ızgara noktası)


# ---------------------------------------------------------------- simetri

def _nice(n, mult=1):
    """n'den küçük olmayan, 2·3·5·7 çarpanlı ve mult'a bölünen en küçük tamsayı."""
    n = int(np.ceil(n / mult - 1e-9))
    while True:
        m = n
        for p in (2, 3, 5, 7):
            while m % p == 0:
                m //= p
        if m == 1:
            return n * mult
        n += 1


def space_group(lattice, frac, kinds, dim=3, tol=4e-3):
    """Yapıyı kendine götüren (W, t) işlemleri: x' = W x + t (kesirli sütun vektörleri). kinds: atom türü etiketleri.

    lattice satır vektörleri (bohr), tol bohr. Boşluk yönü periyodik yönlerle karışmaz."""
    a = np.asarray(lattice, dtype=float)
    met = a @ a.T
    x = np.asarray(frac, dtype=float)
    kinds = np.asarray(kinds)
    per = np.arange(3) < dim
    scale = np.sqrt(np.diag(met))
    cols = []
    for j in range(3):                                      # W'nin sütunu: a_j'nin görüntüsü, uzunluğu korunur
        rng = [(-1, 0, 1) if (i == j or (per[i] and per[j]) or (not per[i] and not per[j])) else (0,) for i in range(3)]
        cols.append([np.array(c) for c in itertools.product(*rng) if abs(np.array(c) @ met @ np.array(c) - met[j, j]) < 1e-3 * met[j, j]])
    ops = []
    vals, count = np.unique(kinds, return_counts=True)
    ref = np.where(kinds == vals[count.argmin()])[0]
    lim = tol / scale
    for c0, c1, c2 in itertools.product(*cols):
        w = np.stack([c0, c1, c2], axis=1)
        if abs(abs(np.linalg.det(w)) - 1) > 1e-6 or np.abs(w.T @ met @ w - met).max() > 1e-3 * met.max():
            continue
        y = x @ w.T
        for r in ref:
            t = (x[r] - y[ref[0]]) % 1.0
            q = snap(t)
            t = (np.round(t * q) / q) % 1.0 if q else t
            d = y[:, None] + t - x[None]
            d -= np.round(d)
            ok = np.all(np.abs(d) < lim, axis=2) & (kinds[:, None] == kinds[None])
            if ok.any(axis=1).all():
                ops.append((w, t, ok.argmax(axis=1)))
    return ops


def snap(t):
    """Kesirli ötelemenin paydası (1, 2, 3, 4, 6, 8, 12); ızgaraya oturmuyorsa 0."""
    for q in (1, 2, 3, 4, 6, 8, 12):
        if np.abs(t * q - np.round(t * q)).max() < 2e-3:
            return q
    return 0


# ---------------------------------------------------------------- hücre, ızgara, Coulomb

class Box:
    """Hücre, FFT ızgarası, ters uzay ve Coulomb çekirdeği. lattice ve coords bohr."""

    def __init__(self, cell, dim=3, symmetry=True, kinds=None, mesh=None):
        self.cell, self.dim = cell, dim
        self.a = np.asarray(cell.lattice_vectors())
        self.vol = abs(np.linalg.det(self.a))
        self.b = 2 * np.pi * np.linalg.inv(self.a).T
        self.xyz = cell.atom_coords()
        self.frac = self.xyz @ np.linalg.inv(self.a)
        self.z = cell.atom_charges().astype(float)
        self.kinds = [cell.atom_symbol(i) for i in range(cell.natm)] if kinds is None else list(kinds)
        ops = space_group(self.a, self.frac, self.kinds, dim) if symmetry else []
        ops = [o for o in ops if snap(o[1])] or [(np.eye(3, dtype=int), np.zeros(3), np.arange(cell.natm))]
        m = np.asarray(mesh if mesh is not None else cell.mesh, dtype=int)
        if len(ops) > 1:
            link = np.any([o[0] != 0 for o in ops], axis=0)
            q = [int(np.lcm.reduce([snap(o[1][i:i + 1]) for o in ops])) for i in range(3)]
            for i in range(3):
                g = [j for j in range(3) if link[i, j] or link[j, i] or i == j]
                for j in g:                                 # simetriyle bağlı eksenlerin ızgarası eşit
                    q[i] = int(np.lcm(q[i], q[j]))
                m[i] = max(m[j] for j in g)
            m = np.array([_nice(m[i], q[i]) for i in range(3)])
        else:
            m = np.array([_nice(v) for v in m])
        self.mesh = m
        self.ops = [o for o in ops if self._fits(o)]
        self.ng = int(np.prod(m))
        self.w = self.vol / self.ng
        f = [scipy.fft.fftfreq(n, 1.0 / n) for n in m]
        f[2] = f[2][:m[2] // 2 + 1].copy()
        f[2] = np.abs(f[2])                                 # rfftn: son eksende artı yarı
        self.hkl = np.stack(np.meshgrid(*f, indexing='ij'), axis=-1).reshape(-1, 3)
        self.g = self.hkl @ self.b
        self.g2 = np.einsum('gx,gx->g', self.g, self.g)
        nz = m[2]
        self.mult = np.where((self.hkl[:, 2] == 0) | ((nz % 2 == 0) & (self.hkl[:, 2] == nz // 2)), 1.0, 2.0)
        self.odd = np.zeros(len(self.g), dtype=bool)        # Nyquist: tek türevde 0 alınır
        for i in range(3):
            if m[i] % 2 == 0:
                self.odd |= np.abs(self.hkl[:, i]) == m[i] // 2
        self.v = self.coulomb(self.g)
        self.orbit = self._orbits()
        self.phase = np.exp(-1j * self.g @ self.xyz.T)      # (G, atom): e^{-iG·R}
        # Nyquist düzlemlerinde gerçel dizinin dönüşümü gibi davransın: ±n/2 bileşenlerinin ortalaması
        if self.odd.any():
            h = self.hkl[self.odd]
            s = v = 0
            axes = [i for i in range(3) if m[i] % 2 == 0]
            for sg in itertools.product((1, -1), repeat=len(axes)):
                f2 = np.ones_like(h)
                for i, q in zip(axes, sg):
                    f2[:, i] = np.where(np.abs(h[:, i]) == m[i] // 2, q, 1)
                s = s + np.exp(-1j * ((h * f2) @ self.b) @ self.xyz.T)
                v = v + self.coulomb((h * f2) @ self.b)
            self.phase[self.odd] = s / 2 ** len(axes)
            self.v[self.odd] = v / 2 ** len(axes)

    def _fits(self, op):
        m = self.mesh
        r = op[0] * m[:, None] / m[None]
        t = op[1] * m
        return np.abs(r - np.round(r)).max() < 1e-6 and np.abs(t - np.round(t)).max() < 1e-6

    def grid_map(self, op, mesh=None, shift=False):
        """Izgara noktası n → S(n) sırası; shift=True ise hücre kayması da (n×3)."""
        m = self.mesh if mesh is None else np.asarray(mesh)
        n = np.indices(tuple(m)).reshape(3, -1)
        w = np.round(op[0] * m[:, None] / m[None]).astype(int)
        y = w @ n + np.round(op[1] * m).astype(int)[:, None]
        s = np.floor_divide(y, m[:, None])
        y -= s * m[:, None]
        i = np.ravel_multi_index(tuple(y), tuple(m))
        return (i, s.T) if shift else i

    def _orbits(self):
        if len(self.ops) < 2:
            return None
        rep = np.arange(self.ng)
        for o in self.ops:
            np.minimum(rep, self.grid_map(o), out=rep)
        _, inv, cnt = np.unique(rep, return_inverse=True, return_counts=True)
        return inv, cnt

    def symmetrize(self, f):
        """Skaler alanın grup ortalaması (son eksen ızgara)."""
        if self.orbit is None:
            return f
        inv, cnt = self.orbit
        g = f.reshape(-1, self.ng)
        return np.stack([(np.bincount(inv, x) / cnt)[inv] for x in g]).reshape(f.shape)

    def symmetrize_vectors(self, f):
        """Atom kuvvetlerinin grup ortalaması."""
        if len(self.ops) < 2:
            return f
        ai = np.linalg.inv(self.a)
        out = np.zeros_like(f)
        for w, _, perm in self.ops:
            r = ai @ w.T @ self.a                           # kartezyen satır vektörünü döndürür
            out[perm] += f @ r
        return out / len(self.ops)

    def fft(self, f):
        """Gerçel alan → G bileşenleri (f(r) = Σ_G f_G e^{iGr})."""
        sh = f.shape[:-1]
        return scipy.fft.rfftn(f.reshape(*sh, *self.mesh), axes=(-3, -2, -1), workers=nthreads()).reshape(*sh, -1) / self.ng

    def ifft(self, f):
        sh = f.shape[:-1]
        m = self.mesh
        return scipy.fft.irfftn(f.reshape(*sh, m[0], m[1], m[2] // 2 + 1), s=tuple(m), axes=(-3, -2, -1), workers=nthreads()).reshape(*sh, -1) * self.ng

    def dot(self, x, y):
        """Σ_G x* y (bütün G üzerinden; yarı küme katlılığıyla)."""
        return float(np.real(np.sum(self.mult * np.conj(x) * y)))

    def ig(self, x):
        """Vektör alanın / türevin çarpanı iG; Nyquist bileşenleri 0."""
        return 1j * np.where(self.odd, 0, x) * self.g.T

    def coulomb(self, g):
        """Coulomb çekirdeğinin Fourier bileşeni (kesilmiş çekirdekler dahil); 3B'de G = 0 için 0."""
        g2 = np.einsum('gx,gx->g', g, g)
        z = g2 < 1e-12
        with np.errstate(divide='ignore', invalid='ignore'):
            v = 4 * np.pi / g2
        if self.dim == 3:
            v[z] = 0
            return v
        if self.dim == 2:
            zc = np.linalg.norm(self.a[2]) / 2
            gz = np.abs(g @ (self.a[2] / (2 * zc)))
            gp = np.sqrt(np.maximum(g2 - gz ** 2, 0))
            v = v * (1 - np.exp(-gp * zc) * np.cos(gz * zc))
            v[z] = -2 * np.pi * zc ** 2
            return v
        rc = min(np.linalg.norm(self.a[1]), np.linalg.norm(self.a[2])) / 2
        gx = np.abs(g @ (self.a[0] / np.linalg.norm(self.a[0])))
        gp = np.sqrt(np.maximum(g2 - gx ** 2, 0))
        ax = gx < 1e-8
        sp = scipy.special
        with np.errstate(divide='ignore', invalid='ignore'):
            f = np.where(ax, 1 - sp.j0(gp * rc) - gp * rc * np.log(rc) * sp.j1(gp * rc),
                         1 + gp * rc * sp.j1(gp * rc) * sp.k0(gx * rc) - gx * rc * sp.j0(gp * rc) * sp.k1(gx * rc))
        v = v * f
        v[z] = -np.pi * rc ** 2 * (2 * np.log(rc) - 1)
        return v

    # ------------------------------------------------ çekirdekler
    def vloc_atom(self, ia):
        """Atomun yerel sözde potansiyeli (G), hücre hacmine bölünmemiş, faz hariç."""
        pp = self.cell._pseudo[self.cell.atom_symbol(ia)]
        r, n, c = pp[1:4]
        x = self.g2 * r * r
        e = np.exp(-0.5 * x)
        v = -self.z[ia] * self.v * e
        if self.dim == 3:
            v[self.g2 < 1e-12] = 2 * np.pi * self.z[ia] * r * r
        p = sum(ck * f for ck, f in zip(c[:n], (1.0, 3 - x, 15 - 10 * x + x * x, 105 - 105 * x + 21 * x * x - x ** 3)))
        return v + (2 * np.pi) ** 1.5 * r ** 3 * e * p

    def vloc(self):
        done, out = {}, 0
        for ia in range(self.cell.natm):
            s = self.cell.atom_symbol(ia)
            if s not in done:
                done[s] = self.vloc_atom(ia)
            out = out + self.phase[:, ia] * done[s]
        return out / self.vol

    def nuclear(self, grad=False):
        """Çekirdek–çekirdek enerjisi (ve türevi): Gauss yükleriyle ayrılmış toplam; her boyutta aynı Coulomb çekirdeğiyle."""
        gmax = min(np.pi * n / np.linalg.norm(v) for n, v in zip(self.mesh, self.a))
        eta = gmax / 8.6
        al = eta / np.sqrt(2)
        k = self.v * np.exp(-self.g2 / (2 * eta ** 2))
        s = self.phase @ self.z
        e = 0.5 / self.vol * self.dot(s, k * s) - (self.z ** 2).sum() * eta / np.sqrt(2 * np.pi)
        if self.dim == 3:
            e -= np.pi / (2 * al ** 2 * self.vol) * self.z.sum() ** 2
        rc = 6.2 / al
        h = 1.0 / np.linalg.norm(np.linalg.inv(self.a), axis=0)
        r = [range(-int(np.ceil(rc / h[i])) - 1, int(np.ceil(rc / h[i])) + 2) if i < self.dim else (0,) for i in range(3)]
        t = np.array(list(itertools.product(*r))) @ self.a
        d = self.xyz[:, None, None] - self.xyz[None, :, None] + t[None, None]
        dist = np.linalg.norm(d, axis=3)
        ok = (dist > 1e-8) & (dist < rc)
        q = self.z[:, None, None] * self.z[None, :, None]
        with np.errstate(divide='ignore', invalid='ignore'):
            f = np.where(ok, scipy.special.erfc(al * dist) / dist, 0)
        e += 0.5 * (q * f).sum()
        if not grad:
            return float(e)
        with np.errstate(divide='ignore', invalid='ignore'):
            df = np.where(ok, -(f + 2 * al / np.sqrt(np.pi) * np.exp(-(al * dist) ** 2)) / dist ** 2, 0)
        de = np.einsum('abt,abtx->ax', q * df, d)
        x = self.mult * k * np.conj(s)
        for a in range(len(self.z)):
            de[a] += np.real((x * self.phase[:, a] * -1j) @ self.g) * self.z[a] / self.vol
        return float(e), de


# ---------------------------------------------------------------- k noktaları

class KMesh:
    """Monkhorst–Pack ağı; simetriyle azaltılmış noktalar, ağırlıklar ve tam ağa geri dönüş."""

    def __init__(self, box, n, shift=(0, 0, 0), use_ops=True, trim=True):
        n = [max(1, int(v)) if i < box.dim else 1 for i, v in enumerate(n)]
        self.n = n
        s = np.array([0.5 if v and m > 1 else 0.0 for v, m in zip(shift, n)])
        full = np.array(list(itertools.product(*[range(v) for v in n])), dtype=float)
        full = (full + s) / n
        full -= np.round(full - 1e-9)
        self.full = full
        key = {tuple(np.round((k % 1.0) * 5040).astype(int) % 5040): i for i, k in enumerate(full)}

        def where(k):
            return key.get(tuple(np.round((k % 1.0) * 5040).astype(int) % 5040))
        ops = []
        for o in (box.ops if use_ops else box.ops[:0]):
            wi = np.round(np.linalg.inv(o[0])).astype(int)
            m = [where(k @ wi) for k in full]
            if None not in m:
                ops.append((o, m))
        if not ops:
            e = (np.eye(3, dtype=int), np.zeros(3), np.arange(box.cell.natm))
            ops = [(e, list(range(len(full))))]
        if len(ops) < len(box.ops) and use_ops and trim:             # yoğunluk da yalnız bu alt grupla simetriklenir
            box.ops = [o for o, _ in ops]
            box.orbit = box._orbits()
        neg = [where(-k) for k in full]
        trs = None not in neg
        src = -np.ones(len(full), dtype=int)
        how = [None] * len(full)
        ibz = []
        for i in range(len(full)):
            if src[i] >= 0:
                continue
            ibz.append(i)
            for io, (_, m) in enumerate(ops):
                j = m[i]
                if src[j] < 0:
                    src[j], how[j] = len(ibz) - 1, (io, False)
                if trs and src[neg[j]] < 0:
                    src[neg[j]], how[neg[j]] = len(ibz) - 1, (io, True)
        self.ops = [o for o, _ in ops]
        self.src, self.how = src, how
        self.k = full[ibz]
        self.w = np.bincount(src, minlength=len(ibz)) / len(full)
        self.abs = self.k @ box.b
        self.gamma = len(full) == 1 and np.abs(full).max() < 1e-12


# ---------------------------------------------------------------- temel fonksiyonları

class Orbitals:
    """Bloch temel fonksiyonlarının ızgara değerleri, bloklar halinde: (nokta sıraları, fonksiyon sıraları, φ[k][bileşen, fonk, nokta])."""

    def __init__(self, box, kpts, deriv=0, mesh=None, keep=True, single=False):
        self.box, self.kpts, self.deriv = box, np.reshape(kpts, (-1, 3)), deriv
        self.mesh = box.mesh if mesh is None else np.asarray(mesh)
        self.real = len(self.kpts) == 1 and np.abs(self.kpts).max() < 1e-12
        self.dtype = (np.float32 if single else np.float64) if self.real else (np.complex64 if single else np.complex128)
        self.parts = self._parts()
        self.store = pmap_omp(self._eval, self.parts) if keep else None

    def _parts(self):
        cut = [np.array_split(np.arange(n), max(1, int(np.ceil(n / BRICK)))) for n in self.mesh]
        out = []
        for x, y, z in itertools.product(*cut):
            out.append((x[:, None, None] * self.mesh[1] + y[None, :, None]) * self.mesh[2] + z[None, None, :])
        return [p.ravel() for p in out]

    def _eval(self, part):
        cell = self.box.cell
        n = np.stack(np.unravel_index(part, tuple(self.mesh)), axis=1)
        xyz = (n / self.mesh) @ self.box.a
        nc = (1, 4, 10)[self.deriv]
        v = cell.pbc_eval_gto('GTOval_sph' + (f'_deriv{self.deriv}' if self.deriv else ''), xyz, kpts=self.kpts)
        v = [np.asarray(x).reshape(nc, len(part), -1) for x in v]
        big = np.max([np.abs(x).max(axis=(0, 1)) for x in v], axis=0)
        idx = np.where(big * np.sqrt(self.box.vol) > AO_EPS)[0]
        return part, idx, [np.ascontiguousarray(x[:, :, idx].transpose(0, 2, 1), dtype=self.dtype) for x in v]

    def each(self, fn):
        """fn(nokta sıraları, fonksiyon sıraları, φ) bütün bloklarda; sonuçlar sırayla."""
        if self.store is not None:
            return pmap(lambda s: fn(*s), self.store)
        return pmap_omp(lambda p: fn(*self._eval(p)), self.parts)

    @staticmethod
    def bytes_needed(box, nk, deriv=0):
        """Üst sınır (eleme sayılmadan)."""
        return box.ng * box.cell.nao_nr() * nk * (8 if nk == 1 else 16) * (1, 4, 10)[deriv]


def pmap_omp(fn, items):
    """pmap; kitaplığın OpenMP bölgeleri çağıran iş parçacığında tek çekirdeğe iner."""
    def one(x):
        lib.num_threads(1)
        return fn(x)
    n = nthreads()
    if n == 1 or len(items) == 1:
        return [fn(x) for x in items]
    return pmap(one, items, n)


# ---------------------------------------------------------------- doluluk

def occupations(e, w, nelec, sigma=0.0, kind='gauss', cap=2.0):
    """e: [spin][k][bant], w: k ağırlıkları. Dönen: (doluluklar aynı düzende, μ, −TS, boşluk). cap: durum başına elektron."""
    flat = np.concatenate([np.asarray(x) for es in e for x in es])
    wt = np.concatenate([np.full(len(x), wk) for es in e for x, wk in zip(es, w)])
    if sigma <= 0:
        order = np.argsort(flat, kind='stable')
        c = np.cumsum(cap * wt[order])
        i = int(np.searchsorted(c, nelec - 1e-9))
        homo = flat[order[i]]
        lumo = flat[order[i + 1]] if i + 1 < len(flat) else homo
        full = abs(c[i] - nelec) < 1e-8 and lumo - homo > 1e-6
        mu = 0.5 * (homo + lumo) if full else homo
        occ = [[np.where(np.asarray(x) <= mu, cap, 0.0) for x in es] for es in e]
        return occ, mu, 0.0, (lumo - homo if full else 0.0)
    f, s = _smear(kind)
    lo, hi = flat.min() - 20 * sigma, flat.max() + 20 * sigma
    for _ in range(200):
        mu = 0.5 * (lo + hi)
        if (cap * wt * f((flat - mu) / sigma)).sum() > nelec:
            hi = mu
        else:
            lo = mu
    ts = -sigma * float((cap * wt * s((flat - mu) / sigma)).sum())
    occ = [[cap * f((np.asarray(x) - mu) / sigma) for x in es] for es in e]
    below, above = flat[flat <= mu], flat[flat > mu]
    return occ, mu, ts, float(above.min() - below.max()) if len(above) and len(below) else 0.0


def _smear(kind):
    if kind == 'fermi':
        def f(x):
            return scipy.special.expit(-x)

        def s(x):
            p = np.clip(f(x), 1e-300, 1)
            q = np.clip(1 - f(x), 1e-300, 1)
            return -(p * np.log(p) + q * np.log(q))
        return f, s
    return (lambda x: 0.5 * scipy.special.erfc(x)), (lambda x: np.exp(-np.minimum(x * x, 700)) / (2 * np.sqrt(np.pi)))


# ---------------------------------------------------------------- SCF

class Solver:
    """Kendiyle tutarlı alan. spin: None (kapalı) ya da hücredeki α − β farkı ('free': serbest)."""

    def __init__(self, box, xc='pbe', kmesh=(1, 1, 1), shift=(0, 0, 0), spin=None, moments=None, sigma=0.0, smear='gauss',
                 conv=1e-8, maxcycle=100, max_memory=4000, log=None):
        self.box, self.cell, self.xc = box, box.cell, xc
        self.ns = 1 if spin is None else 2
        self.spin, self.moments = spin, moments
        self.sigma, self.smear, self.auto_sigma = sigma, smear, False
        self.conv, self.maxcycle, self.mem, self.log = conv, maxcycle, max_memory, log
        self.nelec = float(self.cell.atom_charges().sum() - self.cell.charge)
        hf = xc.upper() == 'HF'
        self.kind = 'HF' if hf else libxc.xc_type(xc)
        if self.kind not in ('HF', 'LDA', 'GGA', 'MGGA'):
            raise ValueError(xc)
        self.omega, self.alpha, self.hyb = (0.0, 1.0, 1.0) if hf else numint.NumInt().rsh_and_hybrid_coeff(xc)
        if not self.omega:
            self.alpha = self.hyb
        self.exact = abs(self.hyb) > 1e-10 or abs(self.alpha) > 1e-10
        self.k = KMesh(box, kmesh, shift)
        self.deriv = 1 if self.kind == 'MGGA' else 0
        self.nao = self.cell.nao_nr()
        self.cap = 2.0 / self.ns
        self.mo, self.xc_now = None, (xc, self.kind)
        self._setup()

    # ------------------------------------------------ değişmeyen matrisler
    def one_electron(self, kabs):
        from pyscf.pbc.gto.pseudo import pp_int
        s = self.cell.pbc_intor('int1e_ovlp', hermi=1, kpts=kabs)
        t = self.cell.pbc_intor('int1e_kin', hermi=1, kpts=kabs)
        v = np.asarray(pp_int.get_pp_nl(self.cell, kabs)).reshape(len(kabs), self.nao, self.nao)
        return [np.asarray(x) for x in s], [np.asarray(x) + y for x, y in zip(t, v)]

    def _setup(self):
        need = Orbitals.bytes_needed(self.box, len(self.k.k), self.deriv) / 1e6
        self.single = need > 0.35 * self.mem
        self.s, self.h = self.one_electron(self.k.abs)
        self.x = pmap(self._orth, self.s)
        self.removed = max(self.nao - x.shape[1] for x in self.x)
        self.ao = Orbitals(self.box, self.k.abs, self.deriv, keep=need < (3.0 if self.single else 1.0) * self.mem, single=self.single)
        self.vloc = self.box.vloc()
        self.enn = self.box.nuclear()
        if self.exact:
            self.fock = Exchange(self)

    @staticmethod
    def _orth(s):
        w, u = np.linalg.eigh(s)
        ok = w > LINDEP
        return u[:, ok] / np.sqrt(w[ok])

    # ------------------------------------------------ yoğunluk ve potansiyel
    def density(self, coeff):
        """coeff[spin][k]: √(ağırlık·doluluk) ile çarpılmış orbitaller (işaretli ağırlık için ikinci dizi). Dönen: (spin, 1 ya da 2, ızgara)."""
        nv = 2 if self.deriv else 1
        out = np.zeros((self.ns, nv, self.box.ng))

        def one(part, idx, phi):
            r = np.zeros((self.ns, nv, len(part)))
            for k, f in enumerate(phi):
                for s in range(self.ns):
                    c, sign = coeff[s][k]
                    if not c.shape[1]:
                        continue
                    ct = c[idx].T.astype(self.ao.dtype, copy=False)
                    p = ct @ f[0]
                    d = p.real ** 2 + (p.imag ** 2 if np.iscomplexobj(p) else 0)
                    r[s, 0] += d.sum(axis=0) if sign is None else sign @ d
                    if nv == 2:
                        for x in (1, 2, 3):
                            p = ct @ f[x]
                            d = p.real ** 2 + (p.imag ** 2 if np.iscomplexobj(p) else 0)
                            r[s, 1] += 0.5 * (d.sum(axis=0) if sign is None else sign @ d)
            out[:, :, part] = r
        self.ao.each(one)
        return self.box.symmetrize(out)

    def potential(self, rho):
        """(yerel potansiyel (spin, ızgara), v_τ ya da None, enerji parçaları)."""
        b = self.box
        tot = rho[:, 0].sum(axis=0)
        rg = b.fft(rho[:, 0])
        tg = rg.sum(axis=0)
        eh = 0.5 * b.vol * b.dot(tg, b.v * tg)
        el = b.vol * b.dot(tg, self.vloc)
        v = np.broadcast_to(b.ifft(b.v * tg + self.vloc), (self.ns, b.ng)).copy()
        parts = {'hartree': eh, 'local': el, 'xc': 0.0}
        vt = None
        if self.xc_now[1] != 'HF':
            nv = {'LDA': 1, 'GGA': 4, 'MGGA': 5}[self.xc_now[1]]
            r = np.empty((self.ns, nv, b.ng))
            r[:, 0] = rho[:, 0]
            if nv > 1:
                for s in range(self.ns):
                    r[s, 1:4] = b.ifft(b.ig(rg[s]))
            if nv == 5:
                r[:, 4] = rho[:, 1]
            ex, vx = self._xc(r)
            parts['xc'] = float(ex @ tot) * b.w
            v += vx[:, 0]
            if nv > 1:
                for s in range(self.ns):
                    f = b.fft(vx[s, 1:4])
                    v[s] -= b.ifft(np.sum(1j * np.where(b.odd, 0, f) * b.g.T, axis=0))
            if nv == 5:
                vt = vx[:, 4]
        return v, vt, parts

    def _xc(self, r):
        """(ε_xc, ∂E/∂(ρ, ∇ρ, τ)); r[spin, değişken, ızgara]."""
        n, (xc, kind) = r.shape[2], self.xc_now
        ex, vx = np.zeros(n), np.zeros_like(r)
        ni = numint.NumInt()
        step = max(5000, n // (4 * nthreads()) + 1)

        def one(p):
            q = slice(p, min(n, p + step))
            x = r[:, :, q].copy()
            np.maximum(x[:, 0], 0, out=x[:, 0])
            arg = x[0] if self.ns == 1 else x
            if kind == 'LDA':
                arg = arg[0] if self.ns == 1 else arg[:, 0]
            e, v = ni.eval_xc_eff(xc, arg, deriv=1, xctype=kind, spin=self.ns - 1)[:2]
            low = x[:, 0].sum(axis=0) < 1e-12
            ex[q] = np.where(low, 0, e)
            vx[:, :, q] = np.where(low, 0, np.asarray(v).reshape(x.shape))
        pmap_omp(one, range(0, n, step))
        return ex, vx

    def matrices(self, v, vt=None, ao=None):
        """⟨φ|v|φ⟩ + ½⟨∇φ|v_τ|∇φ⟩, [spin][k]."""
        ao = ao or self.ao
        w, nk = self.box.w, len(ao.kpts)
        dt = np.float64 if ao.real else np.complex128
        out = np.zeros((self.ns, nk, self.nao, self.nao), dtype=dt)
        from threading import Lock
        lock = Lock()

        def one(part, idx, phi):
            res = []
            for k, f in enumerate(phi):
                for s in range(self.ns):
                    m = np.conj(f[0]) @ (f[0] * (v[s, part] * w).astype(f.real.dtype)).T
                    if vt is not None:
                        q = (0.5 * w * vt[s, part]).astype(f.real.dtype)
                        for x in (1, 2, 3):
                            m = m + np.conj(f[x]) @ (f[x] * q).T
                    res.append((s, k, m))
            ij = np.ix_(idx, idx)
            with lock:
                for s, k, m in res:
                    out[s, k][ij] += m
        ao.each(one)
        return 0.5 * (out + out.conj().swapaxes(-1, -2))

    # ------------------------------------------------ başlangıç
    def _atomic_dm(self):
        from pyscf.scf import hf
        d = hf.init_guess_by_minao(self.cell)
        d = np.asarray(d)
        d = d if d.ndim == 2 else d.sum(axis=0)
        sl = self.cell.aoslice_by_atom()[:, 2:]
        if self.ns == 1:
            return [d]
        up, dn = d * 0.5, d * 0.5
        m = self.moments if self.moments is not None else np.zeros(self.cell.natm)
        for (p, q), mi, z in zip(sl, m, self.box.z):
            f = float(np.clip(mi / max(z, 1), -0.9, 0.9))
            up[p:q, p:q] *= 1 + f
            dn[p:q, p:q] *= 1 - f
        return [up, dn]

    def guess(self):
        out = []
        dms = self._atomic_dm()
        n = sum(float(np.real(np.sum(d * s.T))) * wk for d in dms for s, wk in zip(self.s, self.k.w))
        for d in dms:
            w, u = np.linalg.eigh(d * self.nelec / n)
            ok = np.abs(w) > 1e-10
            c = u[:, ok] * np.sqrt(np.abs(w[ok]))
            out.append([(c * np.sqrt(wk), np.sign(w[ok])) for wk in self.k.w])
        return self.density(out)

    # ------------------------------------------------ döngü
    def kernel(self, rho=None):
        rho = self.guess() if rho is None else rho * self.nelec / (rho[:, 0].sum() * self.box.w)
        if not self.exact:
            self.rho, self.converged, self.cycles = self._inner(rho, None, self.conv, 0)
            return self.energy(self.pot[2])
        real, self.xc_now = (self.xc, self.kind), ('pbe', 'GGA')   # tam değişim için ilk orbitaller GGA'dan
        if self.kind == 'MGGA':
            self.xc_now = real
        rho, conv, cyc = self._inner(rho, None, 1e-4, 0)
        self.xc_now = real
        e_last = None
        for it in range(15):
            vx, ex = self.fock.build(self.mo, self.occ)
            self.pot = self.potential(rho)
            e = self.energy(self.pot[2], ex)
            if e_last is not None and conv and abs(e - e_last) < max(5 * self.conv, 1e-8):
                break
            conv = False
            e_last = e
            if cyc >= self.maxcycle:
                break
            rho, conv, cyc = self._inner(rho, vx, max(self.conv, 1e-5 * 10.0 ** (-it)), cyc)
        self.rho, self.converged, self.cycles, self.vx = rho, conv, cyc, vx
        return self.e_tot

    def _inner(self, rho, vx, tol, cyc):
        """Sabit değişim matrisiyle öz tutarlı yoğunluk (DIIS)."""
        hist, e_last = [], None
        self.pot = self.potential(rho)
        for i in range(self.maxcycle):
            cyc += 1
            f = self.matrices(*self.pot[:2]) + np.asarray(self.h)[None]
            if vx is not None:
                f = f + vx
            err = 1.0
            if self.mo is not None:
                r = self._residual(f)
                err = float(np.sqrt(max(np.vdot(r, r).real, 0)))
                hist = (hist + [(f, r)])[-10:]
                f = self._diis(hist)
            self._solve(f)
            self._autosmear(i)
            rho = self.density(self._coeff())
            self.pot = self.potential(rho)
            e = self._band(self.h) + sum(self.pot[2].values()) + self.enn + self.ts
            if vx is not None:
                e += sum(self._band(vx[s], s) for s in range(self.ns)) - self.ex
            de = None if e_last is None else e - e_last
            if self.log:
                self.log(cyc, e, de, err)
            if de is not None and abs(de) < tol and err < np.sqrt(tol) * 3:
                return rho, True, cyc
            e_last = e
            if cyc >= self.maxcycle:
                break
        return rho, False, cyc

    def _residual(self, f):
        """X†(FDS − SDF)X, k ağırlığıyla; bütün spin ve k'lar tek vektör."""
        out = []
        for s in range(self.ns):
            def one(k, s=s):
                c, o = self.mo[s][k], self.occ[s][k]
                y = self.x[k].conj().T @ f[s][k] @ (c * o)
                z = c.conj().T @ self.s[k] @ self.x[k]
                m = y @ z
                return (m - m.conj().T).ravel() * np.sqrt(self.k.w[k])
            out += pmap(one, range(len(self.k.w)))
        return np.concatenate(out)

    @staticmethod
    def _diis(hist):
        n = len(hist)
        if n < 2:
            return hist[-1][0]
        b = np.zeros((n + 1, n + 1))
        for i in range(n):
            for j in range(i + 1):
                b[i, j] = b[j, i] = np.vdot(hist[i][1], hist[j][1]).real
        d = max(b[n - 1, n - 1], 1e-300)
        b[:n, :n] /= d
        b[n, :n] = b[:n, n] = -1
        c = np.linalg.lstsq(b, np.r_[np.zeros(n), -1], rcond=1e-14)[0][:n]
        return sum(ci * h[0] for ci, h in zip(c, hist))

    def _solve(self, f):
        jobs = [(s, k) for s in range(self.ns) for k in range(len(self.k.w))]

        def one(j):
            s, k = j
            x = self.x[k]
            e, u = np.linalg.eigh(x.conj().T @ f[s][k] @ x)
            return e, x @ u
        r = pmap(one, jobs)
        nk = len(self.k.w)
        self.e = [[r[s * nk + k][0] for k in range(nk)] for s in range(self.ns)]
        self.mo = [[r[s * nk + k][1] for k in range(nk)] for s in range(self.ns)]
        self.set_occ()

    def set_occ(self):
        if self.ns == 2 and self.spin not in (None, 'free'):
            na = 0.5 * (self.nelec + self.spin)
            r = [occupations([self.e[s]], self.k.w, n, self.sigma, self.smear, 1.0) for s, n in enumerate((na, self.nelec - na))]
            self.occ, self.mu = [x[0][0] for x in r], [x[1] for x in r]
            self.ts = sum(x[2] for x in r)
            self.gap = min(x[3] for x in r)
        else:
            self.occ, mu, self.ts, self.gap = occupations(self.e, self.k.w, self.nelec, self.sigma, self.smear, self.cap)
            self.mu = [mu] * self.ns

    def _autosmear(self, i):
        """Doluluk kademeli çıkarsa (metal) küçük bir Gauss genişletmesi açılır."""
        if self.sigma <= 0 and self.gap < 1e-3 and i >= 1:
            self.sigma, self.auto_sigma = 0.1 / 27.211386, True
            self.set_occ()

    def _coeff(self):
        out = []
        for s in range(self.ns):
            row = []
            for k, w in enumerate(self.k.w):
                o = self.occ[s][k]
                ok = o > 1e-12
                row.append((self.mo[s][k][:, ok] * np.sqrt(o[ok] * w), None))
            out.append(row)
        return out

    def _band(self, h, spin=None):
        """Σ_k w Tr D h (spin verilmezse ikisi birden)."""
        e = 0.0
        for s in range(self.ns) if spin is None else (spin,):
            for k, w in enumerate(self.k.w):
                c = self.mo[s][k]
                e += w * float(np.real(np.sum(c.conj() * (h[k] @ c), axis=0)) @ self.occ[s][k])
        return e

    def energy(self, parts, ex=0.0):
        self.ex = float(ex)
        self.parts = dict(parts, kinetic_nonlocal=self._band(self.h), nuclear=self.enn, exchange=self.ex)
        self.e_int = float(sum(self.parts.values()))         # E(σ)
        self.e_free = self.e_int + self.ts
        self.e_zero = 0.5 * (self.e_int + self.e_free)       # σ → 0
        self.e_tot = self.e_free
        return self.e_tot

    # ------------------------------------------------ bant yapısı, durum yoğunluğu
    def bands(self, kfrac, vectors=False):
        """Verilen (kesirli) k noktalarında özdeğerler: [spin](k, bant); istenirse izdüşüm için (e, c, S)."""
        kabs = np.reshape(kfrac, (-1, 3)) @ self.box.b
        v, vt = self.pot[:2]
        one_k = Orbitals.bytes_needed(self.box, 2, self.deriv) / 2e6
        step = max(1, min(32, int(0.5 * self.mem / one_k)))
        ev, vec = [[] for _ in range(self.ns)], []
        for p in range(0, len(kabs), step):
            kk = kabs[p:p + step]
            s, h = self.one_electron(kk)
            ao = Orbitals(self.box, kk, self.deriv, keep=False)
            f = self.matrices(v, vt, ao) + np.asarray(h)[None]
            if self.exact:
                f = f + self.fock.at(np.reshape(kfrac, (-1, 3))[p:p + step])

            def one(j):
                sp, k = j
                x = self._orth(s[k])
                e, u = np.linalg.eigh(x.conj().T @ f[sp][k] @ x)
                if len(e) < self.nao:                        # bant sayısı k'dan k'ya değişmesin
                    e = np.r_[e, np.full(self.nao - len(e), np.nan)]
                return e, (x @ u if vectors else None)
            jobs = [(sp, k) for sp in range(self.ns) for k in range(len(kk))]
            for (sp, k), (e, c) in zip(jobs, pmap(one, jobs)):
                ev[sp].append(e)
                if vectors:
                    vec.append((sp, p + k, c, s[k]))
        ev = [np.array(x) for x in ev]
        return (ev, vec) if vectors else ev

    def populations(self):
        """Mulliken elektron sayıları (spin, atom)."""
        sl = self.cell.aoslice_by_atom()[:, 2:]
        out = np.zeros((self.ns, self.cell.natm))
        for s in range(self.ns):
            for k, w in enumerate(self.k.w):
                c = self.mo[s][k]
                p = np.real(np.sum(c.conj() * (self.s[k] @ c) * self.occ[s][k], axis=1)) * w
                out[s] += [p[a:b].sum() for a, b in sl]
        for i in range(self.ns):
            out[i] = np.mean([out[i][np.argsort(o[2])] for o in self.k.ops], axis=0)
        return out

    # ------------------------------------------------ kuvvet
    def gradient(self):
        """dE/dR (atom, 3), Eh/bohr: ızgara enerjisinin tam türevi."""
        from pyscf.pbc.gto.pseudo import pp_int
        b, cell = self.box, self.cell
        kabs, wk = self.k.abs, self.k.w
        sl = [tuple(x) for x in cell.aoslice_by_atom()[:, 2:]]
        de = np.zeros((cell.natm, 3))
        dm, dme = [], []
        for k in range(len(wk)):
            d = e = 0
            for s in range(self.ns):
                c, o = self.mo[s][k], self.occ[s][k]
                d = d + (c * o) @ c.conj().T
                e = e + (c * (o * self.e[s][k])) @ c.conj().T
            dm.append(d * wk[k])
            dme.append(e * wk[k])
        t1 = cell.pbc_intor('int1e_ipkin', kpts=kabs)
        s1 = cell.pbc_intor('int1e_ipovlp', kpts=kabs)
        for k in range(len(wk)):
            for a, (p, q) in enumerate(sl):
                de[a] -= 2 * np.real(np.einsum('xpq,qp->x', np.asarray(t1[k])[:, p:q], dm[k][:, p:q]))
                de[a] += 2 * np.real(np.einsum('xpq,qp->x', np.asarray(s1[k])[:, p:q], dme[k][:, p:q]))
        d = np.asarray(dm)
        nl = pp_int.vppnl_nuc_grad(cell, d[0].real if self.k.gamma else d, None if self.k.gamma else kabs)
        de += np.real(nl)
        v, vt = self.pot[:2]
        ao = Orbitals(b, kabs, 2 if vt is not None else 1, keep=False)
        hess = {(1, 1): 4, (1, 2): 5, (1, 3): 6, (2, 2): 7, (2, 3): 8, (3, 3): 9}

        def one(part, idx, phi):
            g = np.zeros((self.nao, 3))
            for k, f in enumerate(phi):
                for s in range(self.ns):
                    o = self.occ[s][k]
                    ok = o > 1e-12
                    c = self.mo[s][k][np.ix_(idx, ok)]
                    co = c.conj() * (o[ok] * wk[k] * b.w)
                    r = co @ ((c.T @ f[0]) * v[s, part])     # (fonk, nokta): Σ_i c*_μi f_i ψ_i v
                    for x in range(3):
                        g[idx, x] -= 2 * np.real(np.einsum('mg,mg->m', np.conj(f[1 + x]), r))
                    if vt is not None:
                        for y in (1, 2, 3):
                            r = co @ ((c.T @ f[y]) * (0.5 * vt[s, part]))
                            for x in range(3):
                                j = hess[tuple(sorted((x + 1, y)))]
                                g[idx, x] -= 2 * np.real(np.einsum('mg,mg->m', np.conj(f[j]), r))
            return g
        g = sum(ao.each(one))
        for a, (p, q) in enumerate(sl):
            de[a] += g[p:q].sum(axis=0)
        if self.exact:
            g = self.fock.gradient(self.mo, self.occ)
            for a, (p, q) in enumerate(sl):
                de[a] += g[p:q].sum(axis=0)
        rg = b.fft(self.rho[:, 0].sum(axis=0))
        done = {}
        for a in range(cell.natm):                           # ∂V_yerel/∂R
            sy = cell.atom_symbol(a)
            if sy not in done:
                done[sy] = b.mult * np.where(b.odd, 0, b.vloc_atom(a) * np.conj(rg))
            de[a] += np.real((done[sy] * b.phase[:, a] * -1j) @ b.g)
        de += b.nuclear(grad=True)[1]
        return b.symmetrize_vectors(de)


# ---------------------------------------------------------------- tam değişim

class Exchange:
    """K_μν(k) = Σ_k' Σ_n f_n ∫∫ φ*_μk ψ_nk'(r) v(r−r') ψ*_nk'(r') φ_νk(r'); çift yoğunluklar seyreltilmiş ızgarada."""

    def __init__(self, solver):
        self.sv = solver
        b = solver.box
        self.mesh = self._mesh(b)
        self.ng = int(np.prod(self.mesh))
        self.ao = None
        f = [scipy.fft.fftfreq(n, 1.0 / n) for n in self.mesh]
        self.g = np.stack(np.meshgrid(*f, indexing='ij'), axis=-1).reshape(-1, 3) @ b.b
        self.maps = [b.grid_map(o, self.mesh, shift=True) for o in solver.k.ops]
        self.r = np.indices(tuple(self.mesh)).reshape(3, -1).T / self.mesh
        self.v0 = self._limit()

    def _mesh(self, b):
        """Dalga fonksiyonu kesmesinin iki katı yeterli: yoğunluk ızgarasının ~2/3'ü (simetriyle uyumlu)."""
        q = [int(np.lcm.reduce([max(1, snap(o[1][i:i + 1])) for o in b.ops])) for i in range(3)]
        q = [int(np.lcm.reduce([q[j] for j in range(3) if b.mesh[j] == b.mesh[i]])) for i in range(3)]
        return np.array([min(int(m), _nice(0.68 * m, qi)) for m, qi in zip(b.mesh, q)])

    def _limit(self):
        """v(q + G → 0): tekilliğin k ağı üzerindeki ortalaması (Gauss yardımcı fonksiyonu; Madelung düzeltmesine eşdeğer)."""
        sv, b = self.sv, self.sv.box
        nk = int(np.prod(sv.k.n))
        om = sv.omega
        full = sv.alpha                                      # uzun erimli pay
        lim = 0.0
        if om:                                               # (hyb − alpha)·4π/q²·(1 − e^{−q²/4ω²})
            lim += (sv.hyb - sv.alpha) * np.pi / om ** 2
        if abs(full) > 1e-10:
            if b.dim != 3:
                raise ValueError('perdelenmemiş değişim')
            from pyscf.pbc import tools
            lim += full * tools.madelung(sv.cell, sv.k.full @ b.b) * nk * b.vol
        return lim

    def kernel(self, q):
        """G + q bileşenleri; q kartezyen."""
        sv = self.sv
        g2 = np.einsum('gx,gx->g', self.g + q, self.g + q)
        z = g2 < 1e-10
        with np.errstate(divide='ignore', invalid='ignore'):
            v = 4 * np.pi / g2
        if sv.omega:
            v = v * (sv.alpha + (sv.hyb - sv.alpha) * -np.expm1(-g2 / (4 * sv.omega ** 2)))
        else:
            v = v * sv.hyb
        v[z] = self.v0
        return v

    def _phi(self, kabs, deriv=0):
        """φ (k, bileşen, fonk, ızgara), hücre periyodik kısım e^{-ikr}φ; complex64."""
        ao = Orbitals(self.sv.box, kabs, deriv, mesh=self.mesh, keep=False, single=True)
        nc = (1, 4)[deriv]
        out = np.zeros((len(ao.kpts), nc, self.sv.nao, self.ng), dtype=np.complex64)

        def one(part, idx, phi):
            for k, f in enumerate(phi):
                out[k][:, idx[:, None], part] = f[:nc] if f.ndim == 3 else f
        ao.each(one)
        ph = np.exp(-1j * (self.r @ self.sv.box.a) @ ao.kpts.T).astype(np.complex64)
        for k in range(len(out)):
            out[k] *= ph[:, k]
        return out

    def _occupied(self, mo, occ):
        """Tam ağdaki dolu orbitaller: [spin] listesi (k kesirli, u (bant, ızgara) √f ile çarpılmış)."""
        sv = self.sv
        if self.ao is None:
            self.ao = self._phi(sv.k.abs)
        base = []
        for s in range(sv.ns):
            row = []
            for k in range(len(sv.k.w)):
                o = occ[s][k]
                ok = o > 1e-8
                row.append((mo[s][k][:, ok] * np.sqrt(o[ok])).T.astype(np.complex64) @ self.ao[k, 0])
            base.append(row)
        out = []
        for i, kf in enumerate(sv.k.full):
            src = sv.k.src[i]
            io, conj = sv.k.how[i]
            idx, shift = self.maps[io]
            k0 = sv.k.k[src]
            kt = -kf if conj else kf                         # S ile elde edilen nokta (G farkıyla)
            row = []
            for s in range(sv.ns):
                u = base[s][src]
                # ψ_{Sk}(S r) = ψ_k(r) → u'(S r) = e^{-ik'·S r} e^{ik·r} u(r)
                sr = self.r[idx] + shift
                ph = np.exp(2j * np.pi * (self.r @ k0 - sr @ kt)).astype(np.complex64)
                y = np.empty_like(u)
                y[:, idx] = u * ph
                row.append(y.conj() if conj else y)
            out.append((kf, row))
        return out

    def _apply(self, phi, kf, occd):
        """(K φ)_ν(r), [spin] (fonk, ızgara), hücre periyodik kısımlar; phi (fonk, ızgara)."""
        sv, b = self.sv, self.sv.box
        nk = len(occd)
        m = tuple(self.mesh)
        out = np.zeros((sv.ns, phi.shape[0], self.ng), dtype=np.complex64)
        for kp, us in occd:
            v = (self.kernel((kf - kp) @ b.b) / (b.vol * nk) * (0.5 if sv.ns == 1 else 1.0)).astype(np.float32).reshape(m)
            for s in range(sv.ns):
                for u in us[s]:
                    x = (u.conj() * phi).reshape(-1, *m)
                    x = scipy.fft.fftn(x, axes=(1, 2, 3), overwrite_x=True)
                    x *= v
                    x = scipy.fft.ifftn(x, axes=(1, 2, 3), overwrite_x=True).reshape(phi.shape)
                    x *= u
                    out[s] += x
        return out * float(b.vol)

    def _jobs(self, n, nk):
        step = max(1, n // max(1, int(np.ceil(4 * nthreads() / nk))))
        return [(k, slice(p, min(n, p + step))) for k in range(nk) for p in range(0, n, step)]

    def _matrix(self, phi, kfrac):
        """−K (spin, k, nao, nao)."""
        sv, w = self.sv, 1.0 / self.ng
        out = np.zeros((sv.ns, len(kfrac), sv.nao, sv.nao), dtype=np.complex128)

        def one(j):
            k, p = j
            y = self._apply(phi[k][p], kfrac[k], self.occd)
            for s in range(sv.ns):
                out[s, k][:, p] = -(phi[k].conj() @ y[s].T) * w
        pmap(one, self._jobs(sv.nao, len(kfrac)))
        out *= sv.box.vol
        return 0.5 * (out + out.conj().swapaxes(-1, -2))

    def build(self, mo, occ):
        """(değişim matrisi [spin][k], değişim enerjisi)."""
        sv = self.sv
        self.occd = self._occupied(mo, occ)
        vx = self._matrix(self.ao[:, 0], sv.k.k)
        e = 0.0
        for s in range(sv.ns):
            for k, w in enumerate(sv.k.w):
                c = mo[s][k]
                e += 0.5 * w * float(np.real(np.sum(c.conj() * (vx[s, k] @ c), axis=0)) @ occ[s][k])
        return vx, e

    def at(self, kfrac):
        """Son yoğunluğun değişim matrisi, herhangi k noktalarında."""
        return self._matrix(self._phi(np.asarray(kfrac) @ self.sv.box.b)[:, 0], np.asarray(kfrac))

    def gradient(self, mo, occ):
        """Temel fonksiyonu başına Pulay katkısı (nao, 3); f ∇φ* (Kψ)."""
        sv = self.sv
        phi = self._phi(sv.k.abs, 1)
        g = np.zeros((sv.nao, 3))
        for k, w in enumerate(sv.k.w):
            for s in range(sv.ns):
                o = occ[s][k]
                ok = o > 1e-8
                c = mo[s][k][:, ok]
                psi = c.T.astype(np.complex64) @ phi[k, 0]
                ks = pmap(lambda p: self._apply(psi[p], sv.k.k[k], self.occd)[s], [slice(i, i + 1) for i in range(len(psi))])
                y = (c.conj() * o[ok] * w) @ -np.concatenate(ks)
                for x in range(3):
                    g[:, x] -= 2 * np.real(np.einsum('mg,mg->m', phi[k, 1 + x].conj(), y)) * sv.box.vol / self.ng
        return g
