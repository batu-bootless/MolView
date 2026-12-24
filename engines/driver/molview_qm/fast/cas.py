"""CASSCF orbital iyileştirmesinin J/K ve integral adımları, moleküler orbital tabanında (yoğunluk uydurmalı).

Kitaplık her küçük adımda yoğunluk matrisini AO tabanında, tam rankla işler. Burada makro yineleme başına bir kez
L_P,pq (bütün orbitaller) kurulur; küçük adımlardaki J/K yalnız dolu + aktif satırlar üzerinden, bu tensörle
hesaplanır. Sonuç aynıdır (çift duyarlık, yaklaşıklık yok)."""
import numpy as np

from .par import nthreads, psum

BLOCK = 24


def _ranges(n, size=BLOCK):
    return [(a, min(n, a + size)) for a in range(0, n, size)]


def mo_tensor(with_df, mo):
    """(P, p, q) = Σ L_P,μν C_μp C_νq."""
    from pyscf import lib
    nao, nmo = mo.shape
    out, p0 = np.empty((with_df.get_naoaux(), nmo, nmo)), 0
    for tril in with_df.loop(max(8, int(2.5e8 / (8.0 * nao * nao)))):
        nb = tril.shape[0]
        half = lib.dot(lib.unpack_tril(tril).reshape(nb * nao, nao), mo).reshape(nb, nao, nmo)

        def one(r, _acc, half=half, p0=p0):
            out[p0 + r[0]:p0 + r[1]] = np.matmul(mo.T, half[r[0]:r[1]])
        psum(one, _ranges(nb), list)
        p0 += nb
    return out[:p0]


class Eris:
    """Kitaplığın CASSCF integral nesnesiyle aynı alanlar (ppaa, papa, vhf_c, j_pc, k_pc) ve orbital tensörü."""

    def __init__(self, with_df, mo, ncore, ncas):
        from pyscf import lib
        self.mo, self.t = mo, mo_tensor(with_df, mo)
        t, nmo, nocc = self.t, mo.shape[1], ncore + ncas
        naux = t.shape[0]
        pa = t[:, :, ncore:nocc].copy()
        aa = pa[:, ncore:nocc].reshape(naux, -1)
        self.papa = lib.dot(pa.reshape(naux, -1).T, pa.reshape(naux, -1)).reshape(nmo, ncas, nmo, ncas)
        self.ppaa = lib.dot(t.reshape(naux, -1).T, aa).reshape(nmo, nmo, ncas, ncas)
        d = np.einsum('Pii->Pi', t)
        self.j_pc = d.T @ d[:, :ncore]
        self.k_pc = np.einsum('Ppc,Ppc->pc', t[:, :, :ncore], t[:, :, :ncore])
        j, k = self.jk(np.eye(nmo)[:, :ncore], np.ones(ncore))
        self.vhf_c = 2 * j - k

    def jk(self, v, w):
        """J ve K (orbital tabanı); yoğunluk Σ_k w_k v_k v_kᵀ."""
        t, nmo = self.t, self.t.shape[1]
        rho = np.zeros(t.shape[0])
        if not v.shape[1]:
            return np.zeros((nmo, nmo)), np.zeros((nmo, nmo))

        def one(r, acc):
            h = np.matmul(v.T, t[r[0]:r[1]])                                  # (P, k, q)
            rho[r[0]:r[1]] = np.einsum('Pkq,qk,k->P', h, v, w)
            acc[0] += np.matmul((h * w[:, None]).transpose(2, 0, 1).reshape(nmo, -1), h.transpose(0, 1, 2).reshape(-1, nmo))
        k = psum(one, _ranges(t.shape[0]), lambda: [np.zeros((nmo, nmo))])[0]
        return self.coulomb(rho), .5 * (k + k.T)

    def coulomb(self, rho):
        t = self.t
        return psum(lambda r, acc: acc[0].__iadd__(rho[r[0]:r[1]] @ t[r[0]:r[1]].reshape(r[1] - r[0], -1)),
                    _ranges(t.shape[0], max(BLOCK, -(-t.shape[0] // nthreads()))), lambda: [np.zeros(t.shape[1] ** 2)])[0].reshape(t.shape[1:])

    def response(self, r, casdm1, ncore, ncas):
        """Küçük adımın J/K katkıları: (aktif × bütün, çekirdek × geri kalan)."""
        t, nmo, nocc = self.t, self.t.shape[1], ncore + ncas
        x3 = np.zeros((nocc, nmo))
        x3[:ncore, ncore:] = r[:ncore, ncore:]
        xm = 2 * x3
        xm[ncore:] = casdm1 @ r[ncore:nocc]
        rho = np.zeros((2, t.shape[0]))
        rows = [(0, ncore, xm), (ncore, nocc, x3)]                             # çekirdek satırları dm3·2+dm4, aktif satırlar dm3

        def one(q, acc):
            b = t[q[0]:q[1]]
            n, bo = q[1] - q[0], b[:, :nocc]
            for k, x in enumerate((x3, xm)):
                rho[k, q[0]:q[1]] = 2 * (bo.reshape(n, -1) @ x.ravel())
            for lo, hi, x in rows:
                # K_iq = Σ_js B_ij X_js B_sq + Σ_sj B_is X_js B_jq
                u = np.matmul(b[:, lo:hi, :nocc], x)                           # (P, i, s)
                acc[0][lo:hi] += u.transpose(1, 0, 2).reshape(hi - lo, -1) @ b.reshape(-1, nmo)
                u = np.matmul(b[:, lo:hi], x.T)                                # (P, i, j)
                acc[0][lo:hi] += u.transpose(1, 0, 2).reshape(hi - lo, -1) @ bo.reshape(-1, nmo)
        k = psum(one, _ranges(t.shape[0]), lambda: [np.zeros((nocc, nmo))])[0]
        ja, jc = [np.einsum('P,Piq->iq', rho[m], t[:, s]) for m, s in ((0, slice(ncore, nocc)), (1, slice(0, ncore)))]
        return casdm1 @ (2 * ja - k[ncore:]), (2 * jc - k[:ncore])[:, ncore:]


def speed_up(mc, mem_mb):
    """mc: yoğunluk uydurmalı CASSCF nesnesi; tensör belleğe sığmıyorsa dokunulmaz."""
    df = getattr(mc, 'with_df', None)
    if df is None:
        return False
    nmo = mc._scf.mo_coeff.shape[1]
    if df.get_naoaux() * nmo * nmo * 8e-6 > 0.35 * mem_mb:
        return False
    s = mc._scf.get_ovlp()
    now = {}

    def ao2mo(mo_coeff=None):
        mo = np.asarray(mc.mo_coeff if mo_coeff is None else mo_coeff)
        now['eris'] = None
        now['eris'] = Eris(df, mo, mc.ncore, mc.ncas)
        return now['eris']

    library = mc.get_jk

    def get_jk(mol, dm, hermi=1, with_j=True, with_k=True, omega=None):
        er, d = now.get('eris'), np.asarray(dm)
        if er is None or omega or hermi != 1 or mol is not mc.mol:
            return library(mol, dm, hermi, with_j, with_k, omega)
        sc, vj, vk = s @ er.mo, [], []
        for x in d.reshape(-1, *d.shape[-2:]):
            w, v = np.linalg.eigh(sc.T @ x @ sc)
            keep = np.abs(w) > 1e-13
            j, k = er.jk(v[:, keep], w[keep])
            vj.append(sc @ j @ sc.T)
            vk.append(sc @ k @ sc.T)
        return np.array(vj).reshape(d.shape), np.array(vk).reshape(d.shape)

    def update(mo, r, casdm1, eris):
        return eris.response(r, casdm1, mc.ncore, mc.ncas)
    mc.ao2mo, mc.get_jk, mc.update_jk_in_ah = ao2mo, get_jk, update
    return True
