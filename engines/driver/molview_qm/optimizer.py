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


def run_internal(engine, ctx, mol, conv='normal', maxcycles=200, constraints=None, transition=False,
                 hessian=None, traj=None, irc=False, irc_direction='both', irc_step=None, out=None, emit=True):
    """İç koordinatlı iyileştirici. Dönüş: (converged, son koordinatlar Å, döngü sayısı, enerjiler).

    hessian: None | 'first' | 'each' | (3N×3N dizi, Eh/Bohr²) — dizi verilirse dosyaya yazılıp okunur.
    irc=True: tepkime yolu (iki yön); out sözlüğüne 'path' (Å kareleri) ve 'path_E' (Eh) yazılır.
    emit=False: 'opt' olayları yayınlanmaz (tarama gibi üst görevler kendi olaylarını yayınlar)."""
    import geometric
    import geometric.molecule
    from geometric.errors import GeomOptNotConvergedError

    _patch_units()
    thr = CRITERIA[conv]
    state = {'cycle': 0, 'e_prev': None, 'x_prev': None, 'energies': [], 'last_x': None}

    class _Engine(geometric.engine.Engine):
        def calc_new(self, coords, dirname):  # noqa: ARG002 — dizin kullanılmıyor
            x = np.asarray(coords, dtype=float).reshape(-1, 3) * BOHR_ANG
            e, g = engine.energy_gradient(x)
            state['cycle'] += 1
            met = _metrics(g, x, state['x_prev'])
            de = None if state['e_prev'] is None else e - state['e_prev']
            flags = {
                'energy': de is not None and abs(de) < thr[0],
                'grms': met['grms'] < thr[1], 'gmax': met['gmax'] < thr[2],
                'drms': 'drms' in met and met['drms'] < thr[3], 'dmax': 'dmax' in met and met['dmax'] < thr[4],
            }
            if emit:
                progress.emit('opt', cycle=state['cycle'], E=e, dE=de, converged=flags, xyz=x.round(6).tolist(), **met)
            if traj:
                traj.add(x, f"cycle {state['cycle']} E={e:.10f}")
            state['e_prev'], state['x_prev'], state['last_x'] = e, x, x
            state['energies'].append(e)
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
    except GeomOptNotConvergedError:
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
