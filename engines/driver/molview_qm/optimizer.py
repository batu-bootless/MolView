"""Geometri iyileştirme: iç koordinatlı iyileştirici + bizim motor sarmalayıcımız.

Her enerji/gradyan hesabında 'opt' olayı yayınlanır (enerji, değişim, gradyan ve yer değiştirme
ölçütleri, yakınsama bayrakları, geometri) ve kare traj.xyz'e eklenir. Ölçütler yaygın kuantum
programlarındaki gevşek / varsayılan / sıkı / çok sıkı kümelerin karşılığıdır.
"""
import os
import shutil

import numpy as np

from . import progress
from .errors import QMError
from .level import OPT_CONV
from .units import BOHR_ANG

# [enerji Eh, rms gradyan Eh/Bohr, en büyük gradyan, rms yer değiştirme Å, en büyük yer değiştirme Å]
CRITERIA = {
    'loose': (1e-6, 1.7e-3, 2.5e-3, 6.7e-3, 1e-2),
    'normal': (1e-6, 3e-4, 4.5e-4, 1.2e-3, 1.8e-3),
    'tight': (1e-6, 1e-5, 1.5e-5, 4e-5, 6e-5),
    'verytight': (1e-6, 1e-6, 2e-6, 4e-6, 6e-6),
}


def _patch_units():
    # İyileştiricinin Bohr sabitini sürücünün CODATA 2018 değerine eşitle (birim tutarlılığı)
    from geometric import engine, internal, molecule, nifty, optimize
    internal.ang2bohr = optimize.ang2bohr = nifty.ang2bohr = 1.0 / BOHR_ANG
    engine.bohr2ang = internal.bohr2ang = molecule.bohr2ang = nifty.bohr2ang = optimize.bohr2ang = BOHR_ANG


def _metrics(g, x, xprev):
    """Atom başına gradyan normlarının rms/en büyüğü ve hizalanmış yer değiştirme (Å)."""
    gn = np.sqrt((g * g).sum(1))
    out = {'grms': float(np.sqrt((gn * gn).mean())), 'gmax': float(gn.max())}
    if xprev is not None:
        from geometric.step import calc_drms_dmax
        drms, dmax = calc_drms_dmax(x.ravel() / BOHR_ANG, xprev.ravel() / BOHR_ANG)
        out.update(drms=float(drms), dmax=float(dmax))
    return out


class Trajectory:
    def __init__(self, ctx, mol, name='traj.xyz'):
        self.path = ctx.path(name)
        self.mol = mol
        self.name = name
        self.frames = 0
        open(self.path, 'w', encoding='utf-8').close()

    def add(self, coords, comment):
        with open(self.path, 'a', encoding='utf-8') as f:
            f.write(self.mol.with_coords(coords).xyz(comment))
        self.frames += 1


class _Stop(Exception):
    """run_internal(stop=…) iyileştirmeyi bıraktı."""


def run_internal(engine, ctx, mol, conv='normal', maxcycles=200, constraints=None, transition=False,
                 hessian=None, traj=None, irc=False, irc_direction='both', irc_step=None, out=None, emit=True, known=None,
                 trust=None, stop=None, state=None, expand=None):
    """İç koordinatlı iyileştirici. Dönüş: (converged, son koordinatlar Å, döngü sayısı, enerjiler).

    hessian: None | 'first' | 'each' | (3N×3N dizi, Eh/Bohr²) — dizi verilirse dosyaya yazılıp okunur.
    irc=True: tepkime yolu (iki yön); out sözlüğüne 'path' (Å kareleri) ve 'path_E' (Eh) yazılır.
    emit=False: 'opt' olayları yayınlanmaz (tarama gibi üst görevler kendi olaylarını yayınlar).
    known: önceden hesaplanmış [(koordinat Å, enerji, gradyan)]; ilk adımlar olarak kaydedilir, aynı geometri yeniden
    hesaplanmaz. trust: (ilk, en büyük) güven yarıçapı, Å. stop(döngü rms gradyanları) True dönerse iyileştirme bırakılır.
    state: aynı iyileştirmeyi sürdüren önceki çağrının sözlüğü (döngü sayısı ve kayıtlar oradan devam eder).
    expand: iyileştirilen bölgenin koordinatlarından bütün molekülünkini veren işlev (olay ve kareler için)."""
    import geometric
    import geometric.molecule
    from geometric.errors import GeomOptNotConvergedError

    _patch_units()
    thr = CRITERIA[conv]
    fresh = state is None or not state
    state = {} if state is None else state
    if fresh:
        state.update(cycle=0, e_prev=None, x_prev=None, energies=[], last_x=None)
    rms = []

    def record(x, e, g):
        state['cycle'] += 1
        met = _metrics(g, x, state['x_prev'])
        de = None if state['e_prev'] is None else e - state['e_prev']
        flags = {
            'energy': de is not None and abs(de) < thr[0],
            'grms': met['grms'] < thr[1], 'gmax': met['gmax'] < thr[2],
            'drms': 'drms' in met and met['drms'] < thr[3], 'dmax': 'dmax' in met and met['dmax'] < thr[4],
        }
        whole = expand(x) if expand else x
        if emit:
            progress.emit('opt', cycle=state['cycle'], E=e, dE=de, converged=flags, xyz=whole.round(6).tolist(), **met)
        if traj:
            traj.add(whole, f"cycle {state['cycle']} E={e:.10f}")
        state['e_prev'], state['x_prev'], state['last_x'] = e, x, x
        state['energies'].append(e)
        state['last'] = (x, e, g)
        rms.append(met['grms'])

    known = list(known or [])
    for p in known if fresh else ():
        record(*p)

    class _Engine(geometric.engine.Engine):
        def calc_new(self, coords, dirname):  # noqa: ARG002 — dizin kullanılmıyor
            x = np.asarray(coords, dtype=float).reshape(-1, 3) * BOHR_ANG
            while known:
                xk, e, g = known.pop()
                if np.abs(xk - x).max() < 1e-7:
                    known.clear()
                    return {'energy': e, 'gradient': np.asarray(g).ravel()}
            e, g = engine.energy_gradient(x)
            record(x, e, g)
            if stop and stop(rms):
                raise _Stop
            return {'energy': e, 'gradient': np.asarray(g).ravel()}

    gm = geometric.molecule.Molecule()
    gm.elem = list(mol.symbols)
    gm.xyzs = [np.asarray(mol.coords, dtype=float)]
    if irc:
        gm.build_topology()  # IRC kurulumu parça (molekül) sayısını bağlantılardan okur
    eng = _Engine(gm)

    tmp = ctx.path('opt.tmp')
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp, exist_ok=True)
    cfg = os.path.join(os.path.dirname(geometric.__file__), 'config', 'logConsole.ini')
    kw = dict(customengine=eng, input=os.path.join(tmp, 'opt'), maxiter=int(maxcycles),
              convergence_set=OPT_CONV[conv], logIni=cfg, transition=bool(transition))
    if irc:
        kw.update(irc=True, irc_direction=irc_direction)
        if irc_step:
            kw['trust'] = float(irc_step)
    if trust:
        kw['trust'], kw['tmax'] = trust
    if constraints:
        cpath = os.path.join(tmp, 'constraints.txt')
        with open(cpath, 'w', encoding='utf-8') as f:
            f.write(constraints)
        kw['constraints'] = cpath
    if isinstance(hessian, np.ndarray):
        hpath = os.path.join(tmp, 'hessian.txt')
        np.savetxt(hpath, hessian)
        kw['hessian'] = 'file:' + hpath
    elif hessian:
        kw['hessian'] = hessian
    converged = True
    try:
        res = geometric.optimize.run_optimizer(**kw)
        final = np.asarray(res.xyzs[-1], dtype=float)
        if out is not None:
            out['path'] = [np.asarray(xx, dtype=float) for xx in res.xyzs]
            out['path_E'] = [float(e) for e in getattr(res, 'qm_energies', [])]
    except (GeomOptNotConvergedError, _Stop):
        converged = False
        final = state['last_x']
    except QMError:
        raise
    except Exception as e:  # noqa: BLE001 — iyileştiricinin kendi hataları
        if state['last_x'] is None:
            raise QMError('E_OPT', 'İyileştirme başlatılamadı', detail=e) from e
        converged = False
        final = state['last_x']
        progress.emit('warn', code='W_OPT_ABORT', msg='İyileştirici erken durdu; son geometri korundu', detail=str(e)[:300])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if final is None:
        raise QMError('E_OPT', 'İyileştirme hiçbir adım üretmedi')
    return converged, np.asarray(final), state['cycle'], state['energies']


TS_TRUST = (0.05, 0.15)     # Å: ikinci türevler gerçek olduğundan geçiş durumu adımları varsayılandan (0,01–0,03) uzundur
TS_ROUNDS = 8


def run_ts(engine, ctx, mol, conv, maxcycles, hessian, renew, constraints=None, traj=None):
    """Geçiş durumu araması. Güncellenen Hessian bozulup arama yerinde saymaya başlarsa (son 4 döngüde rms gradyan
    öncekilerin en iyisinin %70'ine inmediyse) ikinci türevler o geometride yeniden hesaplanır: renew(koordinat) → Hessian."""
    def stalled(rms):
        return len(rms) >= 7 and min(rms[-4:]) > 0.7 * min(rms[:-4])
    state, x, known = {}, np.asarray(mol.coords, dtype=float), None
    for k in range(TS_ROUNDS):
        left = maxcycles - state.get('cycle', 0)
        ok, x, n, en = run_internal(engine, ctx, mol.with_coords(x.tolist()), conv, left, constraints, True, hessian, traj, known=known,
                                    trust=TS_TRUST, stop=stalled if k < TS_ROUNDS - 1 else None, state=state)
        if ok or n >= maxcycles or 'last' not in state:
            break
        xk, e, g = state['last']
        known = [(xk, e, g)]
        x = xk
        hessian = renew(x)
    return ok, x, n, en


START_ATOMS = (4, 200)      # GFN2'den başlangıç alınan molekül boyutu
START_GOOD = 6e-3           # Eh/Bohr: ilk rms gradyan bundan küçükse yapı zaten iyidir, ön iyileştirme yapılmaz
START_RMSD = 0.6            # Å: ön iyileştirme yapıyı bundan fazla değiştirdiyse (ör. başka konformer) kullanılmaz


def cheap_engine(ctx, mol, method):
    """Başlangıç bilgisi (Hessian, kaba yol) için GFN2 motoru; hesabın yöntemi zaten ucuzsa ya da sistem kapsam dışıysa None."""
    from .level import BASIS_SET
    if method not in BASIS_SET or not START_ATOMS[0] <= len(mol.symbols) <= START_ATOMS[1] or max(mol.numbers) > 86:
        return None
    from . import engines
    try:
        return engines.make(ctx, {'method': 'gfn2'}, mol, None, {'engine': 'library'})
    except QMError:
        return None


def run_smart(engine, ctx, mol, conv='normal', maxcycles=200, constraints=None, traj=None, emit=True, preopt=True, method=None):
    """run_internal, pahalı düzeylerde GFN2'den alınan başlangıçla (adım sayısı azalır).

    Başlangıç Hessian'ı GFN2'nindir. İlk gradyan büyükse (kaba yapı) önce GFN2 ile ön iyileştirme yapılır; yalnız bağ
    yapısı aynı kalıyor, yapı az değişiyor ve hesabın kendi düzeyinde enerji düşüyorsa kullanılır. Yakınsama
    ölçütleri ve varılan en küçük nokta her durumda hesabın kendi düzeyindedir."""
    run = dict(conv=conv, constraints=constraints, traj=traj, emit=emit)
    cheap = cheap_engine(ctx, mol, method or engine.level['method'])
    if cheap is None:
        return run_internal(engine, ctx, mol, maxcycles=maxcycles, **run)
    x0 = np.asarray(mol.coords, dtype=float)
    points = [(x0, *engine.energy_gradient(x0))]
    first = mol
    try:
        if preopt and _metrics(points[0][2], x0, None)['grms'] > START_GOOD:
            first = _preoptimized(engine, cheap, ctx, mol, constraints, points) or mol
        h = _cheap_hessian(cheap, first)
    except QMError as e:
        if e.code not in ('E_SCF', 'E_ENGINE', 'E_OPT', 'E_UNSUP'):
            raise
        first, h = mol, None                             # yalnız hızlandırma: iyileştirme kendi tahminiyle sürer
    used = len(points)
    return run_internal(engine, ctx, first, maxcycles=max(1, maxcycles - used + 1), hessian=h, known=points, **run)


def _preoptimized(engine, cheap, ctx, mol, constraints, points):
    from .geom import bonds
    ok, x, _, _ = run_internal(cheap, ctx, mol, 'normal', 300, constraints=constraints, emit=False)
    new = mol.with_coords(np.asarray(x).tolist())
    if not ok or bonds(new) != bonds(mol):
        return None
    if _metrics(np.zeros_like(x), x, points[0][0])['drms'] > START_RMSD:
        return None
    e, g = engine.energy_gradient(x)
    if e >= points[0][1]:
        return None
    points.append((np.asarray(x, dtype=float), e, g))
    return new


def _cheap_hessian(cheap, mol):
    """GFN2 Hessian'ı (Eh/Bohr²), artı tanımlıya çevrilmiş; öteleme ve dönmeleri iyileştirici ayıklar."""
    from .props.hessian import numeric
    with progress.muted():
        h, _ = numeric(cheap, mol.coords, dipole=False)
    if not np.isfinite(h).all():
        return None
    w, u = np.linalg.eigh(h)
    return (u * np.maximum(np.abs(w), 1e-3)) @ u.T


def run_native(engine, ctx, mol, conv='normal', maxcycles=200, traj=None):
    """Motorun kendi iyileştiricisi (büyük sistemler, GFN-FF/NDDO)."""
    state = {'e_prev': None, 'energies': []}

    def on_cycle(cycle, e, gnorm, xyz):
        de = None if (state['e_prev'] is None or e is None) else e - state['e_prev']
        ev = {'cycle': cycle, 'E': e, 'dE': de, 'gnorm': gnorm, 'native': True}
        if xyz is not None:
            ev['xyz'] = np.round(np.asarray(xyz), 6).tolist()
            if traj:
                traj.add(xyz, f'cycle {cycle} E={e:.10f}' if e is not None else f'cycle {cycle}')
        progress.emit('opt', **ev)
        state['e_prev'] = e
        if e is not None:
            state['energies'].append(e)

    converged, final, cycles = engine.optimize(conv, maxcycles, on_cycle)
    return converged, np.asarray(final), cycles, state['energies']
