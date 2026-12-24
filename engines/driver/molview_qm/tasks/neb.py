"""İki (ya da üç) uçtan geçiş durumu: IDPP ara görüntüler + tırmanan görüntülü dürtülü elastik bant (CI-NEB).

Akış: (isteğe bağlı) uçların iyileştirilmesi → ürünün girdiye çakıştırılması (Kabsch) → görüntü
dizisinin IDPP ile kurulması (üç uçlu kipte kullanıcının geçiş durumu tahmini ortadaki görüntü
olur) → pahalı düzeylerde bandın GFN2 ile ön gevşetilmesi → bant iyileştirmesi: GFN2 eğriliğinden
başlayan yarı-Newton adımları (GFN2'nin kapsamadığı durumlarda FIRE); görüntüler ayrı süreçlerde aynı
anda hesaplanır; kuvvetler eşik değerin 5 katına inince en yüksek görüntü tırmanan görüntüye dönüşür →
yakınsayınca en yüksek görüntü sonraki adıma (ör. geçiş durumu inceltmesi) geometri olarak verilir.

Birimler: konum Å, kuvvet eV/Å (yaygın bant yöntemlerinin eşik ve yay sabiti alışkanlığıyla).
"""
import time

import numpy as np

from .. import constraints as C
from .. import engines, optimizer, progress
from .. import pool as pool_mod
from ..errors import QMError
from ..geom import norm_symbol
from ..job import task
from ..level import BASIS_SET, TIGHT_BINDING
from ..props import hessian as hess_mod
from ..units import BOHR_ANG, HARTREE_EV, HARTREE_KCAL
from .common import collect, prepare

EVA = HARTREE_EV / BOHR_ANG          # (Eh/Bohr) → (eV/Å)
FMAX = {'loose': 0.10, 'normal': 0.05, 'tight': 0.02}


def _atoms(block, mol, what):
    if not block:
        return None
    sym = [norm_symbol(a[0]) for a in block]
    if sym != list(mol.symbols):
        raise QMError('E_INPUT', f'{what} atomları girdiyle aynı sırada ve aynı öğelerde olmalı',
                      hint='İki yapıda atom numaralarının aynı atomu göstermesi gerekir')
    return np.array([[float(v) for v in a[1:4]] for a in block])


# ---------------------------------------------------------------- IDPP

def _pair_d(x):
    d = x[:, None, :] - x[None, :, :]
    return np.sqrt((d * d).sum(-1)) + np.eye(len(x))


def idpp(xa, xb, nimg, xm=None, maxiter=400):
    """Görüntü kümesi (uçlar dahil, nimg+2 kare). xm verilirse yol xa → xm → xb parçalı kurulur."""
    from scipy.optimize import minimize

    def chain(x0, x1, n):
        d0, d1 = _pair_d(x0), _pair_d(x1)
        out = []
        for k in range(1, n + 1):
            t = k / (n + 1)
            target = (1 - t) * d0 + t * d1
            w = 1.0 / np.maximum(target, 0.3) ** 4
            np.fill_diagonal(w, 0.0)
            guess = (1 - t) * x0 + t * x1
            # Küçük, tohumlu bozulma: doğrusal/düzlemsel uçlarda simetrinin kırılması (atomların
            # birbirinin içinden geçtiği doğrusal yollar yerine bükülmüş yol)
            guess = guess + np.random.default_rng(k).normal(scale=0.05, size=guess.shape)

            def f(v, target=target, w=w):
                x = v.reshape(-1, 3)
                r = x[:, None, :] - x[None, :, :]
                d = np.sqrt((r * r).sum(-1)) + np.eye(len(x))
                diff = d - target
                e = 0.5 * (w * diff * diff).sum()
                g = 2.0 * ((w * diff / d)[:, :, None] * r).sum(1)
                return e, g.ravel()
            sol = minimize(f, guess.ravel(), jac=True, method='L-BFGS-B', options={'maxiter': maxiter})
            out.append(sol.x.reshape(-1, 3))
        return out
    if xm is None:
        mids = chain(xa, xb, nimg)
    else:
        na = max(1, (nimg - 1) // 2)
        nb = max(1, nimg - 1 - na)
        mids = chain(xa, xm, na) + [xm] + chain(xm, xb, nb)
    return [xa] + mids + [xb]


# ---------------------------------------------------------------- bant

def _tangent(x, e, i):
    """Geliştirilmiş teğet (Henkelman–Jónsson 2000)."""
    tp, tm = x[i + 1] - x[i], x[i] - x[i - 1]
    ep, e0, em = e[i + 1], e[i], e[i - 1]
    if ep > e0 > em:
        t = tp
    elif ep < e0 < em:
        t = tm
    else:
        dmax, dmin = max(abs(ep - e0), abs(em - e0)), min(abs(ep - e0), abs(em - e0))
        t = tp * dmax + tm * dmin if ep > em else tp * dmin + tm * dmax
    n = np.linalg.norm(t)
    return t / n if n > 0 else t


def _project_rigid(x, f):
    """Kuvvetten katı öteleme ve (sonsuz küçük) dönme bileşenlerini çıkarır: bant bütün olarak
    dönüp ötelenmez, görüntüler komşularıyla hizalı kalır."""
    c = x - x.mean(0)
    basis = []
    for k in range(3):
        e = np.zeros_like(x)
        e[:, k] = 1.0
        basis.append(e.ravel())
    for k in range(3):
        ax = np.zeros(3)
        ax[k] = 1.0
        basis.append(np.cross(ax, c).ravel())
    q = []
    for b in basis:
        for u in q:
            b = b - np.dot(b, u) * u
        n = np.linalg.norm(b)
        if n > 1e-8:
            q.append(b / n)
    v = f.ravel().copy()
    for u in q:
        v -= np.dot(v, u) * u
    return v.reshape(f.shape)


@task('neb')
def neb(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    xb = _atoms(opts.get('product'), mol, 'Ürün')
    if xb is None:
        raise QMError('E_INPUT', 'İki uçtan geçiş durumu için ürün yapısı gerekir')
    xm = _atoms(opts.get('guess'), mol, 'Geçiş durumu tahmini')
    nimg = max(3, min(25, int(opts.get('images') or 7)))
    k_spring = float(opts.get('spring') or 0.1)
    if not (0.01 <= k_spring <= 5):
        raise QMError('E_INPUT', 'Yay sabiti 0,01–5 eV/Å² arasında olmalı')
    conv = opts.get('convergence') or 'normal'
    if conv not in FMAX:
        raise QMError('E_INPUT', f'Bilinmeyen yakınsama düzeyi: {conv}')
    fmax_thr = FMAX[conv]
    maxiter = max(10, min(2000, int(opts.get('maxiter') or 500)))
    climb = opts.get('climbing', True) is not False
    eng = engines.make(ctx, level, mol, step.get('solvent'), opts)
    pool = None
    try:
        xa = np.asarray(mol.coords, dtype=float)
        if opts.get('optimize_ends', True) is not False:
            xa, xb = _relax_ends(eng, ctx, mol, xa, xb)
        xb, rmsd = C.kabsch(xa, xb)
        if xm is not None:
            xm, _ = C.kabsch(xa, xm)
        progress.emit('status', msg='Ara görüntüler kuruluyor')
        band = [np.asarray(b, dtype=float) for b in idpp(xa, xb, nimg, xm)]
        for i in range(1, len(band) - 1):
            band[i], _ = C.kabsch(band[i - 1], band[i])
        nb = len(band)
        cheap = optimizer.cheap_engine(ctx, mol, level['method'])
        hess = None                                         # görüntü başına eğrilik (eV/Å²): GFN2'den ya da kendi düzeyinden
        if cheap is not None:
            progress.emit('status', msg='Bant GFN2 düzeyinde ön gevşetiliyor')
            band, hess = _prerelax(cheap, band, k_spring)
        elif level['method'] in TIGHT_BINDING:
            hess = [_curvature(eng, x) for x in band[1:-1]]
        ends = []
        for x in (band[0], band[-1]):
            t = time.time()
            ends.append(eng.energy_gradient(x, need_grad=True))
            t = time.time() - t
        pool = pool_mod.open_for(eng, nimg, 10 * t)

        def evaluate(xs):
            nonlocal pool
            if pool is not None:
                try:
                    rs = pool.map([{'cmd': 'grad', 'x': x.tolist(), 'tag': i} for i, x in enumerate(xs)], sticky=True)
                    for r in rs:
                        if isinstance(r, QMError):
                            raise r
                    return [(r['E'], np.array(r['g'])) for r in rs]
                except pool_mod.Broken:
                    pool.close()
                    pool = None
            return [eng.energy_gradient(x, need_grad=True) for x in xs]

        def report(it, fm, climbing, imax, e, x):
            progress.emit('neb', iter=it, maxiter=maxiter, fmax=fm, climbing=climbing, highest=imax,
                          rel_kcal=((e - e[0]) * HARTREE_KCAL).tolist(), xyz=np.round(x, 6).tolist())
        run = (evaluate, k_spring, fmax_thr, maxiter, climb, hess, report)
        done = None
        if cheap is not None and len(mol.symbols) <= optimizer.LEARN_ATOMS:
            done = learned_band(cheap, mol.symbols, band, ends, *run)
        band, e, converged, it, ci, history, _ = done or relax_band(band, ends, *run)
        imax = int(np.argmax(e[1:-1])) + 1
        s = [0.0]
        for i in range(1, nb):
            s.append(s[-1] + float(np.linalg.norm(band[i] - band[i - 1])))
        with open(ctx.path('neb.xyz'), 'w', encoding='utf-8') as fh:
            for i in range(nb):
                fh.write(mol.with_coords(band[i].tolist()).xyz(f'image {i} E={e[i]:.10f}'))
        progress.emit('file', name='neb.xyz', kind='trajectory')
        top = mol.with_coords(band[imax].tolist())
        eng.energy_gradient(top.coords, need_grad=False)
        res = {
            'neb': {
                'images': nb, 'highest': imax, 'climbing': ci is not None, 'converged': converged, 'iterations': it,
                'fmax_eVA': history[-1] if history else None, 'fmax_history': history,
                'energies_Eh': e.tolist(), 'rel_kcal': ((e - e[0]) * HARTREE_KCAL).tolist(),
                's_ang': s, 'spring_eVA2': k_spring, 'product_rmsd_ang': rmsd,
                'barrier_forward_kcal': float((e[imax] - e[0]) * HARTREE_KCAL),
                'barrier_reverse_kcal': float((e[imax] - e[-1]) * HARTREE_KCAL),
                'reaction_kcal': float((e[-1] - e[0]) * HARTREE_KCAL),
                'trajectory': 'neb.xyz', 'three_point': xm is not None,
            },
            'converged': converged,
            'files': [{'name': 'neb.xyz', 'kind': 'trajectory'}],
        }
        if not converged:
            w = {'code': 'W_NEB_CONV', 'msg': f'Bant {it} adımda tam yakınsamadı (en büyük kuvvet {history[-1]:.3f} eV/Å); '
                                              'en yüksek görüntü yine de geçiş durumu tahmini olarak verildi'}
            res['warnings'] = [w]
            progress.emit('warn', **w)
        collect(eng, ctx, top, level, res, gas_reference=False)
    finally:
        if pool is not None:
            pool.close()
        eng.close()
    return res, top


def _relax_ends(eng, ctx, mol, xa, xb):
    """İki ucu iyileştirir; yeterli çekirdek ve bellek varsa aynı anda, ayrı süreçlerde."""
    out = [None, None]
    names = ('Girdi', 'Ürün')
    spec = pool_mod.describe(eng)
    if spec and eng.level['method'] in BASIS_SET and pool_mod.basis_size(mol, eng.level) > 60 and pool_mod.size(ctx, mol, eng.level, 2) == 2:
        progress.emit('status', msg='Girdi ve ürün iyileştiriliyor')
        pool = None
        try:
            pool = pool_mod.Pool(ctx, 2)
            rs = pool.map([dict(spec, cmd='opt', molecule=pool_mod.molecule(mol, x), conv='normal', maxcycles=300, preopt=True) for x in (xa, xb)])
            out = [None if isinstance(r, QMError) else (np.array(r['x']), r['conv']) for r in rs]
        except pool_mod.Broken:
            pass
        finally:
            if pool is not None:
                pool.close()
    for k, x in enumerate((xa, xb)):
        if out[k] is None:
            progress.emit('status', msg=f'{names[k]} iyileştiriliyor')
            ok, xf, _c, _es = optimizer.run_smart(eng, ctx, mol.with_coords(x.tolist()), 'normal', 300, emit=False)
            out[k] = (np.asarray(xf), ok)
        if not out[k][1]:
            progress.emit('warn', code='W_NEB_END', msg=f'{names[k]} tam yakınsamadı')
    return out[0][0], out[1][0]


# ---------------------------------------------------------------- bant iyileştirme

def _curvature(cheap, x):
    """GFN2 Hessian'ı (eV/Å²): bandın yarı-Newton adımları için başlangıç eğriliği."""
    with progress.muted():
        h, _ = hess_mod.numeric(cheap, x, dipole=False)
    if not np.isfinite(h).all():
        return np.eye(h.shape[0]) * 30.0
    w, u = np.linalg.eigh(h * EVA / BOHR_ANG)
    return (u * np.maximum(np.abs(w), 2.0)) @ u.T


def _prerelax(cheap, band, k_spring):
    """GFN2 düzeyinde kaba bant ve görüntülerin eğriliği; başarısızsa ilk bant aynen kalır. Dönen: (bant, hess ya da None)."""
    try:
        def evaluate(xs):
            return [cheap.energy_gradient(x, need_grad=True) for x in xs]
        ends = evaluate([band[0], band[-1]])
        hess = [_curvature(cheap, x) for x in band[1:-1]]
        new, e, ok, _, _, _, hess = relax_band([b.copy() for b in band], ends, evaluate, k_spring, 0.1, 100, False, hess, None)
        return (new, hess) if ok and hess is not None and np.isfinite(e).all() else (band, [_curvature(cheap, x) for x in band[1:-1]])
    except QMError as err:
        if err.code in ('E_INPUT', 'E_CANCEL', 'E_MEM'):
            raise
        return band, None


def _bofill(h, s, y):
    """Hessian'ın gerçek gradyan farkıyla güncellenmesi (SR1–PSB karışımı; eyer bölgesinde de geçerli)."""
    s, y = s.ravel(), y.ravel()
    ss = s @ s
    if ss < 1e-12:
        return h
    r = y - h @ s
    rs, rr = r @ s, r @ r
    if rr < 1e-16:
        return h
    phi = rs * rs / (rr * ss)
    psb = (np.outer(r, s) + np.outer(s, r)) / ss - rs * np.outer(s, s) / ss ** 2
    return h + (phi * np.outer(r, r) / rs if abs(rs) > 1e-12 else 0.0) + (1 - phi) * psb


def _bfgs(h, s, y):
    """Sönümlü BFGS: artı tanımlı kalır; yol üstündeki (yola dik vadide duran) görüntüler için."""
    s, y = s.ravel(), y.ravel()
    hs = h @ s
    shs, sy = s @ hs, s @ y
    if shs < 1e-10:
        return h
    if sy < 0.2 * shs:
        q = 0.8 * shs / (shs - sy)
        y = q * y + (1 - q) * hs
        sy = s @ y
    return h - np.outer(hs, hs) / shs + np.outer(y, y) / sy


def _newton_steps(band, hess, fneb, tans, ci, floor=2.0):
    """Yola dik |H|⁻¹F adımları (tırmanan görüntüde bütün doğrultularda)."""
    out = []
    for i in range(1, len(band) - 1):
        t, g, h = tans[i].ravel(), fneb[i].ravel(), hess[i - 1]
        if i != ci:
            p = np.eye(len(t)) - np.outer(t, t)
            h, g = p @ h @ p, p @ g
        w, u = np.linalg.eigh(.5 * (h + h.T))
        dx = u @ ((u.T @ g) / np.maximum(np.abs(w), floor))
        out.append(_project_rigid(band[i], dx.reshape(-1, 3)))
    return out


def _bisector(band, i):
    """Komşu parçaların birim vektörlerinin açıortayı: enerjiye bağlı olmadığından adımdan adıma sıçramaz."""
    u, v = band[i + 1] - band[i], band[i] - band[i - 1]
    t = u / max(np.linalg.norm(u), 1e-9) + v / max(np.linalg.norm(v), 1e-9)
    return t / max(np.linalg.norm(t), 1e-9)


def _uneven(band, knots):
    """Komşu görüntüler arası en büyük/en küçük uzaklık oranı (sabit uçlar arasındaki her parçada ayrı)."""
    d = [np.linalg.norm(b - a) for a, b in zip(band[:-1], band[1:])]
    return max(max(d[a:b]) / max(min(d[a:b]), 1e-9) for a, b in zip(knots[:-1], knots[1:]))


def _align(band):
    """Her görüntüyü bir öncekine çakıştırır (yol uzunluğuna bütünün dönmesi karışmasın). Dönen: (bant, dönme matrisleri)."""
    out, rots = [band[0]], [np.eye(3)]
    for x in band[1:]:
        p, q = out[-1] - out[-1].mean(0), x - x.mean(0)
        u, _, vt = np.linalg.svd(q.T @ p)
        rots.append(u @ np.diag([1.0, 1.0, np.sign(np.linalg.det(u @ vt)) or 1.0]) @ vt)
        out.append(q @ rots[-1] + out[-1].mean(0))
    return out, rots


def _respace(band, knots):
    """Görüntüleri sabit uçlar (ve tırmanan görüntü) arasında eşit aralığa getirir (yayların denge konumu); teğet yerine
    görüntülerden geçen eğri boyunca kaydırıldıklarından büyük dik kuvvet doğmaz."""
    from scipy.interpolate import CubicSpline
    x = np.array(band)
    s = np.concatenate([[0.0], np.cumsum(np.sqrt(((x[1:] - x[:-1]) ** 2).sum((1, 2))))])
    new = np.concatenate([np.linspace(s[a], s[b], b - a + 1)[:-1] for a, b in zip(knots[:-1], knots[1:])] + [s[-1:]])
    y = CubicSpline(s, x.reshape(len(x), -1))(new).reshape(x.shape)
    y[knots] = x[knots]
    return list(y)


def relax_band(band, ends, evaluate, k_spring, fmax_thr, maxiter, climb, hess=None, report=None, reach=0.25, ci=None):
    """Bant iyileştirmesi. hess verilirse (görüntü başına eV/Å²) yarı-Newton, verilmezse FIRE adımları.

    evaluate(iç görüntüler) → [(E, gradyan Eh/Bohr)]. Dönen: (bant, E, yakınsadı, yineleme, tırmanan görüntü, en büyük kuvvetler, hess)."""
    nb = len(band)
    e = np.zeros(nb)
    e[0], e[-1] = ends[0][0], ends[1][0]
    f = [None] * nb
    fneb, tans = [None] * nb, [None] * nb
    dt, dtmax, nmin, finc, fdec, astart, fa, maxstep = 0.1, 1.0, 5, 1.1, 0.5, 0.1, 0.99, 0.2
    a, nsteps = astart, 0
    v = [np.zeros_like(band[0]) for _ in range(nb)]
    trust, last = min(0.15, 0.6 * reach), None
    converged, it, history = False, 0, []
    while it < maxiter:
        it += 1
        fold = f
        f = [None] * nb
        for i, (ei, gi) in enumerate(evaluate(band[1:-1]), 1):
            e[i] = ei
            f[i] = -np.asarray(gi, dtype=float).reshape(-1, 3) * EVA
        if hess is not None and last is not None:
            hess = [(_bofill if i + 1 == ci else _bfgs)(h, last[i], fold[i + 1] - f[i + 1]) for i, h in enumerate(hess)]
        imax = int(np.argmax(e[1:-1])) + 1
        for i in range(1, nb - 1):
            t = tans[i] = _tangent(band, e, i) if hess is None else _bisector(band, i)
            fperp = f[i] - (f[i] * t).sum() * t
            if ci is not None and i == ci:
                fneb[i] = f[i] - 2.0 * (f[i] * t).sum() * t
            else:
                fs = 0.0 if hess is not None else k_spring * (np.linalg.norm(band[i + 1] - band[i]) - np.linalg.norm(band[i] - band[i - 1]))
                fneb[i] = fperp + fs * t
            fneb[i] = _project_rigid(band[i], fneb[i])
        fm = max(float(np.sqrt((fneb[i] ** 2).sum(1)).max()) for i in range(1, nb - 1))
        history.append(fm)
        if report:
            report(it, fm, ci is not None, imax, e, band[imax])
        if climb and ci is None and _uneven(band, [0, nb - 1]) < 3.0 and fm < (5 * fmax_thr if hess is None else max(5 * fmax_thr, 1.5)):
            ci = imax
            fneb[ci] = _project_rigid(band[ci], f[ci] - 2.0 * (f[ci] * tans[ci]).sum() * tans[ci])   # aynı noktada tırmanan kuvvet
        elif ci is not None:
            ci = imax
        # Yarı-Newton kipinde sonucu belirleyen tırmanan görüntü eşiğe iner; öbür görüntüler yolu çizer (eşiğin 5 katı)
        slid = hess is None and _uneven(band, [0, nb - 1] if ci is None else [0, ci, nb - 1]) > 3.0
        if not slid and fm < (fmax_thr if hess is None or ci is None else 5 * fmax_thr) and (not climb or (ci is not None and _climbing_done(fneb, ci, fmax_thr))):
            converged = True
            break
        if hess is not None and it >= 60 and min(history[-20:]) > 0.8 * min(history[:-20]):
            hess = None                                                 # yarı-Newton ilerlemiyor: FIRE ile sürer
        if hess is not None:
            if len(history) > 1:
                trust = max(0.12 * reach, 0.5 * trust) if fm > 1.3 * history[-2] else min(reach, 1.25 * trust)
            old, new = band, list(band)
            for i, dx in enumerate(_newton_steps(band, hess, fneb, tans, ci), 1):
                m = np.sqrt((dx ** 2).sum(1)).max()
                new[i] = band[i] + dx * min(1.0, trust / max(m, 1e-12))
            ends_at = [0, nb - 1] if ci is None else [0, ci, nb - 1]
            settled = ci is not None and _climbing_done(fneb, ci, fmax_thr)
            if not settled and _uneven(new, ends_at) > 2.5:
                new = _align(new)[0]
                for i, x in enumerate(_respace(new, ends_at)):          # kaydırma da güven yarıçapıyla sınırlı
                    m = np.sqrt(((x - new[i]) ** 2).sum(1)).max()
                    new[i] = new[i] + (x - new[i]) * min(1.0, 0.5 * trust / max(m, 1e-12))
            last = [new[i] - old[i] for i in range(1, nb - 1)]
            band, rots = _align(new)
            for i, q in enumerate(rots[1:-1], 1):                       # eğrilik, adım ve kuvvet yeni çerçevede
                m = np.kron(np.eye(len(new[i])), q)
                hess[i - 1] = m.T @ hess[i - 1] @ m
                last[i - 1], f[i] = last[i - 1] @ q, f[i] @ q
            continue
        # FIRE adımı (bütün iç görüntüler tek vektör)
        vf = sum((v[i] * fneb[i]).sum() for i in range(1, nb - 1))
        if vf > 0:
            vn = np.sqrt(sum((v[i] ** 2).sum() for i in range(1, nb - 1)))
            fn = np.sqrt(sum((fneb[i] ** 2).sum() for i in range(1, nb - 1)))
            for i in range(1, nb - 1):
                v[i] = (1 - a) * v[i] + a * vn * fneb[i] / max(fn, 1e-12)
            if nsteps > nmin:
                dt = min(dt * finc, dtmax)
                a *= fa
            nsteps += 1
        else:
            for i in range(1, nb - 1):
                v[i][:] = 0.0
            a, dt, nsteps = astart, dt * fdec, 0
        for i in range(1, nb - 1):
            v[i] = v[i] + dt * fneb[i]
            dx = dt * v[i]
            n = np.linalg.norm(dx)
            if n > maxstep:
                dx *= maxstep / n
            band[i] = band[i] + dx
        # Yaylar gevşekken görüntüler uçlara kayar, aradaki tepe boş kalır ve bant yakınsamış görünür: yeniden aralanır
        ends_at = [0, nb - 1] if ci is None else [0, ci, nb - 1]
        if _uneven(band, ends_at) > 2.0:
            band = _respace(_align(band)[0], ends_at)
            for i in range(1, nb - 1):
                v[i] = np.zeros_like(band[0])
    return band, e, converged, it, ci, history, hess


class _Far(Exception):
    """Öğrenilen yüzeydeki bant, hesaplanmış son banttan güven sınırı kadar uzaklaştı."""


BAND_STEP = (0.2, 0.5)      # Å: bir turda en çok yer değiştiren atomun yolu (başlangıç, üst sınır)


def learned_band(cheap, symbols, band, ends, evaluate, k_spring, fmax_thr, maxiter, climb, hess, report=None):
    """Bandı GFN2 + öğrenilen fark yüzeyinde (fast/surrogate.py) gevşetir; her turda bütün görüntüler istenen düzeyde
    hesaplanıp yüzeye eklenir. Yakınsama relax_band'in ölçütüyle, istenen düzeyin kuvvetlerine bakılarak söylenir.
    Dönen relax_band'inki gibi; yol yürümüyorsa None (bant olağan yolla iyileştirilir)."""
    from ..fast.surrogate import Difference
    lim = [np.asarray(b) / BOHR_ANG for b in (band[0], band[-1])]
    try:
        with progress.muted():
            low = [cheap.energy_gradient(b) for b in (band[0], band[-1])]
        diff = Difference(symbols, *lim)
        diff.focus = (0, 1, *range(2 - len(band), 0))              # uçlar ve bandın güncel görüntüleri
        for x, (e, g), (el, gl) in zip(lim, ends, low):
            diff.add(x, e - el, np.asarray(g) - gl, fit=False)
        history, limit, best, guess, top = [], BAND_STEP[0], None, None, None

        def surface(xs):
            out = []
            for x in xs:
                e, g = cheap.energy_gradient(x)
                d, dg = diff.value(x / BOHR_ANG)
                out.append((e + d, g + dg))
            return out
        for it in range(1, min(maxiter, 40) + 1):
            real = evaluate(band[1:-1])
            for x, (e, g) in zip(band[1:-1], real):
                with progress.muted():
                    el, gl = cheap.energy_gradient(x)
                diff.add(x / BOHR_ANG, e - el, np.asarray(g).reshape(-1, 3) - gl, fit=False)
            diff.fit()
            _, e, ok, _, ci, h, _ = relax_band(band, ends, lambda _xs: real, k_spring, fmax_thr, 1, climb, hess, None, ci=top)
            history += h
            if report:
                imax = int(np.argmax(e[1:-1])) + 1
                report(it, h[-1], ci is not None, imax, e, band[imax])
            if ok:
                return band, e, True, it, ci, history, hess
            if guess is not None:                            # öngörülen enerjiler tuttuysa adım büyür, tutmadıysa küçülür
                miss = float(np.abs(e[1:-1] - guess).max()) * HARTREE_KCAL
                limit = min(BAND_STEP[1], 1.5 * limit) if miss < 0.5 else max(0.05, 0.5 * limit) if miss > 2.0 else limit
            if best is None or h[-1] < 0.9 * best[0]:
                best = (h[-1], it)
            if it - best[1] >= 8:
                return None                                  # sekiz turdur ilerlemiyor
            start, last = band, [band]

            def walk(xs):
                if max(np.sqrt(((C.kabsch(a, b)[0] - a) ** 2).sum(1)).max() for a, b in zip(start[1:-1], xs)) > limit:
                    raise _Far
                last[0] = [start[0], *[x.copy() for x in xs], start[-1]]
                return surface(xs)
            try:
                with progress.muted():
                    new, _, _, _, top, _, _ = relax_band([b.copy() for b in band], surface([band[0], band[-1]]), walk, k_spring, 0.3 * fmax_thr, 150, climb,
                                     [h.copy() for h in hess] if hess is not None else None, None, reach=0.5 * limit, ci=top)
            except _Far:
                new = last[0]
            band = new
            with progress.muted():
                guess = np.array([v for v, _ in surface(band[1:-1])])
    except QMError as err:
        if err.code not in optimizer.CHEAP_FAILS:
            raise
    return None


def _climbing_done(fneb, ci, thr):
    return float(np.sqrt((fneb[ci] ** 2).sum(1)).max()) < thr
