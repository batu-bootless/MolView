"""Büyük moleküller için seyrek üç merkezli tensör ve onunla J/K.

L = M (P|μν) yalnız Schwarz sınırı anlamlı olan μν çiftlerinde tutulur: uzak çiftler hiç hesaplanmaz, zayıf çiftler
tek duyarlıkta (mutlak hata < 1e-10) saklanır. Tam tensörün diske yazılması gereken yapılar böylece belleğe sığar.
K dolu orbitallerle kurulur: B_μ,iP = Σ_ν C_νi L_P,μν, K = B Bᵀ.
"""
import tempfile

import numpy as np
from pyscf import gto, lib

from .dfskel import Metric
from .par import nthreads, pmap, psum

CUT = 1e-9             # √(μν|μν) eşiği: altındaki çiftler atılır
STRONG = 1e-3          # üstündeki çiftler çift duyarlıkta
BATCH = 384            # yardımcı fonksiyon bloğu (büyük yapılarda küçülür)
WORTH = 0.5            # tam tensör belleğe sığarken seyreğin seçildiği boyut oranı
NEAR = 1e-6            # yerel orbitalin ulaştığı temel fonksiyonu eşiği
GROUP = 16             # öbekteki en çok orbital
LOOSE = 3e-3           # yoğunluk değişimi bundan büyükken K çarpımı tek duyarlıkta


def pair_bounds(mol):
    """Kabuk çiftleri için √(ij|ij) (Schwarz) sınırı, (nbas, nbas)."""
    from pyscf.scf import _vhf
    return np.array(_vhf._VHFOpt(mol, 'int2e', 'CVHFnrs8_prescreen', 'CVHFnr_int2e_q_cond').q_cond)


class Screened:
    """Üç merkezli integraller, yalnız anlamlı kabuk çiftlerinde: önde birkaç kabuk, karşısında onlara ulaşanlar.

    Kitaplık ardışık kabuk aralığı istediğinden her blok için kabuk listesi yeniden sıralanır."""

    def __init__(self, mol, auxmol, q, name='int3c2e', comp=1, lower=False, mb=500.0):
        self.name = gto.moleintor.ascint3(mol._add_suffix(name))
        self.comp, self.lower, self.q = comp, lower, q
        self.atm, self.bas, self.env = gto.mole.conc_env(mol._atm, mol._bas, mol._env, auxmol._atm, auxmol._bas, auxmol._env)
        self.nbas, self.loc = mol.nbas, mol.ao_loc_nr()
        self.blocks = []                                                    # (i0, i1, karşı kabuklar)
        size, limit = np.diff(self.loc), mb * 1e6 / (8.0 * comp * auxmol.nao_nr())
        i0 = 0
        while i0 < self.nbas:
            i1, best = i0 + 1, None
            while i1 <= self.nbas:
                near = np.where((q[i0:i1] > CUT).any(0))[0]
                if lower:
                    near = near[near < i1]
                if best is not None and (self.loc[i1] - self.loc[i0]) * size[near].sum() > limit:
                    break
                best = (i0, i1, near)
                i1 += 1
            self.blocks.append(best)
            i0 = best[1]

    def aos(self, shells):
        return np.concatenate([np.arange(self.loc[k], self.loc[k + 1]) for k in shells]) if len(shells) else np.zeros(0, int)

    def __call__(self, block):
        """→ (naux, n_j, n_i) ya da (bileşen, naux, n_j, n_i), C sırasında."""
        i0, i1, near = block
        ni, nj = i1 - i0, len(near)
        bas = np.vstack([self.bas[i0:i1], self.bas[near], self.bas[self.nbas:]])
        v = gto.moleintor.getints3c(self.name, self.atm, bas, self.env, (0, ni, ni, ni + nj, ni + nj, len(bas)), self.comp, 's1')
        return v.T if v.flags.f_contiguous else v.transpose(*range(v.ndim - 3), -1, -2, -3)


class SparseCderi:
    """p64/p32: çiftlerin sıkışık (i ≥ j) sıra numaraları; r64/r32: yardımcı blok başına (çift, B) dizileri."""

    def __init__(self, mol, auxmol, metric):
        self.nao, self.naux = mol.nao_nr(), metric.low.shape[0]
        self.metric = metric
        self.last, self.files = {}, []
        nb = max(24, min(BATCH, int(6e8 / (8.0 * self.nao * max(1, mol.nelectron // 2)))))
        self.cuts = [(a, min(self.naux, a + nb)) for a in range(0, self.naux, nb)]
        q = pair_bounds(mol)
        shell = np.repeat(np.arange(mol.nbas), np.diff(mol.ao_loc_nr()))
        full = q[shell[:, None], shell]
        self.bound = np.where(full > CUT, full, 0.0)
        self.where = mol.atom_coords()[[mol.bas_atom(k) for k in shell]]
        self.ints = Screened(mol, auxmol, q, lower=True)
        self.sel = []                                                       # blok başına (güçlü, zayıf) çiftlerin (n_j, n_i) yerleri
        ij = [[], []]
        for blk in self.ints.blocks:
            ai, aj = np.arange(self.ints.loc[blk[0]], self.ints.loc[blk[1]]), self.ints.aos(blk[2])
            b = np.where(ai >= aj[:, None], full[aj[:, None], ai], 0.0)
            self.sel.append((np.nonzero(b > STRONG), np.nonzero((b > CUT) & (b <= STRONG))))
            for k, (x, y) in enumerate(self.sel[-1]):
                ij[k].append((ai[y], aj[x]))
        self.ij = [tuple(np.concatenate([x[k] for x in l]) for k in (0, 1)) for l in ij]
        self.p64, self.p32 = (i * (i + 1) // 2 + j for i, j in self.ij)

    def megabytes(self):
        return self.naux * (8 * len(self.p64) + 4 * len(self.p32)) / 1e6

    def _store(self, n, dtype, on_disk):
        if not (on_disk and n):
            return [np.empty((n, b - a), dtype=dtype) for a, b in self.cuts]
        f = tempfile.TemporaryFile(dir=lib.param.TMPDIR)
        self.files.append(f)
        flat = np.memmap(f, dtype=dtype, mode='w+', shape=(n * self.naux,))
        return [flat[n * a:n * b].reshape(n, b - a) for a, b in self.cuts]

    def fill(self, on_disk=False):
        """Tensörü hesaplar; on_disk: belleğe sığmayan yapıda geçici dosyada tutulur (blok blok okunur)."""
        self.r64 = self._store(len(self.p64), np.float64, on_disk)
        self.r32 = self._store(len(self.p32), np.float32, on_disk)
        low, tri = self.metric.low, self.metric.cd           # alt üçgende satır bloğu yalnız kendinden öncekilerle çarpılır
        at = [0, 0]
        for blk, sel in zip(self.ints.blocks, self.sel):
            v = self.ints(blk)
            for k, dst in enumerate((self.r64, self.r32)):
                x, y = sel[k]

                def one(r, x=x, y=y, dst=dst, at=at[k]):
                    s = slice(*r)
                    w = v[:, x[s], y[s]]
                    for (c, d), o in zip(self.cuts, dst):
                        o[at + r[0]:at + r[1]] = (low[c:d, :d] @ w[:d] if tri else low[c:d] @ w).T
                m = max(64, len(x) // (4 * nthreads()) + 1)
                pmap(one, [(s, min(len(x), s + m)) for s in range(0, len(x), m)])
                at[k] += len(x)
        # μ → (ν'ler, satırlar)
        self.part = []
        for i, j in self.ij:
            row = np.arange(len(i))
            off = i != j
            mu, nu, rw = np.concatenate([i, j[off]]), np.concatenate([j, i[off]]), np.concatenate([row, row[off]])
            o = np.lexsort((rw, mu))
            cut = np.searchsorted(mu[o], np.arange(self.nao + 1))
            self.part.append((nu[o], rw[o], cut))
        del self.ij, self.sel, self.ints, self.metric
        return self

    def loop(self, blksize=None):
        """Sıkışık (P, μν) blokları, kitaplığın DF.loop biçiminde."""
        n = blksize or 240
        npair = self.nao * (self.nao + 1) // 2
        for a in range(0, self.naux, n):
            b = min(self.naux, a + n)
            out = np.zeros((b - a, npair))
            for (c, d), x, y in zip(self.cuts, self.r64, self.r32):
                lo, hi = max(a, c), min(b, d)
                if hi > lo:
                    out[lo - a:hi - a, self.p64] = x[:, lo - c:hi - c].T
                    out[lo - a:hi - a, self.p32] = y[:, lo - c:hi - c].T
            yield out

    # ------------------------------------------------ J ve K
    def coulomb(self, dms):
        """dms: (n, nao, nao) → (n, nao, nao)."""
        i, j = np.tril_indices(self.nao)
        d = dms[:, i, j] + dms[:, j, i]
        d[:, i == j] *= 0.5
        d64, d32 = d[:, self.p64], d[:, self.p32]

        def part(k, acc):
            weak = self.r32[k].astype(float)
            rho = d64 @ self.r64[k] + d32 @ weak
            acc[0] += rho @ self.r64[k].T
            acc[1] += rho @ weak.T
        v64, v32 = psum(part, range(len(self.cuts)), lambda: [np.zeros_like(d64), np.zeros_like(d32)])
        v = np.zeros_like(d)
        v[:, self.p64], v[:, self.p32] = v64, v32
        out = np.zeros_like(dms)
        out[:, i, j] = v
        out[:, j, i] = v
        return out

    def exchange(self, cocc, dtype=float):
        """K = Σ_i (μ i|i ν); cocc sütunları √doluluk ile çarpılmıştır.

        Orbitaller önce yerelleştirilir (K, sütunların birim dönüşümüne göre değişmez) ve konuma göre öbeklenir;
        her öbek yalnız ulaştığı temel fonksiyonlarında (Schwarz tahmini > NEAR) hesaplanır."""
        nao, no = cocc.shape
        out = np.zeros((nao, nao))
        if not no:
            return out
        c, groups = self.localize(cocc)                                     # [(sütun başı, sonu, μ listesi)]
        seen = np.zeros((nao, no), dtype=bool)
        for a, b, mu in groups:
            seen[mu, a:b] = True
        kg = [np.zeros((len(mu), len(mu)), dtype=dtype) for _, _, mu in groups]
        for _, _, buf in self.halves(c, [np.where(x)[0] for x in seen], dtype):
            def add(g):
                a, b, mu = groups[g]
                x = buf[mu, a:b].reshape(len(mu), -1)
                kg[g] += x @ x.T
            pmap(add, range(len(groups)))
        for (_, _, mu), k in zip(groups, kg):
            out[mu[:, None], mu] += k
        return out

    def halves(self, c, cols, dtype=float):
        """Yardımcı blok başına (p0, p1, B[μ, i, P] = Σ_ν L_P,μν C_νi); cols[μ]: μ için hesaplanacak orbitaller."""
        nao, no = c.shape
        parts = []
        for (nu, rw, cut), cc in zip(self.part, (c, c.astype(np.float32))):
            parts.append([(rw[cut[m]:cut[m + 1]], np.ascontiguousarray(cc[nu[cut[m]:cut[m + 1]]][:, cols[m]].T)) for m in range(nao)])
        buf = np.empty(nao * no * max(b - a for a, b in self.cuts), dtype=dtype)
        step = max(4, nao // (8 * nthreads()))
        for n, (p, q) in enumerate(self.cuts):
            w = buf[:nao * no * (q - p)].reshape(nao, no, q - p)
            rows = (self.r64[n], self.r32[n])

            def half(r):
                for m in range(*r):
                    if len(cols[m]):
                        w[m, cols[m]] = sum(x @ y[rw] for (rw, x), y in ((parts[0][m], rows[0]), (parts[1][m], rows[1])) if len(rw))
            pmap(half, [(a, min(nao, a + step)) for a in range(0, nao, step)])
            yield p, q, w

    def localize(self, cocc):
        """Yoğunluğun eksen seçmeli Cholesky çarpanı (yerel orbitaller) ve konuma göre öbekleri."""
        from pyscf.lib.scipy_helper import pivoted_cholesky
        nao, no = cocc.shape
        low, piv, rank = pivoted_cholesky(cocc @ cocc.T, lower=True)
        c = cocc
        if rank >= no:
            c = np.empty((nao, no))
            c[piv] = low[:, :no]
            if abs(low[:, no:rank]).max(initial=0) > 1e-9:
                c = cocc
        reach = self.bound @ abs(c)                                         # |(μ i|P)| üst sınırı ∝ Σ_ν √(μν|μν) |C_νi|
        w = c * c
        at = (w.T @ self.where) / w.sum(0)[:, None]                         # orbital merkezleri
        order, todo, groups = [], [np.arange(no)], []
        while todo:
            x = todo.pop()
            if len(x) > GROUP:
                d = at[x] - at[x].mean(0)
                o = np.argsort(d @ np.linalg.svd(d, full_matrices=False)[2][0], kind='stable')
                todo += [x[o[len(x) // 2:]], x[o[:len(x) // 2]]]
                continue
            a = sum(map(len, order))
            order.append(x)
            groups.append((a, a + len(x), np.where(reach[:, x].max(1) > NEAR)[0]))
        return c[:, np.concatenate(order)], groups

    def jk(self, dm, with_j=True, with_k=True):
        """dm: mo_coeff ve mo_occ etiketli (nao, nao) ya da (2, nao, nao)."""
        d = np.asarray(dm)
        one = d.ndim == 2
        ds = d[None] if one else d
        vj = self.coulomb(ds) if with_j else None
        vk = None
        if with_k:
            cs, os = (dm.mo_coeff[None], dm.mo_occ[None]) if one else (dm.mo_coeff, dm.mo_occ)
            old = self.last.get(one)
            far = old is None or np.abs(old - d).max() > LOOSE
            self.last = {one: d.copy()}
            vk = np.array([self.exchange(c[:, o > 0] * np.sqrt(o[o > 0]), np.float32 if far else float) for c, o in zip(cs, os)])
        if one:
            vj, vk = None if vj is None else vj[0], None if vk is None else vk[0]
        return vj, vk



def occupied(with_df, c):
    """L_P,ij = Σ C_μi L_P,μν C_νj, i ≥ j çiftleri: (çift, naux)."""
    nao, no = c.shape
    i, j = np.tril_indices(no)
    out = np.empty((len(i), with_df.get_naoaux()))
    sp = getattr(with_df, '_sparse', None)
    if sp is not None:
        for p, q, w in sp.halves(c, [np.arange(no)] * nao):
            w = w.reshape(nao, -1)
            m = np.empty((no, no, q - p))

            def left(r):
                m[r[0]:r[1]] = (c[:, r[0]:r[1]].T @ w).reshape(-1, no, q - p)
            pmap(left, _ranges(no, nthreads()))
            out[:, p:q] = m[i, j]
        return out
    p = 0
    for tril in with_df.loop(max(8, int(2e8 / (8.0 * nao * nao)))):
        full = lib.unpack_tril(tril)

        def both(r):
            h = np.matmul(full[r[0]:r[1]], c)
            out[:, p + r[0]:p + r[1]] = np.matmul(c.T, h)[:, i, j].T
        pmap(both, _ranges(len(tril), 2 * nthreads()))
        p += len(tril)
    return out


def gradient(mol, with_df, cocc, g, hyb, with_j=True):
    """∂(E_J + E_K)/∂R (natm, 3), E_J = ½ bᵀV⁻¹b, E_K = −½ g·hyb Σ_σij B_ijᵀV⁻¹B_ij (dfskel).

    Γ_P,μν = c_P D_μν − g·hyb Σ_ij C_μi c^P_ij C_νj anlamlı çift bloklarında kurulup türev integralleriyle çarpılır."""
    aux = with_df.auxmol
    met = Metric(mol, aux)
    nao, naux, na = mol.nao_nr(), with_df.get_naoaux(), aux.nao_nr()
    dm = g * sum(c @ c.T for c in cocc)
    gam, cij = np.zeros((na, na)), []
    rho = np.zeros(naux)
    # Sayısal ikinci türevler gradyan farkından alınır: küçük ve orta yapılarda çift duyarlık
    real = np.float64 if sum(c.shape[1] ** 2 for c in cocc) * na * 8e-6 < 0.12 * with_df.max_memory else np.float32
    for c in cocc:
        no = c.shape[1]
        if not no:
            continue
        i, j = np.tril_indices(no)
        y = occupied(with_df, c)
        rho += g * y[i == j].sum(0)
        if not hyb:
            continue
        z = np.empty((len(i), na)) if na != naux else y
        for a, b in _ranges(na, 24):                                        # z = y·M, yerinde (M alt üçgen)
            lo = a if met.cd else 0

            def right(r):
                z[r[0]:r[1], a:b] = y[r[0]:r[1], lo:] @ met.low[lo:, a:b]
            pmap(right, _ranges(len(i), 4 * nthreads()))
        w2 = np.where(i == j, 1.0, 2.0)[:, None]

        def corr(r, acc):
            acc[0] += (z[r[0]:r[1]] * w2[r[0]:r[1]]).T @ z[r[0]:r[1]]
        gam -= g * hyb * psum(corr, _ranges(len(i), 4 * nthreads()), lambda: [np.zeros((na, na))])[0]
        full = np.empty((no, no, na), dtype=real)
        for a, b in _ranges(len(i), 32):
            full[i[a:b], j[a:b]] = z[a:b]
            full[j[a:b], i[a:b]] = full[i[a:b], j[a:b]]
        cij.append(full)
        y = z = None
    cp = met.low.T @ rho if with_j else np.zeros(na)
    gam += np.outer(cp, cp)
    live = [c for c in cocc if c.shape[1]]
    ints = Screened(mol, aux, pair_bounds(mol), 'int3c2e_ip1', 3, mb=700.0)
    zp, zm = np.zeros((3, na)), np.zeros((3, nao))
    for blk in ints.blocks:
        v = ints(blk)                                                       # (3, P, ν, μ)
        ai, aj = np.arange(ints.loc[blk[0]], ints.loc[blk[1]]), ints.aos(blk[2])
        xs = [(c[ai].astype(real) @ f.reshape(len(f), -1)).reshape(len(ai), len(f), na) for c, f in zip(live, cij)]

        def one(m, acc):
            gg = np.multiply.outer(dm[aj, ai[m]], cp)                       # (ν, P)
            for c, x in zip(live, xs):
                gg -= g * hyb * (c[aj].astype(real) @ x[m])
            t = np.einsum('xpn,np->xp', v[..., m], gg)
            acc[0] += t
            acc[1][:, ai[m]] = t.sum(1)
        a, b = psum(one, range(len(ai)), lambda: [np.zeros((3, na)), np.zeros((3, nao))])
        zp += a
        zm += b
    a0, x0 = mol.aoslice_by_atom()[:, 2], aux.aoslice_by_atom()[:, 2]
    de = 2 * (np.add.reduceat(zp, x0, axis=1) - np.add.reduceat(zm, a0, axis=1)).T
    de += np.add.reduceat(np.einsum('xpq,pq->xp', aux.intor('int2c2e_ip1'), gam), x0, axis=1).T
    return de


def _ranges(n, k):
    e = [n * i // k for i in range(max(1, min(k, n)) + 1)] if n >= k else list(range(n + 1))
    return [(a, b) for a, b in zip(e[:-1], e[1:]) if b > a]
