"""İki (ya da üç) uçtan geçiş durumu: IDPP ara görüntüler + tırmanan görüntülü dürtülü elastik bant (CI-NEB).

Akış: (isteğe bağlı) uçların iyileştirilmesi → ürünün girdiye çakıştırılması (Kabsch) → görüntü
dizisinin IDPP ile kurulması (üç uçlu kipte kullanıcının geçiş durumu tahmini ortadaki görüntü
olur) → FIRE ile bant iyileştirmesi; kuvvetler eşik değerin 5 katına inince en yüksek görüntü
tırmanan görüntüye dönüşür → yakınsayınca en yüksek görüntü sonraki adıma (ör. geçiş durumu
inceltmesi) geometri olarak verilir.

Birimler: konum Å, kuvvet eV/Å (yaygın bant yöntemlerinin eşik ve yay sabiti alışkanlığıyla).
"""
import numpy as np

from .. import constraints as C
from .. import engines, optimizer, progress
from ..errors import QMError
from ..geom import norm_symbol
from ..job import task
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
    try:
        xa = np.asarray(mol.coords, dtype=float)
        if opts.get('optimize_ends', True) is not False:
            for name in ('reactant', 'product'):
                progress.emit('status', msg='Girdi iyileştiriliyor' if name == 'reactant' else 'Ürün iyileştiriliyor')
                x0 = xa if name == 'reactant' else xb
                ok, xf, _c, _es = optimizer.run_internal(eng, ctx, mol.with_coords(x0.tolist()), 'normal', 300, emit=False)
                if not ok:
                    progress.emit('warn', code='W_NEB_END', msg=f'{"Girdi" if name == "reactant" else "Ürün"} tam yakınsamadı')
                if name == 'reactant':
                    xa = np.asarray(xf)
                else:
                    xb = np.asarray(xf)
        xb, rmsd = C.kabsch(xa, xb)
        if xm is not None:
            xm, _ = C.kabsch(xa, xm)
        progress.emit('status', msg='Ara görüntüler kuruluyor')
        band = [np.asarray(b, dtype=float) for b in idpp(xa, xb, nimg, xm)]
        for i in range(1, len(band) - 1):
            band[i], _ = C.kabsch(band[i - 1], band[i])
        nb = len(band)
        e = np.zeros(nb)
        f = [np.zeros_like(xa) for _ in range(nb)]

        def evaluate(i):
            ei, gi = eng.energy_gradient(band[i], need_grad=True)
            e[i] = ei
            f[i] = -np.asarray(gi, dtype=float) * EVA
        for i in (0, nb - 1):
            evaluate(i)
        # FIRE
        dt, dtmax, nmin, finc, fdec, astart, fa, maxstep = 0.1, 1.0, 5, 1.1, 0.5, 0.1, 0.99, 0.2
        a, nsteps = astart, 0
        v = [np.zeros_like(xa) for _ in range(nb)]
        ci = None
        converged = False
        it = 0
        history = []
        fneb = [np.zeros_like(xa) for _ in range(nb)]
        while it < maxiter:
            it += 1
            for i in range(1, nb - 1):
                evaluate(i)
            imax = int(np.argmax(e[1:-1])) + 1
            for i in range(1, nb - 1):
                t = _tangent(band, e, i)
                fperp = f[i] - (f[i] * t).sum() * t
                if ci is not None and i == ci:
                    fneb[i] = f[i] - 2.0 * (f[i] * t).sum() * t
                else:
                    fs = k_spring * (np.linalg.norm(band[i + 1] - band[i]) - np.linalg.norm(band[i] - band[i - 1]))
                    fneb[i] = fperp + fs * t
                fneb[i] = _project_rigid(band[i], fneb[i])
            fm = max(float(np.sqrt((fneb[i] ** 2).sum(1)).max()) for i in range(1, nb - 1))
            rel = ((e - e[0]) * HARTREE_KCAL).tolist()
            history.append(fm)
            progress.emit('neb', iter=it, maxiter=maxiter, fmax=fm, climbing=ci is not None, highest=imax,
                          rel_kcal=rel, xyz=np.round(band[imax], 6).tolist())
            if climb and ci is None and fm < 5 * fmax_thr:
                ci = imax
                continue
            if ci is not None:
                ci = imax
            if fm < fmax_thr and (not climb or ci is not None):
                converged = True
                break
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
        eng.close()
    return res, top
