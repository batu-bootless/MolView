"""Kutuplanabilirlik (statik ve dinamik) ve kararlılık analizi, moleküler orbital tabanındaki yanıt işlemcisiyle."""
import numpy as np

from . import cphf, pcm


def operator(mf, grids=None):
    """(Operator, Δε listesi, cocc, cvir); eşitlenmiş çözücü yanıtı dahil."""
    cphf.check(mf)
    cocc, cvir, eo, ev = cphf.reference(mf)
    if any(not c.shape[1] for c in cocc + cvir):
        raise cphf.Unsupported('boş spin kanalı')
    ws = getattr(mf, 'with_solvent', None)
    if ws is not None:
        pcm.check(ws)
    op = cphf.Operator(mf, cocc, cvir, grids=grids)
    if ws is not None and ws.equilibrium_solvation:
        op.pcm = pcm.Response(ws, cocc, cvir, op.g)
    return op, [b[:, None] - a[None] for a, b in zip(eo, ev)], cocc, cvir


class Frequency:
    """(X, Y) çifti için yanıt: A·X + B·Y ve B·X + A·Y (Δε dışındaki bölüm)."""

    def __init__(self, op):
        self.op = op

    def apply(self, xy):
        op, ns = self.op, len(self.op.cocc)
        x, y = xy[:ns], xy[ns:]
        ks, op.ks = op.ks, []                       # J + f_xc + çözücü, ½(X+Y) yoğunluğuyla
        try:
            loc = op.apply([.5 * (a + b) for a, b in zip(x, y)])
        finally:
            op.ks = ks
        if not ks:
            return loc + [v.copy() for v in loc]
        k1, k2 = op.exchange(x, y), op.exchange(y, x)
        return [a - b for a, b in zip(loc, k1)] + [a - b for a, b in zip(loc, k2)]


def _electric(op, de, h, w, tol):
    """Elektrik alana (ω) yanıt: spin başına (X, Y)."""
    ev = [d - w for d in de] + [d + w for d in de]
    if min(np.abs(d).min() for d in ev) < 1e-3:
        raise cphf.Unsupported('uyarı frekansı bir geçişle çakışıyor')
    u = cphf.solve(Frequency(op), ev, h + h, tol, max_cycle=60)[0]
    return u[:len(h)], u[len(h):]


def optical_rotation(mf, h1, s1, omegas, tol=1e-6):
    """[β(ω)] (3×3, au⁴): eş yönsüz optik dönmenin tensörü, β = −G'(ω)/ω; dönme izinin üçte birinden gelir.

    Manyetik alan temel fonksiyonların içindedir (GIAO), bu yüzden sonuç başlangıç noktasından bağımsızdır:
        G'_αβ/ω ∝ Σ (Y−X)^α·h^β + ½ω Σ (X+Y)^α·q^β ,   q_μν = −⟨μ|R_ν × r|ν⟩
    h: GIAO Fock ve örtüşme türevlerinden NMR'deki sağ taraf; (X, Y): elektrik alana ω frekanslı yanıt.
    İkinci terim, alanla birlikte zamanla değişen temel fonksiyonlardan gelir.
    h1 (spin başına) ve s1: magnetic.h10() çıktısı."""
    from .mag import magnetic_rhs
    op, de, cocc, cvir = operator(mf)
    mol = mf.mol
    r = mol.intor_symmetric('int1e_r', comp=3)
    h = [np.matmul(np.matmul(cv.T, r), co) for co, cv in zip(cocc, cvir)]
    b = magnetic_rhs(op, cocc, cvir, cphf.reference(mf)[2], h1, s1)[0]
    ao = mol.aoslice_by_atom()
    pos = np.concatenate([np.repeat(mol.atom_coord(a)[None], ao[a, 3] - ao[a, 2], axis=0) for a in range(mol.natm)])
    q = -np.cross(np.broadcast_to(pos[None], (*r.shape[1:], 3)), r.transpose(1, 2, 0)).transpose(2, 0, 1)
    q = [np.matmul(np.matmul(cv.T, q), co) for co, cv in zip(cocc, cvir)]
    out = []
    for w in omegas:
        x, y = _electric(op, de, h, w, tol)
        v = sum(np.einsum('xai,yai->xy', yy - xx, bb) + .5 * w * np.einsum('xai,yai->xy', xx + yy, qq) for xx, yy, bb, qq in zip(x, y, b, q))
        out.append(op.g * v / w)
    return out


def scattering(mf, omega, h1=None, s1=None, origin=(0.0, 0.0, 0.0), tol=1e-7):
    """Işık saçılmasının üç tensörü ω frekansında (au): α (3×3) ve h1 verilirse G' (3×3), A (3×3×3).

    G'_αβ: elektrik (α)–manyetik (β) dipol, GIAO ile; A_α,βγ: elektrik dipol–dört kutup, Θ_βγ = −½(3r_β r_γ − r²δ).
    İkisi de `origin` noktasına göredir; saçılma şiddetleri bu noktadan bağımsızdır. Üçü de aynı (X, Y) yanıtından gelir.
    h1 (spin başına) ve s1: magnetic.h10() çıktısı."""
    op, de, cocc, cvir = operator(mf)
    mol = mf.mol
    o = np.asarray(origin, dtype=float)

    def vo(m):
        return [np.matmul(np.matmul(cv.T, m), co) for co, cv in zip(cocc, cvir)]
    r = mol.intor_symmetric('int1e_r', comp=3)
    h = vo(r)
    if omega:
        x, y = _electric(op, de, h, omega, tol)
        xy = [a + b for a, b in zip(x, y)]
    else:
        xy = [2 * u for u in cphf.solve(op, de, h, tol)[0]]
    a = -op.g * sum(np.einsum('xai,yai->xy', p, q) for p, q in zip(h, xy))
    a = .5 * (a + a.T)
    if h1 is None:
        return a, None, None
    from .mag import magnetic_rhs
    with mol.with_common_orig(o):
        rr = mol.intor('int1e_rr', comp=9).reshape(3, 3, *r.shape[1:])
    th = 1.5 * rr - .5 * np.einsum('xxpq,yz->yzpq', rr, np.eye(3))
    q = vo(th.reshape(9, *r.shape[1:]))
    quad = -op.g * sum(np.einsum('xai,yai->xy', p, t) for p, t in zip(xy, q)).reshape(3, 3, 3)
    b = magnetic_rhs(op, cocc, cvir, cphf.reference(mf)[2], h1, s1)[0]
    ao = mol.aoslice_by_atom()
    pos = np.concatenate([np.repeat(mol.atom_coord(i)[None], ao[i, 3] - ao[i, 2], axis=0) for i in range(mol.natm)]) - o
    t = vo(-np.cross(np.broadcast_to(pos[None], (*r.shape[1:], 3)), r.transpose(1, 2, 0)).transpose(2, 0, 1))
    g = -op.g * sum(np.einsum('xai,yai->xy', yy - xx, bb) + .5 * omega * np.einsum('xai,yai->xy', p, qq)
                    for xx, yy, p, bb, qq in zip(x, y, xy, b, t))
    return a, g, quad


def polarizability(mf, omegas=(0.0,), tol=1e-6):
    """[α(ω)] (3×3, au); ω = 0 statik."""
    op, de, cocc, cvir = operator(mf)
    mol = mf.mol
    r = mol.intor_symmetric('int1e_r', comp=3)
    h = [np.matmul(np.matmul(cv.T, r), co) for co, cv in zip(cocc, cvir)]
    out = []
    for w in omegas:
        if not w:
            u = cphf.solve(op, de, h, tol)[0]
            xy = [2 * x for x in u]
        else:
            xy = [a + b for a, b in zip(*_electric(op, de, h, w, tol))]
        a = -op.g * sum(np.einsum('xai,yai->xy', p, q) for p, q in zip(h, xy))
        out.append(.5 * (a + a.T))
    return out


# ---------------------------------------------------------------- kararlılık
def lowest(apply, diag, nroots=1, tol=1e-4, max_cycle=60, nstart=8):
    """Bakışımlı işlemcinin en küçük özdeğerleri (blok Davidson). → (e, v)

    Başlangıç: en küçük köşegen öğelerin birim vektörleri ve 1/köşegen; tek bir başlangıç vektörü bakışımı
    kıran yönleri kaçırabilir."""
    n = diag.size
    idx = np.argsort(diag)[:min(n, max(nstart, 2 * nroots))]
    v0 = np.zeros((len(idx) + 1, n))
    v0[np.arange(len(idx)), idx] = 1
    v0[-1] = 1 / np.where(np.abs(diag) > 1e-2, diag, 1e-2)
    vs, avs = np.zeros((0, n)), np.zeros((0, n))
    new = v0
    e = x = None
    for _ in range(max_cycle):
        for _ in range(2):
            new = new - (new @ vs.T) @ vs
        nn = np.linalg.norm(new, axis=1)
        new = new[nn > 1e-6] / nn[nn > 1e-6, None]
        if not len(new):
            break
        w, u = np.linalg.eigh(new @ new.T)
        new = (u[:, w > 1e-8] / np.sqrt(w[w > 1e-8])).T @ new
        vs, avs = np.vstack([vs, new]), np.vstack([avs, apply(new)])
        h = vs @ avs.T
        w, u = np.linalg.eigh(.5 * (h + h.T))
        k = min(len(w), nroots)
        e, u = w[:k], u[:, :k]
        x = u.T @ vs
        r = u.T @ avs - e[:, None] * x
        rn = np.linalg.norm(r, axis=1)
        if (rn < tol).all():
            break
        d = diag[None] - e[:, None]
        d[np.abs(d) < 1e-3] = 1e-3
        new = (r / d)[rn >= tol]
        if len(vs) > 120:
            w, u = np.linalg.eigh(.5 * (h + h.T))
            vs, avs = u[:, :30].T @ vs, u[:, :30].T @ avs
    return e, x


STAB_EPS = 1e-4        # (A ± B) özdeğerinde kararsızlık eşiği (Eh); altında sayılan değer ızgara ve tek duyarlık gürültüsüdür
STAB_NEAR = 2e-2       # bundan küçükse sonuç tam ızgarayla yinelenir


def _solve_stability(mf, kind):
    """kind: 'internal' (A+B, tekli) | 'triplet' (R→U). → (en küçük özdeğer, vektör spin başına (boş, dolu))"""
    def run(grids):
        op, de, cocc, _ = operator(mf, grids)
        if kind == 'triplet':
            xc = op.triplet_response()
        shapes = [d.shape for d in de]
        diag = np.concatenate([d.ravel() for d in de])

        def apply(v):
            xs = cphf._unpack(v, shapes)
            if kind == 'triplet':
                out = [-k for k in op.exchange(xs)] if op.ks else [np.zeros(x.shape) for x in xs]
                if xc is not None:
                    out = [o + p for o, p in zip(out, op.xc_part(xs, xc))]
            else:
                out = op.apply(xs)
            return v * diag + cphf._pack(out)
        e, x = lowest(apply, diag)
        return float(e[0]), [y[0] for y in cphf._unpack(x[:1], shapes)]
    e, x = run(None)
    if e < STAB_NEAR and hasattr(mf, 'grids'):
        e, x = run(mf.grids)
    return e, x


def internal_stability(mf):
    """(kararlı mı, döndürülmüş orbitaller | None, özdeğer)"""
    e, x = _solve_stability(mf, 'internal')
    if e > -STAB_EPS:
        return True, None, e
    c, occ = np.asarray(mf.mo_coeff), np.asarray(mf.mo_occ)
    if c.ndim == 2:
        return False, _rotate(c, occ, x[0]), e
    return False, np.array([_rotate(c[s], occ[s], x[s]) for s in (0, 1)]), e


def restricted_to_unrestricted(mf):
    """(kararlı mı, (Cα, Cβ) | None, özdeğer)"""
    e, x = _solve_stability(mf, 'triplet')
    if e > -STAB_EPS:
        return True, None, e
    c = np.asarray(mf.mo_coeff)
    return False, (_rotate(c, np.asarray(mf.mo_occ), x[0]), c), e


def _rotate(c, occ, x):
    import scipy.linalg
    k = np.zeros((len(occ), len(occ)))
    k[np.ix_(occ == 0, occ > 0)] = x
    return c @ scipy.linalg.expm(k - k.T)
