"""Örtük çözücü yüzeyi (C-PCM ve IEF-PCM; SMD'nin elektrostatik kısmı da IEF-PCM'dir).

Kitaplığın PCM nesnesiyle aynı denklemler, aynı yüzey ve aynı sonuç; farklar:
  * yüzey matrislerinin çarpanlara ayrılması ve yüzey integralleri geometri başına bir kez yapılır
    (kitaplık her SCF adımında baştan hesaplar);
  * türevler K = P·S, K⁻¹R = S⁻¹(g·P⁻¹ − 1) biçimiyle yazılır (P = 1 − c·D·A, c = f/2π, g = 1 − f;
    C-PCM'de K⁻¹R = −f·S⁻¹) ve n×n×3 boyutlu ara diziler hiç kurulmaz;
  * yük merkezine göre integral türevi öteleme değişmezliğinden gelir.

Gösterim: n yüzey noktası, v yüzeydeki potansiyel, q yükler, E = ½ v·q. Yüzey: Lange ve Herbert,
J. Chem. Phys. 133 (2010) 244111 (SWIG).
"""
import numpy as np
from scipy import linalg
from scipy.special import erf
from pyscf import df, gto, lib
from pyscf.solvent import pcm as lib_pcm

from .cphf import Unsupported
from .par import nthreads, pmap, psum

SQPI = np.sqrt(np.pi)
IEF = ('IEF-PCM', 'IEFPCM')
CPCM = ('C-PCM', 'CPCM')


class _Inter(dict):
    """Ara değerler; kitaplığın beklediği tam K ve R yalnız istenirse kurulur."""

    def __missing__(self, key):
        if key == 'DA':
            self[key] = self['D'] * self['A']
        elif key in ('K', 'R'):
            n, f = len(self['A']), self['f_epsilon']
            if self['P'] is None:
                self['K'], self['R'] = self['S'], -f * np.eye(n)
            else:
                da = self['DA']
                self['K'] = self['S'] - f / (2 * np.pi) * _pdot(da, self['S'])
                self['R'] = -f * (np.eye(n) - da / (2 * np.pi))
        else:
            raise KeyError(key)
        return self[key]


def _pdot(a, b):
    out = np.empty((a.shape[0], b.shape[1]))
    m = max(64, a.shape[0] // (4 * nthreads()) + 1)
    pmap(lambda p: np.matmul(a[p:p + m], b, out=out[p:p + m]), range(0, a.shape[0], m))
    return out


def _radial(z, r, order=1):
    """φ = erf(ζr)/r için φ, φ₁ = φ'/r, φ₂ = φ₁'/r, φ₃ = φ₂'/r (r > 0)."""
    x = z * r
    e = erf(x)
    i1 = 1.0 / r
    i2 = i1 * i1
    out = [e * i1]
    if order > 0:
        g = 2.0 / SQPI * z * np.exp(-x * x)
        out.append((g - out[0]) * i2)
    if order > 1:
        out.append((3 * out[0] * i2 - g * (3 * i2 + 2 * z * z)) * i2)
    if order > 2:
        z2 = z * z
        out.append((g * (15 * i2 * i2 + 10 * z2 * i2 + 4 * z2 * z2) - 15 * out[0] * i2 * i2) * i2)
    return out


class FastPCM(lib_pcm.PCM):
    """PCM; yalnız C-PCM ve IEF-PCM, SWIG yüzeyi. Ötekilerde kitaplığın kendi yolu çalışır."""

    def _ok(self):
        return self.method.upper() in IEF + CPCM and self.surface_discretization_method.upper() == 'SWIG'

    # ------------------------------------------------------------ yüzey ve çarpanlar
    def build(self, ng=None):
        if not self._ok():
            return super().build(ng)
        from pyscf.data import radii
        from pyscf.dft import gen_grid
        rt = self.radii_table
        if rt is None:
            rt = self.vdw_scale * lib_pcm.modified_Bondi + self.r_probe / radii.BOHR
        ng = ng or gen_grid.LEBEDEV_ORDER[self.lebedev_order]
        sf = self.surface = lib_pcm.gen_surface(self.mol, rad=rt, ng=ng, surface_discretization_method='SWIG')
        ief = self.method.upper() in IEF
        eps = self.eps
        if ief:
            f = (eps - 1.0) / (eps + 1.0) if eps != float('inf') else 1.0
        else:
            f = (eps - 1.0) / eps if eps != float('inf') else 1.0
        x, z, nv = sf['grid_coords'], sf['charge_exp'], sf['norm_vec']
        a = sf['weights'] * sf['R_vdw'] ** 2 * sf['switch_fun']
        n = len(z)
        s = np.empty((n, n))
        d = np.empty((n, n)) if ief else None

        def rows(p):
            i = slice(p, min(n, p + 128))
            r = x[i, None] - x[None]
            rr = np.sqrt(np.einsum('ijx,ijx->ij', r, r))
            k = np.arange(i.start, i.stop)
            rr[k - p, k] = 1.0
            zz = z[i, None] * z / np.sqrt(z[i, None] ** 2 + z ** 2)
            t = _radial(zz, rr, 1 if ief else 0)
            s[i] = t[0]
            if ief:
                d[i] = -t[1] * np.einsum('ijx,jx->ij', r, nv)

        pmap(rows, range(0, n, 128))
        k = np.arange(n)
        s[k, k] = z * np.sqrt(2 / np.pi) / sf['switch_fun']
        if ief:
            d[k, k] = -z * np.sqrt(2 / np.pi) / (2 * sf['R_vdw'])

        try:
            low = _chol(s)
        except np.linalg.LinAlgError as exc:
            raise Unsupported('yüzey matrisi') from exc
        lu = None
        if ief:
            p = d * (-f / (2 * np.pi) * a)
            p[k, k] += 1.0
            lu = _lu(p)
        nuc = self.mol.atom_charges()
        r = x[:, None] - sf['atom_coords']
        self.v_grids_n = _radial(z[:, None], np.linalg.norm(r, axis=2), 0)[0] @ nuc
        self._intermediates = _Inter(S=s, D=d, A=a, f_epsilon=f, L=low, P=lu, V={})

    def _solve_s(self, b):
        return linalg.cho_solve(self._intermediates['L'], b, check_finite=False)

    def _solve_p(self, b, trans=0):
        if self._intermediates['P'] is None:
            return b
        return linalg.lu_solve(self._intermediates['P'], b, trans=trans, check_finite=False)

    def _n(self, b, trans=0):
        """N·b (N = g·P⁻¹ − 1, C-PCM'de −f)."""
        im = self._intermediates
        if im['P'] is None:
            return -im['f_epsilon'] * b
        return (1 - im['f_epsilon']) * self._solve_p(b, trans) - b

    def charges(self, v, both=False):
        """v (…, n) → bakışımlı yükler ½(M + Mᵀ)v; both: (q = Mv, q_sym)."""
        b = np.atleast_2d(v).T
        m = b.shape[1]
        x = self._solve_s(np.concatenate([self._n(b), b], axis=1))
        q, qt = x[:, :m], self._n(x[:, m:], 1)
        qs = 0.5 * (q + qt)
        return (q.T, qs.T) if both else qs.T.reshape(np.shape(v))

    # ------------------------------------------------------------ yüzey integralleri
    def _blocks(self):
        """(g0, g1, (pq|g) sıkıştırılmış (çift, nokta)); sığan bloklar bellekte kalır."""
        im, mol = self._intermediates, self.mol
        n = len(im['A'])
        nn = mol.nao * (mol.nao + 1) // 2
        blk = int(min(max(3e8 / 8 / nn, 16), 256))
        room = int(0.3 * self.max_memory * 1e6 / 8 / nn)
        sf = self.surface
        opt = None
        for g0 in range(0, n, blk):
            v = im['V'].get(g0)
            if v is None:
                g1 = min(n, g0 + blk)
                name = mol._add_suffix('int3c2e')
                if opt is None:
                    opt = gto.moleintor.make_cintopt(mol._atm, mol._bas, mol._env, name)
                fm = gto.fakemol_for_charges(sf['grid_coords'][g0:g1], expnt=sf['charge_exp'][g0:g1] ** 2)
                fm.cart = mol.cart
                v = df.incore.aux_e2(mol, fm, intor=name, aosym='s2ij', cintopt=opt)
                if g1 <= room:
                    im['V'][g0] = v
            yield g0, g0 + v.shape[1], v

    def potential(self, dms):
        """Elektron yoğunluklarının yüzeydeki potansiyeli Σ D_pq (pq|g) (küme, n)."""
        dms = np.asarray(dms)
        dms = dms.reshape(-1, *dms.shape[-2:])
        d = lib.pack_tril(dms + dms.transpose(0, 2, 1))
        i = np.arange(dms.shape[-1])
        d[:, i * (i + 1) // 2 + i] *= 0.5
        out = np.empty((len(d), len(self._intermediates['A'])))

        def one(b):
            out[:, b[0]:b[1]] = d @ b[2]
        for grp in _groups(self._blocks()):
            pmap(one, grp)
        return out

    def matrix(self, q, right=None):
        """−Σ_g (pq|g)·q_g (küme, nao, nao); right: spin başına C, dönen spin başına (küme, nao, sütun)."""
        q = np.atleast_2d(q)
        nao = self.mol.nao
        nn = nao * (nao + 1) // 2
        step = max(1, int(0.05 * self.max_memory * 1e6 / 8 / nn / nthreads()))
        res = [np.empty((len(q), nao, c.shape[1])) for c in right] if right is not None else np.empty((len(q), nao, nao))
        for s0 in range(0, len(q), step):
            qs = q[s0:s0 + step]
            acc = np.zeros((nn, len(qs)))

            def one(b, a):
                a -= b[2] @ qs[:, b[0]:b[1]].T
            for grp in _groups(self._blocks()):
                acc += psum(one, grp, lambda: np.zeros((nn, len(qs))))

            def put(i):
                m = lib.unpack_tril(acc[:, i].copy())
                if right is None:
                    res[s0 + i] = m
                else:
                    for r, c in zip(res, right):
                        r[s0 + i] = m @ c
            pmap(put, range(len(qs)))
        return res

    # ------------------------------------------------------------ kitaplığın arabirimi
    def _get_v(self, dms):
        if not self._ok():
            return super()._get_v(dms)
        return self.potential(dms)

    def _get_vmat(self, q):
        if not self._ok():
            return super()._get_vmat(q)
        return self.matrix(q)

    def _get_vind(self, dms):
        if not self._ok():
            return super()._get_vind(dms)
        if not self._intermediates:
            self.build()
        nao = dms.shape[-1]
        dms = dms.reshape(-1, nao, nao)
        if len(dms) == 2:
            dms = (dms[0] + dms[1])[None]
        v = self.v_grids_n - self.potential(dms)
        q, qs = self.charges(v, both=True)
        self._intermediates.update(q=q[0], q_sym=qs[0], v_grids=v[0], dm=dms)
        return 0.5 * float(qs[0] @ v[0]), self.matrix(qs)[0]

    def _B_dot_x(self, dms):
        if not self._ok():
            return super()._B_dot_x(dms)
        if not self._intermediates:
            self.build()
        return self.matrix(self.charges(-self.potential(dms))).reshape(dms.shape)

    def grad(self, dm):
        if not self._ok():
            return super().grad(dm)
        self._sync(dm)
        q = self._intermediates['q_sym']
        return np.einsum('axg,g->ax', self.dpotential(dm), q) + self._solver_gradient()

    def hess(self, dm):
        if not self._ok():
            return super().hess(dm)
        return hessian(self, dm)[0]

    def _sync(self, dm):
        if not self._intermediates:
            self.build()
        old = self._intermediates.get('dm')
        if old is None or np.linalg.norm(old - dm) > 1e-10:
            self._get_vind(np.asarray(dm))

    # ------------------------------------------------------------ türevler
    def _ip1(self, fn, zero=None, atoms=None):
        """fn(atom, dilim, T, φ', φ[, toplayıcı]) her nokta bloğu için bir iş parçacığında.

        T[x, q, p, g] = (∇p q| nokta yük g). Yüzey yükleri dar Gauss dağılımıdır (üs ζ²); (∇p q|g) = T − φ'·φ, burada
        φ'[x, g, p] = π/ζ²·∇φ_p(g): temas terimi. Kalan 1/ζ⁴ mertebesindedir (enerji türevinde ~1e-8)."""
        from threading import local
        mol, sf = self.mol, self.surface
        nao, blk, own = mol.nao, 104, local()
        name = mol._add_suffix('int1e_grids_ip')

        def one(job, *acc):
            a, g0, g1 = job
            if not hasattr(own, 'buf'):
                lib.num_threads(1)                          # OpenMP yalnız bu iş parçacığında kapanır
                own.buf = np.empty(3 * blk * nao * nao)
            xyz, n = sf['grid_coords'][g0:g1], g1 - g0
            t = mol.intor(name, grids=xyz, out=own.buf[:3 * n * nao * nao]).transpose(0, 3, 2, 1)
            d1 = mol.eval_gto(mol._add_suffix('GTOval_ip'), xyz) * (np.pi / sf['charge_exp'][g0:g1, None] ** 2)
            fn(a, slice(g0, g1), t, d1, mol.eval_gto(mol._add_suffix('GTOval'), xyz), *acc)
        jobs = [(a, g, min(p1, g + blk)) for a, (p0, p1) in enumerate(sf['gslice_by_atom'])
                if atoms is None or a in atoms for g in range(p0, p1, blk)]
        if nthreads() == 1 or len(jobs) == 1:               # aynı iş parçacığında çalışır: OpenMP ayarına dokunulmaz
            own.buf = np.empty(3 * blk * nao * nao)
        return pmap(one, jobs) if zero is None else psum(one, jobs, zero)

    def _ipip(self, name):
        """(atom, g0, g1, ikinci türev integralleri (9, nao, nao, nokta))."""
        mol, sf = self.mol, self.surface
        name = mol._add_suffix(name)
        opt = gto.moleintor.make_cintopt(mol._atm, mol._bas, mol._env, name)
        blk = int(max(8, min(400, 4e8 / 8 / 9 / mol.nao ** 2)))
        for a, (p0, p1) in enumerate(sf['gslice_by_atom']):
            for g0 in range(p0, p1, blk):
                g1 = min(p1, g0 + blk)
                fm = gto.fakemol_for_charges(sf['grid_coords'][g0:g1], expnt=sf['charge_exp'][g0:g1] ** 2)
                fm.cart = mol.cart
                yield a, g0, g1, df.incore.aux_e2(mol, fm, intor=name, aosym='s1', cintopt=opt)

    def dpotential(self, dm):
        """Yüzeydeki toplam potansiyelin (çekirdek − elektron) atom konumlarına göre türevi (atom, 3, n)."""
        mol, sf = self.mol, self.surface
        natm, x, z = mol.natm, sf['grid_coords'], sf['charge_exp']
        zn = mol.atom_charges()
        r = x[:, None] - sf['atom_coords']
        g = _radial(z[:, None], np.linalg.norm(r, axis=2), 1)[1][:, :, None] * r * zn[:, None]      # ∂/∂r_g
        out = -g.transpose(1, 2, 0)
        aos = [tuple(s) for s in mol.aoslice_by_atom()[:, 2:]]
        own = np.zeros((natm, len(z)), dtype=bool)
        for a, (p0, p1) in enumerate(sf['gslice_by_atom']):
            out[a, :, p0:p1] += g[p0:p1].sum(axis=1).T
            own[a, p0:p1] = True

        def one(a, g, t, d1, ao):
            y = np.einsum('xqpg,qp->xpg', t, dm) - (d1 * (ao @ dm)).transpose(0, 2, 1)
            ya = np.stack([y[:, s:e].sum(axis=1) for s, e in aos])
            out[:, :, g] += 2 * ya
            out[a][:, g] -= 2 * ya.sum(axis=0)
        self._ip1(one)
        return out

    def _solver_gradient(self):
        """½ vᵀ(∂M)v."""
        im = self._intermediates
        s, q0, y, z, c = self._vectors()
        natm = self.mol.natm
        sf = self.surface
        la, _ = _switch_terms(sf)
        ss, sr = _pair_grad(self, q0, None, s)
        de = -0.5 * _pair_to_atoms(ss, sf, natm)
        de += 0.5 * np.einsum('i,iax->ax', im['S'].diagonal() * s * q0, la)                       # ∂(1/F) = −L/F
        if im['P'] is not None:
            g = 1 - im['f_epsilon']
            dd, _ = _pair_grad(self, im['A'] * y, 'D', z)
            de += 0.5 * g * c * _pair_to_atoms(dd, sf, natm)
            de += 0.5 * g * c * np.einsum('i,iax->ax', (z @ im['D']) * im['A'] * y, la)
        return de

    def _vectors(self):
        """(s = S⁻¹v, q = Mv, y = P⁻¹v, z = P⁻ᵀs, c = f/2π)."""
        im = self._intermediates
        v = im['v_grids']
        s = self._solve_s(v[:, None])[:, 0]
        if im['P'] is None:
            return s, im['q'], v, s, 0.0
        return s, im['q'], self._solve_p(v[:, None])[:, 0], self._solve_p(s[:, None], 1)[:, 0], im['f_epsilon'] / (2 * np.pi)


def _chol(a, nb=256):
    """Bakışımlı, artı tanımlı a = L·Lᵀ (bloklu; güncellemeler iş parçacıklarında)."""
    a = a.copy()
    n = len(a)
    for k in range(0, n, nb):
        e = min(n, k + nb)
        a[k:e, k:e] = low = np.linalg.cholesky(a[k:e, k:e])
        if e == n:
            break
        inv = linalg.lapack.dtrtri(low, lower=1)[0]
        a[e:, k:e] = p = a[e:, k:e] @ np.tril(inv).T

        def upd(i):
            j = min(n, i + nb)
            a[i:j, e:j] -= p[i - e:j - e] @ p[:j - e].T
        pmap(upd, range(e, n, nb))
    return np.asfortranarray(a), True           # çözücü Fortran düzeni ister; yoksa her çağrıda kopyalar


def _lu(a, nb=256):
    """P·a = L·U (kısmi pivotlu, bloklu); lu_solve biçiminde (lu, piv). a'nın üzerine yazılır."""
    n = len(a)
    piv = np.empty(n, dtype=np.int32)
    for k in range(0, n, nb):
        e = min(n, k + nb)
        lu, pv, info = linalg.lapack.dgetrf(a[k:, k:e])
        if info:
            raise Unsupported('yüzey matrisi')
        a[k:, k:e] = lu
        piv[k:e] = pv + k
        for i, j in enumerate(pv):
            if i != j:
                for s in (slice(0, k), slice(e, n)):
                    t = a[k + i, s].copy()
                    a[k + i, s] = a[k + j, s]
                    a[k + j, s] = t
        if e == n:
            break
        inv = np.tril(linalg.lapack.dtrtri(lu[:e - k], lower=1, unitdiag=1)[0], -1)
        inv[np.arange(e - k), np.arange(e - k)] = 1.0
        u = _pdot(inv, a[k:e, e:]) if e - k > nb else inv @ a[k:e, e:]
        a[k:e, e:] = u

        def upd(i):
            j = min(n, i + nb)
            a[i:j, e:] -= a[i:j, k:e] @ u
        pmap(upd, range(e, n, nb))
    return np.asfortranarray(a), piv


def _groups(gen):
    """Blokları iş parçacığı sayısı kadar topla (integraller kendi içinde paralel, çarpımlar bloklar arasında)."""
    grp = []
    for b in gen:
        grp.append(b)
        if len(grp) >= 2 * nthreads():
            yield grp
            grp = []
    if grp:
        yield grp


def _switch_terms(sf, second=None):
    """L[i, atom, 3] = ∂ln F_i/∂R_atom; second = [w…]: Σ_i w_i ∂²ln F_i (atom, 3, atom, 3) listesi."""
    x, xa = sf['grid_coords'], sf['atom_coords']
    natm = len(xa)
    r = x[:, None] - xa
    rr = np.linalg.norm(r, axis=2)
    t = (rr - sf['R_in_J']) / sf['R_sw_J']
    on = (t >= 1e-8) & (t < 1.0)
    for a, (p0, p1) in enumerate(sf['gslice_by_atom']):
        on[p0:p1, a] = False
    tt = np.where(on, t, 0.5)
    # SWIG anahtarı h(t) = t³(10 − 15t + 6t²); ln h'nin türevleri
    h = tt ** 3 * (10 - 15 * tt + 6 * tt ** 2)
    dl = 30 * (tt * (1 - tt)) ** 2 / h
    p1_ = np.where(on, dl / sf['R_sw_J'], 0.0)
    u = r / rr[:, :, None]
    lj = p1_[:, :, None] * u                                                  # nokta konumuna göre
    la = -lj
    for a, (g0, g1) in enumerate(sf['gslice_by_atom']):
        la[g0:g1, a] += lj[g0:g1].sum(axis=1)
    if second is None:
        return la, None
    p2 = np.where(on, (60 * tt * (1 - tt) * (1 - 2 * tt) / h - dl ** 2) / sf['R_sw_J'] ** 2, 0.0)
    a1 = p1_ / rr
    out = []
    for w in second:
        e = np.zeros((natm, 3, natm, 3))
        for a, (g0, g1) in enumerate(sf['gslice_by_atom']):
            wi = w[g0:g1, None]
            b = np.einsum('ij,ijx,ijy->jxy', wi * (p2 - a1)[g0:g1], u[g0:g1], u[g0:g1], optimize=True)
            b += (wi * a1[g0:g1]).sum(axis=0)[:, None, None] * np.eye(3)
            for j in range(natm):
                e[a, :, a] += b[j]
                e[j, :, j] += b[j]
                e[a, :, j] -= b[j]
                e[j, :, a] -= b[j]
        out.append(e)
    return la, out


def _rows(sf, m=128):
    for a, (p0, p1) in enumerate(sf['gslice_by_atom']):
        for i in range(p0, p1, m):
            yield a, i, min(p1, i + m)


def _pair_grad(ws, b, kind, left=None):
    """Çift çekirdeğinin (S ya da D) nokta i'ye göre gradyanı, sağdan b_j ile çarpılıp j atomu üzerinden toplanmış.

    left verilirse yalnız atom–atom toplamı (atom, atom, 3) döner: Σ_{i∈A, j∈B} left_i ∇_i X_ij b_j.
    left yoksa (n, atom, 3) dizisi ve D için ayrıca Σ_{i∈A} b'_i ∇_i D_ij gerekir (bkz. _pair_vectors)."""
    sf = ws.surface
    x, z, nv = sf['grid_coords'], sf['charge_exp'], sf['norm_vec']
    natm = len(sf['atom_coords'])
    starts = [p for p, _ in sf['gslice_by_atom']]

    def one(row, acc):
        a, i0, i1 = row
        g = _grad_block(x, z, nv, i0, i1, kind)
        acc[a] += np.add.reduceat(np.einsum('i,ijx->jx', left[i0:i1], g) * b[:, None], starts, axis=0)
    _need_nonempty(sf)
    return psum(one, list(_rows(sf)), lambda: np.zeros((natm, natm, 3))), None


def _need_nonempty(sf):
    if any(p1 <= p0 for p0, p1 in sf['gslice_by_atom']):
        raise Unsupported('yüzeyde noktası olmayan atom')


def _grad_block(x, z, nv, i0, i1, kind):
    """∇_i S_ij ya da ∇_i D_ij; (satır, n, 3), köşegen 0."""
    r = x[i0:i1, None] - x[None]
    rr = np.sqrt(np.einsum('ijx,ijx->ij', r, r))
    k = np.arange(i0, i1)
    rr[k - i0, k] = 1.0
    zz = z[i0:i1, None] * z / np.sqrt(z[i0:i1, None] ** 2 + z ** 2)
    if kind != 'D':
        t = _radial(zz, rr, 1)[1]
        t[k - i0, k] = 0
        return t[:, :, None] * r
    _, f1, f2 = _radial(zz, rr, 2)
    f1[k - i0, k] = 0
    f2[k - i0, k] = 0
    rn = np.einsum('ijx,jx->ij', r, nv)
    return -(f2 * rn)[:, :, None] * r - f1[:, :, None] * nv


def _pair_to_atoms(w, sf, natm):
    """w[A, B] = Σ left_i ∇_i X_ij b_j → atom kuvveti: i'nin atomu +, j'nin atomu −."""
    return w.sum(axis=1) - w.sum(axis=0)


# ---------------------------------------------------------------- ikinci türev ve Fock türevi
def _pair_vectors(ws, sb, db=None, dz=None):
    """[S_a·b for b in sb] (köşegen dışı), D_a·db, D_aᵀ·dz; her biri (atom, 3, n)."""
    sf = ws.surface
    x, z, nv = sf['grid_coords'], sf['charge_exp'], sf['norm_vec']
    n, natm = len(z), len(sf['atom_coords'])
    starts = [p for p, _ in sf['gslice_by_atom']]
    out = [np.zeros((natm, 3, n)) for _ in sb]
    od = np.zeros((natm, 3, n)) if db is not None else None

    def right(o, g, b, a, i0, i1):
        w = np.add.reduceat(g * b[:, None], starts, axis=1)                  # (satır, atom, 3)
        o[:, :, i0:i1] = -w.transpose(1, 2, 0)
        o[a, :, i0:i1] += w.sum(axis=1).T

    def one(row, acc):
        a, i0, i1 = row
        g = _grad_block(x, z, nv, i0, i1, 'S')
        for o, b in zip(out, sb):
            right(o, g, b, a, i0, i1)
        if db is not None:
            g = _grad_block(x, z, nv, i0, i1, 'D')
            right(od, g, db, a, i0, i1)
            acc[a] += np.einsum('i,ijx->xj', dz[i0:i1], g)
    _need_nonempty(sf)
    odt = psum(one, list(_rows(sf)), lambda: np.zeros((natm, 3, n) if db is not None else (natm, 1, 1)))
    if db is None:
        return out, None, None
    tot = odt.sum(axis=0)
    for a, (p0, p1) in enumerate(sf['gslice_by_atom']):
        odt[a, :, p0:p1] -= tot[:, p0:p1]
    return out, od, odt


def _pair_second(ws, terms):
    """Σ_{i≠j} left_i ∂²X_ij right_j (atom, 3, atom, 3); terms: [(çarpan, 'S'|'D', left, right)]."""
    sf = ws.surface
    x, z, nv = sf['grid_coords'], sf['charge_exp'], sf['norm_vec']
    natm = len(sf['atom_coords'])
    starts = [p for p, _ in sf['gslice_by_atom']]
    need_d = any(k == 'D' for _, k, _, _ in terms)

    def one(row, acc):
        a, i0, i1 = row
        r = x[i0:i1, None] - x[None]
        rr = np.sqrt(np.einsum('ijx,ijx->ij', r, r))
        k = np.arange(i0, i1)
        rr[k - i0, k] = 1.0
        zz = z[i0:i1, None] * z / np.sqrt(z[i0:i1, None] ** 2 + z ** 2)
        f = _radial(zz, rr, 3 if need_d else 2)[1:]
        for t in f:
            t[k - i0, k] = 0
        iso = np.zeros(rr.shape)
        rad = np.zeros(rr.shape)
        mix = np.zeros(rr.shape)
        rn = np.einsum('ijx,jx->ij', r, nv) if need_d else None
        for c, kind, left, right in terms:
            w = c * left[i0:i1, None] * right
            if kind == 'S':
                iso += w * f[0]
                rad += w * f[1]
            else:
                iso -= w * f[1] * rn
                rad -= w * f[2] * rn
                mix -= w * f[1]
        b = np.einsum('ijx,ijy->jxy', rad[:, :, None] * r, r)
        b += iso.sum(axis=0)[:, None, None] * np.eye(3)
        if need_d:
            t = np.einsum('ij,ijx->jx', mix, r)[:, :, None] * nv[:, None, :]
            b += t + t.transpose(0, 2, 1)
        acc[a] += np.add.reduceat(b, starts, axis=0)
    w = psum(one, list(_rows(sf)), lambda: np.zeros((natm, natm, 3, 3)))
    return _pair_blocks(w)


def _pair_blocks(w):
    """w[A, B] (3×3): f(R_A − R_B) türü terimin ikinci türevi → (atom, 3, atom, 3)."""
    natm = len(w)
    e = -(w + w.transpose(1, 0, 3, 2))
    i = np.arange(natm)
    e[i, i] += w.sum(axis=1) + w.sum(axis=0).transpose(0, 2, 1)
    return e.transpose(0, 2, 1, 3)


def _integral_second(ws, dm, q):
    """Σ_g q_g ∂²v_g (v = çekirdek − elektron) (atom, 3, atom, 3)."""
    mol, sf = ws.mol, ws.surface
    natm, x, z = mol.natm, sf['grid_coords'], sf['charge_exp']
    r = x[:, None] - sf['atom_coords']
    _, f1, f2 = _radial(z[:, None], np.linalg.norm(r, axis=2), 2)
    wt = q[:, None] * mol.atom_charges()
    w = np.zeros((natm, natm, 3, 3))
    for c, (p0, p1) in enumerate(sf['gslice_by_atom']):
        w[c] = np.einsum('gax,gay->axy', (wt * f2)[p0:p1, :, None] * r[p0:p1], r[p0:p1])
        w[c] += (wt * f1)[p0:p1].sum(axis=0)[:, None, None] * np.eye(3)
    out = _pair_blocks(w)
    aos = [tuple(s) for s in mol.aoslice_by_atom()[:, 2:]]
    nao = mol.nao
    for name, k in (('int3c2e_ipip1', 0), ('int3c2e_ipvip1', 1)):
        t = np.zeros((natm, 9, nao, nao))
        for a, g0, g1, v in ws._ipip(name):
            t[a] += _dot_last(v, q[g0:g1])
        if k == 0:
            u = np.einsum('cxpq,pq->cxp', t, dm, optimize=True)
            u = np.stack([u[:, :, s:e].sum(axis=2) for s, e in aos], axis=1).reshape(natm, natm, 3, 3)
        else:
            xx = np.empty((natm, natm, natm, 3, 3))
            for i, (s, e) in enumerate(aos):
                for j, (s2, e2) in enumerate(aos):
                    xx[:, i, j] = np.einsum('cxpq,pq->cx', t[:, :, s:e, s2:e2], dm[s:e, s2:e2]).reshape(natm, 3, 3)
    kc = xx.transpose(0, 1, 3, 2, 4).copy()                                   # (c, A, 3, B, 3)
    kc = kc + kc.transpose(0, 3, 4, 1, 2)
    for c in range(natm):
        for a in range(natm):
            kc[c, a, :, a] += 2 * u[c, a]
    out -= kc.sum(axis=0)
    for c in range(natm):
        m = kc[c].sum(axis=0)                                                 # (3, B, 3)
        out[c] += m
        out[:, :, c] += m.transpose(1, 2, 0)
        out[c, :, c] -= m.sum(axis=1)
    return out


def _dot_last(v, q):
    """(b, p, q, g)·q_g → (b, p, q)."""
    if v.flags.f_contiguous:
        return (v.reshape(-1, v.shape[-1], order='F') @ q).reshape(v.shape[:-1], order='F')
    return np.stack([np.einsum('pqg,g->pq', b, q) for b in v])


def hessian(ws, dm):
    """(H (atom, atom, 3, 3), yüklerin türevi (3N, n)): sabit elektron yoğunluğunda ikinci türev."""
    ws._sync(dm)
    im, sf = ws._intermediates, ws.surface
    natm, n = ws.mol.natm, len(im['A'])
    n3 = 3 * natm
    s, q0, y, z, c = ws._vectors()
    q = im['q_sym']
    dv = ws.dpotential(dm).reshape(n3, n)
    ief = im['P'] is not None
    a = im['A']
    sii = im['S'].diagonal()
    dz = z @ im['D'] if ief else None
    (sq, ss), db, dtz = _pair_vectors(ws, (q0, s), a * y if ief else None, z)
    weights = [sii * s * q0] + ([a * dz * y] if ief else [])
    la, sec = _switch_terms(sf, weights)
    la = la.transpose(1, 2, 0).reshape(n3, n)
    sq = sq.reshape(n3, n) - la * (sii * q0)
    ss = ss.reshape(n3, n) - la * (sii * s)
    terms = [(-0.5, 'S', s, q0)]
    if ief:
        g = 1 - im['f_epsilon']
        terms.append((0.5 * g * c, 'D', z, a * y))
        db, dtz = db.reshape(n3, n), dtz.reshape(n3, n)
        pay = -c * (db + _pdot(la * (a * y), im['D'].T))
        ptz = -c * (a * dtz + la * (a * dz))
        ppay = ws._solve_p(pay.T).T
        t = sq + g * ppay
        nts = -g * ws._solve_p(ptz.T, 1).T
    else:
        t, nts = sq, 0.0
    st = ws._solve_s(t.T).T
    mta = -ws._n(ws._solve_s(ss.T), 1).T + nts
    dqf = 0.5 * (mta - st)
    dq = dqf + ws.charges(dv)
    x = ss @ st.T
    h = 0.5 * (x + x.T)
    h -= 0.5 * ((la * weights[0]) @ la.T - sec[0].reshape(n3, n3))
    if ief:
        x = (la * (a * y)) @ dtz.T
        w = (la * weights[1]) @ la.T + sec[1].reshape(n3, n3)
        h += 0.5 * g * c * (x + x.T + w)
        x = ptz @ ppay.T
        h += 0.5 * g * (x + x.T)
    h += _pair_second(ws, terms).reshape(n3, n3)
    h += dv @ dq.T + dqf @ dv.T
    h += _integral_second(ws, dm, q).reshape(n3, n3)
    return h.reshape(natm, 3, natm, 3).transpose(0, 2, 1, 3), dq


def fock_derivative(ws, dq, cocc):
    """∂(−Σ_g (pq|g) q_g)/∂R · C; yüklerin türevi dahil. Spin başına (3N, nao, dolu)."""
    mol = ws.mol
    q = ws._intermediates['q_sym']
    out = ws.matrix(dq, right=cocc)
    nao = mol.nao
    aos = [tuple(s) for s in mol.aoslice_by_atom()[:, 2:]]

    def one(a, g, t, d1, ao, acc):
        w = q[g]
        for x in range(3):
            acc[a - a0, x] += (t[x].reshape(-1, t.shape[3]) @ w).reshape(nao, nao).T
            acc[a - a0, x] -= (d1[x] * w[:, None]).T @ ao
    tot = np.zeros((3, nao, nao))
    m = max(1, min(mol.natm, int(0.2 * ws.max_memory * 1e6 / (24.0 * nao * nao * nthreads()))))
    for a0 in range(0, mol.natm, m):                                            # yüzey noktasının atomuna göre
        k = range(a0, min(mol.natm, a0 + m))
        for a, t in zip(k, ws._ip1(one, lambda: np.zeros((len(k), 3, nao, nao)), k)):
            tot += t
            t = t + t.transpose(0, 2, 1)
            for o, c in zip(out, cocc):
                o[3 * a:3 * a + 3] -= np.matmul(t, c)
    for a, (s, e) in enumerate(aos):
        t = np.zeros((3, nao, nao))
        t[:, s:e] = tot[:, s:e]
        t[:, :, s:e] += tot[:, s:e].transpose(0, 2, 1)
        for o, c in zip(out, cocc):
            o[3 * a:3 * a + 3] += np.matmul(t, c)
    return out


class Response:
    """CPHF'de çözücünün yanıtı: v[ρ¹] = −(pq|g)·Q·v¹, Q = ½(M + Mᵀ)."""

    def __init__(self, ws, cocc, cvir, g):
        self.ws, self.cocc, self.cvir, self.g = ws, cocc, cvir, g

    def apply_ao(self, xs):
        d = 2 * self.g * sum(np.matmul(x, c.T) for x, c in zip(xs, self.cocc))
        return self.ws.matrix(self.ws.charges(-self.ws.potential(d)), right=self.cocc)

    def apply(self, xs):
        out = self.apply_ao([np.matmul(cv, x) for cv, x in zip(self.cvir, xs)])
        return [np.matmul(cv.T, o) for cv, o in zip(self.cvir, out)]


def check(ws):
    if not (isinstance(ws, FastPCM) and ws._ok()):
        raise Unsupported('çözücü modeli')


def speed_up(ws):
    """Kitaplığın PCM nesnesini hızlı sürüme çevirir (aynı ayarlar, aynı denklemler)."""
    if type(ws) is lib_pcm.PCM:
        ws.__class__ = FastPCM
    return ws
