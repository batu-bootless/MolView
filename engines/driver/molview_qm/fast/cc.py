"""Kapalı kabuk CCSD ve (T), yoğunluk uydurmalı integrallerle.

Tekli uyarılmalar integrallere giydirilir (T1-dönüştürülmüş Hamiltonyen; Koch ve ark., J. Chem. Phys. 100, 4393 (1994)):
    B̃_ij = B_ij + Σ B_ia t_ja     B̃_ab = B_ab − Σ t_ia B_ib     B̃_ai = B_ai + Σ B̃_ab t_ib − Σ t_ja B_ji
Kasılmalar tek duyarlıkla ve iş parçacıklarına bölünmüş matris çarpımlarıyla yapılır; genlikler DIIS'te çift duyarlıktır.
Parçacık–parçacık merdiveni a ≥ b, c ≥ d bakışımlı/karşıt bakışımlı bileşenlerle, (T) ise i ≥ j ≥ k üçlüleri üzerinden
v² × v boyutlu çarpımlarla hesaplanır. Sonuç, aynı yardımcı temelli kitaplık hesabıyla 10⁻⁶ Eh içinde aynıdır."""
import numpy as np

import re

from .par import nthreads, pmap, psum

F = np.float32
MIN_ACTIVE = 60         # bundan az etkin orbitalde kitaplığın tam integralli yolu zaten saniyeler sürer


def auxiliary(basis, symbols):
    """Orbital temelinin bir üst boyundaki korelasyon yardımcı seti {element: temel}; hepsi yoksa None.

    Aynı boydaki set merdiven terimlerinde ağır atom başına 0,1–0,2 mEh hata bırakır; bir üst boyla hata 0,01 mEh'tir."""
    from pyscf import gto
    b = str(basis).lower()
    m = re.match(r'(aug-)?cc-pv\(?([dt])', b)
    names = [f"{m.group(1) or ''}cc-pv{ {'d': 't', 't': 'q'}[m.group(2)] }z-ri"] if m else []
    if not re.match(r'(aug-)?cc-p', b):
        names.append('def2-qzvppd-ri' if b.startswith('aug') or b.endswith('d') and b.startswith('def2') else 'def2-qzvpp-ri')
    for n in names:
        try:
            return {s: gto.basis.load(n, s) for s in set(symbols)}, n
        except (KeyError, RuntimeError, ValueError, OSError):
            continue
    return None


def _split(n, k):
    k = max(1, min(k, n))
    e = [n * i // k for i in range(k + 1)]
    return [(a, b) for a, b in zip(e[:-1], e[1:]) if b > a]


def _tdot(a, b, out=None):
    """a @ b; a'nın satırları iş parçacıklarına bölünür."""
    out = np.empty((a.shape[0], b.shape[1]), dtype=a.dtype) if out is None else out
    pmap(lambda r: np.matmul(a[r[0]:r[1]], b, out=out[r[0]:r[1]]), _split(a.shape[0], nthreads()))
    return out


class Integrals:
    """Etkin (donmuş çekirdek dışı) orbitallerin üç merkezli tensörleri ve Fock köşegeni."""

    def __init__(self, with_df, mo, eps, nocc):
        from pyscf import lib
        self.no, self.nv = nocc, mo.shape[1] - nocc
        self.eo, self.ev = np.asarray(eps[:nocc], float), np.asarray(eps[nocc:], float)
        nao, no, nv, naux = mo.shape[0], self.no, self.nv, with_df.get_naoaux()
        co, cv = mo[:, :nocc], mo[:, nocc:]
        self.oo, self.ov, self.vv = np.empty((naux, no, no), F), np.empty((naux, no, nv), F), np.empty((naux, nv, nv), F)
        self.ov8 = np.empty((naux, no, nv))
        p = 0
        for tril in with_df.loop(max(8, int(2.5e8 / (8.0 * nao * nao)))):
            nb = tril.shape[0]
            half = lib.dot(lib.unpack_tril(tril).reshape(nb * nao, nao), mo).reshape(nb, nao, -1)

            def rows(r, half=half, p=p):
                a, b = r
                h, s = half[a:b], slice(p + a, p + b)
                self.oo[s] = np.matmul(co.T, h[:, :, :no])
                self.ov8[s] = np.matmul(co.T, h[:, :, no:])
                self.vv[s] = np.matmul(cv.T, h[:, :, no:])
            pmap(rows, _split(nb, 2 * nthreads()))
            p += nb
        self.oo, self.ov, self.vv, self.ov8 = self.oo[:p], self.ov8[:p].astype(F), self.vv[:p], self.ov8[:p]
        self.naux = p


class Ladder:
    """Σ_cd t_ij^cd (ac|bd): (a ≥ b, c ≥ d) çiftlerinde bakışımlı ve karşıt bakışımlı bileşenler; sığarsa bir kez kurulur."""

    def __init__(self, ints, keep_mb):
        self.i, nv = ints, ints.nv
        self.cd = np.tril_indices(nv)
        self.flat, self.flat_t = self.cd[0] * nv + self.cd[1], self.cd[1] * nv + self.cd[0]
        self.diag = np.flatnonzero(self.cd[0] == self.cd[1])
        n2 = len(self.flat)
        size = max(1, min(16, int(3e8 / (4.0 * nv ** 3))))
        self.blocks = [(a, min(nv, a + size)) for a in range(0, nv, size)]
        self.keep = 8e-6 * n2 * n2 <= keep_mb
        self.store = pmap(self._build, self.blocks) if self.keep else None

    def _build(self, r):
        """a bloğu için G± (Σ_a (a+1), c ≥ d)."""
        b, nv, out = self.i.vv, self.i.nv, []
        for a in range(*r):
            g = np.matmul(b[:, a].T, b[:, :a + 1].reshape(b.shape[0], -1)).reshape(nv, a + 1, nv).transpose(1, 0, 2).reshape(a + 1, -1)
            x, y = g[:, self.flat], g[:, self.flat_t]
            out.append((x + y, x - y))
        return np.concatenate([p for p, _ in out]), np.concatenate([m for _, m in out])

    def __call__(self, t2):
        """t2 (çift, v, v) → aynı biçimde; çiftler i ≥ j."""
        nv, n = self.i.nv, len(t2)
        t = t2.reshape(n, -1)
        x, y = t[:, self.flat], t[:, self.flat_t]
        tp, tm = x + y, x - y
        tp[:, self.diag] *= 0.5
        tp, tm = tp.T, tm.T
        out = np.empty((n, nv, nv), F)

        def one(k):
            gp, gm = self.store[k] if self.keep else self._build(self.blocks[k])
            sp, sm = 0.5 * np.matmul(gp, tp), 0.5 * np.matmul(gm, tm)           # (ab, çift)
            q = 0
            for a in range(*self.blocks[k]):
                u, v = sp[q:q + a + 1], sm[q:q + a + 1]
                out[:, a, :a + 1] = (u + v).T
                out[:, :a + 1, a] = (u - v).T
                q += a + 1
        pmap(one, range(len(self.blocks) - 1, -1, -1))
        return out


class RCCSD:
    def __init__(self, ints, mem_mb, conv_tol=1e-7, conv_tol_normt=1e-5, max_cycle=60, callback=None):
        self.i, self.mem_mb = ints, mem_mb
        self.conv_tol, self.conv_tol_normt, self.max_cycle, self.callback = conv_tol, conv_tol_normt, max_cycle, callback
        no, nv, naux = ints.no, ints.nv, ints.naux
        self.dov = ints.eo[:, None] - ints.ev
        ov = ints.ov.reshape(naux, -1)
        self.k = _tdot(ov.T.copy(), ov)                                          # (ia|jb)
        # Fock dışı bir elektronlu kısım: F − etkin dolu orbitallerin (uydurmalı) J/K katkısı
        rho = np.einsum('Pkk->P', ints.oo)
        self.hoo = np.diag(ints.eo) - 2 * np.einsum('P,Pij->ij', rho, ints.oo) + np.einsum('Pik,Pkj->ij', ints.oo, ints.oo)
        self.hov = -2 * np.einsum('P,Pia->ia', rho, ints.ov) + np.einsum('Pik,Pka->ia', ints.oo, ints.ov)
        vk = psum(lambda r, a: a[0].__iadd__(ints.ov[r[0]:r[1]].reshape(-1, nv).T @ ints.ov[r[0]:r[1]].reshape(-1, nv)),
                  _split(naux, nthreads()), lambda: [np.zeros((nv, nv), F)])[0]
        self.hvv = np.diag(ints.ev) - 2 * np.tensordot(rho, ints.vv, 1) + vk
        self.ladder = Ladder(ints, 0.35 * mem_mb)
        self.converged, self.cycles = False, 0

    # t2: (i, a, j, b) düzeni — halka terimleri (ov × ov) matris çarpımıdır
    def energy(self, t1, t2):
        no, nv = self.i.no, self.i.nv
        k = self.k.reshape(no, nv, no, nv)
        tau = t2 + np.einsum('ia,jb->iajb', t1, t1)
        return float(2 * np.vdot(tau, k) - np.einsum('iajb,ibja->', tau, k))

    def _denominators(self, r):
        d = self.dov
        return pmap(lambda i: r[i].__itruediv__(d[i][:, None, None] + d[None]), range(self.i.no)) and r

    def residual(self, t1, t2):
        i, no, nv, naux = self.i, self.i.no, self.i.nv, self.i.naux
        n = no * nv
        t1 = t1.astype(F)
        bo, bv, bb = i.oo, i.ov, i.vv
        # T1 giydirme
        too = bo + np.matmul(bv, t1.T)                                           # B̃_ij (i kurucu)
        tvv = np.empty_like(bb)
        tvo = np.empty((naux, nv, no), F)

        def dress(r):
            s = slice(*r)
            tvv[s] = bb[s] - np.matmul(t1.T, bv[s])
            tvo[s] = bv[s].transpose(0, 2, 1) + np.matmul(tvv[s], t1.T) - np.matmul(t1.T, bo[s])
        pmap(dress, _split(naux, 2 * nthreads()))
        rho = np.einsum('Pkk->P', too)
        # F̃ = h̃ + J̃ − K̃
        hvv, hoo, hov = self.hvv, self.hoo, self.hov
        foo = hoo + hov @ t1.T + 2 * np.tensordot(rho, too, 1) - np.einsum('Pik,Pkj->ij', too, too)
        fov = hov + 2 * np.tensordot(rho, bv, 1) - np.einsum('Pik,Pka->ia', too, bv)
        kvv = psum(lambda r, a: a[0].__iadd__(tvo[r[0]:r[1]].transpose(1, 0, 2).reshape(nv, -1) @ bv[r[0]:r[1]].reshape(-1, nv)),
                   _split(naux, nthreads()), lambda: [np.zeros((nv, nv), F)])[0]
        fvv = hvv - t1.T @ hov + 2 * np.tensordot(rho, tvv, 1) - kvv
        fvo = hov.T + hvv @ t1.T - t1.T @ hoo - t1.T @ hov @ t1.T + 2 * np.tensordot(rho, tvo, 1) - np.einsum('Pak,Pki->ai', tvo, too)
        t = t2.reshape(n, n)
        tx = t2.transpose(0, 3, 2, 1).reshape(n, n)                              # t_ij^ba
        u = 2 * t - tx
        # tekli artık
        y = _tdot(bv.reshape(naux, -1), u).reshape(naux, no, nv)                 # Y_P,ia = Σ_kc u_ki^ca B_kc
        r1 = fvo.T + (u @ fov.ravel().astype(F)).reshape(no, nv)

        def singles(r, acc):
            s = slice(*r)
            acc[0] += (np.matmul(tvv[s], y[s].transpose(0, 2, 1)).sum(0)).T
            acc[0] -= np.matmul(too[s].transpose(0, 2, 1), y[s]).sum(0)
        r1 = r1 + psum(singles, _split(naux, 2 * nthreads()), lambda: [np.zeros((no, nv), F)])[0]
        # çiftli artık — bakışımlanacak kısım (P_ij^ab)
        # E2: Σ_c t_ij^ac F_bc − Σ_k t_ik^ab F_kj  (Y ile: Σ_dkl u_kl^bd (ld|kc) = Σ_Pk Y_P,kb B_kc)
        gvv = fvv.astype(F) - psum(lambda r, a: a[0].__iadd__(y[r[0]:r[1]].reshape(-1, nv).T @ bv[r[0]:r[1]].reshape(-1, nv)),
                                   _split(naux, nthreads()), lambda: [np.zeros((nv, nv), F)])[0]
        goo = (foo + np.einsum('Pkc,Pjc->kj', bv, y, optimize=True)).astype(F)
        r2 = _tdot(t2.reshape(-1, nv), gvv.T).reshape(n, n)
        r2 -= _tdot(t2.transpose(0, 1, 3, 2).reshape(-1, no), goo).reshape(no, nv, nv, no).transpose(0, 1, 3, 2).reshape(n, n)
        # D2: ½ Σ u_jk^bc (L̃_aikc + ½ Σ u_il^ad L_ldkc)
        k = self.k
        kx = k.reshape(no, nv, no, nv).transpose(0, 3, 2, 1).reshape(n, n)       # (ib|ja)
        gki = _tdot(too.reshape(naux, -1).T.copy(), tvv.reshape(naux, -1)).reshape(no, no, nv, nv)      # (k i|a c)
        gd = _tdot(tvo.transpose(2, 1, 0).reshape(n, naux), bv.reshape(naux, -1))                        # (a i|k c)
        gx = gki.transpose(1, 2, 0, 3).reshape(n, n)                             # (ki|ac) → [i a, k c]
        x = 2 * gd - gx + 0.5 * _tdot(u, 2 * k - kx)
        r2 += 0.5 * _tdot(x, u)
        # C2: −(½ + P_ij) Σ t_kj^bc ((ki|ac) − ½ Σ t_li^ad (kd|lc))
        x = gx - 0.5 * _tdot(tx, kx)
        c = _tdot(x, tx)                                                         # [i a, j b]
        r2 -= 0.5 * c
        r2 -= c.reshape(no, nv, no, nv).transpose(2, 1, 0, 3).reshape(n, n)
        r2 = r2 + r2.T
        r2 = r2.reshape(no, nv, no, nv)
        # A2 ve B2: i ≥ j çiftleri
        ij = np.tril_indices(no)
        tij = t2.transpose(0, 2, 1, 3)[ij]                                       # (çift, a, b): a↔i, b↔j
        lad = self.ladder(tij)
        # giydirilmiş merdiven: (ac|bd)~ = (ac|bd) − t_ka (kc|bd) − t_lb (ac|ld) + t_ka t_lb (kc|ld)
        w, wt = self._ovvv(tij)                                                  # Σ_cd (kc|bd) t_ij^cd ve t_ij^dc ile
        w4 = _tdot(tij.reshape(len(tij), -1), k.reshape(no, nv, no, nv).transpose(1, 3, 0, 2).reshape(nv * nv, -1)).reshape(-1, no, no)

        lad -= np.matmul(t1.T, w) + np.matmul(t1.T, wt).transpose(0, 2, 1)
        lad += np.matmul(np.matmul(t1.T, w4), t1)
        g4 = _tdot(too.reshape(naux, -1).T.copy(), too.reshape(naux, -1)).reshape(no, no, no, no)       # (ki|lj)
        w4 += g4.transpose(1, 3, 0, 2)[ij]                                       # [ij][k, l]
        lad += _tdot(w4.reshape(len(tij), -1), t2.transpose(0, 2, 1, 3).reshape(no * no, -1)).reshape(-1, nv, nv)
        tvo2 = tvo.transpose(2, 1, 0).reshape(n, naux)
        r2 += _tdot(tvo2, tvo.transpose(0, 2, 1).reshape(naux, n)).reshape(r2.shape)                     # (ai|bj)
        for m, (a, b) in enumerate(zip(*ij)):
            r2[a, :, b] += lad[m]
            if a != b:
                r2[b, :, a] += lad[m].T
        return r1, r2

    def _slice(self, m):
        """(mc|bd) → [b, c d]."""
        nv, b = self.i.nv, self.i.vv
        return np.matmul(self.i.ov[:, m].T, b.reshape(self.i.naux, -1)).reshape(nv, nv, nv).transpose(1, 0, 2).reshape(nv, -1)

    def _ovvv(self, tij):
        no, nv, n = self.i.no, self.i.nv, len(tij)
        if self.held is None and 4e-6 * no * nv ** 3 <= 0.2 * self.mem_mb:
            self.held = pmap(self._slice, range(no))
        t = np.concatenate([tij.reshape(n, -1), tij.transpose(0, 2, 1).reshape(n, -1)]).T
        out = np.empty((no, nv, 2 * n), F)
        pmap(lambda m: np.matmul(self.held[m] if self.held else self._slice(m), t, out=out[m]), range(no))
        out = out.transpose(2, 0, 1)
        return out[:n], out[n:]

    def kernel(self):
        from pyscf.lib import diis
        no, nv = self.i.no, self.i.nv
        self.held = None
        t2 = self._denominators(self.k.reshape(no, nv, no, nv).copy())
        t1 = np.zeros((no, nv))
        e = self.emp2 = self.energy(t1, t2)
        ad = diis.DIIS()
        ad.verbose, ad.space = 0, 7
        for it in range(1, self.max_cycle + 1):
            r1, r2 = self.residual(t1, t2)
            # Artık, öteleme terimleri dahil tam eşitliktir: Ω = 0; güncelleme t += Ω/(ε_i + ε_j − ε_a − ε_b)
            d1 = r1 / self.dov
            d2 = self._denominators(r2)
            norm = float(np.sqrt((d1 ** 2).sum() + np.vdot(d2, d2)))
            t1, t2 = t1 + d1, t2 + d2
            v = ad.update(np.concatenate([t1.ravel().astype(F), t2.ravel()]), np.concatenate([d1.ravel().astype(F), d2.ravel()]))
            t1, t2 = v[:no * nv].reshape(no, nv).astype(float), v[no * nv:].reshape(no, nv, no, nv).astype(F)
            old, e = e, self.energy(t1, t2)
            self.cycles = it
            if self.callback:
                self.callback(it, e)
            if abs(e - old) < self.conv_tol and norm < self.conv_tol_normt:
                self.converged = True
                break
        self.t1, self.t2, self.e_corr, self.held, self.ladder = t1, t2, e, None, None
        return e


def triples(ints, t1, t2, mem_mb, callback=None):
    """(T) enerjisi: E = ⅓ Σ_ijk Σ_abc (4W_abc + W_bca + W_cab)(V_abc − V_cba)/D.

    İ ≥ j ≥ k üçlülerine indirgenince ve D'nin abc'de tam bakışımlı oluşu kullanılınca üçlü başına
        ⅔ Σ_abc (W/D)_abc [12 V_abc + 3 V_bca + 3 V_cab − 6 (V_bac + V_acb + V_cba)]
    kalır (i, j, k'den ikisi eşitse yarısı). (ai|bd) dilimleri üç düzende tutulur; altı terimin hepsi devriksiz toplanır."""
    no, nv, naux = ints.no, ints.nv, ints.naux
    if no < 2:
        return 0.0
    vv, ov, n2 = ints.vv.reshape(naux, -1), ints.ov, nv * nv
    t1 = t1.astype(F)
    tt = t2.transpose(0, 2, 1, 3).copy()                                         # [i, j][a, b]
    tr = tt.transpose(0, 1, 3, 2).copy()                                         # devrikleri
    oov = _tdot(ints.oo.reshape(naux, -1).T.copy(), ov.reshape(naux, -1)).reshape(no, no, no, nv).transpose(0, 2, 1, 3).copy()   # [j, k][l, c] = (jl|kc)
    kk = _tdot(ov.reshape(naux, -1).T.copy(), ov.reshape(naux, -1)).reshape(no, nv, no, nv).transpose(0, 2, 1, 3).copy()
    per = 4e-6 * nv ** 3                                                         # MB: bir v³ dizisi
    threads = max(1, min(nthreads(), int(0.4 * mem_mb / (4 * per))))
    size = max(1, min(no, int(0.4 * mem_mb / per / 9)))                          # bellekte tutulan dilim öbeği
    groups = [(p, min(no, p + size)) for p in range(0, no, size)]
    ev = ints.ev.astype(F)
    step = max(1, int(1e5 / n2))                                                 # işlemci önbelleğine sığan a dilimi
    if nv < 60:
        threads = 1                                                              # küçük dizilerde Python kilidi iş parçacıklarını bekletir
    total, done = no * (no + 1) * (no + 2) // 6, [0]

    def slices(r):
        g = np.empty((3, r[1] - r[0], nv, nv, nv), F)

        def one(q):
            m = q - r[0]
            np.matmul(ov[:, q].T, vv, out=g[0, m].reshape(nv, n2))               # [a, b, d] = (aq|bd)
            g[1, m] = g[0, m].transpose(1, 0, 2)                                 # [a, b, d] = (bq|ad)
            g[2, m] = g[0, m].reshape(nv, n2).T.reshape(nv, nv, nv)              # [a, d, c] = (cq|ad)
        pmap(one, range(*r))
        return g

    def triple(ijk, acc, get):
        i, j, k = ijk
        gi, gj, gk = get(i), get(j), get(k)
        w, x = np.empty((nv, nv, nv), F), np.empty((nv, nv, nv), F)
        w2, x2, w1, x1 = w.reshape(n2, nv), x.reshape(n2, nv), w.reshape(nv, n2), x.reshape(nv, n2)
        # Σ_d (ai|bd) t_jk^dc ve öbür beş yer değiştirmesi
        np.matmul(gi[0].reshape(n2, nv), tt[j, k], out=w2)
        np.matmul(gj[1].reshape(n2, nv), tt[i, k], out=x2)
        w += x
        np.matmul(tr[k, j], gi[0], out=x)
        w += x
        np.matmul(tr[i, j], gk[2], out=x)
        w += x
        np.matmul(tr[k, i], gj[1].reshape(nv, n2), out=x1)
        w += x
        np.matmul(tr[j, i], gk[2].reshape(nv, n2), out=x1)
        w += x
        # −Σ_l t_il^ab (jl|kc) ve öbür beşi
        np.matmul(np.concatenate([tt[i], tr[j]]).reshape(2 * no, n2).T, np.concatenate([oov[j, k], oov[i, k]]), out=x2)
        w -= x
        np.matmul(np.concatenate([oov[k, j], oov[i, j]]).T, np.concatenate([tt[i], tr[k]]).transpose(1, 0, 2), out=x)
        w -= x
        np.matmul(np.concatenate([oov[k, i], oov[j, i]]).T, np.concatenate([tt[j], tr[k]]).reshape(2 * no, n2), out=x1)
        w -= x
        v = x
        np.multiply(t1[i][:, None, None], kk[j, k], out=v)
        v += t1[j][None, :, None] * kk[i, k][:, None, :]
        v += kk[i, j][:, :, None] * t1[k]
        v += w
        r = np.empty((nv, n2), F)                                                # r[a][b, c] = V_bca
        for p in range(0, nv, 16):
            r[p:p + 16] = v.reshape(n2, nv)[:, p:p + 16].T
        e, eo = 0.0, F(ints.eo[i] + ints.eo[j] + ints.eo[k])
        for a in range(0, nv, step):
            q = slice(a, a + step)
            s, va, ra = v[:, q].transpose(1, 0, 2), v[q], r[q].reshape(-1, nv, nv)
            z = 12 * va + 3 * ra - 6 * s - (6 * va + 6 * ra - 3 * s).transpose(0, 2, 1)
            z *= w[q]
            z /= eo - ev[q, None, None] - ev[:, None] - ev
            e += float(z.sum(dtype=float))
        same = 1 + (i == j) + (j == k)
        acc[0] += e * (2 / 3) * {1: 1.0, 2: 0.5, 3: 1 / 6}[same]
        done[0] += 1
        if callback:
            callback(done[0] / total)

    e, held = 0.0, {}
    for a, ga in enumerate(groups):
        for b in range(a + 1):
            for c in range(b + 1):
                need = {a, b, c}
                for m in list(held):
                    if m not in need:
                        del held[m]
                for m in need:
                    if m not in held:
                        held[m] = slices(groups[m])

                def get(p):
                    return held[p // size][:, p % size]
                jobs = [(i, j, k) for i in range(*ga) for j in range(groups[b][0], min(groups[b][1], i + 1))
                        for k in range(groups[c][0], min(groups[c][1], j + 1))]
                e += float(psum(lambda q, acc, get=get: triple(q, acc, get), jobs, lambda: [np.zeros(())], n=threads)[0])
    return e
