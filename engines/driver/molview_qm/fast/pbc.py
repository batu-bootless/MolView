"""Periyodik HF/DFT: Gauss temel seti + düzlem dalga yardımcı ızgarası (GTH sözde potansiyelleri).

Lippert, Hutter, Parrinello, Mol. Phys. 92, 477 (1997) yaklaşımı. Birim hücre başına, atomik birimle:
    E = Σ_k w_k Tr D_k(T + V_nl) + ∫ρ V_yerel + ½∫∫ρ v ρ + E_xc[ρ, ∇ρ, τ] + E_çekirdek − T·S
Hartree, yerel potansiyel ve ∇ρ düzgün ızgarada FFT ile; fonksiyonelin potansiyeli ızgaradaki enerjinin tam türevidir
(v = v_ρ − ∇·v_∇ρ), bu yüzden kuvvetler sayısal türevle örtüşür. Hız: yumuşak çarpımlar seyrek, keskinler
yalnız çekirdek çevresinde sık ızgarada taşınır (Pairs); ızgara değerleri bir kez hesaplanıp küçük bloklarda saklanır; yoğunluk dolu Bloch orbitallerinden toplanır; k noktaları uzay grubuyla ve zaman
tersinmesiyle azaltılır, yoğunluk ızgarada simetriklenir.

Boyut: 3 → olağan Coulomb (G = 0 dışarıda); 2 (c boşluk) ve 1 (b, c boşluk) → kesilmiş Coulomb (Ismail-Beigi, Phys. Rev. B
73, 233103 (2006); Rozzi ve ark., Phys. Rev. B 73, 205119 (2006)): görüntüler birbirini görmez, vakum düzeyi 0'dır.
Tam değişim (HF, melez) çift yoğunlukların FFT'siyle; G + q = 0 terimi Madelung sabitiyle ya da perdelenmiş çekirdeğin sınırıyla.
"""
import itertools
from threading import Lock

import numpy as np
import scipy.fft
import scipy.special
from pyscf import lib
from pyscf.dft import libxc, numint
from pyscf.pbc.gto.eval_gto import eval_gto

from .par import nthreads, pmap

AO_EPS = 1e-9           # |φ|√(hücre hacmi) bundan küçükse temel fonksiyonu blokta atlanır
LINDEP = 1e-8           # örtüşme özdeğeri eşiği
HOT = (0.1, 0.02, 1e-2)       # geçici genişletme: kalıntının katı, üst sınır (Eh), bırakıldığı kalıntı
BAND_EPS = (1e-7, 1e-8)  # bant yolu: temel fonksiyonu eşiği ve |φ_μ φ_ν v| ∫ katkısı atlanan çiftler (özdeğerde < 1e-6 Eh)
WAVE = 9.0, 0.45, 36    # nokta başına süre (ns): gerçel uzay (görüntü sayısı × (WAVE[0]/nk + WAVE[1])) ve FFT (her fonksiyon ve k için)
FINER = 1.5, 4.0        # ara düzeylerin kesme enerjisi asıl ızgaranınkinden bu kadar sıkı (GGA; kuyruklardaki τ/ρ oranına duyarlı meta-GGA)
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
        self.ball = {}                                      # ızgara → (küre içindeki G sıraları, G)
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

    def images(self, r, atom=None):
        """Bir atomunun (ya da verilen atomun) r yarıçaplı küresi hücreye değebilen örgü ötelemeleri, kısadan uzuna."""
        half = 0.5 * np.linalg.norm(np.array(list(itertools.product((-1, 1), repeat=3))) @ self.a, axis=1).max()
        far = r + half
        n = np.ceil((far + np.linalg.norm(self.a, axis=1).max()) * np.linalg.norm(np.linalg.inv(self.a), axis=0)).astype(int) + 1
        t = np.stack(np.meshgrid(*(np.arange(-x, x + 1) for x in n), indexing='ij'), axis=-1).reshape(-1, 3) @ self.a
        mid = 0.5 * self.a.sum(axis=0)
        near = np.linalg.norm((self.xyz if atom is None else self.xyz[[atom]])[None] + t[:, None] - mid, axis=2).min(axis=1) < far
        t = t[near]
        return np.ascontiguousarray(t[np.argsort(np.linalg.norm(t, axis=1), kind='stable')])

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
    """Bloch temel fonksiyonlarının ızgara değerleri, bloklar halinde: (nokta sıraları, fonksiyon sıraları, φ[k][bileşen, fonk, nokta]).

    Yayvan kabuklar (_wide) komşu hücreler toplanmadan, analitik Fourier dönüşümlerinin
    ters FFT'siyle kurulur; öbürleri gerçel uzayda, yalnız ulaştıkları bloklarda.
    """

    def __init__(self, box, kpts, deriv=0, mesh=None, keep=True, single=False, cell=None, parts=None):
        self.box, self.kpts, self.deriv = box, np.reshape(kpts, (-1, 3)), deriv
        self.mesh = box.mesh if mesh is None else np.asarray(mesh)
        self.real = len(self.kpts) == 1 and np.abs(self.kpts).max() < 1e-12
        self.dtype = (np.float32 if single else np.float64) if self.real else (np.complex64 if single else np.complex128)
        self.parts = self._bricks(self.mesh) if parts is None else parts
        self.at = np.r_[0, np.cumsum([len(p) for p in self.parts])]
        cell = cell or box.cell
        reach = _reach(cell, AO_EPS / np.sqrt(box.vol))
        wide = _wide(box, reach, len(self.kpts), self.at[-1] / int(np.prod(self.mesh)), deriv)
        self.local, self.li = _shells(cell, ~wide)
        self.wave, self.wi = _shells(cell, wide)
        if self.local is not None:
            self.rcut = np.ascontiguousarray(reach[~wide])  # kabuk başına ulaşma uzaklığı ve komşu hücreler
            self.ls = box.images(self.rcut.max())
        self.full = self.store = None
        if keep:
            self.store = pmap_omp(self._eval, range(len(self.parts)))
            if self.wave is not None:
                self._waves(self.store)
        elif self.wave is not None:
            self.full = [None] * len(self.kpts)
            self._waves(None)

    @staticmethod
    def _bricks(mesh):
        cut = [np.array_split(np.arange(n), max(1, int(np.ceil(n / BRICK)))) for n in mesh]
        return [((x[:, None, None] * mesh[1] + y[None, :, None]) * mesh[2] + z[None, None, :]).ravel() for x, y, z in itertools.product(*cut)]

    def _eval(self, j):
        part, nc, room = self.parts[j], (1, 4, 10)[self.deriv], len(self.wi)
        idx, v, out = np.zeros(0, dtype=int), None, []
        if self.local is not None:
            n = np.stack(np.unravel_index(part, tuple(self.mesh)), axis=1)
            v = eval_gto(self.local, 'GTOval_sph' + (f'_deriv{self.deriv}' if self.deriv else ''), (n / self.mesh) @ self.box.a, kpts=self.kpts, Ls=self.ls, rcut=self.rcut)
            v = [np.moveaxis(x, -1, -2).reshape(nc, -1, len(part)) for x in v]
            idx = np.where(np.max([np.abs(x).max(axis=(0, 2)) for x in v], axis=0) * np.sqrt(self.box.vol) > AO_EPS)[0]
        for k in range(len(self.kpts)):
            f = np.empty((nc, len(idx) + room, len(part)), dtype=self.dtype)
            if len(idx):
                f[:, :len(idx)] = v[k] if len(idx) == v[k].shape[1] else v[k][:, idx]
            if room and self.full is not None:
                f[:, len(idx):] = self.full[k][:, :, self.at[j]:self.at[j + 1]]
            if f.real.dtype == np.float32:
                g = f.view(np.float32)
                g += 1e-10                                  # 1e-17 altını sıfırlar: normal altı sayılar çarpımları kat kat yavaşlatır
                g -= 1e-10
            out.append(f)
        return part, np.r_[self.li[idx], self.wi], out

    def _waves(self, store):
        """Dalga kümesindeki fonksiyonlar bütün ızgarada kurulur; saklanan bloklara yazılır ya da self.full'da blok sırasıyla tutulur."""
        m, nw = self.mesh, len(self.wi)
        axes = [np.arange(n) / n for n in m]
        kf = self.kpts @ self.box.a.T / (2 * np.pi)

        def one(k):
            ph = np.einsum('a,b,c->abc', *(np.exp(2j * np.pi * kf[k, i] * axes[i]) for i in range(3))).ravel()
            whole = None if store is not None else np.empty(((1, 4, 10)[self.deriv], nw, self.at[-1]), dtype=self.dtype)
            order, single = np.concatenate(self.parts) if store is None else None, self.dtype in (np.float32, np.complex64)
            for c, y in enumerate(waves(self.wave, self.box, self.kpts[k], m, self.deriv, single, max(1, nthreads() // len(self.kpts)))):
                y *= ph.astype(y.dtype)
                if self.real:
                    y = y.real
                if whole is not None:
                    np.take(y, order, axis=1, out=whole[c], mode='clip')
                else:
                    for part, _, phi in store:
                        phi[k][c, -nw:] = y[:, part]
            if whole is not None:
                self.full[k] = whole
        pmap_omp(one, range(len(self.kpts)))

    def block(self, j):
        """j. blok: (nokta sıraları, fonksiyon sıraları, φ)."""
        return self.store[j] if self.store is not None else self._eval(j)

    def each(self, fn):
        """fn(blok) bütün bloklarda; sonuçlar sırayla."""
        return (pmap_omp if self.store is None else pmap)(lambda j: fn(*self.block(j)), range(len(self.parts)))


class Term:
    """Pairs'in bir düzeyi: ızgara, sol ve sağ hücre parçası, nokta blokları (None: bütün ızgara)."""

    def __init__(self, mesh, left, right=None, parts=None):
        self.mesh, self.left, self.right, self.parts = np.asarray(mesh), left, right, parts
        self.ng = int(np.prod(self.mesh))
        self.npts = self.ng if parts is None else sum(len(p) for p in parts)


class Pairs:
    """φ_μ*φ_ν çarpımlarının ızgaralara dağılımı.

    φ'nin ilkel fonksiyonları üstellerine göre sıralı kümelere bölünür; S_l ilk l kümenin toplamı olsun:
        φφ = S_1 S_1 + Σ_l ½[(S_l − S_{l−1})(S_l + S_{l−1}) + eşleniği].
    l. terim, l. kümenin en büyük üsteline yeten ızgarada ve (l > 1 için) yalnız sol çarpanın sıfırdan farklı olduğu
    çekirdek çevrelerinde taşınır. Bölmek kazandırmıyorsa tek düzey kullanılır (left = φ, right = None).
    """

    def __init__(self, box, kpts, deriv=0, mem=4000, keep=True, levels=None, single=False):
        self.box, self.kpts = box, np.reshape(kpts, (-1, 3))
        self.real = len(self.kpts) == 1 and np.abs(self.kpts).max() < 1e-12
        self.levels = levels or split(box)
        one = np.array([_size(box, t) for t in self.levels]) * (1, 4, 10)[deriv] * (8 if self.real else 16) / 1e6    # MB, bir k
        need = one * len(self.kpts)
        self.deriv, self.single = deriv, single or (keep and need.sum() > 0.35 * mem)
        self.dtype = (np.float32 if self.single else np.float64) if self.real else (np.complex64 if self.single else np.complex128)
        if self.single:
            one, need = one / 2, need / 2
        room = mem
        self.sets = [None] * len(self.levels)
        for q in np.argsort(need):                          # sığan düzeyler saklanır, küçükten başlayarak
            if keep and need[q] < room:
                room -= need[q]
                self.sets[q] = self._make(q, slice(None), True)
        self.step = [max(1, int(0.4 * mem / x)) for x in one]    # saklanmayanlarda birlikte işlenen k sayısı

    def _make(self, n, ks, keep):
        t = self.levels[n]
        a, b = (None if c is None else Orbitals(self.box, self.kpts[ks], self.deriv, t.mesh, keep, self.single, c, t.parts) for c in (t.left, t.right))
        return a, b

    def release(self):
        """Saklanan değerleri bırakır; bundan sonra her kullanımda yeniden hesaplanırlar."""
        self.sets = [None] * len(self.levels)

    def each(self, n, fn):
        """n. düzeyin bloklarında fn(ilk k'nın sırası, noktalar, (sıralar, f), (sıralar, g) ya da None)."""
        if self.sets[n]:
            todo = [(0, self.sets[n])]
        else:
            todo = ((k, self._make(n, slice(k, k + self.step[n]), False)) for k in range(0, len(self.kpts), self.step[n]))
        for k, (a, b) in todo:
            if b is None:
                a.each(lambda p, i, f, k=k: fn(k, p, (i, f), None))
                continue

            def one(j, k=k, a=a, b=b):
                x, y = a.block(j), b.block(j)
                return fn(k, x[0], x[1:], y[1:])
            (pmap if self.sets[n] else pmap_omp)(one, range(len(a.parts)))

    def spread(self, n, f):
        """Düzey ızgarasındaki alan → asıl ızgara (Fourier ara değerlemesi)."""
        m = self.levels[n].mesh
        return f if np.array_equal(m, self.box.mesh) else _resample(f, m, self.box.mesh)

    def gather(self, n, f):
        """Asıl ızgaradaki potansiyel → düzey ızgarası; spread'in eşleniği."""
        m = self.levels[n].mesh
        return f if f is None or np.array_equal(m, self.box.mesh) else _resample(f, self.box.mesh, m)


def _resample(f, a, b):
    """Gerçel alan (…, ızgara a) → ızgara b; ortak Fourier bileşenleri, Nyquist düzlemleri hariç."""
    n = [(min(x, y) - 1) // 2 for x, y in zip(a, b)]
    sh = f.shape[:-1]
    x = scipy.fft.rfftn(f.reshape(-1, *a), axes=(1, 2, 3), workers=nthreads())
    y = np.zeros((len(x), b[0], b[1], b[2] // 2 + 1), dtype=x.dtype)
    ia, ib = [[np.r_[0:n[i] + 1, m[i] - n[i]:m[i]] for i in range(2)] for m in (a, b)]
    y[np.ix_(range(len(x)), ib[0], ib[1], range(n[2] + 1))] = x[np.ix_(range(len(x)), ia[0], ia[1], range(n[2] + 1))]
    return scipy.fft.irfftn(y, s=tuple(int(v) for v in b), axes=(1, 2, 3), workers=nthreads()).reshape(*sh, -1) * (np.prod(b) / np.prod(a))


def _portion(cell, weight):
    """Aynı kabuk düzeninde hücre: her ilkel fonksiyon weight(üstel) ile çarpılır (0: atılır)."""
    from pyscf.gto.mole import NPRIM_OF, PTR_COEFF, PTR_EXP
    c = cell.copy()
    c._bas, env, top = cell._bas.copy(), [cell._env], len(cell._env)
    for i in range(cell.nbas):
        a = cell.bas_exp(i)
        w = weight(a)
        k = np.where(w != 0)[0]
        k = k if len(k) else np.array([a.argmax()])         # boş kabuk: katsayısı sıfır tek fonksiyon
        x = (cell._libcint_ctr_coeff(i) * w[:, None])[k]
        c._bas[i, NPRIM_OF], c._bas[i, PTR_EXP], c._bas[i, PTR_COEFF] = len(k), top, top + len(k)
        env += [a[k], x.T.ravel()]
        top += len(k) + x.size
    c._env = np.concatenate(env)
    return c


def _crowd(box, cell, share=1.0):
    """Izgara noktası başına sıfırdan farklı Bloch fonksiyonu sayısı (share: noktaların kapladığı hacim payı)."""
    r = _reach(cell, AO_EPS / np.sqrt(box.vol))
    return float((np.minimum(share, 4.19 * r ** 3 / box.vol) * np.diff(cell.ao_loc_nr())).sum() / share)


def _sides(box, t):
    """Düzeyin sol ve sağ çarpanında nokta başına fonksiyon sayısı."""
    a = _crowd(box, t.left, t.npts / t.ng if t.right is not None else 1)
    return a, a if t.right is None else _crowd(box, t.right)


def _size(box, t):
    a, b = _sides(box, t)
    return t.npts * (a + (b if t.right is not None else 0))


def _cost(box, t):
    """Bir k noktasında yoğunluk ve matris kurmanın göreli maliyeti."""
    a, b = _sides(box, t)
    return t.npts * (2 * a * b + 100 * (a + (b if t.right is not None else 0)))


def split(box, finer=FINER[0], cuts=None):
    """Pairs düzeyleri: üstel sınırları kazandırdıkça eklenir (en çok dört düzey)."""
    cell = box.cell
    exps = np.unique(np.round(np.concatenate([cell.bas_exp(i) for i in range(cell.nbas)]), 4))
    top, terms = exps.max(), {}

    def term(lo, hi):
        """Üsteli (lo, hi] aralığındaki küme."""
        if (lo, hi) not in terms:
            x, y = lo + 5e-5, hi + 5e-5                     # sınırlar dört haneye yuvarlanmış üstellerdir
            mesh = box.mesh if hi == top else np.minimum(box.mesh, [_nice(np.ceil(n * np.sqrt(finer * hi / top))) for n in box.mesh])
            if lo == 0:
                t = Term(mesh, cell if hi == top else _portion(cell, lambda a: 1.0 * (a <= y)))
            else:
                t = Term(mesh, _portion(cell, lambda a: 1.0 * ((a > x) & (a <= y))), _portion(cell, lambda a: np.where(a <= x, 2.0, 1.0 * (a <= y))))
                r = _reach(t.left, AO_EPS / np.sqrt(box.vol))
                t.ball = [max([r[i] for i in cell.atom_shell_ids(a)] or [0]) for a in range(cell.natm)]
                t.npts = max(1, int((1 - np.exp(-sum(4.19 * x ** 3 for x in t.ball) / box.vol)) * t.ng))
            t.cost = _cost(box, t)
            terms[lo, hi] = t
        return terms[lo, hi]

    def build(cuts):
        return [term(lo, hi) for lo, hi in zip((0, *cuts), (*cuts, top))]
    given, cuts = cuts, cuts or ()
    best = 0.7 * term(0, top).cost                          # bölmenin yan giderleri var: az kazandırıyorsa tek düzey
    for _ in range(3 if given is None else 0):
        tries = [tuple(sorted((*cuts, x))) for x in exps[:-1] if x >= 0.2 and x not in cuts]
        cost = [sum(t.cost for t in build(c)) for c in tries]
        if not cost or min(cost) > (0.93 if cuts else 1) * best:
            break
        cuts, best = tries[int(np.argmin(cost))], min(cost)
    out = build(cuts)
    for t in out[1:]:
        t.parts = _around(box, t.mesh, t.ball)
        t.npts = sum(len(p) for p in t.parts)
    return out


def _around(box, m, reach):
    """m ızgarasının atomlara reach[a]'dan yakın noktaları (komşu hücreler dahil), bloklara bölünmüş."""
    mark = np.zeros(int(np.prod(m)), dtype=bool)
    step = np.linalg.norm(np.linalg.inv(box.a), axis=0)     # düzlem aralıklarının tersi
    for a, r in enumerate(reach):
        ax = [np.arange(int(np.floor((box.frac[a, i] - r * step[i]) * m[i])), int(np.ceil((box.frac[a, i] + r * step[i]) * m[i])) + 1) for i in range(3)]
        g = np.stack(np.meshgrid(*ax, indexing='ij'), axis=-1).reshape(-1, 3)
        near = np.linalg.norm((g / m - box.frac[a]) @ box.a, axis=1) < r
        g = g[near] % m
        mark[(g[:, 0] * m[1] + g[:, 1]) * m[2] + g[:, 2]] = True
    return [p[mark[p]] for p in Orbitals._bricks(m) if mark[p].any()]


def fourier(cell, q, dtype=np.complex128):
    """Temel fonksiyonların Fourier dönüşümü ∫φ(r)e^{−iq·r}dr: (fonksiyon, q).

    r^l Y_lm e^{−αr²} → (−i)^l (2α)^{−l} (π/α)^{3/2} q^l Y_lm(q̂) e^{−q²/4α}
    """
    from pyscf.gto import mole
    loc, q2 = cell.ao_loc_nr(), np.einsum('gx,gx->g', q, q)
    real = np.float32 if dtype == np.complex64 else np.float64
    out = np.empty((loc[-1], len(q)), dtype=dtype)
    phase = {ia: np.exp(-1j * (q @ cell.atom_coord(ia))).astype(dtype) for ia in set(cell._bas[:, 0].tolist())}
    qx, gauss, solid = q.T, {}, {}
    for i in range(cell.nbas):
        l, a, nctr = cell.bas_angular(i), cell.bas_exp(i), cell.bas_nctr(i)
        key = a.tobytes()
        if key not in gauss:
            gauss[key] = np.exp(-np.outer(0.25 / a, q2))
        if l not in solid:
            mono = np.stack([qx[0] ** (l - b - c) * qx[1] ** b * qx[2] ** c for b, c in ((j - k, k) for j in range(l + 1) for k in range(j + 1))])
            norm = np.sqrt((2 * l + 1) / (4 * np.pi)) if l < 2 else 1.0      # kitaplık s ve p için çarpanı ayrı tutar
            solid[l] = (norm * mole.cart2sph(l, normalized='sp').T @ mono).astype(real)
        rad = ((cell._libcint_ctr_coeff(i) * ((np.pi / a) ** 1.5 / (2 * a) ** l)[:, None]).T @ gauss[key]).astype(real)
        ph = (-1j) ** l * phase[cell.bas_atom(i)]
        p = loc[i]
        for c in range(nctr):
            w = ph * rad[c]
            for y in solid[l]:
                np.multiply(w, y, out=out[p])
                p += 1
    return out


def _ball(box, key):
    """Izgaranın çözebildiği G küresi: (küredeki sıralar, ızgara → küre sırası (dışı: son), G vektörleri)."""
    if key not in box.ball:
        f = [scipy.fft.fftfreq(n, 1.0 / n) for n in key]
        g = np.stack(np.meshgrid(*f, indexing='ij'), axis=-1).reshape(-1, 3) @ box.b
        top = min(np.pi * n / np.linalg.norm(v) for n, v in zip(key, box.a))
        ok = np.where(np.linalg.norm(g, axis=1) < top * (1 - 1e-9))[0]
        inv = np.full(len(g), len(ok))
        inv[ok] = np.arange(len(ok))
        box.ball[key] = ok, inv, g[ok]
    return box.ball[key]


def _scatter(x, inv):
    """Küredeki katsayılar → bütün ızgara (küre dışı sıfır)."""
    y = np.zeros((len(x), x.shape[1] + 1), dtype=x.dtype)
    y[:, :-1] = x
    return np.take(y, inv, axis=1, mode='clip')


def waves(cell, box, k, mesh, deriv=0, single=False, workers=1):
    """e^{−ik·r}φ_k (ve türevlerin e^{−ik·r} katı) bütün ızgarada, bileşen bileşen: (fonksiyon, ızgara)."""
    key = tuple(int(n) for n in mesh)
    inv, g = _ball(box, key)[1:]
    q, ng = g + k, int(np.prod(key))
    x = fourier(cell, q, np.complex64 if single else np.complex128) * (np.float32 if single else float)(ng / box.vol)
    fac = [None]
    if deriv:
        fac += [1j * q[:, i] for i in range(3)]
    if deriv > 1:
        fac += [-q[:, i] * q[:, j] for i in range(3) for j in range(i, 3)]
    for w in fac:
        y = _scatter(x if w is None else x * w.astype(x.dtype), inv)
        yield scipy.fft.ifftn(y.reshape(-1, *key), axes=(1, 2, 3), workers=workers, overwrite_x=True).reshape(len(x), ng)


def _reach(cell, eps):
    """Kabuk başına uzaklık (bohr): ötesinde fonksiyon ve türevleri eps'in altında."""
    out = np.zeros(cell.nbas)
    r = np.linspace(0.5, 60, 1200)
    for i in range(cell.nbas):
        l, a = cell.bas_angular(i), cell.bas_exp(i)
        c = np.abs(cell._libcint_ctr_coeff(i)).max(axis=1)
        g = ((c[:, None] * np.exp(-a[:, None] * r ** 2)).sum(axis=0)) * r ** l * (1 + 2 * a.min() * r + l / r)
        far = np.where(g > 0.3 * eps)[0]
        out[i] = r[min(len(r) - 1, far[-1] + 1)] if len(far) else r[0]
    return out


def _wide(box, reach, nk, share=1.0, deriv=0):
    """Komşu hücreleri toplamak yerine FFT ile kurulması ucuz olan kabuklar (share: ızgaranın istenen payı)."""
    return 4.19 * reach ** 3 / box.vol * (WAVE[0] / nk + WAVE[1]) * share > WAVE[2] * (1, 2, 3)[deriv]      # türevler gerçel uzayda daha ucuz


def _shells(cell, use):
    """Seçili kabuklarla aynı hücre ve fonksiyonların asıl sıraları; seçim boşsa (None, [])."""
    loc = cell.ao_loc_nr()
    if not use.any():
        return None, np.zeros(0, dtype=int)
    if use.all():
        return cell, np.arange(loc[-1])
    c = cell.copy()
    c._bas = cell._bas[use]
    return c, np.concatenate([np.arange(loc[i], loc[i + 1]) for i in np.where(use)[0]])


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
        self._hop = None
        self.ns = 1 if spin is None else 2
        self.spin, self.moments = spin, moments
        self.sigma, self.smear, self.auto_sigma = sigma, smear, False
        self.hot = 0.0                                          # ilk döngülerin geçici genişletmesi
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
        self.s, self.h = self.one_electron(self.k.abs)
        self.x = pmap(self._orth, self.s)
        self.removed = max(self.nao - x.shape[1] for x in self.x)
        self.ao = Pairs(self.box, self.k.abs, self.deriv, self.mem, levels=split(self.box, FINER[self.deriv]))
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

        def dens(c, sign, f, g):
            p = c[f[0]].T.astype(self.ao.dtype, copy=False) @ f[1]
            q = p if g is None else c[g[0]].T.astype(self.ao.dtype, copy=False) @ g[1]
            d = p.real * q.real + (p.imag * q.imag if np.iscomplexobj(p) else 0)
            return d.sum(axis=0) if sign is None else sign @ d
        for n, t in enumerate(self.ao.levels):
            lev = np.zeros((self.ns, nv, t.ng))

            def one(k0, part, f, g, lev=lev):
                r = np.zeros((self.ns, nv, len(part)))
                for k in range(len(f[1])):
                    for s in range(self.ns):
                        c, sign = coeff[s][k0 + k]
                        if not c.shape[1]:
                            continue
                        for x in range(4 if nv == 2 else 1):
                            d = dens(c, sign, (f[0], f[1][k][x]), g and (g[0], g[1][k][x]))
                            r[s, min(x, 1)] += d if x == 0 else 0.5 * d
                lev[:, :, part] += r
            self.ao.each(n, one)
            out += self.ao.spread(n, lev)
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
        nk = len(ao.kpts)
        dt = np.float64 if ao.real else np.complex128
        out = np.zeros((self.ns, nk, self.nao, self.nao), dtype=dt)
        lock = Lock()
        for n, t in enumerate(ao.levels):
            w, pot, tau = self.box.vol / t.ng, ao.gather(n, v), ao.gather(n, vt)

            def one(k0, part, f, g, w=w, pot=pot, tau=tau):
                res, (i, fs), (j, gs) = [], f, g or f
                for k in range(len(fs)):
                    for s in range(self.ns):
                        a, b = fs[k], gs[k]
                        m = np.conj(a[0]) @ (b[0] * (pot[s, part] * w).astype(a.real.dtype)).T
                        if tau is not None:
                            q = (0.5 * w * tau[s, part]).astype(a.real.dtype)
                            for x in (1, 2, 3):
                                m = m + np.conj(a[x]) @ (b[x] * q).T
                        res.append((s, k0 + k, m))
                ij = np.ix_(i, j)
                with lock:
                    for s, k, m in res:
                        out[s, k][ij] += m
            ao.each(n, one)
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
        hist, e_last, cooled = [], None, False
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
                # Yoğunluk oturana kadar doluluklar yumuşatılır: metallerde Fermi düzeyi çevresindeki durumların her
                # döngüde yer değiştirmesi öz tutarlılığı onlarca döngü geciktirir. Son döngüler istenen genişletmeyle.
                hot = min(HOT[1], HOT[0] * err) if err > HOT[2] else 0.0
                cooled = bool(hot and i > 2 and not self.hot)           # genişletme kalkınca kalıntı yeniden büyüdü
                self.hot = hot
            self._solve(f)
            self._autosmear(i, cooled)
            rho = self.density(self._coeff())
            self.pot = self.potential(rho)
            e = self._band(self.h) + sum(self.pot[2].values()) + self.enn + self.ts
            if vx is not None:
                e += sum(self._band(vx[s], s) for s in range(self.ns)) - self.ex
            de = None if e_last is None else e - e_last
            if self.ao.single:                              # tek duyarlıklı toplamların adımdan adıma oynaması
                tol = max(tol, 4e-9 * abs(e))
            if self.log:
                self.log(cyc, e, de, err)
            if de is not None and abs(de) < tol and err < np.sqrt(tol) and not self.hot:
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
        sigma = max(self.sigma, self.hot)
        if self.ns == 2 and self.spin not in (None, 'free'):
            na = 0.5 * (self.nelec + self.spin)
            r = [occupations([self.e[s]], self.k.w, n, sigma, self.smear, 1.0) for s, n in enumerate((na, self.nelec - na))]
            self.occ, self.mu = [x[0][0] for x in r], [x[1] for x in r]
            self.ts = sum(x[2] for x in r)
            self.gap = min(x[3] for x in r)
        else:
            self.occ, mu, self.ts, self.gap = occupations(self.e, self.k.w, self.nelec, sigma, self.smear, self.cap)
            self.mu = [mu] * self.ns

    def _autosmear(self, i, cooled=False):
        """Doluluk kademeli çıkarsa (metal) küçük bir Gauss genişletmesi açılır."""
        if self.sigma <= 0 and i >= 1 and (self.gap < 1e-2 if cooled else not self.hot and self.gap < 1e-3):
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
    def hopping(self, v, vt=None):
        """⟨φ_μ(r)|v|φ_ν(r − T)⟩ + ½⟨∇φ_μ|v_τ|∇φ_ν⟩ örgü ötelemelerine göre: (T, [spin](T, μ, ν)).

        Bir kez hesaplanır; her k'daki matris Σ_T e^{ik·T} F(T) olur, bant yolundaki nokta sayısı maliyete girmez.
        """
        box, cell, nao = self.box, self.cell, self.nao
        eps = BAND_EPS[0] / np.sqrt(box.vol)
        ls = np.asarray(cell.get_lattice_Ls(rcut=2 * _reach(cell, eps).max() + np.linalg.norm(box.a, axis=1).sum()))
        n = np.round(ls @ np.linalg.inv(box.a)).astype(int)
        shift = -n.min(axis=0)
        size = 2 * (n.max(axis=0) + shift) + 1              # farkların kutusu
        sl = cell.aoslice_by_atom()[:, 2:]
        d = 1 if vt is not None else 0
        name = 'GTOval_sph' + ('_deriv1' if d else '')
        full, lock = {}, Lock()

        def images(part, mesh, mol, reach):
            """Bloğa ulaşan komşu hücre fonksiyonları, büyükten küçüğe: (hücre no, fonksiyon, değer, en büyük mutlak değer)."""
            xyz = (np.stack(np.unravel_index(part, tuple(mesh)), axis=1) / mesh) @ box.a
            mid = 0.5 * (xyz.min(axis=0) + xyz.max(axis=0))
            rad = np.linalg.norm(xyz - mid, axis=1).max()
            near = np.linalg.norm(mid - box.xyz[None] - ls[:, None], axis=2) < reach + rad      # (L, atom)
            rows = []
            for i in np.where(near.any(axis=1))[0]:
                x = np.asarray(mol.eval_gto(name, xyz - ls[i])).reshape(-1, len(part), nao)
                keep = np.zeros(nao, dtype=bool)
                for a in np.where(near[i])[0]:
                    keep[sl[a, 0]:sl[a, 1]] = True
                mu = np.where(keep & (np.abs(x).max(axis=(0, 1)) > eps))[0]
                if len(mu):
                    rows.append((np.full(len(mu), i), mu, x[:, :, mu].transpose(0, 2, 1)))
            if not rows:
                return None
            cellno, mu, f = (np.concatenate([r[q] for r in rows], axis=1 if q == 2 else 0) for q in range(3))
            big = np.abs(f).max(axis=(0, 2))
            o = np.argsort(-big)
            t = n[cellno[o]] + shift
            return (t[:, 0] * size[1] + t[:, 1]) * size[2] + t[:, 2], mu[o], f[:, o], big[o]

        def one(part, mesh, left, right, w, v, vt):
            a_ = images(part, mesh, *left)
            b_ = a_ if right is None else images(part, mesh, *right)
            if a_ is None or b_ is None:
                return
            code, mu, f, big = a_
            code2, nu, f2, big2 = b_
            pot = [v[s, part] * w for s in range(self.ns)]
            tau = [0.5 * w * vt[s, part] for s in range(self.ns)] if d else []
            top = max(np.abs(x).max() for x in pot + tau) * len(part)
            # Büyükten küçüğe sıralı: her dilim yalnız çarpımı eşiği aşan ortaklarla; aynı küme içinde yalnız kendinden sonrakilerle
            got = []
            for a in range(0, len(mu), 96):
                e = min(len(mu), a + 96)
                o = a if right is None else 0
                z = o + int(np.searchsorted(-big2[o:], -BAND_EPS[1] / (big[a] * top)))
                if z <= o:
                    break
                z = max(z, e) if right is None else z
                p, q = f[:, a:e], f2[:, o:z]
                c = code2[o:z][None] - code[a:e][:, None]
                ids, inv = np.unique(c, return_inverse=True)
                flat = ((inv.reshape(c.shape) * nao + mu[a:e, None]) * nao + nu[o:z][None]).ravel()
                out = []
                for s in range(self.ns):
                    m = p[0] @ (q[0] * pot[s]).T
                    if d:
                        for x in (1, 2, 3):
                            m += p[x] @ (q[x] * tau[s]).T
                    if right is None:
                        m[:, e - a:] *= 2                   # öteki yarı, k'da Hermit eşlenikle gelir
                    out.append(np.bincount(flat, m.ravel(), minlength=len(ids) * nao * nao).reshape(len(ids), nao, nao))
                got.append((ids, out))
            with lock:
                for ids, out in got:
                    for j, k in enumerate(ids):
                        x = np.stack([o[j] for o in out])
                        full[k] = full[k] + x if k in full else x
        for q, t in enumerate(self.ao.levels):
            sides = [None if c is None else (c.to_mol(), self._per_atom(c, eps)) for c in (t.left, t.right)]
            args = (t.mesh, *sides, box.vol / t.ng, self.ao.gather(q, v), self.ao.gather(q, vt))
            pmap_omp(lambda p, args=args: one(p, *args), t.parts or Orbitals._bricks(t.mesh))
        ids = np.array(sorted(full))
        half = size // 2                                    # fark kodu: ((a·s1 + b)·s2 + c), |a|, |b|, |c| ≤ half
        c = (ids + half[2]) % size[2] - half[2]
        r = (ids - c) // size[2]
        b = (r + half[1]) % size[1] - half[1]
        return np.stack([(r - b) // size[1], b, c], axis=1), np.stack([full[k] for k in ids], axis=1)

    @staticmethod
    def _per_atom(cell, eps):
        r = np.zeros(cell.natm)
        np.maximum.at(r, cell._bas[:, 0], _reach(cell, eps))
        return r

    def _plane(self, v, vt, kabs):
        """matrices() gibi; bütün fonksiyonlar FFT ile, blok ve faz çarpımı olmadan, tek duyarlıkla (özdeğerde ~1e-6 Eh)."""
        w, out = self.box.w, np.zeros((self.ns, len(kabs), self.nao, self.nao), dtype=complex)

        def one(k):
            for c, u in enumerate(waves(self.cell, self.box, kabs[k], self.box.mesh, 1 if vt is not None else 0, True)):
                for s in range(self.ns):
                    out[s, k] += u.conj() @ (u * (v[s] * w if c == 0 else 0.5 * w * vt[s]).astype(np.float32)).T
        pmap_omp(one, range(len(kabs)))
        return 0.5 * (out + out.conj().swapaxes(-1, -2))

    def _along(self, kfrac):
        """Etkin potansiyelin matrisleri: fn(k dilimi) → [spin][k]; k başına ızgarada ya da ötelemeler üzerinden, ucuz olan."""
        v, vt = self.pot[:2]
        eps, nc = BAND_EPS[0] / np.sqrt(self.box.vol), 4 if vt is not None else 1
        once = each = 0                                     # işlem sayısı: bir kez ötelemeler / k başına ızgara
        for t in self.ao.levels:
            far = [(4.19 * _reach(c, eps) ** 3 * np.diff(c.ao_loc_nr())).sum() / self.box.vol for c in (t.left, t.right or t.left)]
            if t.right is not None:
                far[0] *= t.ng / t.npts                     # t yalnız bu noktalarda
            now = [min(x, self.nao) for x in far]
            once += t.npts * ((0.6 if t.right is None else 1.2) * nc * far[0] * far[1] + 400 * sum(far))
            each += t.npts * (8 * nc * now[0] * now[1] + 400 * nc * sum(now))
        if once > each * len(kfrac) and not (self._hop and self._hop[0] is v):
            if _wide(self.box, _reach(self.cell, AO_EPS / np.sqrt(self.box.vol)), min(32, len(kfrac))).all():
                return lambda q: self._plane(v, vt, kfrac[q] @ self.box.b)
            return lambda q: self.matrices(v, vt, Pairs(self.box, kfrac[q] @ self.box.b, self.deriv, self.mem, False, self.ao.levels, True))
        if self._hop is None or self._hop[0] is not v:      # bant yolu ve durum yoğunluğu aynı matrisleri kullanır
            self._hop = (v, self.hopping(v, vt))
        t, f = self._hop[1]

        def at(q):
            ph = np.exp(2j * np.pi * (kfrac[q] @ t.T))
            m = np.stack([(ph @ x.reshape(len(t), -1)).reshape(-1, self.nao, self.nao) for x in f])
            return 0.5 * (m + m.conj().swapaxes(-1, -2))
        return at

    def bands(self, kfrac, vectors=False):
        """Verilen (kesirli) k noktalarında özdeğerler: [spin](k, bant); istenirse izdüşüm için (e, c, S)."""
        kfrac = np.reshape(kfrac, (-1, 3))
        kabs = kfrac @ self.box.b
        one_k = max(_size(self.box, t) if t.right is None else t.ng * self.nao for t in self.ao.levels) * 8 * (1 + 3 * self.deriv) / 1e6
        step = max(1, min(32, int(0.5 * self.mem / one_k)))
        veff = self._along(kfrac)
        ev, vec = [[] for _ in range(self.ns)], []
        for p in range(0, len(kabs), step):
            kk = kabs[p:p + step]
            s, h = self.one_electron(kk)
            f = veff(slice(p, p + step)) + np.asarray(h)[None]
            if self.exact:
                f = f + self.fock.at(kfrac[p:p + step])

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
    def _flat(self):
        """Kuvvette Fourier yolu ucuz mu: dolu orbitallerin bütün ızgarada iki FFT'si ile katsayı çarpımları, düzeylerin blokları."""
        nocc = max(1.0, self.nelec / self.cap / self.ns)
        whole = self.box.ng * (2 * nocc * WAVE[2] + 0.5 * self.nao * (WAVE[2] + 0.5 * nocc))
        part = sum(sum(_sides(self.box, t)[:1 if t.right is None else 2]) * t.npts for t in self.ao.levels) * 12 * WAVE[2]
        return whole < part

    def _pulay_plane(self):
        """−2 Re Σ_i f_i c*_μi ⟨∇φ_μ|v|ψ_i⟩ (fonksiyon, 3), düzlem dalgalarda: vψ_i'nin Fourier bileşenleri ile (k+G)φ_μ(k+G) çarpımı."""
        b, (v, vt) = self.box, self.pot[:2]
        key = tuple(int(n) for n in b.mesh)
        ok, inv, g3 = _ball(b, key)
        nk, out, lock = len(self.k.w), np.zeros((self.nao, 3)), Lock()
        big = int(np.ceil(self.nao * len(ok) * 24 / (0.5e6 * self.mem)))         # φ'nin Fourier dönüşümü sığmıyorsa G dilimleriyle
        cuts = [slice(p[0], p[-1] + 1) for p in np.array_split(np.arange(len(ok)), big)]
        need = (self.nao * len(ok) * 24 / big + self.nelec / self.cap / self.ns * (2 * len(ok) + 2 * b.ng) * 8) / 1e6
        n = max(1, min(nthreads(), nk, int(0.8 * self.mem / need)))
        fft = {'axes': (1, 2, 3), 'workers': max(1, nthreads() // n), 'overwrite_x': True}

        def one(k):
            q = g3 + self.k.abs[k]
            f32 = q.astype(np.float32)

            def phi(g):
                return fourier(self.cell, q[g], np.complex64) * np.float32(1 / b.vol)      # φ_μ(r) = Σ_G φ̃ e^{i(k+G)r}
            keep = phi(cuts[0]) if big == 1 else None
            res = np.zeros((self.nao, 3))
            for s in range(self.ns):
                o = self.occ[s][k]
                use = o > 1e-12
                if not use.any():
                    continue
                c = self.mo[s][k][:, use].astype(np.complex64)
                co = (c.conj() * (o[use] * self.k.w[k] * b.vol)).astype(np.complex64)
                psi = np.concatenate([c.T @ (phi(g) if keep is None else keep) for g in cuts], axis=1)
                vpsi = []
                for y in range(1 if vt is None else 4):
                    z = _scatter(psi if y == 0 else psi * (1j * f32[:, y - 1]).astype(np.complex64), inv).reshape(-1, *key)
                    z = scipy.fft.ifftn(z, norm='forward', **fft).reshape(len(z), -1)
                    z *= (v[s] if y == 0 else 0.5 * vt[s]).astype(np.float32)
                    vpsi.append(np.take(scipy.fft.fftn(z.reshape(-1, *key), norm='forward', **fft).reshape(len(z), -1), ok, axis=1))
                for g in cuts:
                    x = phi(g) if keep is None else keep
                    for y, z in enumerate(vpsi):
                        r = co @ z[:, g]
                        if y == 0:
                            res -= 2 * ((x.real * r.imag - x.imag * r.real) @ f32[g])
                        else:
                            res += 2 * (((x.real * r.real + x.imag * r.imag) * f32[g, y - 1]) @ f32[g])
            with lock:
                out[:] += res
        if n == 1:
            for k in range(nk):
                one(k)
        else:
            pmap(one, range(nk), n)
        return out

    def _pulay(self):
        """_pulay_plane ile aynı büyüklük, düzey ızgaralarının bloklarında (boşluklu hücrelerde ucuz olan)."""
        b, kabs, wk, (v, vt) = self.box, self.k.abs, self.k.w, self.pot[:2]
        ao = Pairs(b, kabs, 2 if vt is not None else 1, self.mem, False, self.ao.levels, self.ao.single)
        hess = {(1, 1): 4, (1, 2): 5, (1, 3): 6, (2, 2): 7, (2, 3): 8, (3, 3): 9}
        g = np.zeros((self.nao, 3))
        lock = Lock()

        def pulay(idx, f, jdx, h, k, s, pot, tau, w):
            """−2 Re Σ_i f_i c*_μi ⟨∇f_μ|v|ψ_i⟩, ψ = h üzerinden."""
            o = self.occ[s][k]
            ok = o > 1e-12
            c = self.mo[s][k][:, ok]
            co, out = c[idx].conj() * (o[ok] * wk[k] * w), np.zeros((len(idx), 3))
            r = co @ ((c[jdx].T @ h[0]) * pot)
            for x in range(3):
                out[:, x] -= 2 * np.real(np.einsum('mg,mg->m', np.conj(f[1 + x]), r))
            if tau is not None:
                for y in (1, 2, 3):
                    r = co @ ((c[jdx].T @ h[y]) * (0.5 * tau))
                    for x in range(3):
                        out[:, x] -= 2 * np.real(np.einsum('mg,mg->m', np.conj(f[hess[tuple(sorted((x + 1, y)))]]), r))
            return out
        for n, t in enumerate(ao.levels):
            w, pot, tau = b.vol / t.ng, ao.gather(n, v), ao.gather(n, vt)

            def one(k0, part, f, h, w=w, pot=pot, tau=tau):
                for k in range(len(f[1])):
                    for s in range(self.ns):
                        at = (k0 + k, s, pot[s, part], None if tau is None else tau[s, part], w)
                        if h is None:
                            res = [(f[0], pulay(f[0], f[1][k], f[0], f[1][k], *at))]
                        else:
                            res = [(p[0], 0.5 * pulay(p[0], p[1][k], q[0], q[1][k], *at)) for p, q in ((f, h), (h, f))]
                        with lock:
                            for i, x in res:
                                g[i] += x
            ao.each(n, one)
        return g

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
        self.ao.release()
        g = self._pulay_plane() if self._flat() else self._pulay()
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

def rotation(cell, box, op, k):
    """Bakışım işlemi temel fonksiyonları: Ŝφ_μk = Σ_ν φ_ν,Sk D_νμ. op: (W, t, atom eşlemesi), k: kesirli."""
    from pyscf.gto import mole
    w, t, perm = op
    r = np.linalg.inv(box.a) @ w.T @ box.a                  # kartezyen satır vektörünü döndürür: x → x r
    ks = k @ np.round(np.linalg.inv(w)).astype(int)
    shift = np.round(box.frac @ w.T + t - box.frac[perm]).astype(int)
    loc, out = cell.ao_loc_nr(), np.zeros((cell.nao_nr(),) * 2, dtype=complex)
    first = cell.aoslice_by_atom()[:, 0]
    pts = np.random.default_rng(1).normal(size=(40, 3))
    done = {}

    def solid(x, l):
        return np.stack([x[:, 0] ** (l - i) * x[:, 1] ** (i - j) * x[:, 2] ** j for i in range(l + 1) for j in range(i + 1)], axis=1) @ mole.cart2sph(l, normalized='sp')
    for i in range(cell.nbas):
        l, a = cell.bas_angular(i), cell.bas_atom(i)
        if l not in done:                                   # Y(x r⁻¹) = Y(x) D
            done[l] = np.linalg.lstsq(solid(pts, l), solid(pts @ np.linalg.inv(r), l), rcond=None)[0]
        j = i - first[a] + first[perm[a]]
        ph, n = np.exp(-2j * np.pi * (ks @ shift[a])), 2 * l + 1
        for c in range(cell.bas_nctr(i)):
            p, q = loc[i] + c * n, loc[j] + c * n
            out[q:q + n, p:p + n] = ph * done[l]
    return out


class Exchange:
    """K_μν(k) = Σ_k' Σ_n f_n ∫∫ φ*_μk ψ_nk'(r) v(r−r') ψ*_nk'(r') φ_νk(r'); çift yoğunluklar seyreltilmiş ızgarada."""

    def __init__(self, solver):
        self.sv = solver
        b = solver.box
        self.mesh = self._mesh(b)
        self.ng = int(np.prod(self.mesh))
        self.ao = self.k_mesh = self._t = None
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
        """v(q + G → 0): çift yoğunluğun, k ağının süper hücresindeki kendi görüntüleriyle etkileşimi çıkarılmış değeri (Madelung)."""
        sv, b = self.sv, self.sv.box
        nk = int(np.prod(sv.k.n))
        om = sv.omega
        full = sv.alpha                                      # uzun erimli pay
        lim = 0.0
        if om:                                               # (hyb − alpha)·4π/q²·(1 − e^{−q²/4ω²})
            big = b.a * np.array(sv.k.n)[:, None]             # k ağının süper hücresi; komşu görüntülerle etkileşim düşülür
            reach = 7.0 / om
            n = [int(np.ceil(reach * np.linalg.norm(v))) for v in np.linalg.inv(big).T]
            r = np.linalg.norm(np.array(list(itertools.product(*[range(-i, i + 1) for i in n]))) @ big, axis=1)
            r = r[(r > 1e-9) & (r < reach)]
            lim += (sv.hyb - sv.alpha) * (np.pi / om ** 2 - nk * b.vol * float(np.sum(scipy.special.erfc(om * r) / r)))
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

    def _apply(self, phi, kf, occd, spins=None):
        """(K φ)_ν(r), [spin] (fonk, ızgara), hücre periyodik kısımlar; phi (fonk, ızgara)."""
        sv, b = self.sv, self.sv.box
        nk = len(occd)
        m = tuple(self.mesh)
        spins = range(sv.ns) if spins is None else spins
        out = np.zeros((len(spins), phi.shape[0], self.ng), dtype=np.complex64)
        for kp, us in occd:
            v = (self.kernel((kf - kp) @ b.b) / (b.vol * nk) * (0.5 if sv.ns == 1 else 1.0)).astype(np.float32).reshape(m)
            for i, s in enumerate(spins):
                for u in us[s]:
                    x = (u.conj() * phi).reshape(-1, *m)
                    x = scipy.fft.fftn(x, axes=(1, 2, 3), overwrite_x=True)
                    x *= v
                    x = scipy.fft.ifftn(x, axes=(1, 2, 3), overwrite_x=True).reshape(phi.shape)
                    x *= u
                    out[i] += x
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
        """(değişim matrisi [spin][k], değişim enerjisi).

        Değişim işleci yalnız dolu orbitallere uygulanır ve onların uzayında tam olan −W M⁻¹ W† biçimine sıkıştırılır
        (L. Lin, J. Chem. Theory Comput. 12, 2242 (2016)); öz tutarlı çözüm ve enerji değişmez, boş düzeyler için full() gerekir.
        """
        sv, w = self.sv, self.sv.box.vol / self.ng
        self.occd, self.k_mesh = self._occupied(mo, occ), None
        use = [[occ[s][k] > 1e-8 for k in range(len(sv.k.w))] for s in range(sv.ns)]
        psi = [[mo[s][k][:, use[s][k]].T.astype(np.complex64) @ self.ao[k, 0] for k in range(len(sv.k.w))] for s in range(sv.ns)]
        jobs = [(s, k, i) for s in range(sv.ns) for k in range(len(sv.k.w)) for i in range(len(psi[s][k]))]
        ks = dict(zip(jobs, pmap(lambda j: self._apply(psi[j[0]][j[1]][j[2]:j[2] + 1], sv.k.k[j[1]], self.occd, (j[0],))[0, 0], jobs)))
        vx, e = np.zeros((sv.ns, len(sv.k.w), sv.nao, sv.nao), dtype=complex), 0.0
        for s in range(sv.ns):
            for k, wk in enumerate(sv.k.w):
                n = len(psi[s][k])
                if not n:
                    continue
                y = np.stack([ks[s, k, i] for i in range(n)])
                a = (self.ao[k, 0].conj() @ y.T).astype(complex) * w          # ⟨φ_μ|K|ψ_i⟩
                m = mo[s][k][:, use[s][k]].conj().T @ a
                m = 0.5 * (m + m.conj().T)
                q, u = np.linalg.eigh(m)
                ok = q > 1e-9 * q.max()
                b = a @ (u[:, ok] / np.sqrt(q[ok]))
                vx[s, k] = -b @ b.conj().T
                e -= 0.5 * wk * float(np.real(np.diag(m)) @ occ[s][k][use[s][k]])
        return vx, e

    def full(self):
        """Son yoğunluğun değişim matrisi, bütün temel fonksiyonları arasında (indirgenmiş k noktaları)."""
        if self.k_mesh is None:
            self.k_mesh = self._matrix(self.ao[:, 0], self.sv.k.k)
        return self.k_mesh

    def at(self, kfrac):
        """Son yoğunluğun değişim matrisi, herhangi k noktalarında: örgü ötelemeleri üzerinden ara değerleme."""
        t, x = self._hops()
        ph = np.exp(2j * np.pi * (np.reshape(kfrac, (-1, 3)) @ t.T))
        n = self.sv.nao
        m = np.stack([(ph @ y.reshape(len(t), -1)).reshape(-1, n, n) for y in x])
        return 0.5 * (m + m.conj().swapaxes(-1, -2))

    def _hops(self):
        """K(T): tam k ağından; her atom çiftinde T'nin ağ süper hücresindeki en kısa görüntüsü (eşit uzaklıktakiler paylaşır)."""
        kk = self.full()
        if self._t is not None and self._t[0] is kk:
            return self._t[1]
        sv, b = self.sv, self.sv.box
        mesh = np.array(sv.k.n)
        f = np.empty((sv.ns, len(sv.k.full), sv.nao, sv.nao), dtype=complex)
        for i in range(len(sv.k.full)):
            io, conj = sv.k.how[i]
            d = rotation(sv.cell, b, sv.k.ops[io], sv.k.k[sv.k.src[i]])
            for s in range(sv.ns):
                x = d @ kk[s, sv.k.src[i]] @ d.conj().T
                f[s, i] = x.conj() if conj else x
        cells = np.array(list(itertools.product(*[range(n) for n in mesh])))
        ph = np.exp(-2j * np.pi * (cells @ sv.k.full.T)) / len(sv.k.full)
        r = np.stack([(ph @ x.reshape(len(x), -1)).reshape(-1, sv.nao, sv.nao) for x in f])
        far = np.array(list(itertools.product(*[(-2, -1, 0, 1) if n > 1 else (0,) for n in mesh]))) * mesh
        sl = sv.cell.aoslice_by_atom()[:, 2:]
        out = {}
        for c, t0 in enumerate(cells):
            ts = t0 + far
            for i, (p0, p1) in enumerate(sl):
                for j, (q0, q1) in enumerate(sl):
                    dist = np.linalg.norm((ts + b.frac[j] - b.frac[i]) @ b.a, axis=1)
                    near = np.where(dist < dist.min() + 1e-4)[0]
                    for h in near:
                        m = out.setdefault(tuple(ts[h]), np.zeros((sv.ns, sv.nao, sv.nao), dtype=complex))
                        m[:, p0:p1, q0:q1] += r[:, c, p0:p1, q0:q1] / len(near)
        t = np.array(sorted(out))
        self._t = (kk, (t, np.stack([out[tuple(x)] for x in t], axis=1)))
        return self._t[1]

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
                ks = pmap(lambda p: self._apply(psi[p], sv.k.k[k], self.occd, (s,))[0], [slice(i, i + 1) for i in range(len(psi))])
                y = (c.conj() * o[ok] * w) @ -np.concatenate(ks)
                for x in range(3):
                    g[:, x] -= 2 * np.real(np.einsum('mg,mg->m', phi[k, 1 + x].conj(), y)) * sv.box.vol / self.ng
        return g
