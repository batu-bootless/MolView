"""Kapalı kabukta tekli uyarılmış durum gradyanı (CIS/TDA, TDHF/TDDFT), yoğunluk uydurmalı.

Toplam enerji E = E_SCF + ω'nın türevi, gevşetilmiş fark yoğunluğu P (Z-vektörü) ve geçiş yoğunluklarıyla:
    R± = C_v (X±Y)ᵀ C_oᵀ,  R_s = R₊ + R₊ᵀ,  R_a = R₋ − R₋ᵀ   (‖X‖² − ‖Y‖² = ½)
    E^x = h^x·(D₀+P) − S^x·W
        + [½(D₀|D₀) + (D₀|P) + (R_s|R_s)]^x − h[¼K(D₀,D₀) + ½K(D₀,P) + ½K(R_s,R_s) + ½K(R_a,R_a)]^x
        + [E_xc(ρ₀) + ∫v_xc ρ_P + ∫∫ f_xc ρ_R ρ_R]^x
K(A,B) = Σ A_μν B_λσ (μλ|νσ). f_xc ρ_R ρ_R terimi enerjiyle aynı (yanıt) ızgarasındadır.
Furche ve Ahlrichs, J. Chem. Phys. 117, 7433 (2002).
"""
import numpy as np

from . import cphf
from .dfskel import Fit, _atoms, _aux_ranges, _env, _Ints, _reduce, _split
from .par import nthreads, pmap, psum
from .xc import NVAR, _flush, ao_blocks

H1 = np.array([[4, 5, 6], [5, 7, 8], [6, 8, 9]])


# ---------------------------------------------------------------- ızgara
def _density(d, ao, nv):
    """Bakışımlı D için (t = D·φ, değişkenler)."""
    nl, nc, ng = ao.shape
    t = (d @ ao.reshape(nl, nc * ng)).reshape(nl, nc, ng)
    r = np.empty((nv, ng))
    r[0] = np.einsum('ig,ig->g', ao[:, 0], t[:, 0])
    if nv > 1:
        for x in range(1, 4):
            r[x] = 2 * np.einsum('ig,ig->g', ao[:, x], t[:, 0])
    if nv > 4:
        r[4] = .5 * np.einsum('icg,icg->g', ao[:, 1:4], t[:, 1:4])
    return t, r


def _matrix(ao, w, nv):
    """½ V'nin üçgen olmayan yarısı; V = M + Mᵀ."""
    a = .5 * w[0] * ao[:, 0]
    if nv > 1:
        a += np.einsum('icg,cg->ig', ao[:, 1:4], w[1:4])
    m = ao[:, 0] @ a.T
    if nv > 4:
        n, ng = ao.shape[0], ao.shape[2]
        m += .25 * (ao[:, 1:4].reshape(n, 3 * ng) @ (ao[:, 1:4] * w[4]).reshape(n, 3 * ng).T)
    return m


def _force(ao, t, w, nv):
    """−∫ w·∂ρ_D (yerel AO, 3): φ_μ'nün merkezine göre türev."""
    out = np.empty((ao.shape[0], 3))
    s = w[0] * t[:, 0]
    if nv > 1:
        s = s + np.einsum('icg,cg->ig', t[:, 1:4], w[1:4])
    for x in range(3):
        out[:, x] = np.einsum('ig,ig->i', ao[:, 1 + x], s)
        if nv > 1:
            for y in range(3):
                h = ao[:, H1[x, y]]
                out[:, x] += np.einsum('ig,ig->i', h, t[:, 0] * w[1 + y] + (0 if nv < 5 else .5 * w[4] * t[:, 1 + y]))
    return -2 * out


def _chunks(mol, grids, nv, deriv2):
    return ao_blocks(mol, grids, (0 if nv == 1 else 1) + (1 if deriv2 else 0), eps=1e-9)


def _local(d, idx):
    return d[np.ix_(idx, idx)]


def _spread(f, idx, out):
    np.add.at(out, idx, f)


def _kernels(ni, xc, t, r0, rr=None):
    """(v, f, k·ρ_R·ρ_R). Üçüncü türevi olmayan fonksiyonellerde son terim f'nin ρ_R yönünde merkezi farkıdır."""
    if rr is None:
        v, f = ni.eval_xc_eff(xc, r0, 2, xctype=t)[1:3]
        return np.asarray(v), np.asarray(f), None
    try:
        ni.libxc.test_deriv_order(xc, 3, raise_error=True)
    except NotImplementedError:
        v, f = ni.eval_xc_eff(xc, r0, 2, xctype=t)[1:3]
        s = 2e-3 * r0[0] / (np.abs(rr[0]) + 1e-2 * r0[0] + 1e-30)
        a, b = [np.einsum('xyg,yg->xg', np.asarray(ni.eval_xc_eff(xc, r0 + q * s * rr, 2, xctype=t)[2]), rr) for q in (1, -1)]
        kr = np.where(r0[0] > 1e-8, (a - b) / (2 * s + 1e-300), 0.0)
        return np.asarray(v), np.asarray(f), kr
    v, f, k = ni.eval_xc_eff(xc, r0, 3, xctype=t)[1:]
    return np.asarray(v), np.asarray(f), np.einsum('xyzg,yg,zg->xg', np.asarray(k), rr, rr, optimize=True)


def potentials(mol, ni, xc, grids, d0, dp=None, dr=None):
    """(V[f·ρ_P], V[f·ρ_R], V[k·ρ_R·ρ_R]); verilmeyen yoğunluğun matrisi None."""
    t = ni._xc_type(xc)
    nv, nao = NVAR[t], mol.nao_nr()
    nc = 1 if nv == 1 else 4
    out = np.zeros((3, nao, nao))
    for bs in _chunks(mol, grids, nv, False):
        def dens(b):
            ao = b.ao[:, :nc]
            return [None if d is None else _density(_local(d, b.idx), ao, nv)[1] for d in (d0, dp, dr)]
        rs = pmap(dens, bs)
        if not rs:
            continue
        r0, rp, rr = [None if rs[0][k] is None else np.concatenate([r[k] for r in rs], axis=1) for k in range(3)]
        _, f, kr = _kernels(ni, xc, t, r0, rr)
        w = np.concatenate([grids.weights[b.g0:b.g1] for b in bs])
        f = f * w
        ws = [None if rp is None else np.einsum('xyg,yg->xg', f, rp),
              None if rr is None else np.einsum('xyg,yg->xg', f, rr),
              None if rr is None else kr * w]
        pos = np.concatenate([[0], np.cumsum([b.g1 - b.g0 for b in bs])])

        def one(j, acc):
            b = bs[j]
            ix = np.ix_(b.idx, b.idx)
            for q, wq in enumerate(ws):
                if wq is not None:
                    acc[0][q][ix] += _matrix(_flush(b.ao[:, :nc]), wq[:, pos[j]:pos[j + 1]], nv)
        out += psum(one, list(range(len(bs))), lambda: [np.zeros((3, nao, nao))])[0]
    out += out.transpose(0, 2, 1)
    return out


def xc_force(mol, ni, xc, grids, d0, dp=None, dr=None):
    """AO başına kuvvet: dp verilirse E_xc + ∫v ρ_P, dr verilirse ∫∫ f ρ_R ρ_R teriminin türevi (nao, 3)."""
    t = ni._xc_type(xc)
    nv, nao = NVAR[t], mol.nao_nr()
    nc = 1 if nv == 1 else 4
    out = np.zeros((nao, 3))
    second = dp if dp is not None else dr
    for bs in _chunks(mol, grids, nv, True):
        ds = pmap(lambda b: (_density(_local(d0, b.idx), b.ao[:, :nc], nv), _density(_local(second, b.idx), b.ao[:, :nc], nv)), bs)
        if not ds:
            continue
        r0 = np.concatenate([d[0][1] for d in ds], axis=1)
        r1 = np.concatenate([d[1][1] for d in ds], axis=1)
        w = np.concatenate([grids.weights[b.g0:b.g1] for b in bs])
        v, f, kr = _kernels(ni, xc, t, r0, None if dp is not None else r1)
        fr = np.einsum('xyg,yg->xg', f * w, r1)
        if dp is not None:
            v = v.reshape(nv, -1) * w
            w0, w1 = v + fr, v
        else:
            w0, w1 = kr * w, 2 * fr
        pos = np.concatenate([[0], np.cumsum([b.g1 - b.g0 for b in bs])])

        def one(j, acc):
            b, s = bs[j], slice(pos[j], pos[j + 1])
            for (tt, _), ww in zip(ds[j], (w0, w1)):
                acc[0][b.idx] += _force(b.ao, tt, ww[:, s], nv)
        out += psum(one, list(range(len(bs))), lambda: [np.zeros((nao, 3))])[0]
    return out


# ---------------------------------------------------------------- iki elektron terimleri
def two_electron(mol, with_df, co, dp, vp, vm, hyb, omega=0.0, with_j=True):
    """J (with_j) ve hyb·K terimlerinin çekirdek türevi (natm, 3). vp, vm: C_v(X±Y)ᵀ (nao, dolu)."""
    from pyscf import lib
    with _env(with_df, omega):
        fit = Fit(mol, with_df, [co], 1.0, omega, half=True)
        aux, met, naux = fit.auxmol, fit.metric, fit.naux
        nao, no = co.shape
        cm = fit.cmj[0]                                                    # V⁻¹(Q|μ j), (naux, nao, dolu)
        d0, rs = 2 * co @ co.T, vp @ co.T + co @ vp.T
        cj = []
        if with_j:
            # uydurma katsayıları: c[D] = V⁻¹(Q|D)
            cj.append(2 * np.einsum('pmi,mi->p', cm, co))
            cj.append(_fit_density(with_df, met, dp, naux, omega))
            cj.append(2 * np.einsum('pmi,mi->p', cm, vp))
        same = vm is vp or np.abs(vp - vm).max() < 1e-14
        y1 = y2 = y3 = None
        gam = np.zeros((naux, naux))
        if hyb:
            def tr(c):                                                     # (naux, i, j): Σ_μ c_μi C_P,μj
                return np.concatenate(pmap(lambda r: np.matmul(c.T, cm[r[0]:r[1]]), _split(naux, 2 * nthreads())))
            coo = tr(co)
            cvo = [tr(v) for v in ((vp,) if same else (vp, vm))]           # V⁻¹(Q|v̄_i o_j)
            # V⁻¹(Q|v̄_i v̄_j)
            cvv = [_fit_pairs(with_df, met, v, omega) for v in ((vp,) if same else (vp, vm))]
            w2 = 2.0 if same else 1.0

            def pair(a, b):
                return lib.dot(a.reshape(naux, -1), b.reshape(naux, -1).T)
            # −h[¼K(D₀,D₀) + ½K(D₀,P) + ½ΣK(R,R)] = −h[K_oo + ΣP K_o + Σ(v̄v̄|oo) ± (v̄o|ov̄)]
            pm = np.concatenate(pmap(lambda r: np.matmul(dp, cm[r[0]:r[1]]), _split(naux, 2 * nthreads())))   # P·C
            gam += pair(coo, coo) + pair(cm, pm)
            for c in cvv:
                gam += w2 * pair(c, coo)
            if not same:
                gam += pair(cvo[0], cvo[0].transpose(0, 2, 1)) - pair(cvo[1], cvo[1].transpose(0, 2, 1))
            # Γ^P_μν = Σ_i o_μi Y1 + v̄₊ Y2 + v̄₋ Y3

            def ys(r):
                p, q = r
                a1 = 2 * np.matmul(co, coo[p:q].transpose(0, 2, 1)) + 2 * pm[p:q]
                a1 = a1 + sum(w2 * np.matmul(co, c[p:q]) for c in cvv)
                a2 = w2 * np.matmul(vp, coo[p:q])
                a3 = None
                if not same:
                    a2 = a2 + 2 * np.matmul(co, cvo[0][p:q])
                    a3 = np.matmul(vm, coo[p:q]) - 2 * np.matmul(co, cvo[1][p:q])
                return a1, a2, a3
            parts = pmap(ys, _split(naux, 2 * nthreads()))
            y1, y2 = [np.concatenate([p[k] for p in parts]) for k in (0, 1)]
            y3 = None if same else np.concatenate([p[2] for p in parts])
        zp, zm = np.zeros((3, naux)), np.zeros((3, nao))
        get = _Ints(mol, aux, 'int3c2e_ip1')
        for s0, s1, p0, p1 in _aux_ranges(aux, max(16, int(2.4e8 / (24.0 * nao * nao)))):
            ints = get(s0, s1)                                             # (3, P, ν, μ)

            def one(r):
                a, b = r
                t = ints[:, a:b]
                q = slice(p0 + a, p0 + b)
                z = np.zeros((3, b - a, nao))
                if with_j:
                    # c[D₀]·½D₀·2 … : ½(D₀|D₀)+(D₀|P)+(R|R)
                    e = d0[None] * (cj[0][q] + cj[1][q])[:, None, None] + dp[None] * cj[0][q][:, None, None] \
                        + 2 * rs[None] * cj[2][q][:, None, None]
                    z += np.einsum('xpnm,pnm->xpm', t, e)
                if hyb:
                    for c, y in ((co, y1), (vp, y2), (vm, y3)):
                        if y is None:
                            continue
                        # Σ_μν (∇μ ν|P)(Γ_μν + Γ_νμ)
                        g = np.matmul(c, y[q].transpose(0, 2, 1))          # (B, μ, ν)
                        z -= .5 * hyb * np.einsum('xpnm,pnm->xpm', t, g + g.transpose(0, 2, 1))
                return z
            rr = _split(p1 - p0, 2 * nthreads())
            for (a, b), z in zip(rr, pmap(one, rr)):
                zp[:, p0 + a:p0 + b] = z.sum(2)
                zm += z.sum(1)
        a0, _ = _atoms(mol)
        x0, _ = _atoms(aux)
        de = 2 * (_reduce(zp, x0, 1) - _reduce(zm, a0, 1)).T
        g2 = -hyb * gam if hyb else gam
        if with_j:
            g2 = g2 + .5 * np.outer(cj[0], cj[0]) + np.outer(cj[0], cj[1]) + np.outer(cj[2], cj[2])
        g2 = g2 + g2.T
        v1 = aux.intor('int2c2e_ip1')
        de += _reduce(np.einsum('xpq,pq->xp', v1, g2), x0, 1).T
    return de


def _exchange(with_df, co, doo, vp, vm, omega):
    """K[P_z], K[R_s], K[R_a]; yoğunluklar düşük ranklı: P_z = C_o·doo·C_oᵀ + v̄₊v̄₊ᵀ + v̄₋v̄₋ᵀ, R± = v̄±C_oᵀ ± (…)ᵀ."""
    from .dfjk import _unpack, cderi_blocks
    nao, no = co.shape
    c = np.hstack([co, vp, vm])
    tot = np.zeros((3, nao, nao))
    for tril in cderi_blocks(with_df, omega, max(8, int(3e8 / (8.0 * nao * nao)))):
        def one(r, acc, tril=tril):
            nb = r[1] - r[0]
            h = (_unpack(tril[r[0]:r[1]], nao).reshape(nb * nao, nao) @ c).reshape(nb, nao, 3 * no).transpose(1, 0, 2)
            o, p, m = [h[:, :, k * no:(k + 1) * no] for k in range(3)]
            flat = [a.reshape(nao, nb * no) for a in (o, p, m)]
            acc[0][0] += (o @ doo).reshape(nao, nb * no) @ flat[0].T + flat[1] @ flat[1].T + flat[2] @ flat[2].T
            acc[0][1] += flat[1] @ flat[0].T
            acc[0][2] += flat[2] @ flat[0].T
        tot += psum(one, _split(len(tril), 3 * nthreads()), lambda: [np.zeros((3, nao, nao))])[0]
    tot[1] += tot[1].T.copy()
    tot[2] -= tot[2].T.copy()
    return tot


def _fit_density(with_df, met, d, naux, omega):
    from pyscf import lib
    from .dfjk import cderi_blocks
    nao = len(d)
    v = d + d.T
    v[np.diag_indices(nao)] *= .5
    v = lib.pack_tril(v)
    return met.back(np.concatenate([b @ v for b in cderi_blocks(with_df, omega)])[:, None])[:, 0]


def _fit_pairs(with_df, met, c, omega):
    """V⁻¹(Q|c_i c_j)."""
    from pyscf import lib
    from .dfjk import cderi_blocks
    nao, n = c.shape
    out = []
    for tril in cderi_blocks(with_df, omega, max(8, int(3e8 / (8.0 * nao * nao)))):
        nb = tril.shape[0]
        h = lib.dot(lib.unpack_tril(tril).reshape(nb * nao, nao), c).reshape(nb, nao, n)
        out.append(np.matmul(c.T, h))
    x = np.concatenate(out)
    return met.back(x).reshape(-1, n, n)


# ---------------------------------------------------------------- gradyan
def kernel(td, state, op_kernel=None, tol=1e-6):
    """state (1 tabanlı) tekli durumunun toplam enerji gradyanı (natm, 3), Eh/Bohr; dağılım terimi hariç."""
    from pyscf.scf import hf

    from .td import Kernel
    mf = td._scf
    if getattr(td, 'singlet', True) is False or getattr(mf, 'with_solvent', None) is not None:
        raise cphf.Unsupported('üçlü durum ya da çözücü')
    k = op_kernel if op_kernel is not None else Kernel(mf)
    if len(k.cocc) != 1:
        raise cphf.Unsupported('açık kabuk')
    op, mol = k.op, mf.mol
    co, cv = k.cocc[0], k.cvir[0]
    no = co.shape[1]
    e, occ = np.asarray(mf.mo_energy), np.asarray(mf.mo_occ)
    eo, ev = e[occ > 0], e[occ == 0]
    c = np.hstack([co, cv])
    x, y = td.xy[state - 1]
    x = np.asarray(x).reshape(no, -1).T
    y = np.zeros_like(x) if np.ndim(y) == 0 else np.asarray(y).reshape(no, -1).T
    p, m = x + y, x - y                                                     # (boş, dolu)
    vp, vm = cv @ p, cv @ m
    rp, rm = vp @ co.T, vm @ co.T
    rs, ra = rp + rp.T, rm - rm.T
    dvv, doo = p @ p.T + m @ m.T, -(p.T @ p + m.T @ m)
    dz = co @ doo @ co.T + cv @ dvv @ cv.T
    d0 = 2 * co @ co.T
    dft = isinstance(mf, hf.KohnShamDFT) and mf._numint._xc_type(mf.xc) != 'HF'
    ks = cphf.exchange_terms(mf)

    dms = np.array([dz, rs, ra])
    vj = mf.with_df.get_jk(dms[:2], hermi=1, with_k=False)[0]
    vk = np.zeros_like(dms)
    for h, w in ks:
        vk += h * _exchange(mf.with_df, co, doo, vp, vm, w)
    v_oo = 2 * vj[0] - vk[0]
    v_p = 2 * vj[1] - vk[1]
    v_m = -vk[2]
    if dft:
        ni = mf._numint
        full, coarse = mf.grids, op.grids
        v_oo += 2 * potentials(mol, ni, mf.xc, full, d0, dp=dz)[0]
        _, fr, kr = potentials(mol, ni, mf.xc, coarse, d0, dr=rs)
        v_oo += 2 * kr
        v_p += 2 * fr
    pm = c.T @ v_p @ c
    mm = c.T @ v_m @ c
    wvo = 2 * cv.T @ v_oo @ co
    wvo += 2 * (pm[no:, no:] @ p - p @ pm[:no, :no] + mm[no:, no:].T @ m - m @ mm[:no, :no].T)
    z = cphf.solve(op, k_de(eo, ev), [wvo[None]], tol)[0][0][0]
    vz = .5 * op.apply_ao([(cv @ z)[None]])[0][0]                           # V[z]·C_o

    n = c.shape[1]
    im = np.zeros((n, n))
    im[:no, :no] = co.T @ (v_oo @ co + vz) + pm[no:, :no].T @ p + mm[no:, :no].T @ m
    im[no:, no:] = pm[no:, :no] @ p.T + mm[no:, :no] @ m.T
    im[no:, :no] = 2 * (p @ pm[:no, :no] + m @ mm[:no, :no].T)
    ee = np.concatenate([eo, ev])
    zeta = .5 * (ee[:, None] + ee[None])
    zeta[no:, :no] = eo
    zeta[:no, no:] = ev
    dm1 = np.zeros((n, n))
    dm1[:no, :no] = doo + 2 * np.eye(no)
    dm1[no:, no:] = dvv
    dm1[no:, :no] = z
    w = c @ (im + zeta * dm1) @ c.T
    w = .5 * (w + w.T)
    za = cv @ z @ co.T
    dp = dz + .5 * (za + za.T)

    g = mf.nuc_grad_method()
    g.verbose = 0
    de = np.array(g.grad_nuc(), dtype=float)
    hcore = g.hcore_generator(mol)
    s1 = g.get_ovlp(mol)
    dt = td.relaxed_dm = d0 + dp                                            # gevşemiş yoğunluk (dış alan ve nokta yük kuvvetleri için)
    ao = mol.aoslice_by_atom()
    for a in range(mol.natm):
        q0, q1 = ao[a, 2:]
        de[a] += np.einsum('xij,ij->x', hcore(a), dt)
        de[a] -= 2 * np.einsum('xij,ij->x', s1[:, q0:q1], w[q0:q1])
    full_h = [h for h, w_ in ks if not w_]
    vmm = vp if np.ndim(td.xy[state - 1][1]) == 0 else vm
    de += two_electron(mol, mf.with_df, co, dp, vp, vmm, full_h[0] if full_h else 0.0)
    for h, w_ in ks:
        if w_:
            de += two_electron(mol, mf.with_df, co, dp, vp, vmm, h, w_, with_j=False)
    if dft:
        f = xc_force(mol, ni, mf.xc, full, d0, dp=dp) + xc_force(mol, ni, mf.xc, coarse, d0, dr=rs)
        de += np.add.reduceat(f, ao[:, 2], axis=0)
    return de


def k_de(eo, ev):
    return [ev[:, None] - eo[None]]
